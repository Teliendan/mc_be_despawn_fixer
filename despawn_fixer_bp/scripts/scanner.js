import { EntityTypes, PlayerPermissionLevel, system, world } from "@minecraft/server";
import { addonName } from "./known.js";
import { message } from "./messages.js";
import { nearestDistance, observe } from "./rules.js";
import { entryOf, flagType } from "./store.js";

// Every second one job walks the loaded add-on mobs: it collects evidence for types that stay where
// vanilla mobs despawn, and applies the vanilla despawn rules to the types switched on.
const SCAN_TICKS = 20;
const PER_STEP = 24;
const DIMENSIONS = ["minecraft:overworld", "minecraft:nether", "minecraft:the_end"];
const EVER_LEASHED = "tel_despawn_fixer:leashed";

let excluded = [];
const candidate = new Map();   // typeId -> boolean (a mob that could despawn at all)
const records = new Map();     // entity id -> { farScans, bandTicks, last, seen }
let generation = 0;
let running = false;

export function startScanner() {
  excluded = EntityTypes.getAll().map((t) => t.id)
    .filter((id) => id.startsWith("minecraft:") || id.startsWith("tel_despawn_fixer:"));
  system.runInterval(() => {
    if (!running) { running = true; system.runJob(scan()); }
  }, SCAN_TICKS);
}

function isCandidate(entity) {
  let known = candidate.get(entity.typeId);
  if (known === undefined) {
    known = entity.getComponent("minecraft:movement") !== undefined
      && entity.getComponent("minecraft:health") !== undefined
      && entity.getComponent("minecraft:projectile") === undefined;
    candidate.set(entity.typeId, known);
  }
  return known;
}

// Vanilla keeps these mobs whatever the distance (bedrock-mobs spawning.md "What stays").
function isKept(entity) {
  if (entity.nameTag) return true;
  if (entity.getComponent("minecraft:tameable")?.isTamed) return true;
  if (entity.getComponent("minecraft:is_tamed")) return true;
  if (entity.getComponent("minecraft:tamemount")?.isTamed) return true;
  if (entity.getComponent("minecraft:leashable")?.isLeashed) {
    entity.setDynamicProperty(EVER_LEASHED, true);
    return true;
  }
  if (entity.getDynamicProperty(EVER_LEASHED)) return true;
  if (entity.getComponent("minecraft:riding")) return true;
  return (entity.getComponent("minecraft:rideable")?.getRiders().length ?? 0) > 0;
}

function* scan() {
  try {
    generation += 1;
    const byDimension = new Map();
    for (const player of world.getAllPlayers()) {
      const id = player.dimension.id;
      if (!byDimension.has(id)) byDimension.set(id, []);
      byDimension.get(id).push(player.location);
    }
    for (const dimensionId of DIMENSIONS) {
      let entities;
      try {
        entities = world.getDimension(dimensionId).getEntities({ excludeTypes: excluded });
      } catch {
        entities = [];
      }
      yield;
      const players = byDimension.get(dimensionId) ?? [];
      for (let i = 0; i < entities.length; i++) {
        visit(entities[i], players);
        if (i % PER_STEP === PER_STEP - 1) yield;
      }
    }
    for (const [id, rec] of records) if (rec.seen !== generation) records.delete(id);
  } finally {
    running = false;
  }
}

function visit(entity, players) {
  try {
    if (!entity.isValid || !isCandidate(entity)) return;
    const entry = entryOf(entity.typeId);
    const distance = nearestDistance(entity.location, players);
    let rec = records.get(entity.id);
    if (distance >= 32 && isKept(entity)) { records.delete(entity.id); return; }
    if (!rec) { rec = { farScans: 0, bandTicks: 0, last: undefined, seen: 0 }; records.set(entity.id, rec); }
    rec.seen = generation;
    const result = observe(rec, distance, system.currentTick, { on: entry?.on === true, flagged: entry !== undefined });
    if (result === "remove") {
      records.delete(entity.id);
      entity.remove();
    } else if (result) {
      announce(entity.typeId, flagType(entity.typeId, result));
    }
  } catch {
    // The entity unloaded or died during the step: the next scan sees the world as it is.
  }
}

function announce(typeId, entry) {
  const text = message(entry.on ? "chat.flagged_on" : "chat.flagged_off",
    { translate: `entity.${typeId}.name` }, addonName(typeId));
  for (const player of world.getAllPlayers()) {
    if (player.playerPermissionLevel === PlayerPermissionLevel.Operator) player.sendMessage(text);
  }
}
