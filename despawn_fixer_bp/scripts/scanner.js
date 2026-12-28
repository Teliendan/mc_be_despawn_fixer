import { EntityInitializationCause, EntityTypes, PlayerPermissionLevel, system, world } from "@minecraft/server";
import { addonName } from "./known.js";
import { message } from "./messages.js";
import { SAVED_MOBS, nearestDistance, observe } from "./rules.js";
import { despawnTypes, entryOf, flagType } from "./store.js";

// Each part runs only while needed:
// - search (started from the Despawn Tool, 10 minutes): listens for add-on mobs coming back from the save (vanilla
//   rules would have removed them at the simulation edge) and every second checks the loaded ones for mobs that stay
//   close by;
// - despawn (while any type is switched on): every 5 seconds looks up only the switched-on types and applies the
//   vanilla despawn rules.
const SEARCH_TICKS = 20;
const DESPAWN_TICKS = 100;
export const SEARCH_LENGTH = 12000; // 10 minutes
const PER_STEP = 24;                // entities per job step; an entity query counts as QUERY_COST of them
const QUERY_COST = 4;
const DIMENSIONS = ["minecraft:overworld", "minecraft:nether", "minecraft:the_end"];
const EVER_LEASHED = "tel_despawn_fixer:leashed";
const NAVIGATION = ["walk", "fly", "climb", "float", "generic", "hover"].map((n) => `minecraft:navigation.${n}`);

let allTypes = [];
let excluded = [];
let excludedSet = new Set();
const candidate = new Map();      // typeId -> boolean (a mob that could despawn at all)
const navigates = new Map();      // typeId -> boolean (moves on its own: not a marker or a dungeon fixture)
const searchRecords = new Map();  // entity id -> { bandTicks, last, seen }
const despawnRecords = new Map();
const cameBack = new Map();       // typeId -> Set of entity ids loaded from the save during this search
let searchUntil = 0;              // system tick; 0 = no search
let searchFound = 0;
let onLoad;
let searching = false, despawning = false;

export function startScanner() {
  allTypes = EntityTypes.getAll().map((t) => t.id);
  excluded = allTypes.filter((id) => id.startsWith("minecraft:") || id.startsWith("tel_despawn_fixer:"));
  excludedSet = new Set(excluded);
  system.runInterval(() => {
    if (!searchUntil) return;
    if (system.currentTick >= searchUntil) { endSearch(); return; }
    if (!searching) { searching = true; system.runJob(searchJob()); }
  }, SEARCH_TICKS);
  system.runInterval(() => {
    if (despawning) return;
    const types = despawnTypes(allTypes);
    if (types.size) { despawning = true; system.runJob(despawnJob(types)); }
  }, DESPAWN_TICKS);
}

export const isSearching = () => searchUntil !== 0;

export function setSearching(on) {
  if (on === isSearching()) return;
  if (!on) { endSearch(); return; }
  searchUntil = system.currentTick + SEARCH_LENGTH;
  searchFound = 0;
  onLoad = world.afterEvents.entitySpawn.subscribe(({ entity, cause }) => {
    if (cause === EntityInitializationCause.Loaded) cameBackFromSave(entity);
  });
  tellOperators(message("chat.search_started"));
}

function endSearch() {
  searchUntil = 0;
  searchRecords.clear();
  cameBack.clear();
  if (onLoad) { world.afterEvents.entitySpawn.unsubscribe(onLoad); onLoad = undefined; }
  tellOperators(message("chat.search_done", searchFound));
}

// A mob loaded from the save outlived its chunk unloading, which vanilla despawn rules do not allow.
function cameBackFromSave(entity) {
  try {
    const typeId = entity.typeId;
    if (excludedSet.has(typeId) || entryOf(typeId) || !isCandidate(entity) || isKept(entity)) return;
    let ids = cameBack.get(typeId);
    if (!ids) cameBack.set(typeId, ids = new Set());
    ids.add(entity.id);
    if (ids.size >= SAVED_MOBS) { cameBack.delete(typeId); found(typeId, "saved"); }
  } catch {
    // Unloaded again in the same tick.
  }
}

function found(typeId, why) {
  searchFound += 1;
  announce(typeId, flagType(typeId, why));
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

function canNavigate(entity) {
  let known = navigates.get(entity.typeId);
  if (known === undefined) {
    known = NAVIGATION.some((id) => entity.getComponent(id) !== undefined);
    navigates.set(entity.typeId, known);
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

// Entity queries and PER_STEP entities per step; records of entities not seen are dropped.
function* walk(records, queries, visit) {
  const generation = {};
  const byDimension = playersByDimension();
  let work = 0;
  for (const [dimensionId, options] of queries) {
    const entities = query(dimensionId, options);
    work += QUERY_COST;
    const players = byDimension.get(dimensionId) ?? [];
    for (const entity of entities) {
      if (work >= PER_STEP) { work = 0; yield; }
      work += 1;
      try {
        const tracked = track(records, entity, players, generation);
        if (tracked) visit(entity, tracked.rec, tracked.distance);
      } catch {
        // The entity unloaded or died during the step: the next run sees the world as it is.
      }
    }
    if (work >= PER_STEP) { work = 0; yield; }
  }
  for (const [id, rec] of records) if (rec.seen !== generation) records.delete(id);
}

function* searchJob() {
  try {
    yield* walk(searchRecords, DIMENSIONS.map((d) => [d, { excludeTypes: excluded }]), (entity, rec, distance) => {
      if (entryOf(entity.typeId)) return; // listed already
      if (observe(rec, distance, system.currentTick, { on: false }) === "lingering") found(entity.typeId, "lingering");
    });
  } finally {
    searching = false;
  }
}

function* despawnJob(types) {
  try {
    const queries = [];
    for (const d of DIMENSIONS) for (const type of types.keys()) queries.push([d, { type }]);
    yield* walk(despawnRecords, queries, (entity, rec, distance) => {
      // A type covered only by its add-on's switch must also move on its own: markers and dungeon fixtures stay.
      if (types.get(entity.typeId) && !canNavigate(entity)) return;
      if (observe(rec, distance, system.currentTick, { on: true }) === "remove") {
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
  if (!rec) { rec = { bandTicks: 0, last: undefined, seen: undefined }; records.set(entity.id, rec); }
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
