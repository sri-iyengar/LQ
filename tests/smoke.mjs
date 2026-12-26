import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = fileURLToPath(new URL("../", import.meta.url));
const publicDir = path.join(root, "public");
const index = fs.readFileSync(path.join(publicDir, "index.html"), "utf8");
const scripts = [...index.matchAll(/<script src="([^"]+)"><\/script>/g)].map((m) => m[1]);
assert.equal(new Set(scripts).size, scripts.length);
assert.equal(scripts.at(-1), "js/events.js");

function run(sources) {
  const elements = new Map();
  const create = () => ({
    hidden: false,
    value: "",
    textContent: "",
    innerHTML: "",
    style: {},
    classList: { toggle() {} },
    addEventListener() {},
    showModal() {
      this.open = true;
    },
    close() {
      this.open = false;
    },
    getContext() {
      return { fillRect() {}, fillText() {} };
    },
  });
  const storage = new Map();
  const ctx = vm.createContext({
    console,
    Date,
    Math,
    Number,
    JSON,
    Set,
    Array,
    String,
    localStorage: { getItem: (k) => storage.get(k) || null, setItem: (k, v) => storage.set(k, v) },
    document: {
      getElementById(id) {
        if (!elements.has(id)) elements.set(id, create());
        return elements.get(id);
      },
      querySelectorAll() {
        return [];
      },
      addEventListener() {},
      activeElement: null,
    },
    window: { addEventListener() {}, scrollTo() {} },
    setInterval() {},
    setTimeout() {},
    clearTimeout() {},
    confirm() {
      return true;
    },
  });
  for (const [filename, source] of sources) vm.runInContext(source, ctx, { filename });
  const t = (s) => vm.runInContext(s, ctx);
  t(
    'state=fresh("2026-12-20"); state.gameDay="2026-12-23";selectDate("2026-12-21");setTab("care")',
  );
  assert.equal(t('$("careDate").textContent'), "2026-12-21");
  t('changeBrushCount(1);changeCareCount("face_wash",1);setCare("wear",0);setTab("today")');
  assert.equal(t('brushCount("2026-12-21")'), 1);
  assert.equal(t("brushCount(gameDay())"), 0);
  assert.equal(t('careRecord("2026-12-21").wear'), 0);
  assert.equal(t('careItemCount("2026-12-21",state.careItems.find(x=>x.id==="face_wash"))'), 1);
  assert.equal(t("gameDay()"), "2026-12-23");
  t('$("backToday").onclick()');
  assert.equal(t("viewDate()"), "2026-12-23");
  t('state=fresh("2026-12-20");state.gameDay="2026-12-22";save()');
  const batchDate = "2026-12-21";
  const batchRows = t('pastDayFields("2026-12-21").rows');
  const batch = [
    { ...batchRows.find((row) => row.label === "Study"), value: 30, note: "Catch up" },
    { ...batchRows.find((row) => row.kind === "steps"), value: 4000 },
    ...["bath", "brush", "face_wash", "wear"].map((id) => ({
      ...batchRows.find((row) => row.id === id),
      value: 1,
    })),
  ];
  const submit = (entries) => t(`savePastDay("${batchDate}",${JSON.stringify(entries)})`);
  const prior = t("JSON.stringify(state)");
  assert(submit([...batch, batch.at(-1)]));
  assert.equal(t("JSON.stringify(state)"), prior);
  assert.equal(t("localStorage.getItem(KEY)"), prior);
  assert.equal(submit(batch), "");
  assert.equal(t("localStorage.getItem(KEY)"), t("JSON.stringify(state)"));
  assert.equal(t('pastDayFields("2026-12-21").rows.find(row=>row.label==="Study").saved'), 30);
  assert.equal(t('brushCount("2026-12-21")'), 1);
  assert.equal(t("state.logs.length"), 2);
  assert.equal(t("gameDay()"), "2026-12-22");
  assert(t("validate(state)"));
  t('state=fresh("2026-12-26");setCare("wear",0);setCare("bath",true)');
  assert.equal(t('$("careScore").textContent'), "-0.15");
  t("changeBrushCount(1)");
  assert.equal(t('$("careScore").textContent'), "-0.1");
  t('changeCareCount("face_wash",1)');
  assert.equal(t('$("careScore").textContent'), "0");
  t('advanceDay("2026-12-27")');
  assert.equal(t("state.attrScores.CHA"), 0);
  assert.equal(t("state.careXP.essentials.carry"), 15);
  assert.equal(t("state.careXP.face.carry"), 10);
  assert(t('addPastCare("2026-12-26","face_wash",2)'));
  assert.equal(t("state.attrScores.CHA"), 0.1);
  assert(t("validate(state)"));
  t('state=fresh("2026-12-26");render()');
  assert.equal(t("journeyDates().label"), "Day 1 of 371");
  assert.equal(t("journeyProgress().stars.length"), 0);
  const seed = t("gardenScene(journeyProgress())");
  t('state.gameDay="2026-12-27"');
  assert.notEqual(t("gardenScene(journeyProgress())"), seed);
  t('setCare("wear",0); setCare("bath",true)');
  assert.equal(t("journeyProgress().stars.length"), 1);
  assert(t('addPastCare("2026-12-26","brush",1)'));
  assert.equal(t("journeyProgress().stars.length"), 2);
  t("state.extraXP=threshold(1-START)-1");
  assert(!t("journeyProgress().sprouted"));
  t("state.extraXP++;syncHighest()");
  assert(t("journeyProgress().sprouted"));
  t("state.extraXP-=10");
  assert(t("journeyProgress().sprouted"));
  t('state.gameDay="2027-12-31";render()');
  assert.equal(t('$("gardenRemaining").textContent'), "Final day");
  assert(t('snapshotText().includes("Day 371 of 371 · 31 Dec 2027")'));
  t('state.gameDay="2028-01-01"');
  assert.equal(t("journeyDates().label"), "Journey ended");
  t('state=fresh("2026-01-01");render(); const walker = active().find(a=>a.schedule==="walking")');
  assert.equal(t('$("careQuest").textContent'), "Not logged today");
  assert(t('$("careChecks").innerHTML.includes("+0.05 CHA per session")'));
  assert(t('$("careChecks").innerHTML.includes("+0.10 CHA")'));
  assert(!t('$("careChecks").innerHTML.includes("credits")'));
  assert(t('$("careChecks").innerHTML.includes("0.00/0.50 CHA toward next XP")'));
  t('setCare("wear", 3)');
  assert.equal(t('$("careQuest").textContent'), "1 entry today");
  assert(t('$("careQuestScore").textContent.includes("+0.5 XP")'));
  const goal = () => t("requirements(walker, gameDay()).min");
  const nextDay = () => t("advanceDay(dayAdd(gameDay(),1))");
  for (let day = 1; day <= 31; day++) {
    const target = day <= 10 ? 4000 : day <= 20 ? 5000 : 6000;
    assert.equal(goal(), target);
    t(`logSteps(walker,${target})`);
    assert.equal(goal(), target);
    assert(t("did(walker,gameDay())"));
    assert.equal(t("state.logs.at(-1).xp"), t("xpFactor()"));
    nextDay();
  }
  assert.equal(goal(), 6000);
  assert(t("validate(state)"));
  assert.equal(t('walkingProgress(walker,"2026-01-10").goal'), 4000);
  assert.equal(t('walkingProgress(walker,"2026-01-11").goal'), 5000);
  // A missed day breaks the streak without undoing the first promotion.
  t('state.logs=state.logs.filter(log=>log.date<"2026-01-20")');
  assert.equal(goal(), 5000);
  assert.equal(t("walkingProgress(walker,gameDay()).consecutive"), 0);
  t(
    'state=fresh("2026-01-01");state.gameDay="2026-01-11";const lateWalk=active().find(a=>a.schedule==="walking")',
  );
  t("logSteps(lateWalk,4000)");
  for (let day = 9; day >= 0; day--)
    assert(t(`addPastSteps(dayAdd("2026-01-01",${day}),lateWalk.id,4000)`));
  assert.equal(t("state.logs[0].xp"), 0);
  assert.equal(t("walkingProgress(lateWalk,gameDay()).goal"), 5000);
  assert.equal(t("lateWalk.xp"), 10);
  assert.equal(t("walkingXP(4000,5000)"), 0);
  assert.equal(t("walkingXP(6000,5000)"), 1.5);
  // Penalties apply on day one, even on a Saturday.
  t('state=fresh("2026-12-26"); state.care["2026-12-26"]={wear:0}');
  assert.equal(t("state.penaltyStart"), "2026-12-26");
  assert.equal(t('carePoints(gameDay()).find(p=>p.label.startsWith("Invisalign")).p'), -0.25);
  assert.equal(t('requirements(active().find(a=>a.schedule==="walking"),gameDay()).min'), 4000);
  t('state.penaltyStart="2026-12-27"; state=migrate(state)');
  assert.equal(t("state.penaltyStart"), "2026-12-26");
  assert(t("validate(state)"));
  for (const [wear, expected] of [-0.25, -0.1, 0.05, 0.1].entries()) {
    t(`state.care["2026-12-27"]={wear:${wear}}`);
    assert.equal(
      t('carePoints("2026-12-27").find(p=>p.label.startsWith("Invisalign")).p'),
      expected,
    );
  }
  assert.equal(t("wearXP(carePoints(gameDay()))"), -0.25);
  t('state=fresh("2025-02-10");advanceDay("2025-02-11");state.penaltyStart="2025-02-16"');
  assert(t('addPastCare("2025-02-10","wear",0)'));
  assert.equal(t("state.extraXP"), -0.25);
  for (const [wear, xp] of [-0.25, -0.25, 0.25, 0.5].entries()) {
    t('state=fresh("2026-12-27"); state.careXP.essentials.carry=45');
    t(`setCare("wear",${wear})`);
    assert.equal(t("xpTotal()"), 0);
    assert.equal(t("wearXP(carePoints(gameDay()))"), xp);
    t('advanceDay("2026-12-28")');
    assert.equal(t("state.extraXP"), xp);
    assert.equal(t('scoreDays("2026-12-27")[0].totals.get("XP")'), xp - 1);
    assert.equal(t('$("lostXp").textContent'), String(1 + Math.max(0, -xp)));
    assert.equal(t("state.careXP.essentials.carry"), 45);
    assert(t("validate(JSON.parse(localStorage.getItem(KEY)))"));

    t('state=fresh("2026-12-27");advanceDay("2026-12-28")');
    assert(t(`addPastCare("2026-12-27","wear",${wear})`));
    assert(!t('addPastCare("2026-12-27","wear",0)'));
    assert(t('addPastCare("2026-12-27","bath",1)'));
    assert.equal(t("state.extraXP"), xp);
    assert(t("validate(state)"));
  }
  t('state=fresh("2026-12-27");setCare("wear",3);setCare("wear",-1);advanceDay("2026-12-28")');
  assert.equal(t("state.extraXP"), 0);
  t('state=fresh("2026-12-26");advanceDay("2026-12-28");');
  assert.equal(t('active().find(a=>a.schedule==="walking").xp'), -2);
  assert(t("validate(state)"));
  const bank = t("state.bank"),
    collapse = t("JSON.stringify(state.collapse.events)");
  const before = t("xpTotal()");
  assert(t('addPastSession("2026-12-26",active().find(x=>x.schedule==="study").id,480,"exam")'));
  assert.equal(t("xpTotal()") - before, 24);
  assert(t('addPastSteps("2026-12-26",active().find(x=>x.schedule==="walking").id,6000)'));
  assert(!t('addPastSteps("2026-12-26",active().find(x=>x.schedule==="walking").id,6000)'));
  assert(t('addPastSteps("2026-12-26",active().find(x=>x.schedule==="walking").id,8000)'));
  assert(t('addPastCare("2026-12-26","bath",1)'));
  assert(!t('addPastCare("2026-12-26","bath",1)'));
  assert(t('addPastCare("2026-12-26","brush",2)'));
  assert(t('addPastSession("2026-12-26",ENT,120)'));
  assert.equal(t("state.bank"), bank);
  assert.equal(t("JSON.stringify(state.collapse.events)"), collapse);
  assert(t('gameDay()==="2026-12-28"&&validate(state)'));
  assert(t('snapshotText().includes("LIFE QUEST")'));
  assert(t("validate(JSON.parse(localStorage.getItem(KEY)))"));
  // Every recorded change appears once. A corrected step total replaces the old one.
  assert.equal(
    t('scoreDays().reduce((sum, day) => sum + (day.totals.get("XP") || 0), 0)'),
    t("xpTotal()"),
  );
  assert.equal(
    t('scoreDays("2026-12-26","xp")[0].entries.filter(e=>e.reason.endsWith("steps")).length'),
    1,
  );
  assert(t('scoreDays("", "attr").every(day=>!day.totals.has("XP"))'));
  assert.equal(t('scoreDays("2020-01-01").length'), 0);
  t('$("scoreDate").value="2026-12-26"; $("scoreDate").onchange()');
  assert(t('$("scoreLog").innerHTML.includes("8,000 steps")'));
  t('$("resetScores").onclick()');
  assert.equal(t('$("scoreDate").value'), "");
  return t("snapshotText()");
}
const sourceSnapshot = run(
  scripts.map((name) => [name, fs.readFileSync(path.join(publicDir, name), "utf8")]),
);
execFileSync(process.execPath, [path.join(root, "scripts/build.mjs")], { stdio: "inherit" });
const bundle = fs.readFileSync(path.join(root, "dist/Life_Quest.html"), "utf8");
assert(!/<script\b[^>]*\bsrc=|<link\b[^>]*\brel="stylesheet"/i.test(bundle));
const bundleSnapshot = run(
  [...bundle.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m, i) => ["bundle-script-" + i, m[1]]),
);
assert.equal(bundleSnapshot, sourceSnapshot);
console.log(
  "PASS: split and standalone builds match, saved state validates, historical logging works, XP and snapshots agree.",
);
