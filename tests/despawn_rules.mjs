// Pure despawn rules and evidence (scripts/rules.js), no mock needed.
import assert from "node:assert/strict";
import { despawnChance, FAR_SCANS, IDLE_TICKS, LINGER_TICKS, nearestDistance, observe, zone } from "../despawn_fixer_bp/scripts/rules.js";

const rec = () => ({ farScans: 0, bandTicks: 0, last: undefined });
const never = () => 1;   // random() that never rolls a despawn
const always = () => 0;  // random() that always does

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

// Evidence "far": several scans in a row past 128 blocks.
{
  const r = rec();
  let result = null;
  for (let i = 0; i < FAR_SCANS - 1; i++) result = observe(r, 200, i * 20, { on: false, flagged: false });
  assert.equal(result, null, "one scan short of the evidence");
  assert.equal(observe(r, 200, FAR_SCANS * 20, { on: false, flagged: false }), "far");
  const back = rec();
  observe(back, 200, 0, { on: false, flagged: false });
  observe(back, 10, 20, { on: false, flagged: false });
  assert.equal(back.farScans, 0, "coming near resets the count");
}

// Evidence "lingering": five minutes in a row in the 32-128 band; a visit near resets it.
{
  const r = rec();
  let t = 0, result = null;
  while (t < LINGER_TICKS) { result = observe(r, 60, t, { on: false, flagged: false }); t += 20; }
  assert.equal(result, null);
  assert.equal(observe(r, 60, t, { on: false, flagged: false }), "lingering");
  const reset = rec();
  observe(reset, 60, 0, { on: false, flagged: false });
  observe(reset, 60, 3000, { on: false, flagged: false });
  observe(reset, 5, 3020, { on: false, flagged: false });
  assert.equal(reset.bandTicks, 0);
}

// A flagged type that is switched off collects nothing more and is never removed.
{
  const r = rec();
  for (let i = 0; i < 10; i++) assert.equal(observe(r, 500, i * 20, { on: false, flagged: true }), null);
}

// Switched on: removed at once past 128, never near, rolls only after 30 s in the band.
{
  assert.equal(observe(rec(), 129, 0, { on: true, flagged: true }), "remove");
  assert.equal(observe(rec(), 10, 0, { on: true, flagged: true, random: always }), null);
  const r = rec();
  let t = 0;
  observe(r, 60, t, { on: true, flagged: true, random: always });
  while (t + 20 <= IDLE_TICKS) {
    t += 20;
    assert.equal(observe(r, 60, t, { on: true, flagged: true, random: always }), null, `no roll before 30 s (tick ${t})`);
  }
  t += 20;
  assert.equal(observe(r, 60, t, { on: true, flagged: true, random: always }), "remove");
  const lucky = rec();
  for (let s = 0; s <= IDLE_TICKS + 200; s += 20) assert.equal(observe(lucky, 60, s, { on: true, flagged: true, random: never }), null);
}

console.log("despawn_rules: ok");
