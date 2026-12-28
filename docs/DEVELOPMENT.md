# Despawn Fixer: design and development

Namespace `tel_despawn_fixer`. Packs `despawn_fixer_bp/` + `despawn_fixer_rp/`. Tests: `tests/` (suite `despawn`).

## Why
Some Marketplace add-on mobs never despawn: no `minecraft:despawn`, or a `despawn` with `filters` (`bedrock-mobs`
`spawning.md`). They stay in unloaded chunks and fill the shared `monster` or `animal` cap whenever loaded. The packs are
encrypted, so they cannot be read or overridden; this pack works only from what scripts see.

## Detection (`scripts/scanner.js`, `scripts/rules.js`)
- Only during a search: the menu's button starts it for 12000 ticks (10 minutes; owner: a one-time setup, nothing runs
  all game); the button again or leaving the world ends it.
- Evidence "saved": `world.afterEvents.entitySpawn` with cause `Loaded`, subscribed only while searching. Vanilla removes a
  despawnable mob at the simulation edge, so it never comes back from the save; 2 different mobs of a type that do list it.
  Mobs the game marks persistent (bred, fed; hidden from scripts) also come back: they may be listed, the owner decides.
  Loads at world start are not seen (a search never survives a reload); a vanilla-rule mob saved at quit in a chunk that
  never ticked afterwards can come back once, hence 2.
- Evidence "lingering": every 20 ticks one `system.runJob` walks the loaded add-on entities (one `getEntities` per
  dimension with every `minecraft:` and own type in `excludeTypes`); 6000 ticks in a row at 32-48 blocks from every player
  lists a type (a vanilla mob survives that with ~0.1 %). Only up to 48: with simulation distance 4 a mob farther out can
  sit in a loaded chunk that does not tick, where vanilla mobs do not despawn either.
- "Seen past 128 blocks" is no evidence: `getEntities` returns mobs in loaded chunks past simulation distance [in game:
  Naturalist (`sf_nba`) animals were seen there and never saved]. `loadStore` drops such 0.1.0-test entries unless on.
- A candidate has `minecraft:movement` and `minecraft:health` and no `minecraft:projectile` (cached per type).
- Kept like vanilla, never counted or removed: name tag, tamed (`tameable`, `tamemount`, `is_tamed`), leashed or once seen
  leashed (entity property `tel_despawn_fixer:leashed`), riding or ridden. Checked beyond 32 blocks and on load.
- World properties: `tel_despawn_fixer:types` `{ typeId: { on, why: "saved" | "lingering" } }`, `tel_despawn_fixer:addons`
  `{ namespace: true }` for add-ons switched on whole. Known add-ons (`scripts/known.js`) start on; others off. Operators
  get one chat line per newly flagged type.

## Despawn rules for switched-on types
Only while a type is on: every 100 ticks a job queries each switched-on type per dimension (`getEntities({ type })`; a
query weighs 4 entities in the 24-per-step budget). An add-on switched on whole adds every type of its namespace from
`EntityTypes.getAll()`; those unlisted types must also have a `minecraft:navigation.*` component, so markers, spawners
and chests of the add-on stay (its bosses do not).
Vanilla `despawn_from_distance`: past 128 removed at once; 32-128 after 600 ticks a 1/800 roll per tick (per scan
`1 - (1 - 1/800)^ticks`); within 32 never, timer reset. `entity.remove()`: no drops, no death.
Not copied: vanilla's removal at the simulation edge (the script sees loaded mobs only). Unloaded mobs wait until loaded.

## Menu (`scripts/menu.js`)
Despawn Tool `onUse` -> page-turn sound -> operators get an `ActionFormData` main page: the search button (start/stop),
then one button per add-on with a listed type, second line its state (all / n of m / none). An add-on opens a
`ModalFormData`: "Every mob of <add-on>" (tooltip warns about bosses), the rules label, one toggle per listed type
(`entity.<id>.name` from the other add-on's own lang, tooltip = evidence). The add-on switch on turns every listed type on;
Save returns to the main page. Forms cannot mix buttons and toggles, hence two pages; no icons (owner chose toggles,
2026-12-26; add-on grouping 2026-12-28). Toggles are read by type from `formValues`.

## Open checks in game
- `entitySpawn` cause `Loaded` fires for mobs of chunks loaded by walking back (assumed; documented for loads).
- `formValues` slots for labels (read by type, so either way works).
- Cost with many loaded add-on entities on the tablet (`.\mods diag`).
