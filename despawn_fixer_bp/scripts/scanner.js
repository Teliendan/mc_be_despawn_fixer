import { EntityTypes, PlayerPermissionLevel, system, world } from "@minecraft/server";
import { addonName } from "./known.js";
import { message } from "./messages.js";
import { nearestDistance, observe } from "./rules.js";
import { entryOf, flagType, onTypes } from "./store.js";

// Two jobs, each running only while needed:
// - search (started from the Despawn Tool, 10 minutes): every second walks the loaded add-on mobs of types not yet
//   listed and collects evidence that they stay where vanilla mobs despawn;
// - despawn (while any type is switched on): every 5 seconds looks up only the switched-on types and applies the
//   vanilla despawn rules.
const SEARCH_TICKS = 20;
const DESPAWN_TICKS = 100;
export const SEARCH_LENGTH = 12000; // 10 minutes
const PER_STEP = 24;
const DIMENSIONS = ["minecraft:overworld", "minecraft:nether", "minecraft:the_end"];
const EVER_LEASHED = "tel_despawn_fixer:leashed";

let excluded = [];
const candidate = new Map();      // typeId -> boolean (a mob that could despawn at all)
const searchRecords = new Map();  // entity id -> { farScans, bandTicks, last, seen }
const despawnRecords = new Map();
let searchUntil = 0;              // system tick; 0 = no search
let searchFound = 0;
let searching = false, despawning = false;

export function startScanner() {
  excluded = EntityTypes.getAll().map((t) => t.id)
    .filter((id) => id.startsWith("minecraft:") || id.startsWith("tel_despawn_fixer:"));
  system.runInterval(() => {
    if (!searchUntil) return;
    if (system.currentTick >= searchUntil) { endSearch(); return; }
    if (!searching) { searching = true; system.runJob(searchJob()); }
  }, SEARCH_TICKS);
  system.runInterval(() => {
    if (despawning) return;
    const types = onTypes();
    if (types.length) { despawning = true; system.runJob(despawnJob(types)); }
  }, DESPAWN_TICKS);
}

export const isSearching = () => searchUntil !== 0;

export function setSearching(on) {
  if (on === isSearching()) return;
  if (!on) { endSearch(); return; }
  searchUntil = system.currentTick + SEARCH_LENGTH;
  searchFound = 0;
  tellOperators(message("chat.search_started"));
}

function endSearch() {
  searchUntil = 0;
  searchRecords.clear();
  tellOperators(message("chat.search_done", searchFound));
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

function playersByDimension() {
  const byDimension = new Map();
  for (const player of world.getAllPlayers()) {
    const id = player.dimension.id;
    if (!byDimension.has(id)) byDimension.set(id, []);
    byDimension.get(id).push(player.location);
  }
  return byDimension;
}

function query(dimensionId, options) {
  try {
    return world.getDimension(dimensionId).getEntities(options);
  } catch {
    return [];
  }
}

// One entity query per step, then PER_STEP entities per step; records of entities not seen are dropped.
function* walk(records, queries, visit) {
  const generation = {};
  const byDimension = playersByDimension();
  for (const [dimensionId, options] of queries) {
    const entities = query(dimensionId, options);
    yield;
    const players = byDimension.get(dimensionId) ?? [];
    for (let i = 0; i < entities.length; i++) {
      try {
        const tracked = track(records, entities[i], players, generation);
        if (tracked) visit(entities[i], tracked.rec, tracked.distance);
      } catch {
        // The entity unloaded or died during the step: the next run sees the world as it is.
      }
      if (i % PER_STEP === PER_STEP - 1) yield;
    }
  }
  for (const [id, rec] of records) if (rec.seen !== generation) records.delete(id);
}

function* searchJob() {
  try {
    yield* walk(searchRecords, DIMENSIONS.map((d) => [d, { excludeTypes: excluded }]), (entity, rec, distance) => {
      if (entryOf(entity.typeId)) return; // listed already
      const result = observe(rec, distance, system.currentTick, { on: false, flagged: false });
      if (result) {
        searchFound += 1;
        announce(entity.typeId, flagType(entity.typeId, result));
      }
    });
  } finally {
    searching = false;
  }
}

function* despawnJob(types) {
  try {
    const queries = [];
    for (const d of DIMENSIONS) for (const type of types) queries.push([d, { type }]);
    yield* walk(despawnRecords, queries, (entity, rec, distance) => {
      if (observe(rec, distance, system.currentTick, { on: true, flagged: true }) === "remove") {
        despawnRecords.delete(entity.id);
        entity.remove();
      }
    });
  } finally {
    despawning = false;
  }
}

/** The entity's record and distance, or undefined when it is no candidate or vanilla would keep it. */
function track(records, entity, players, generation) {
  if (!entity.isValid || !isCandidate(entity)) return undefined;
  const distance = nearestDistance(entity.location, players);
  if (distance >= 32 && isKept(entity)) { records.delete(entity.id); return undefined; }
  let rec = records.get(entity.id);
  if (!rec) { rec = { farScans: 0, bandTicks: 0, last: undefined, seen: undefined }; records.set(entity.id, rec); }
  rec.seen = generation;
  return { rec, distance };
}

function tellOperators(text) {
  for (const player of world.getAllPlayers()) {
    if (player.playerPermissionLevel === PlayerPermissionLevel.Operator) player.sendMessage(text);
  }
}

function announce(typeId, entry) {
  tellOperators(message(entry.on ? "chat.flagged_on" : "chat.flagged_off",
    { translate: `entity.${typeId}.name` }, addonName(typeId)));
}
