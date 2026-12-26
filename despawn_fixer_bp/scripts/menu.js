import { PlayerPermissionLevel } from "@minecraft/server";
import { ModalFormData } from "@minecraft/server-ui";
import { addonName } from "./known.js";
import { message } from "./messages.js";
import { isSearching, setSearching } from "./scanner.js";
import { listTypes, setOn } from "./store.js";

// The Despawn Tool's menu: a switch for the 10-minute search, then one switch per listed add-on mob type. Operators only.
export async function openMenu(player) {
  player.playSound("item.book.page_turn");
  if (player.playerPermissionLevel !== PlayerPermissionLevel.Operator) {
    player.sendMessage(message("chat.operators_only"));
    return;
  }
  const types = listTypes();
  const form = new ModalFormData().title(message("menu.title"))
    .toggle(message("menu.search"), { defaultValue: isSearching(), tooltip: message("menu.search_tooltip") })
    .label(message(types.length ? "menu.intro" : "menu.empty"));
  for (const t of types) {
    form.toggle(message("menu.mob", { translate: `entity.${t.typeId}.name` }, addonName(t.typeId)), {
      defaultValue: t.on,
      tooltip: message(t.why === "far" ? "menu.why_far" : "menu.why_lingering"),
    });
  }
  form.submitButton(message("menu.save"));
  const response = await form.show(player);
  if (response.canceled || !response.formValues) return;
  const [search, ...values] = response.formValues.filter((v) => typeof v === "boolean");
  setOn(types.map((t, i) => [t.typeId, values[i] === true]));
  setSearching(search === true);
}
