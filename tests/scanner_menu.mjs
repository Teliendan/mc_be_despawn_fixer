// Glue: startup + worldLoad registration, the scan job, flagging, removal and the Despawn Tool menu, on the mock server.
import assert from "node:assert/strict";
import { register } from "node:module";
register(new URL("../../../.claude/skills/bedrock-scripting/scripts/mock_loader.mjs", import.meta.url));
const { __mock: mock, world } = await import("@minecraft/server");
const worldProp = () => world.getDynamicProperty("tel_despawn_fixer:types");
const { __forms: forms } = await import("@minecraft/server-ui");
const { FAR_SCANS } = await import("../despawn_fixer_bp/scripts/rules.js");

mock.reset();
mock.entityTypes = ["minecraft:player", "minecraft:zombie", "tcs_tad:snow_wraith", "other:pet", "other:chair", "tel_despawn_fixer:helper"];
const overworld = mock.dimension("minecraft:overworld");
function player(level) {
  return { dimension: overworld, location: { x: 0, y: 64, z: 0 }, playerPermissionLevel: level, messages: [], sounds: [],
    sendMessage(m) { this.messages.push(m); }, playSound(s) { this.sounds.push(s); } };
}
const op = player(2), member = player(1);
mock.players = [op, member];

const MOB = { "minecraft:movement": {}, "minecraft:health": {} };
const far = { x: 300, y: 64, z: 0 };
const wraith = mock.addEntity("tcs_tad:snow_wraith", far, { components: { ...MOB } });
const named = mock.addEntity("tcs_tad:snow_wraith", far, { nameTag: "Frosty", components: { ...MOB } });
const leashed = mock.addEntity("tcs_tad:snow_wraith", far, { components: { ...MOB, "minecraft:leashable": { isLeashed: true } } });
const pet = mock.addEntity("other:pet", far, { components: { ...MOB } });
const chair = mock.addEntity("other:chair", far, { components: { "minecraft:health": {} } });
const zombie = mock.addEntity("minecraft:zombie", far, { components: { ...MOB } });

const components = {};
await import("../despawn_fixer_bp/scripts/main.js");
mock.fire("startup", { itemComponentRegistry: { registerCustomComponent: (id, c) => { components[id] = c; } } }, "sysbefore");
mock.fire("worldLoad", {});
assert.ok(components["tel_despawn_fixer:despawn_tool"], "the item component is registered at startup");

// Empty menu before anything is flagged.
components["tel_despawn_fixer:despawn_tool"].onUse({ source: op });
await mock.advance(1);
assert.equal(forms.shown.at(-1).form.bodyText.translate, "tel_despawn_fixer.menu.empty");

// FAR_SCANS scans past 128 blocks flag both add-on types; the known add-on starts switched on.
await mock.advance(20 * (FAR_SCANS + 1));
const types = JSON.parse(worldProp());
assert.deepEqual(types["tcs_tad:snow_wraith"], { on: true, why: "far" });
assert.deepEqual(types["other:pet"], { on: false, why: "far" });
assert.equal(types["other:chair"], undefined, "an entity without movement is no mob");
assert.equal(types["minecraft:zombie"], undefined, "vanilla types are never scanned");
assert.equal(op.messages.length, 2, "operators hear about each flagged type once");
assert.equal(member.messages.length, 0, "other players do not");
assert.equal(op.messages.find((m) => m.with.rawtext[1].text === "Towers & Dungeons").translate, "tel_despawn_fixer.chat.flagged_on");

// The next scan applies vanilla despawning to the switched-on type only; kept mobs stay.
await mock.advance(40);
assert.equal(wraith.isValid, false, "a switched-on mob past 128 blocks despawns");
assert.equal(named.isValid, true, "named mobs stay");
assert.equal(leashed.isValid, true, "leashed mobs stay");
assert.equal(leashed.getDynamicProperty("tel_despawn_fixer:leashed"), true, "and are remembered as once leashed");
assert.equal(pet.isValid, true, "a switched-off type stays");
assert.equal(chair.isValid, true);
assert.equal(zombie.isValid, true, "vanilla mobs are left to the engine");

// Menu: one toggle per flagged type, sorted by id; the answer is read by type, not by position.
forms.responses.push({ canceled: false, formValues: [undefined, true, false] });
components["tel_despawn_fixer:despawn_tool"].onUse({ source: op });
await mock.advance(1);
const menu = forms.shown.at(-1).form;
const toggles = menu.entries.filter((e) => e.kind === "toggle");
assert.deepEqual(toggles.map((t) => t.label.with.rawtext[0].translate), ["entity.other:pet.name", "entity.tcs_tad:snow_wraith.name"]);
assert.deepEqual(toggles.map((t) => t.defaultValue), [false, true]);
assert.equal(toggles[0].tooltip.translate, "tel_despawn_fixer.menu.why_far");
assert.equal(toggles[1].label.with.rawtext[1].text, "Towers & Dungeons");
assert.equal(toggles[0].label.with.rawtext[1].text, "other", "unknown add-ons show their namespace");
assert.deepEqual(JSON.parse(worldProp()), { "other:pet": { on: true, why: "far" }, "tcs_tad:snow_wraith": { on: false, why: "far" } });
assert.ok(op.sounds.includes("item.book.page_turn"));

// Non-operators are refused.
const shown = forms.shown.length;
components["tel_despawn_fixer:despawn_tool"].onUse({ source: member });
await mock.advance(1);
assert.equal(forms.shown.length, shown);
assert.equal(member.messages.at(-1).translate, "tel_despawn_fixer.chat.operators_only");

// The newly switched-on pet despawns on the next scan.
await mock.advance(40);
assert.equal(pet.isValid, false);
assert.deepEqual(mock.errors, []);
console.log("scanner_menu: ok");
