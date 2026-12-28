"use strict";
// On localhost the browser is a cache. Wait for the shared game before writing it.
let state = fresh(),
  hadSavedGame = false,
  storageOK = true;
try {
  const raw = localStorage.getItem(KEY);
  if (raw) {
    const parsed = JSON.parse(raw);
    if (!validate(parsed)) throw Error("Invalid saved progress");
    state = migrate(parsed);
    if (!validate(state)) throw Error("Invalid migrated progress");
    hadSavedGame = true;
  }
  if (!backupServer) localStorage.setItem(KEY, JSON.stringify(state));
} catch (e) {
  storageOK = false;
  $("storageWarning").hidden = false;
}
function cacheGame() {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
    storageOK = true;
  } catch (e) {
    storageOK = false;
  }
  $("storageWarning").hidden = storageOK;
}
function save({ requireBrowserSave = false } = {}) {
  cacheGame();
  // Batch edits roll back on a browser write failure. Never mirror the failed draft.
  if (storageOK || !requireBrowserSave) scheduleBackup();
}
