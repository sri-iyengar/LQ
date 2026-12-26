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
  // Penalties apply on day one, even on a Saturday.
  t('state=fresh("2026-12-26"); state.care["2026-12-26"]={wear:0}');
  assert.equal(t("state.penaltyStart"), "2026-12-26");
  assert.equal(t('carePoints(gameDay()).find(p=>p.label.startsWith("Invisalign")).p'), -0.25);
  assert.equal(t('ruleStatus(active().find(a=>a.schedule==="walking"))'), "6K target pending");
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
    t('scoreDays("2026-12-26","xp")[0].entries.filter(e=>e.reason.includes("steps")).length'),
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
