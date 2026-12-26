// Glue: startup + worldLoad registration, the search and despawn jobs, flagging, removal and the Despawn Tool menu,
// on the mock server.
import assert from "node:assert/strict";
import { register } from "node:module";
register(new URL("../../../.claude/skills/bedrock-scripting/scripts/mock_loader.mjs", import.meta.url));
const { __mock: mock, world } = await import("@minecraft/server");
const { __forms: forms } = await import("@minecraft/server-ui");
const { FAR_SCANS } = await import("../despawn_fixer_bp/scripts/rules.js");
const { SEARCH_LENGTH } = await import("../despawn_fixer_bp/scripts/scanner.js");
const worldProp = () => JSON.parse(world.getDynamicProperty("tel_despawn_fixer:types") ?? "{}");

mock.reset();
mock.entityTypes = ["minecraft:player", "minecraft:zombie", "tcs_tad:snow_wraith", "other:pet", "other:chair"];
const overworld = mock.dimension("minecraft:overworld");
function player(level) {
  const items = [], props = new Map();
  return { dimension: overworld, location: { x: 0, y: 64, z: 0 }, playerPermissionLevel: level, messages: [], sounds: [], items,
    sendMessage(m) { this.messages.push(m); }, playSound(s) { this.sounds.push(s); },
    getDynamicProperty: (k) => props.get(k), setDynamicProperty: (k, v) => props.set(k, v),
    getComponent: (id) => (id === "minecraft:inventory" ? { container: { addItem: (stack) => { items.push(stack); } } } : undefined) };
}
const op = player(2), member = player(1);
mock.players = [op, member];
const keys = (p) => p.messages.map((m) => m.translate);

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
const use = async (source, response) => {
  if (response) forms.responses.push(response);
  components["tel_despawn_fixer:despawn_tool"].onUse({ source });
  await mock.advance(1);
  return forms.shown.at(-1)?.form;
};

// First spawn: operators get one Despawn Tool, once; other players none.
for (const p of [op, member, op]) mock.fire("playerSpawn", { player: p, initialSpawn: true });
mock.fire("playerSpawn", { player: op, initialSpawn: false });
assert.deepEqual(op.items.map((i) => i.typeId), ["tel_despawn_fixer:despawn_tool"]);
assert.deepEqual(member.items, []);

// Nothing runs until a search is started: no evidence, no list.
await mock.advance(20 * (FAR_SCANS + 5));
assert.deepEqual(worldProp(), {});

// Empty menu: the search switch (off) and the empty-list text. Switching it on starts the search.
let menu = await use(op, { canceled: false, formValues: [true, undefined] });
assert.equal(menu.entries[0].kind, "toggle");
assert.equal(menu.entries[0].label.translate, "tel_despawn_fixer.menu.search");
assert.equal(menu.entries[0].defaultValue, false);
assert.equal(menu.entries[1].text.translate, "tel_despawn_fixer.menu.empty");
assert.ok(op.sounds.includes("item.book.page_turn"));
assert.ok(keys(op).includes("tel_despawn_fixer.chat.search_started"));

// FAR_SCANS scans past 128 blocks list both add-on types; the known add-on starts switched on.
await mock.advance(20 * (FAR_SCANS + 1));
let types = worldProp();
assert.deepEqual(types["tcs_tad:snow_wraith"], { on: true, why: "far" });
assert.deepEqual(types["other:pet"], { on: false, why: "far" });
assert.equal(types["other:chair"], undefined, "an entity without movement is no mob");
assert.equal(types["minecraft:zombie"], undefined, "vanilla types are never scanned");
assert.equal(keys(op).filter((k) => k.startsWith("tel_despawn_fixer.chat.flagged")).length, 2, "one line per listed type");
assert.equal(member.messages.length, 0, "only operators are told");
assert.equal(op.messages.find((m) => m.with?.rawtext[1]?.text === "Towers & Dungeons").translate, "tel_despawn_fixer.chat.flagged_on");

// The despawn job (every 5 s) removes the switched-on type only; kept mobs stay.
await mock.advance(110);
assert.equal(wraith.isValid, false, "a switched-on mob past 128 blocks despawns");
assert.equal(named.isValid, true, "named mobs stay");
assert.equal(leashed.isValid, true, "leashed mobs stay");
assert.equal(leashed.getDynamicProperty("tel_despawn_fixer:leashed"), true, "and are remembered as once leashed");
assert.equal(pet.isValid, true, "a switched-off type stays");
assert.equal(chair.isValid, true);
assert.equal(zombie.isValid, true, "vanilla mobs are left to the engine");

// Menu: search switch on, then one toggle per listed type sorted by id; answers are read by type, not position.
menu = await use(op, { canceled: false, formValues: [false, undefined, true, false] });
assert.equal(menu.entries[0].defaultValue, true, "the switch shows the running search");
assert.equal(menu.entries[1].text.translate, "tel_despawn_fixer.menu.intro");
const toggles = menu.entries.filter((e) => e.kind === "toggle").slice(1);
assert.deepEqual(toggles.map((t) => t.label.with.rawtext[0].translate), ["entity.other:pet.name", "entity.tcs_tad:snow_wraith.name"]);
assert.deepEqual(toggles.map((t) => t.defaultValue), [false, true]);
assert.equal(toggles[0].tooltip.translate, "tel_despawn_fixer.menu.why_far");
assert.equal(toggles[0].label.with.rawtext[1].text, "other", "unknown add-ons show their namespace");
assert.deepEqual(worldProp(), { "other:pet": { on: true, why: "far" }, "tcs_tad:snow_wraith": { on: false, why: "far" } });
const done = op.messages.at(-1);
assert.equal(done.translate, "tel_despawn_fixer.chat.search_done", "switching the search off ends it");
assert.equal(done.with.rawtext[0].text, "2");

// Non-operators are refused.
const shown = forms.shown.length;
await use(member);
assert.equal(forms.shown.length, shown);
assert.equal(member.messages.at(-1).translate, "tel_despawn_fixer.chat.operators_only");

// The newly switched-on pet despawns at the next despawn run, without a search.
await mock.advance(110);
assert.equal(pet.isValid, false);

// A search ends by itself after 10 minutes.
await use(op, { canceled: false, formValues: [true, undefined, true, false] });
op.messages.length = 0;
await mock.advance(SEARCH_LENGTH + 40);
assert.deepEqual(keys(op), ["tel_despawn_fixer.chat.search_done"]);
assert.deepEqual(mock.errors, []);
console.log("scanner_menu: ok");
