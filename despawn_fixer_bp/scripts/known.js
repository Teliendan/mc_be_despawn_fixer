// Add-ons whose mobs are known not to despawn. A flagged type of a listed namespace starts switched on;
// any other flagged type starts off. Names are brands: shown as written, never translated.
export const KNOWN_ADDONS = {
  tcs_tad: { name: "Towers & Dungeons", startsOn: true },
};

export function namespaceOf(typeId) {
  const i = typeId.indexOf(":");
  return i < 0 ? typeId : typeId.slice(0, i);
}

export function addonName(typeId) {
  const ns = namespaceOf(typeId);
  return KNOWN_ADDONS[ns]?.name ?? ns;
}

export function startsOn(typeId) {
  return KNOWN_ADDONS[namespaceOf(typeId)]?.startsOn === true;
}
