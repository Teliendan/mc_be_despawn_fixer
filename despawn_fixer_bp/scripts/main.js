import { system, world } from "@minecraft/server";
import { openMenu } from "./menu.js";
import { startScanner } from "./scanner.js";
import { loadStore } from "./store.js";

// Scripting V2 runs before the world exists: touch `world` only from events.
system.beforeEvents.startup.subscribe(({ itemComponentRegistry }) => {
  itemComponentRegistry.registerCustomComponent("tel_despawn_fixer:despawn_tool", {
    onUse({ source }) {
      openMenu(source).catch(() => {});
    },
  });
});

world.afterEvents.worldLoad.subscribe(() => {
  loadStore();
  startScanner();
});
