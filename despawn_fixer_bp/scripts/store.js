import { world } from "@minecraft/server";
import { namespaceOf, startsOn } from "./known.js";

// Per world: flagged types { [typeId]: { on: boolean, why: "saved" | "lingering" } } and add-ons whose every mob
// despawns { [namespace]: true }.
const TYPES = "tel_despawn_fixer:types";
const WHOLE = "tel_despawn_fixer:addons";
let types = {};
let whole = {};

function read(key) {
  try {
    const raw = world.getDynamicProperty(key);
    return typeof raw === "string" ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export function loadStore() {
  types = read(TYPES);
  whole = read(WHOLE);
  // 0.1.0 test builds flagged "seen past 128 blocks", which also catches mobs in chunks that do not tick.
  let changed = false;
  for (const [typeId, entry] of Object.entries(types)) {
    if (entry.why !== "far") continue;
    if (entry.on) entry.why = "saved"; else delete types[typeId];
    changed = true;
  }
  if (changed) world.setDynamicProperty(TYPES, JSON.stringify(types));
}

export const entryOf = (typeId) => types[typeId];

export function listTypes() {
  return Object.keys(types).sort().map((typeId) => ({ typeId, ...types[typeId] }));
}

/** Namespaces with a listed type, sorted. */
export function listAddons() {
  return [...new Set(Object.keys(types).map(namespaceOf))].sort();
}

export const isWhole = (namespace) => whole[namespace] === true;

/**
 * Types to despawn: Map typeId -> true when only the add-on switch covers it (no listed evidence).
 * `allTypes`: every entity type id of the world.
 */
export function despawnTypes(allTypes) {
  const out = new Map();
  for (const typeId of Object.keys(types)) if (types[typeId].on) out.set(typeId, false);
  if (Object.keys(whole).length) {
    for (const typeId of allTypes) if (isWhole(namespaceOf(typeId)) && !out.has(typeId)) out.set(typeId, true);
  }
  return out;
}

/** Records a newly flagged type; returns its entry. */
export function flagType(typeId, why) {
  types[typeId] = { on: startsOn(typeId) || isWhole(namespaceOf(typeId)), why };
  world.setDynamicProperty(TYPES, JSON.stringify(types));
  return types[typeId];
}

/** The add-on page's answer: the add-on switch, then [typeId, on] per listed type. The switch on turns every type on. */
export function setAddon(namespace, all, changes) {
  if (all) whole[namespace] = true; else delete whole[namespace];
  for (const [typeId, on] of changes) if (types[typeId]) types[typeId].on = all || on;
  world.setDynamicProperty(WHOLE, JSON.stringify(whole));
  world.setDynamicProperty(TYPES, JSON.stringify(types));
}
