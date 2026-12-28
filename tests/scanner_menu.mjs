// Glue: startup + worldLoad registration, the search (mobs back from the save, mobs staying close by), the despawn
// job with per-type and add-on switches, and the Despawn Tool menu, on the mock server.
import assert from "node:assert/strict";
import { register } from "node:module";
register(new URL("../../../.claude/skills/bedrock-scripting/scripts/mock_loader.mjs", import.meta.url));
const { __mock: mock, world } = await import("@minecraft/server");
const { __forms: forms } = await import("@minecraft/server-ui");
const { LINGER_TICKS } = await import("../despawn_fixer_bp/scripts/rules.js");
const { SEARCH_LENGTH } = await import("../despawn_fixer_bp/scripts/scanner.js");
const prop = (key) => JSON.parse(world.getDynamicProperty(key) ?? "{}");
const worldProp = () => prop("tel_despawn_fixer:types");

mock.reset();
mock.entityTypes = ["minecraft:player", "minecraft:zombie", "tcs_tad:snow_wraith", "tcs_tad:scorpion_boss", "tcs_tad:smart_spawner",
  "other:pet", "other:owl", "other:far_owl", "other:chair", "sf_nba:deer"];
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

const MOB = { "minecraft:movement": {}, "minecraft:health": {}, "minecraft:navigation.walk": {} };
const far = { x: 300, y: 64, z: 0 };
const wraith = mock.addEntity("tcs_tad:snow_wraith", far, { components: { ...MOB } });
const wraith2 = mock.addEntity("tcs_tad:snow_wraith", far, { components: { ...MOB } });
const named = mock.addEntity("tcs_tad:snow_wraith", far, { nameTag: "Frosty", components: { ...MOB } });
const leashed = mock.addEntity("tcs_tad:snow_wraith", far, { components: { ...MOB, "minecraft:leashable": { isLeashed: true } } });
const boss = mock.addEntity("tcs_tad:scorpion_boss", far, { components: { ...MOB } });
const spawner = mock.addEntity("tcs_tad:smart_spawner", far, { components: { "minecraft:movement": {}, "minecraft:health": {} } });
const pets = [0, 1].map(() => mock.addEntity("other:pet", far, { components: { ...MOB } }));
const owl = mock.addEntity("other:owl", { x: 40, y: 64, z: 0 }, { components: { ...MOB } });
const farOwl = mock.addEntity("other:far_owl", { x: 100, y: 64, z: 0 }, { components: { ...MOB } });
const chair = mock.addEntity("other:chair", far, { components: { "minecraft:health": {} } });
const deer = mock.addEntity("sf_nba:deer", far, { components: { ...MOB } });
const zombie = mock.addEntity("minecraft:zombie", far, { components: { ...MOB } });
const loaded = (...entities) => { for (const entity of entities) mock.fire("entitySpawn", { entity, cause: "Loaded" }); };

// A 0.1.0 test list: "seen past 128 blocks" entries are dropped unless switched on.
world.setDynamicProperty("tel_despawn_fixer:types", JSON.stringify({ "other:old": { on: false, why: "far" }, "other:kept": { on: true, why: "far" } }));
const components = {};
await import("../despawn_fixer_bp/scripts/main.js");
mock.fire("startup", { itemComponentRegistry: { registerCustomComponent: (id, c) => { components[id] = c; } } }, "sysbefore");
mock.fire("worldLoad", {});
assert.deepEqual(worldProp(), { "other:kept": { on: true, why: "saved" } });
world.setDynamicProperty("tel_despawn_fixer:types", "{}");
mock.fire("worldLoad", {}); // reload the store; the second scanner start only doubles the intervals
const use = async (source, ...responses) => {
  forms.responses.push(...responses);
  components["tel_despawn_fixer:despawn_tool"].onUse({ source });
  await mock.advance(1);
  return forms.shown.at(-1)?.form;
};

// First spawn: operators get one Despawn Tool, once; other players none.
for (const p of [op, member, op]) mock.fire("playerSpawn", { player: p, initialSpawn: true });
mock.fire("playerSpawn", { player: op, initialSpawn: false });
assert.deepEqual(op.items.map((i) => i.typeId), ["tel_despawn_fixer:despawn_tool"]);
assert.deepEqual(member.items, []);

// Nothing runs until a search is started: no listener, no evidence.
assert.equal(mock.subscribers("after", "entitySpawn"), 0);
loaded(wraith, wraith2);
await mock.advance(LINGER_TICKS + 40);
assert.deepEqual(worldProp(), {});

// Empty main page: the empty text and the search button, which starts the search.
let menu = await use(op, { canceled: false, selection: 0 });
assert.equal(menu.bodyText.translate, "tel_despawn_fixer.menu.empty");
assert.deepEqual(menu.entries.map((e) => e.text.translate), ["tel_despawn_fixer.menu.search"]);
assert.ok(op.sounds.includes("item.book.page_turn"));
assert.ok(keys(op).includes("tel_despawn_fixer.chat.search_started"));

// Two mobs of a type back from the save list it; named, leashed, vanilla and immobile ones never count.
loaded(wraith, named, leashed, zombie, chair, chair, pets[0]);
assert.deepEqual(worldProp(), {}, "one unnamed wraith is not enough");
loaded(wraith, wraith2, pets[1]);
let types = worldProp();
assert.deepEqual(types["tcs_tad:snow_wraith"], { on: true, why: "saved" }, "a known add-on starts switched on");
assert.deepEqual(types["other:pet"], { on: false, why: "saved" });
assert.equal(member.messages.length, 0, "only operators are told");
assert.equal(op.messages.find((m) => m.with?.rawtext[1]?.text === "Towers & Dungeons").translate, "tel_despawn_fixer.chat.flagged_on");

