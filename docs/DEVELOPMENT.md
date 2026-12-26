# Despawn Fixer: design and development

Namespace `tel_despawn_fixer`. Packs `despawn_fixer_bp/` + `despawn_fixer_rp/`. Tests: `tests/` (suite `despawn`).

## Why
Some Marketplace add-on mobs never despawn: no `minecraft:despawn`, or a `despawn` with `filters` (`bedrock-mobs`
`spawning.md`). They stay in unloaded chunks and fill the shared `monster` or `animal` cap whenever loaded. The packs are
encrypted, so they cannot be read or overridden; this pack works only from what scripts see.

## Detection (`scripts/scanner.js`, `scripts/rules.js`)
- Only during a search: the menu's switch starts it for 12000 ticks (10 minutes; owner: a one-time setup, nothing runs
  all game); switching it off or leaving the world ends it. Not a one-shot scan on use: a snapshot only sees mobs past
  128 blocks and misses the ones lingering at 32-128.
- While searching, every 20 ticks one `system.runJob` walks the loaded entities of each dimension: one `getEntities` per
  step, 24 entities per step. Every `minecraft:` type and our own are excluded in the query (`EntityTypes.getAll()` at
  world load); listed types are skipped.
- A candidate has `minecraft:movement` and `minecraft:health` and no `minecraft:projectile` (cached per type): furniture,
  effects and projectiles of other add-ons drop out.
- Kept like vanilla, never counted or removed: name tag, tamed (`tameable`, `tamemount`, `is_tamed`), leashed or once seen
  leashed (entity property `tel_despawn_fixer:leashed`), riding or ridden. Checked only beyond 32 blocks.
- Evidence for a type: one mob past 128 blocks from every player in its dimension in 5 scans in a row, or 6000 ticks in a row
  at 32-128 blocks (a vanilla mob survives that with ~0.1 %). No player in the dimension counts as past 128.
- Flagged types live in the world property `tel_despawn_fixer:types` as `{ typeId: { on, why } }`. Known add-ons
  (`scripts/known.js`) start on; others off. Operators get one chat line per newly flagged type.

## Despawn rules for switched-on types
Only while a type is on: every 100 ticks a job queries each switched-on type per dimension (`getEntities({ type })`).
Vanilla `despawn_from_distance`: past 128 removed at once; 32-128 after 600 ticks a 1/800 roll per tick (per scan
`1 - (1 - 1/800)^ticks`); within 32 never, timer reset. `entity.remove()`: no drops, no death.
Not copied: vanilla's removal at the simulation edge (the script sees loaded mobs only). Unloaded mobs wait until loaded.

## Menu (`scripts/menu.js`)
Despawn Tool `onUse` -> page-turn sound -> operators get a `ModalFormData`: the search toggle, then one toggle per flagged type
(`entity.<id>.name` from the other add-on's own lang, add-on name or namespace, tooltip = evidence). No icons: modal forms
cannot show them (owner chose toggles over an icon list, 2026-12-26). Toggles are read by type from `formValues`.

## Open checks in game
- `getEntities` and entities in loaded chunks beyond simulation distance: if the engine returns them, they count as evidence
  only when vanilla mobs there are gone too (the rule assumes they are).
- `formValues` slots for labels (read by type, so either way works).
- Cost with many loaded add-on entities on the tablet (`.\mods diag`).
