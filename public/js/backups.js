"use strict";

const backupServer =
  typeof location !== "undefined" &&
  location.protocol === "http:" &&
  ["127.0.0.1", "localhost"].includes(location.hostname);
const pendingKey = KEY + ".pending";
let sharedRevision,
  saving = false,
  dirty = false,
  conflict = false;
let checking = false,
  waitingForDrive = false,
  backupTimer;

function backupStatus(title, detail) {
  $("backupStatus").textContent = title;
  $("backupDetail").textContent = detail;
}

async function gameRequest(action, revision, body) {
  const response = await fetch("/api/backup", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Life-Quest": action,
      ...(revision ? { "X-Revision": revision } : {}),
    },
    body,
    keepalive: !!body && new Blob([body]).size < 60000,
    signal: AbortSignal.timeout(20000),
  });
  if (response.status === 409) return { conflict: (await response.json()).name };
  if (!response.ok) throw Error("Shared game unavailable");
  const result = await response.json();
  if (!result.revision) throw Error("Missing revision");
  return result;
}

function syncNotice(title, message, label, action, allowExport = false) {
  $("syncTitle").textContent = title;
  $("syncMessage").textContent = message;
  $("retrySync").textContent = label;
  $("retrySync").onclick = action;
  $("retrySync").hidden = false;
  $("exportDraft").hidden = !allowExport;
  $("exportDraft").onclick = () => $("export").click();
  if (!$("syncDialog").open) $("syncDialog").showModal();
}

function scheduleBackup() {
  if (!backupServer || !sharedRevision || conflict) return;
  dirty = true;
  try {
    localStorage.setItem(pendingKey, JSON.stringify({ revision: sharedRevision, game: state }));
  } catch {
    /* The server can still save without a browser cache. */
  }
  backupStatus("Saving shared game…", "Wait for confirmation before switching browsers.");
  clearTimeout(backupTimer);
  backupTimer = setTimeout(writeBackup, 250);
}

async function writeBackup() {
  if (saving || conflict || !sharedRevision || !dirty) return;
  clearTimeout(backupTimer);
  saving = true;
  dirty = false;
  const revision = sharedRevision;
  const body = JSON.stringify(state);
  try {
    if (!validate(state)) throw Error("Invalid save");
    const result = await gameRequest("save", revision, body);
    if (result.conflict) {
      conflict = true;
      dirty = false;
      clearDraft(revision, body);
      syncNotice(
        "Another browser saved first",
        "Your edits were kept separately in Life Quest Backups / Conflicts / " +
          result.conflict +
          ". Load the shared game and re-enter any missing changes.",
        "Load shared game",
        () => location.reload(),
        true,
      );
      return;
    }
    sharedRevision = result.revision;
    waitingForDrive = !result.drive;
    clearDraft(revision, body);
    if (dirty) scheduleBackup();
    else
      backupStatus(
        "Shared game saved · " +
          new Date().toLocaleTimeString() +
          (result.drive ? " · Drive folder saved" : " · Local only"),
        (result.drive
          ? "Confirm upload in Google Drive. "
          : "Drive unavailable. Retrying automatically. ") + result.name,
      );
  } catch {
    dirty = true;
    backupStatus(
      "Unsaved changes · Retry in Settings",
      "Restart the server and choose Back up now. Export JSON before closing.",
    );
  } finally {
    saving = false;
  }
}

function clearDraft(revision, body) {
  try {
    const pending = JSON.parse(localStorage.getItem(pendingKey));
    if (pending?.revision === revision && JSON.stringify(pending.game) === body)
      localStorage.removeItem(pendingKey);
  } catch {
    /* Cache unavailable. */
  }
}

function acceptSharedGame(game) {
  if (!validate(game)) throw Error("Invalid shared game");
  const updated = migrate(game);
  if (!validate(updated)) throw Error("Invalid migrated game");
  // Keep the original pre-upgrade browser copy, even if it differs from the shared one.
  try {
    const old = localStorage.getItem(KEY);
    if (old && old !== JSON.stringify(updated) && !localStorage.getItem(KEY + ".original"))
      localStorage.setItem(KEY + ".original", old);
  } catch {
    /* Cache unavailable. */
  }
  state = updated;
  hadSavedGame = true;
  cacheGame();
}

