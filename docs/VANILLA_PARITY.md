# Despawn Fixer: vanilla parity ledger

Only intentional differences and open points.

| IDs | Interaction | Outcome | Disposition | Reason | Test status |
|---|---|---|---|---|---|
| `tel_despawn_fixer:despawn_tool` | furnace fuel | not a fuel | Intentional difference | a crafted tool, not a wooden material; owner may ask | n/a |
| `tel_despawn_fixer:despawn_tool` | use: first-person feedback | menu opens with the page-turn sound; no swing | Platform limitation | `onUse` has no native swing (`bedrock-scripting` `arm-swing.md`); the opened form is the visible change | to check in game |
| switched-on add-on mobs | removal at the simulation edge | not copied | Platform limitation | scripts see loaded entities only | n/a |
