import { mkdir, rename, stat, writeFile, readFile } from "node:fs/promises";
import { runInNewContext } from "node:vm";
import { homedir } from "node:os";
import { join } from "node:path";
import { randomUUID } from "node:crypto";

const folder = "Life Quest Backups";
// Reuse the game's validator. Only project scripts are evaluated, never save data.
const sources = await Promise.all(
  ["helpers", "rules", "recovery", "freezes", "validation"].map((name) =>
    readFile(new URL("../public/js/" + name + ".js", import.meta.url), "utf8"),
  ),
);
const validGame = runInNewContext(sources.join("\n") + "\nvalidate");
const pointer = "current.txt";
async function current(local) {
  try {
    const name = await readFile(join(local, pointer), "utf8");
    if (!/^Life_Quest_[\dTZ.\-]+_[\d-]+_[a-f0-9]{8}\.json$/.test(name))
      throw Error("Invalid pointer");
    return name;
  } catch (error) {
    if (error.code === "ENOENT") return "empty";
    throw error;
  }
}

// Two tabs may submit the same revision simultaneously. Serialize the check
// and publication on the local server, keeping slow Drive writes outside it.
let queue = Promise.resolve();
function publish(local, expected, name, data) {
  const result = queue.then(async () => {
    const previous = await current(local);
    if (previous !== expected) {
      const dir = join(local, "Conflicts");
      await mkdir(dir, { recursive: true, mode: 0o700 });
      await writeSnapshot(dir, name, data);
      return false;
    }
    await writeSnapshot(local, name, data);
    await writeSnapshot(local, pointer, name);
    return true;
  });
  queue = result.catch(() => {});
  return result;
}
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
  const action = req.headers["x-life-quest"];
  if (
    req.method !== "POST" ||
    !["localhost:" + port, "127.0.0.1:" + port].includes(host) ||
    req.headers.origin !== "http://" + host ||
    req.headers["content-type"] !== "application/json" ||
    !["backup", "read", "save"].includes(action)
  )
    return reply(403);
  if (action === "read") {
    try {
      const revision = await current(local);
      if (revision === "empty" || revision === req.headers["x-revision"])
        return reply(200, { revision });
      const game = JSON.parse(await readFile(join(local, revision), "utf8"));
      if (!validGame(game)) throw Error("Invalid save");
      return reply(200, { revision, game });
    } catch {
      return reply(503);
    }
  }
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
  if (action === "save") {
    try {
      if (!req.headers["x-revision"] || !validGame(game)) return reply(400);
    } catch {
      return reply(400);
    }
  }
  try {
    await mkdir(local, { recursive: true, mode: 0o700 });
    if (action === "save") {
      if (!(await publish(local, req.headers["x-revision"], name, data)))
        return reply(409, { name });
      result.revision = name;
    } else await writeSnapshot(local, name, data);
    result.local = true;
  } catch {
    if (action === "save") return reply(503);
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