// Five minutes at 32-48 blocks lists a type; farther away, where chunks may not tick, or past 128 blocks nothing does.
await mock.advance(LINGER_TICKS + 40);
types = worldProp();
assert.deepEqual(types["other:owl"], { on: false, why: "lingering" });
assert.equal(types["other:far_owl"], undefined);
assert.equal(types["sf_nba:deer"], undefined, "seen far away is no evidence");
assert.equal(Object.keys(types).length, 3);

// The despawn job removed the switched-on wraiths past 128 blocks; kept mobs and other types stay.
assert.equal(wraith.isValid, false);
assert.equal(wraith2.isValid, false);
assert.equal(named.isValid, true, "named mobs stay");
assert.equal(leashed.isValid, true, "leashed mobs stay");
assert.equal(leashed.getDynamicProperty("tel_despawn_fixer:leashed"), true, "and are remembered as once leashed");
assert.equal(boss.isValid, true, "an unlisted type stays while its add-on switch is off");
assert.ok(pets.every((p) => p.isValid) && owl.isValid && zombie.isValid && deer.isValid);

// Main page: search button (stop), then one button per add-on with its state.
let from = forms.shown.length;
await use(op, { canceled: false, selection: 1 }, { canceled: false, formValues: [false, undefined, true, false] });
await mock.advance(1);
const [main, page, again] = forms.shown.slice(from).map((s) => s.form);
menu = page;
assert.equal(main.bodyText.translate, "tel_despawn_fixer.menu.intro");
const buttons = main.entries.map((e) => e.text);
assert.equal(buttons[0].translate, "tel_despawn_fixer.menu.search_stop");
assert.deepEqual(buttons.slice(1).map((b) => b.rawtext[0].text), ["other", "Towers & Dungeons"]);
assert.equal(buttons[1].rawtext[2].translate, "tel_despawn_fixer.menu.state_none");
assert.equal(buttons[2].rawtext[2].translate, "tel_despawn_fixer.menu.state_some");
assert.deepEqual(buttons[2].rawtext[2].with.rawtext.map((t) => t.text), ["1", "1"]);

// The add-on page: the add-on switch, the rules, one switch per listed type with its reason. Saving goes back.
assert.equal(menu.titleText.text, "other");
assert.equal(menu.entries[0].label.translate, "tel_despawn_fixer.menu.addon_all");
assert.equal(menu.entries[1].text.translate, "tel_despawn_fixer.menu.rules");
const kinds = menu.entries.filter((e) => e.kind === "toggle").slice(1);
assert.deepEqual(kinds.map((t) => t.label.translate), ["entity.other:owl.name", "entity.other:pet.name"]);
assert.deepEqual(kinds.map((t) => t.tooltip.translate), ["tel_despawn_fixer.menu.why_lingering", "tel_despawn_fixer.menu.why_saved"]);
assert.equal(worldProp()["other:owl"].on, true);
assert.equal(worldProp()["other:pet"].on, false);
assert.equal(again.bodyText.translate, "tel_despawn_fixer.menu.intro", "then the main page again");

// The add-on switch: every type of the add-on despawns, listed or not, if it moves on its own.
await use(op, { canceled: false, selection: 2 }, { canceled: false, formValues: [true, undefined, false] });
await mock.advance(2);
assert.deepEqual(prop("tel_despawn_fixer:addons"), { tcs_tad: true });
assert.equal(worldProp()["tcs_tad:snow_wraith"].on, true, "the switch turns every listed type on");
await mock.advance(110);
assert.equal(boss.isValid, false, "an unlisted mob of the add-on despawns");
assert.equal(spawner.isValid, true, "a fixture without navigation stays");
assert.equal(named.isValid, true);
from = forms.shown.length;
await use(op, { canceled: false, selection: 2 });
await mock.advance(1);
const [main2, page2] = forms.shown.slice(from).map((s) => s.form);
assert.equal(page2.entries[0].defaultValue, true);
assert.equal(page2.entries.filter((e) => e.kind === "toggle")[1].defaultValue, true, "kinds show on under the add-on switch");
const tdButton = main2.entries[2].text;
assert.equal(tdButton.rawtext[2].translate, "tel_despawn_fixer.menu.state_all");

// Non-operators are refused.
const shown = forms.shown.length;
await use(member);
assert.equal(forms.shown.length, shown);
assert.equal(member.messages.at(-1).translate, "tel_despawn_fixer.chat.operators_only");

// The search button stops the search and reports the count; the listener goes away.
await use(op, { canceled: false, selection: 0 });
const done = op.messages.at(-1);
assert.equal(done.translate, "tel_despawn_fixer.chat.search_done");
assert.equal(done.with.rawtext[0].text, "3");
assert.equal(mock.subscribers("after", "entitySpawn"), 0);

// A search ends by itself after 10 minutes.
await use(op, { canceled: false, selection: 0 });
op.messages.length = 0;
await mock.advance(SEARCH_LENGTH + 40);
assert.deepEqual(keys(op), ["tel_despawn_fixer.chat.search_done"]);
assert.deepEqual(mock.errors, []);
console.log("scanner_menu: ok");
