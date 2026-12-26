import { world } from "@minecraft/server";
import { startsOn } from "./known.js";

// Flagged types, per world: { [typeId]: { on: boolean, why: "far" | "lingering" } }.
const KEY = "tel_despawn_fixer:types";
let types = {};

export function loadStore() {
  try {
    const raw = world.getDynamicProperty(KEY);
    types = typeof raw === "string" ? JSON.parse(raw) : {};
  } catch {
    types = {};
  }
}

function save() {
  world.setDynamicProperty(KEY, JSON.stringify(types));
}

export const entryOf = (typeId) => types[typeId];

export function listTypes() {
  return Object.keys(types).sort().map((typeId) => ({ typeId, ...types[typeId] }));
}

export const onTypes = () => Object.keys(types).filter((typeId) => types[typeId].on);

/** Records a newly flagged type; returns its entry. */
export function flagType(typeId, why) {
  types[typeId] = { on: startsOn(typeId), why };
  save();
  return types[typeId];
}

export function setOn(changes) {
  let changed = false;
  for (const [typeId, on] of changes) {
    if (types[typeId] && types[typeId].on !== on) { types[typeId].on = on; changed = true; }
  }
  if (changed) save();
}
