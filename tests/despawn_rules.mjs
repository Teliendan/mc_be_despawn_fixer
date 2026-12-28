// Pure despawn rules and evidence (scripts/rules.js), no mock needed.
import assert from "node:assert/strict";
import { despawnChance, IDLE_TICKS, LINGER_MAX, LINGER_TICKS, nearestDistance, observe, zone } from "../despawn_fixer_bp/scripts/rules.js";

const rec = () => ({ bandTicks: 0, last: undefined });
const never = () => 1;   // random() that never rolls a despawn
const always = () => 0;  // random() that always does
const off = { on: false };

// Zones follow vanilla despawn_from_distance: < 32 stays, > 128 goes at once.
assert.equal(zone(31.9), "near");
assert.equal(zone(32), "band");
assert.equal(zone(128), "band");
assert.equal(zone(128.1), "far");
assert.equal(nearestDistance({ x: 0, y: 0, z: 0 }, []), Infinity, "no player in the dimension counts as far");
assert.equal(nearestDistance({ x: 0, y: 0, z: 0 }, [{ x: 3, y: 4, z: 0 }, { x: 100, y: 0, z: 0 }]), 5);

// The per-tick roll of 1/800 adds up over a scan interval.
assert.equal(despawnChance(0), 0);
assert.ok(Math.abs(despawnChance(1) - 1 / 800) < 1e-12);
assert.ok(despawnChance(20) > 0.024 && despawnChance(20) < 0.025);

// Evidence "lingering": five minutes in a row at 32-48 blocks; a visit near or a step past 48 resets it.
{
  const r = rec();
  let t = 0, result = null;
  while (t < LINGER_TICKS) { result = observe(r, 40, t, off); t += 20; }
  assert.equal(result, null);
  assert.equal(observe(r, 40, t, off), "lingering");
  for (const d of [5, LINGER_MAX + 1]) {
    const reset = rec();
    observe(reset, 40, 0, off);
    observe(reset, 40, 3000, off);
    observe(reset, d, 3020, off);
    assert.equal(reset.bandTicks, 0, `reset at ${d} blocks`);
  }
}

// Past 48 blocks a mob may sit in a chunk that does not tick: never evidence, however long or far.
{
  const r = rec();
  for (let t = 0; t <= LINGER_TICKS * 2; t += 20) {
    assert.equal(observe(r, 60, t, off), null);
    assert.equal(observe(rec(), 500, t, off), null);
  }
}

// Switched on: removed at once past 128, never near, rolls only after 30 s in the band.
{
  assert.equal(observe(rec(), 129, 0, { on: true }), "remove");
  assert.equal(observe(rec(), 10, 0, { on: true, random: always }), null);
  const r = rec();
  let t = 0;
  observe(r, 60, t, { on: true, random: always });
  while (t + 20 <= IDLE_TICKS) {
    t += 20;
    assert.equal(observe(r, 60, t, { on: true, random: always }), null, `no roll before 30 s (tick ${t})`);
  }
  t += 20;
  assert.equal(observe(r, 60, t, { on: true, random: always }), "remove");
  const lucky = rec();
  for (let s = 0; s <= IDLE_TICKS + 200; s += 20) assert.equal(observe(lucky, 60, s, { on: true, random: never }), null);
}

console.log("despawn_rules: ok");
