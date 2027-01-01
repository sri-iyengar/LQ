import assert from "node:assert/strict";
import { mkdtemp, mkdir, readFile, rm, readdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createServer } from "node:http";
import vm from "node:vm";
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
  const sources = await Promise.all(
    ["helpers", "rules", "recovery", "state", "freezes", "validation", "backups", "storage"].map((name) =>
      readFile(new URL("../public/js/" + name + ".js", import.meta.url), "utf8"),
    ),
  );
  // Each simulated browser has an isolated cache and talks to the real HTTP handler.
  async function browser(cache = new Map()) {
    const elements = new Map();
    const context = vm.createContext({
      localStorage: {
        getItem: (key) => cache.get(key) ?? null,
        setItem: (key, value) => cache.set(key, value),
        removeItem: (key) => cache.delete(key),
      },
      location: new URL(origin),
      AbortSignal,
      Blob,
      fetch: (path, options) =>
        fetch(origin + path, { ...options, headers: { ...options.headers, Origin: origin } }),
      window: { addEventListener() {} },
      setTimeout() {},
      clearTimeout() {},
      setInterval() {},
      document: {
        addEventListener() {},
        getElementById(id) {
          if (!elements.has(id))
            elements.set(id, {
              showModal() {
                this.open = true;
              },
              close() {
                this.open = false;
              },
            });
          return elements.get(id);
        },
      },
      showGame() {},
    });
    const run = (code) => vm.runInContext(code, context);
    for (const source of sources) run(source);
    await run("startBackups()");
    assert(!run('$("syncDialog").open'));
    return run;
  }
  const a = await browser();
  assert.equal(a("sharedRevision"), "empty");
  await a('state=fresh("2026-12-28");state.extraXP=4;save();writeBackup()');
  const version = a("sharedRevision");
  assert.notEqual(version, "empty");
  const cache = new Map([["lifeQuest.v1", a('JSON.stringify(fresh("2026-12-26"))')]]);
  const b = await browser(cache);
  assert.equal(b("state.extraXP"), 4);
  assert.equal(JSON.parse(cache.get("lifeQuest.v1.original")).gameDay, "2026-12-26");
  await post(); // old browser backup cannot change the shared revision
  assert.equal((await browser())("sharedRevision"), version);
  await a("state.extraXP=5;save();writeBackup()");
  await b("checkSharedGame()");
  assert.equal(b("state.extraXP"), 5);
  await Promise.all([
    a("state.extraXP=6;save();writeBackup()"),
    b("state.extraXP=7;save();writeBackup()"),
  ]);
  assert.notEqual(a("conflict"), b("conflict"));
  const winner = a("conflict") ? 7 : 6;
  const c = await browser();
  assert.equal(c("state.extraXP"), winner);
  const conflicts = await readdir(join(local, "Conflicts"));
  assert.equal(conflicts.length, 1);
  assert.equal(
    JSON.parse(await readFile(join(local, "Conflicts", conflicts[0]), "utf8")).extraXP,
    13 - winner,
  );
  assert.equal(
    await readFile(join(local, c("sharedRevision")), "utf8"),
    await readFile(join(cloud, c("sharedRevision")), "utf8"),
  );
  const request = (action, source = origin) =>
    fetch(origin + "/api/backup", {
      method: "POST",
      body,
      headers: {
        Origin: source,
        "Content-Type": "application/json",
        "X-Life-Quest": action,
        "X-Revision": c("sharedRevision"),
      },
    });
  assert.equal((await request("read", "https://example.org")).status, 403);
  assert.equal((await request("save")).status, 400);
  assert.equal((await browser())("sharedRevision"), c("sharedRevision"));
  const pendingCache = new Map();
  const offlineTab = await browser(pendingCache);
  offlineTab("state.extraXP=8;save()");
  const resumed = await browser(pendingCache);
  assert.equal(resumed("state.extraXP"), 8);
  await resumed("writeBackup()");
  assert(!pendingCache.has("lifeQuest.v1.pending"));
  assert.equal((await browser())("state.extraXP"), 8);
  resumed("state.extraXP=9;save()");
  await (
    await browser()
  )("state.extraXP=10;save();writeBackup()");
  assert.equal((await browser(pendingCache))("state.extraXP"), 10);
  assert.equal((await readdir(join(local, "Conflicts"))).length, 2);
  assert(!pendingCache.has("lifeQuest.v1.pending"));
  console.log("PASS: shared game, stale browser, concurrent edits and empty browser recovery.");
  const cleaningTab = await browser();
  await cleaningTab(`const clean=state.activities.find(isCleaning);
    clean.xp=clean.lifetimeXp=2;
    state.logs.push(
      {id:"work",activity:clean.id,date:"2026-12-27",minutes:30,cleanBank:15,xp:1,carryDelta:0,note:""},
      {id:"use",activity:clean.id,date:"2026-12-28",minutes:0,cleanBank:-15,xp:1,carryDelta:0,note:""}
    );save();writeBackup()`);
  assert.equal((await browser())("state.logs.at(-1).cleanBank"), -15);
  const stretchTab = await browser();
  await stretchTab(`const morning=state.activities.find(a=>a.id==="stretch-morning");
    morning.activation=morning.starts=state.gameDay;
    morning.xp=morning.lifetimeXp=0.125;
    state.logs.push({id:"stretch",activity:morning.id,date:state.gameDay,minutes:5,xp:0.125,carryDelta:0,note:""});
    save();writeBackup()`);
  assert.equal((await browser())("state.logs.at(-1).xp"), 0.125);
  const perTab = await browser();
  await perTab(`state.attrScores.PER=0.11;
    state.attrChanges.push(
      {date:state.gameDay,attr:"PER",label:"Cleaning effort",perActivity:state.activities.find(isCleaning).id,points:0.01},
      {date:state.gameDay,attr:"WIL",label:"Consistency",points:1},
      {date:state.gameDay,attr:"PER",label:"Full WIL point",perSource:"WIL",points:0.1}
    );state.gameDay=dayAdd(state.gameDay,1);save();writeBackup()`);
  assert.equal((await browser())("state.attrScores.PER"), 0.11);
  const allowanceTab = await browser();
  await allowanceTab(
    "state.fatiguedDates=[state.gameDay];state.procrastinatedDates=[state.gameDay];state.entertainmentDays=[{date:state.gameDay,hours:8}];save();writeBackup()",
  );
  await allowanceTab(`state.timer={activity:state.activities.find(a=>a.schedule==="study").id,started:Date.now(),study:"career.code"};save();writeBackup()`);
  const restored = await browser();
  assert.equal(restored("state.timer.study"), "career.code");
  assert.equal(restored("state.entertainmentDays[0].hours"), 8);
  assert(restored("state.procrastinatedDates[0]===state.gameDay && state.fatiguedDates[0]===state.gameDay"));
  console.log("PASS: local history, Drive mirror, offline fallback and request validation.");
} finally {
  server.close();
  await rm(root, { recursive: true, force: true });
}
