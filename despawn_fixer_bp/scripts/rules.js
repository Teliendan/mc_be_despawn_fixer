// Vanilla `despawn_from_distance` numbers (bedrock-mobs spawning.md) and the evidence that a type ignores them.
export const NEAR = 32;          // closer than this to a player: never despawns
export const FAR = 128;          // farther than this from every player: removed at once
export const IDLE_TICKS = 600;   // 30 s in the 32-128 band before the random roll starts
export const ROLL = 1 / 800;     // chance per tick after that

// Evidence, for types that are not switched on.
export const SAVED_MOBS = 2;         // this many mobs of a type came back from the save during a search
export const LINGER_MAX = 48;        // farther than this a mob may sit in a chunk that does not tick (simulation distance 4)
export const LINGER_TICKS = 6000;    // 300 s in a row at 32-48 blocks: a vanilla mob survives this ~0.1 % of the time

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
 * One observation of one mob. `rec` = { bandTicks, last } (mutated).
 * on: returns "remove" when vanilla would despawn the mob now. Off: returns "lingering" once the mob stayed
 * LINGER_TICKS at NEAR-LINGER_MAX blocks, where every simulation distance ticks it. Otherwise null.
 */
export function observe(rec, distance, now, { on, random = Math.random }) {
  const elapsed = rec.last === undefined ? 0 : Math.max(0, now - rec.last);
  rec.last = now;
  const z = zone(distance);
  if (z === "near") { rec.bandTicks = 0; return null; }
  if (on) {
    if (z === "far") return "remove";
    const before = rec.bandTicks;
    rec.bandTicks += elapsed;
    const rolling = Math.max(0, rec.bandTicks - Math.max(before, IDLE_TICKS));
    return random() < despawnChance(rolling) ? "remove" : null;
  }
  if (distance > LINGER_MAX) { rec.bandTicks = 0; return null; }
  rec.bandTicks += elapsed;
  return rec.bandTicks >= LINGER_TICKS ? "lingering" : null;
}
