# Despawn Fixer for Minecraft Bedrock

Some add-on mobs never despawn: they pile up in caves around your base and take the slots vanilla monsters need, so caves go quiet and mob farms stop. Despawn Fixer finds those mobs and, when you switch them on, makes them despawn like vanilla mobs.

> **Status: In development.** Not released yet. Download: [Releases page](https://github.com/Teliendan/mc_be_despawn_fixer/releases).

## Features

- **Finds the mobs that stay:** start the search in the Despawn Tool and walk back to places you have been before. For 10 minutes the add-on watches mobs from other add-ons. A kind of mob is listed when its mobs come back from the save after their area was unloaded, or when one stays close by for 5 minutes. Vanilla mobs would have despawned in both cases. Operators get a chat message for each kind it lists.
- **Despawn Tool:** use it to start the search and to open the list, sorted by add-on. Pick an add-on, then switch on every mob of it at once, or switch its kinds one by one, and press Save. Usually a one-time setup per world. Only operators can use it. Every operator gets one the first time they join; if you lose it, craft a new one from a bone above any planks.
- **Vanilla despawn rules:** mobs of a switched-on kind despawn at once more than 128 blocks from every player, and now and then once they have been more than 32 blocks away for 30 seconds. They drop nothing when they despawn.
- **Your mobs are safe:** named, tamed and leashed mobs, and mobs riding or being ridden, always stay. A name tag keeps any single mob.
- **Known add-ons:** listed mobs from Towers & Dungeons start switched on; mobs from other add-ons start off until you switch them on.
- **Whole add-ons:** one switch makes every mob of an add-on despawn, including kinds you have not met yet. The add-on's parts that cannot move on their own, such as markers, spawners and treasure chests, are left out.
- **Light on your device:** the search runs only for its 10 minutes; afterwards only the switched-on kinds are looked up, every 5 seconds.
- **Leaves vanilla alone:** Minecraft's own mobs and the other add-ons' files are never touched.
- **Vibrant Visuals:** the Despawn Tool in your hand shows the grain of oak planks, a bone-like planchette and a glassy lens.
- **Languages:** English, Czech, German, French, Polish, Spanish (Spain and Mexico) and Portuguese (Portugal and Brazil). It follows your game's language.

## Install

1. Download the `.mcaddon` from the [Releases page](https://github.com/Teliendan/mc_be_despawn_fixer/releases).
2. Open the file with Minecraft; it imports the packs.
3. Open your world's settings and turn on the Despawn Fixer **behavior pack** next to the add-ons whose mobs pile up.

Requirements: needs Minecraft Bedrock 1.26.70 or newer (tested on 1.26.70). No experimental toggles are needed.

## Known issues

- Mobs in areas no player is near are not checked: they stay until someone comes close enough to load the area again.
- An add-on's boss, guard or quest mob can be listed too, and the switch for a whole add-on includes them. Leave such kinds switched off, or give the mob a name with a name tag.

## Feedback

Found a bug or have an idea? Tell me through the [report form](https://teliendan.com/contact/?utm_source=github&utm_medium=referral&utm_campaign=despawn-fixer&utm_content=readme#report). GitHub issues work too.

## Credits

Made by [Teliendan](https://teliendan.com/?utm_source=github&utm_medium=referral&utm_campaign=despawn-fixer&utm_content=readme).

- Code and the item texture made with AI coding agents, directed and tested by Teliendan.
- **Translations** into Czech, German, French, Polish, Spanish and Portuguese are made with AI and are not word for word. Anything Minecraft already names keeps the game's own word in your language: mobs are *stvoření* in Czech, as in the game's *Rození stvoření* setting. The rest is written to read naturally.

## Disclaimer

Unofficial add-on for Minecraft. Not affiliated with or endorsed by Mojang Studios or Microsoft. "Minecraft" is a trademark of Mojang Studios / Microsoft. Towers & Dungeons belongs to its makers; this add-on only lists its mobs by name.

## Licence

See [LICENSE.md](LICENSE.md).

## For developers

How detection and despawning work, tests and design notes: [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md).

## What's new

See [CHANGELOG.md](CHANGELOG.md) and the [Releases page](https://github.com/Teliendan/mc_be_despawn_fixer/releases).
