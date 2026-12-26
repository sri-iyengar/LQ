import { mkdir, rename, stat, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import { randomUUID } from "node:crypto";

const folder = "Life Quest Backups";
// Only write to a pre-existing backup folder. Never create a fake mount.
async function driveFolder() {
  const roots = process.env.LIFE_QUEST_DRIVE
    ? [process.env.LIFE_QUEST_DRIVE]
    : process.platform === "win32"
      ? [..."DEFGHIJKLMNOPQRSTUVWXYZ"].map((letter) => letter + ":\\My Drive")
      : [];
  const matches = await Promise.all(
    roots.map(async (root) => {
      const dir = join(root, folder);
      try {
        if ((await stat(dir)).isDirectory()) return dir;
      } catch {
        /* offline */
      }
    }),
  );
  const mounted = matches.filter(Boolean);
  return mounted.length === 1 ? mounted[0] : null;
}

async function writeSnapshot(dir, name, data) {
  const temp = join(dir, "." + randomUUID() + ".tmp");
  await writeFile(temp, data, { flag: "wx", mode: 0o600 });
  await rename(temp, join(dir, name));
}

export async function backupRequest(req, res, port, local = join(homedir(), folder)) {
  function reply(status, data = {}) {
    res.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store" });
    res.end(JSON.stringify(data));
  }
  const host = req.headers.host;
  if (
    req.method !== "POST" ||
    !["localhost:" + port, "127.0.0.1:" + port].includes(host) ||
    req.headers.origin !== "http://" + host ||
    req.headers["content-type"] !== "application/json" ||
    req.headers["x-life-quest"] !== "backup"
  )
    return reply(403);
  if (req.headers["x-drive-check"] === "1") return reply(200, { mounted: !!(await driveFolder()) });
  const parts = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 10000000) return reply(413);
    parts.push(chunk);
  }
  const data = Buffer.concat(parts);
  let game;
  try {
    game = JSON.parse(data);
  } catch {
    return reply(400);
  }
  if (
    game?.version !== 3 ||
    !Array.isArray(game.logs) ||
    !Array.isArray(game.activities) ||
    typeof game.gameDay !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(game.gameDay)
  )
    return reply(400);
  // Immutable versions protect old progress from a reset or empty browser.
  const name =
    "Life_Quest_" +
    new Date().toISOString().replaceAll(":", "-") +
    "_" +
    game.gameDay +
    "_" +
    randomUUID().slice(0, 8) +
    ".json";
  const result = { local: false, drive: false, name };
  try {
    await mkdir(local, { recursive: true, mode: 0o700 });
    await writeSnapshot(local, name, data);
    result.local = true;
  } catch {
    /* Still try the independent Drive copy. */
  }
  try {
    const drive = await driveFolder();
    if (drive) {
      await writeSnapshot(drive, name, data);
      result.drive = true;
    }
  } catch {
    /* Report partial success to the browser. */
  }
  reply(200, result);
}
