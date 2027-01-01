"use strict";
function snapshotData() {
  const d = gameDay(),
    lv = getLevel(xpTotal()),
    q = qualifying(d);
  return {
    d,
    lv,
    journey: journeyDates(),
    recovery: { active: recoveryDay(d), ...recoveryBalance() },
    minutes: minutesFor(null, 1),
    budget: timeBudget(d),
    lifetime: minutesFor(null),
    count: q.length,
    total: active().length,
    eggs: eggs(),
    xp: xpTotal(),
    ent: entSettlement(),
    bank: state.bank,
    attrs: attributeProjection(d),
    steps: active()
      .filter((a) => a.schedule === "walking")
      .reduce((n, a) => n + stepTotal(a.id, d), 0),
    earned: roundXP(
      state.logs.filter((l) => l.date === d).reduce((n, l) => n + l.xp, 0) +
        state.adjustments
          .filter((entry) => entry.date === d && entry.careAction)
          .reduce((sum, entry) => sum + entry.xp, 0),
    ),
  };
}
function recoverySummary(x) {
  const r = x.recovery;
  return (r.active ? "Recovery Mode" : "Recovery Days") + " · " + r.monthly + " monthly · " +
    r.bank + " banked · " + r.total + " available";
}
function snapshotText() {
  const x = snapshotData();
  return (
    "LIFE QUEST · " +
    x.d +
    " · " +
    x.journey.label +
    " · " +
    x.journey.finish +
    "\n" + recoverySummary(x) + "\nLevel " +
    lvl(x.lv.level) +
    " | " +
    fmt(x.xp) +
    " total XP | " +
    x.eggs +
    " eggs\nToday: " +
    duration(x.minutes) +
    " productive · " +
    x.count +
    "/" +
    x.total +
    " quests · " +
    fmt(x.steps) +
    " steps · +" +
    fmt(x.earned) +
    " activity and care XP\n" +
    budgetText(x.budget) +
    "\nLifetime activity: " +
    duration(x.lifetime) +
    "\nEntertainment: " +
    duration(x.ent.used) +
    " / " +
    duration(x.ent.available) +
    " · bank " +
    duration(x.bank) +
    "\n" +
    ATTRS.map(([k, n]) => n + " " + fmt(x.attrs[k])).join(" | ")
  );
}
function renderSnapshot() {
  const canvas = $("snapshotCanvas");
  if (!canvas?.getContext) return;
  const c = canvas.getContext("2d");
  if (!c) return;
  const x = snapshotData();
  const fill = (color, a, b, w, h) => {
      c.fillStyle = color;
      c.fillRect(a, b, w, h);
    },
    txt = (s, a, b, size = 22, color = "#f2eee5", face = "system-ui") => {
      c.font = size + "px " + face;
      c.fillStyle = color;
      c.fillText(String(s), a, b);
    };
  fill("#121920", 0, 0, 800, 534);
  fill("#e4b66b", 0, 0, 800, 6);
  txt(recoverySummary(x), 286, 47, 16, "#83d5bd");
  txt("LIFE QUEST", 28, 47, 21, "#e4b66b");
  txt(x.d + "  /  " + x.journey.label + "  /  " + x.journey.finish, 28, 75, 17, "#a3aeb6");
  txt("Level " + lvl(x.lv.level), 28, 142, 50, "#e4b66b", "Georgia");
  txt(fmt(x.eggs) + " golden eggs", 535, 115, 23, "#e4b66b");
  txt(fmt(x.xp) + " total XP", 535, 145, 21);
  fill("#303c47", 28, 164, 744, 8);
  fill(
    "#e4b66b",
    28,
    164,
    744 * Math.max(0, Math.min(1, (x.xp - x.lv.base) / (x.lv.next - x.lv.base))),
    8,
  );
  const metrics = [
    ["PRODUCTIVE TIME", duration(x.minutes)],
    ["QUESTS", x.count + "/" + x.total],
    ["STEPS", fmt(x.steps)],
    ["ACTIVITY + CARE XP", "+" + fmt(x.earned)],
  ];
  metrics.forEach(([k, v], i) => {
    const left = 28 + i * 187;
    fill("#202b35", left, 190, 175, 73);
    txt(k, left + 12, 215, 13, "#a3aeb6");
    txt(v, left + 12, 247, 25);
  });
  txt(
    "Entertainment  " +
      duration(x.ent.used) +
      " / " +
      duration(x.ent.available) +
      "     Bank  " +
      duration(x.bank),
    28,
    300,
    20,
  );
  txt("Lifetime " + duration(x.lifetime), 545, 300, 16, "#a3aeb6");
  txt(budgetText(x.budget), 28, 330, 17, "#a3aeb6");
  fill("#303c47", 28, 351, 744, 1);
  txt("CHARACTER ATTRIBUTES", 28, 383, 15, "#a3aeb6");
  ATTRS.forEach(([k, n], i) => {
    const col = i % 4,
      row = Math.floor(i / 4),
      left = 28 + col * 187,
      top = 399 + row * 60;
    txt(n, left, top + 15, 16, "#a3aeb6");
    txt(fmt(x.attrs[k]), left, top + 43, 25, x.attrs[k] < 0 ? "#e99a96" : "#83d5bd");
  });
}
function downloadSnapshot() {
  renderSnapshot();
  const canvas = $("snapshotCanvas");
  canvas.toBlob((blob) => {
    if (!blob) return notify("Unable to create snapshot");
    const url = URL.createObjectURL(blob),
      a = document.createElement("a");
    a.href = url;
    a.download = "Life_Quest_" + gameDay() + ".png";
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    notify("Progress snapshot downloaded");
  }, "image/png");
}
async function copySnapshot() {
  try {
    await navigator.clipboard.writeText(snapshotText());
    notify("Progress log copied");
  } catch {
    openDialog(
      '<h2>Copy progress log</h2><p class="muted">Select and copy the text below.</p><textarea style="width:100%;min-height:240px;background:#121920;color:var(--text);border:1px solid var(--line);padding:10px" readonly>' +
        esc(snapshotText()) +
        "</textarea>",
    );
  }
}
