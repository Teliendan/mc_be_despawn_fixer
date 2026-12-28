import { PlayerPermissionLevel } from "@minecraft/server";
import { ActionFormData, ModalFormData } from "@minecraft/server-ui";
import { addonName } from "./known.js";
import { message } from "./messages.js";
import { isSearching, setSearching } from "./scanner.js";
import { isWhole, listAddons, listTypes, setAddon } from "./store.js";

// The Despawn Tool's menu, operators only. Main page: the search button, then one button per add-on with a listed
// mob type, showing how much of it despawns. An add-on page: a switch for every mob of the add-on, then one switch
// per listed type. Saving returns to the main page.
export async function openMenu(player) {
  player.playSound("item.book.page_turn");
  if (player.playerPermissionLevel !== PlayerPermissionLevel.Operator) {
    player.sendMessage(message("chat.operators_only"));
    return;
  }
  await mainPage(player);
}

const addonLabel = (namespace) => ({ text: addonName(namespace) });
const ofAddon = (namespace) => listTypes().filter((t) => t.typeId.startsWith(`${namespace}:`));

function state(namespace) {
  if (isWhole(namespace)) return message("menu.state_all");
  const types = ofAddon(namespace);
  const on = types.filter((t) => t.on).length;
  return on ? message("menu.state_some", on, types.length) : message("menu.state_none");
}

async function mainPage(player) {
  const addons = listAddons();
  const form = new ActionFormData().title(message("menu.title"))
    .body(message(addons.length ? "menu.intro" : "menu.empty"))
    .button(message(isSearching() ? "menu.search_stop" : "menu.search"));
  for (const namespace of addons) form.button({ rawtext: [addonLabel(namespace), { text: "\n" }, state(namespace)] });
  const response = await form.show(player);
  if (response.canceled || response.selection === undefined) return;
  if (response.selection === 0) { setSearching(!isSearching()); return; }
  const namespace = addons[response.selection - 1];
  if (namespace !== undefined && await addonPage(player, namespace)) await mainPage(player);
}

/** True when the page was saved. */
async function addonPage(player, namespace) {
  const types = ofAddon(namespace);
  const all = isWhole(namespace);
  const form = new ModalFormData().title(addonLabel(namespace))
    .toggle(message("menu.addon_all", addonLabel(namespace)), { defaultValue: all, tooltip: message("menu.addon_all_tooltip") })
    .label(message("menu.rules"));
  for (const t of types) {
    form.toggle({ translate: `entity.${t.typeId}.name` }, {
      defaultValue: all || t.on,
      tooltip: message(t.why === "lingering" ? "menu.why_lingering" : "menu.why_saved"),
    });
  }
  form.submitButton(message("menu.save"));
  const response = await form.show(player);
  if (response.canceled || !response.formValues) return false;
  const [whole, ...values] = response.formValues.filter((v) => typeof v === "boolean");
  setAddon(namespace, whole === true, types.map((t, i) => [t.typeId, values[i] === true]));
  return true;
}
