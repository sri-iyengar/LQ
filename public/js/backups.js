"use strict";

const backupServer =
  typeof location !== "undefined" &&
  location.protocol === "http:" &&
  ["127.0.0.1", "localhost"].includes(location.hostname);
let backupTimer,
  backupRevision = 0,
  retryBackup = false,
  waitingForDrive = false;
function backupStatus(title, detail) {
  $("backupStatus").textContent = title;
  $("backupDetail").textContent = detail;
}
function scheduleBackup() {
  if (!backupServer) return;
  const revision = ++backupRevision;
  clearTimeout(backupTimer);
  backupStatus("Backing up…", "Saving a recovery copy outside the browser.");
  backupTimer = setTimeout(() => writeBackup(revision), 900);
}
async function writeBackup(revision = ++backupRevision) {
  if (!backupServer || revision !== backupRevision) return;
  clearTimeout(backupTimer);
  backupTimer = null;
  retryBackup = true;
  try {
    if (!validate(state)) throw Error("Invalid state");
    const body = JSON.stringify(state);
    const response = await fetch("/api/backup", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Life-Quest": "backup" },
      body,
      keepalive: new Blob([body]).size < 60000,
      signal: AbortSignal.timeout(20000),
    });
    if (!response.ok) throw Error("Backup unavailable");
    const result = await response.json();
    if (revision !== backupRevision) return;
    if (!result.local && !result.drive) throw Error("Write failed");
    retryBackup = false;
    waitingForDrive = !result.drive;
    const time = new Date().toLocaleTimeString();
    backupStatus(
      result.drive ? "Drive folder saved · " + time : "Local backup only · " + time,
      (result.local ? "Computer copy saved. " : "Computer copy failed. ") +
        (result.drive
          ? "Google Drive folder written. Confirm upload in Drive."
          : "Google Drive unavailable. Sign in to Drive for desktop, then choose Back up now.") +
        " File: " +
        result.name,
    );
  } catch {
    if (revision === backupRevision)
      backupStatus(
        "Backup failed · Export JSON",
        "Start the Life Quest server and retry. Export a JSON backup before closing.",
      );
  }
}
function startBackups() {
  $("backupNow").hidden = !backupServer;
  if (!backupServer) {
    backupStatus(
      "Browser only · Export backup",
      "Open Life Quest through its local server for automatic file backups.",
    );
    return;
  }
  $("backupNow").onclick = () => writeBackup();
  document.addEventListener("visibilitychange", () => {
    if (document.hidden && backupTimer) writeBackup();
  });
  if (!storageOK)
    backupStatus("Check browser storage", "Restore a valid save or export the current session.");
  else if (hadSavedGame) scheduleBackup();
  else
    backupStatus(
      "New game · Restore backup",
      "Import an existing JSON backup or log an entry to start automatic backups.",
    );
  setInterval(async () => {
    if (retryBackup) return writeBackup();
    if (!waitingForDrive) return;
    try {
      const response = await fetch("/api/backup", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Life-Quest": "backup",
          "X-Drive-Check": "1",
        },
      });
      if ((await response.json()).mounted) writeBackup();
    } catch {
      /* The next save will also retry. */
    }
  }, 60000);
}
