import { ItemStack, PlayerPermissionLevel, system, world } from "@minecraft/server";
import { openMenu } from "./menu.js";
import { startScanner } from "./scanner.js";
import { loadStore } from "./store.js";

const TOOL_ID = "tel_despawn_fixer:despawn_tool";
const TOOL_GIVEN = "tel_despawn_fixer:tool_given";

// Scripting V2 runs before the world exists: touch `world` only from events.
system.beforeEvents.startup.subscribe(({ itemComponentRegistry }) => {
  itemComponentRegistry.registerCustomComponent(TOOL_ID, {
    onUse({ source }) {
      openMenu(source).catch(() => {});
    },
  });
});

world.afterEvents.worldLoad.subscribe(() => {
  loadStore();
  startScanner();
});

// First spawn: every operator gets one Despawn Tool, once (only operators can use it; others craft one if they
// become operators later).
world.afterEvents.playerSpawn.subscribe(({ player, initialSpawn }) => {
  if (!initialSpawn || player.playerPermissionLevel !== PlayerPermissionLevel.Operator) return;
  if (player.getDynamicProperty(TOOL_GIVEN) === true) return;
  const left = player.getComponent("minecraft:inventory").container.addItem(new ItemStack(TOOL_ID, 1));
  if (left) player.dimension.spawnItem(left, player.location); // inventory full: at their feet
  player.setDynamicProperty(TOOL_GIVEN, true);
});
