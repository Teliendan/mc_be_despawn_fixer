import { PlayerPermissionLevel } from "@minecraft/server";
import { ActionFormData, ModalFormData } from "@minecraft/server-ui";
import { addonName } from "./known.js";
import { message } from "./messages.js";
import { listTypes, setOn } from "./store.js";

// The Despawn Tool's menu: one switch per flagged add-on mob type. Operators only.
export async function openMenu(player) {
  player.playSound("item.book.page_turn");
  if (player.playerPermissionLevel !== PlayerPermissionLevel.Operator) {
    player.sendMessage(message("chat.operators_only"));
    return;
  }
  const types = listTypes();
  if (types.length === 0) {
    await new ActionFormData()
      .title(message("menu.title"))
      .body(message("menu.empty"))
      .button(message("menu.close"))
      .show(player);
    return;
  }
  const form = new ModalFormData().title(message("menu.title")).label(message("menu.intro"));
  for (const t of types) {
    form.toggle(message("menu.mob", { translate: `entity.${t.typeId}.name` }, addonName(t.typeId)), {
      defaultValue: t.on,
      tooltip: message(t.why === "far" ? "menu.why_far" : "menu.why_lingering"),
    });
  }
  form.submitButton(message("menu.save"));
  const response = await form.show(player);
  if (response.canceled || !response.formValues) return;
  const values = response.formValues.filter((v) => typeof v === "boolean");
  setOn(types.map((t, i) => [t.typeId, values[i] === true]));
}
