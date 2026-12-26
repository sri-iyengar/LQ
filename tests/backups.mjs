import assert from "node:assert/strict";
import { mkdtemp, mkdir, readFile, rm, readdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createServer } from "node:http";
import { backupRequest } from "../scripts/backups.mjs";

// Use temporary roots, never the player's real home or cloud folders.
const root = await mkdtemp(join(tmpdir(), "life-quest-test-"));
const local = join(root, "local");
process.env.LIFE_QUEST_DRIVE = join(root, "drive");
const cloud = join(process.env.LIFE_QUEST_DRIVE, "Life Quest Backups");
const server = createServer((req, res) => backupRequest(req, res, server.address().port, local));
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
try {
  const origin = "http://127.0.0.1:" + server.address().port;
  const body = JSON.stringify({ gameDay: "2026-12-26", version: 3, logs: [], activities: [] });
  const post = (data = body, source = origin) =>
    fetch(origin + "/api/backup", {
      method: "POST",
      body: data,
      headers: { Origin: source, "Content-Type": "application/json", "X-Life-Quest": "backup" },
    });
  assert.equal((await post(body, "https://example.org")).status, 403);
  assert.equal((await post("invalid")).status, 400);
  const offline = await (await post()).json();
  assert(offline.local && !offline.drive);
  await mkdir(cloud, { recursive: true });
  const online = await (await post()).json();
  assert(online.local && online.drive);
  assert.equal((await readdir(local)).length, 2);
  assert.equal(await readFile(join(cloud, online.name), "utf8"), body);
  assert.equal(await readFile(join(local, offline.name), "utf8"), body);
  console.log("PASS: local history, Drive mirror, offline fallback and request validation.");
} finally {
  server.close();
  await rm(root, { recursive: true, force: true });
}
