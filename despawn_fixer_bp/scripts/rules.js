// Vanilla `despawn_from_distance` numbers (bedrock-mobs spawning.md) and the evidence that a type ignores them.
export const NEAR = 32;          // closer than this to a player: never despawns
export const FAR = 128;          // farther than this from every player: removed at once
export const IDLE_TICKS = 600;   // 30 s in the 32-128 band before the random roll starts
export const ROLL = 1 / 800;     // chance per tick after that

// Evidence, for types that are not switched on.
export const FAR_SCANS = 5;          // seen past 128 blocks in this many scans in a row
export const LINGER_TICKS = 6000;    // 300 s in a row in the band: a vanilla mob survives this ~0.1 % of the time

export function zone(distance) {
  if (distance < NEAR) return "near";
  return distance > FAR ? "far" : "band";
}

export function nearestDistance(location, players) {
  let best = Infinity;
  for (const p of players) {
    const dx = p.x - location.x, dy = p.y - location.y, dz = p.z - location.z;
    const d = dx * dx + dy * dy + dz * dz;
    if (d < best) best = d;
  }
  return Math.sqrt(best);
}

/** Chance that a mob in the band despawns during `ticks` ticks of vanilla rolls. */
export function despawnChance(ticks) {
  return ticks <= 0 ? 0 : 1 - Math.pow(1 - ROLL, ticks);
}

/**
 * One observation of one mob. `rec` = { farScans, bandTicks, last } (mutated).
 * Returns "remove" (switched-on type that vanilla would despawn now), "far" or "lingering"
 * (evidence for a type not yet flagged), or null.
 */
export function observe(rec, distance, now, { on, flagged, random = Math.random }) {
  const elapsed = rec.last === undefined ? 0 : Math.max(0, now - rec.last);
  rec.last = now;
  const z = zone(distance);
  if (z === "near") { rec.farScans = 0; rec.bandTicks = 0; return null; }
  if (z === "far") { rec.farScans += 1; rec.bandTicks = 0; }
  else {
    rec.farScans = 0;
    const before = rec.bandTicks;
    rec.bandTicks += elapsed;
    if (on) {
      const rolling = Math.max(0, rec.bandTicks - Math.max(before, IDLE_TICKS));
      return random() < despawnChance(rolling) ? "remove" : null;
    }
  }
  if (on) return z === "far" ? "remove" : null;
  if (flagged) return null;
  if (rec.farScans >= FAR_SCANS) return "far";
  if (rec.bandTicks >= LINGER_TICKS) return "lingering";
  return null;
}
