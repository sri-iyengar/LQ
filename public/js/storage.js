"use strict";
// Load and persist the shared game state in this browser.
let state = fresh(),
  storageOK = true;
try {
  const raw = localStorage.getItem(KEY);
  if (raw) {
    const parsed = JSON.parse(raw);
    if (!validate(parsed)) throw Error("Invalid saved progress");
    state = migrate(parsed);
    if (!validate(state)) throw Error("Invalid migrated progress");
  }
  localStorage.setItem(KEY, JSON.stringify(state));
} catch (e) {
  storageOK = false;
  $("storageWarning").hidden = false;
}
function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
    storageOK = true;
  } catch (e) {
    storageOK = false;
  }
  $("storageWarning").hidden = storageOK;
}