async function loadSharedGame() {
  try {
    const { game, revision } = await gameRequest("read");
    if (!game && revision !== "empty") throw Error("Missing game");
    let pending;
    try {
      pending = JSON.parse(localStorage.getItem(pendingKey));
    } catch {
      /* Optional cache. */
    }
    if (game) acceptSharedGame(game);
    else if (!storageOK) throw Error("No usable copy");
    else cacheGame();
    // A tab may have closed after a failed write. Keep its draft on disk
    // before allowing a new edit to replace the browser's pending record.
    let archived;
    if (pending?.revision && pending.revision !== revision && validate(pending.game)) {
      const body = JSON.stringify(pending.game);
      if (body !== JSON.stringify(game)) {
        const result = await gameRequest("save", pending.revision, body);
        if (!result.conflict) throw Error("Unexpected revision");
        archived = result.conflict;
      }
      clearDraft(pending.revision, body);
    }
    sharedRevision = revision;
    const resume = pending?.revision === revision && validate(pending.game);
    if (resume) acceptSharedGame(pending.game);
    $("syncDialog").close();
    backupStatus(
      game ? "Shared game loaded" : "No shared game yet",
      game
        ? "All browsers on this computer share this save. " + revision
        : "Import a backup or save an entry to start sharing this game.",
    );
    showGame();
    if (resume) scheduleBackup();
    else if (archived) {
      backupStatus(
        "Shared game loaded · Check previous edits",
        "An earlier draft was preserved in Life Quest Backups / Conflicts / " + archived,
      );
    }
  } catch {
    sharedRevision = undefined;
    syncNotice(
      "Shared game unavailable",
      "Restart the Life Quest server and retry. Your game has not been reset.",
      "Retry",
      loadSharedGame,
      hadSavedGame,
    );
  }
}

async function checkSharedGame() {
  if (!sharedRevision || checking || saving || dirty || conflict || document.hidden) return;
  checking = true;
  const previous = sharedRevision;
  try {
    const { revision, game } = await gameRequest("read", previous);
    if (previous !== sharedRevision || dirty || saving || conflict) return;
    if (revision === previous) return;
    if (!game) throw Error("Shared game missing");
    if (
      $("dialog").open ||
      $("celebration").open ||
      document.activeElement?.matches("input,textarea,select")
    ) {
      backupStatus("Shared game changed", "Finish editing or close this form to refresh.");
      return;
    }
    acceptSharedGame(game);
    sharedRevision = revision;
    selectedDate = null;
    showGame();
    backupStatus("Updated from another browser", revision);
  } catch {
    backupStatus("Shared game offline", "Check the local server before editing.");
  } finally {
    checking = false;
  }
}

function startBackups() {
  $("backupNow").hidden = !backupServer;
  if (!backupServer) {
    backupStatus(
      "Browser only · Export backup",
      "Use the Life Quest server to share progress across browsers.",
    );
    showGame();
    return;
  }
  $("syncDialog").oncancel = (e) => e.preventDefault();
  $("syncDialog").showModal();
  $("backupNow").onclick = () => {
    scheduleBackup();
    writeBackup();
  };
  window.addEventListener("focus", checkSharedGame);
  document.addEventListener("visibilitychange", () =>
    document.hidden ? writeBackup() : checkSharedGame(),
  );
  window.addEventListener("beforeunload", (e) => {
    if (dirty || saving) {
      writeBackup();
      e.preventDefault();
      e.returnValue = "";
    }
  });
  setInterval(checkSharedGame, 5000);
  setInterval(async () => {
    if (dirty) return writeBackup();
    if (!waitingForDrive || saving || conflict) return;
    try {
      const response = await fetch("/api/backup", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Life-Quest": "backup",
          "X-Drive-Check": "1",
        },
      });
      if ((await response.json()).mounted) {
        await checkSharedGame();
        $("backupNow").click();
      }
    } catch {
      /* Retry next minute. */
    }
  }, 60000);
  return loadSharedGame();
}
