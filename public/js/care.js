"use strict";
// Score daily care. Past entries also use the same credit and charisma rules.
const careRecord = (date) => state.care[date] || {};
function careAge(date) {
  return Math.max(0, diff(date, state.careStart));
}
function skinStage(date) {
  return careAge(date) < 30 ? 0 : careAge(date) < 90 ? 1 : 2;
}
function brushCount(date) {
  const record = careRecord(date);
  return Number.isInteger(record.brushCount)
    ? record.brushCount
    : Number(!!record.brushAM) + Number(!!record.brushPM);
}
function brushTarget(date) {
  return careAge(date) < 20 ? 1 : 2;
}
function brushed(date) {
  return brushCount(date) >= brushTarget(date);
}
function changeBrushCount(delta) {
  const date = gameDay(),
    record = state.care[date] || (state.care[date] = {});
  record.brushCount = Math.max(0, Math.min(3, brushCount(date) + delta));
  save();
  render();
}

function idleRun(date, test, start) {
  let n = 0;
  for (let i = 0; i < 36500; i++) {
    let prev = dayAdd(date, -i);
    if (prev < start || test(prev)) break;
    n++;
  }
  return n;
}
function careGap(date, test) {
  return idleRun(
    date,
    test,
    [state.careStart, state.penaltyStart, state.journey.start].sort().at(-1),
  );
}

const careKey = (id) => "careitem_" + id;
const twiceCare = (group) => group === "face" || group === "skin";
const careSecondKey = (id) => careKey(id) + "_pm";
function careItemCount(date, item) {
  const record = careRecord(date);
  return (
    Number(!!record[careKey(item.id)]) +
    (twiceCare(item.group) ? Number(!!record[careSecondKey(item.id)]) : 0)
  );
}
function checkedItems(date, group) {
  return state.careItems
    .filter((x) => x.group === group)
    .map((x) => ({ ...x, count: careItemCount(date, x) }))
    .filter((x) => x.count > 0);
}
function careItemPoints(item) {
  return item.points * item.count;
}
function careItemLabel(item) {
  return item.name + (item.count > 1 ? " ×" + item.count : "");
}

function careDone(date, key) {
  return (
    !!careRecord(date)[key] ||
    ((key === "hair" || key === "face") && checkedItems(date, key).length > 0)
  );
}
function careCount(date, key) {
  let n = 0;
  for (let i = 0; i < 7; i++) if (careDone(dayAdd(sunday(date), i), key)) n++;
  return n;
}

function carePoints(date) {
  if (date < state.careStart) return [];
  const record = careRecord(date),
    penaltiesActive = date >= state.penaltyStart,
    items = [];
  const add = (p, label) => {
    if (p) items.push({ p, label });
  };
  for (const [key, name, , gap] of careDefaults) {
    const checked = key === "bath" ? [] : checkedItems(date, key);
    if (checked.length)
      for (const item of checked) add(careItemPoints(item), name + " · " + careItemLabel(item));
    else if (record[key]) add(0.1, name + " · completed");
    else if (
      penaltiesActive &&
      careGap(date, (x) => careDone(x, key)) >= gap + 1 &&
      careGap(date, (x) => careDone(x, key)) % (gap + 1) === 0
    )
      add(-0.2, name + " · missed " + (gap + 1) + "-day interval");
  }
  const brushes = brushCount(date);
  if (brushes) add(0.05 * brushes, "Brushing · " + brushes + " completed");
  if (
    !brushed(date) &&
    penaltiesActive &&
    careGap(date, brushed) >= 2 &&
    careGap(date, brushed) % 2 === 0
  )
    add(-0.2, "Brushing · missed 2-day interval");

  const skin = checkedItems(date, "skin");
  for (const item of skin) add(careItemPoints(item), "Body skincare · " + careItemLabel(item));
  const stage = skinStage(date);
  if (!skin.length && state.skinLists[stage].every((_, i) => record["skin" + stage + "_" + i]))
    add(0.05, "Skincare · completed");
  const gettingReady = checkedItems(date, "extras");
  for (const item of gettingReady)
    add(careItemPoints(item), "Getting ready · " + careItemLabel(item));
  if (record.ready && !gettingReady.length) add(0.05, "Getting ready · previous entry");

  const wear = WEAR_RULES[record.wear];
  if (wear) {
    if (date < WEAR_XP_START) add(wear.charisma, WEAR_XP_LABEL);
    else items.push({ p: wear.charisma, label: WEAR_XP_LABEL, directXP: wear.xp });
  }
  if (record.mirror !== undefined && record.mirror >= 0)
    add([-0.1, 0.05, 0.1][record.mirror], "Self-perception · logged");
  return items.filter((x) => penaltiesActive || x.p > 0);
}

function signedXP(amount) {
  return (amount > 0 ? "+" : "") + fmt(amount) + " XP";
}

function wearLabels(date) {
  if (date < WEAR_XP_START)
    return ["Under 8 hours", "8 to under 15 hours", "15–20 hours", "Over 20 hours"];
  return WEAR_RULES.map(({ label, xp }) => label + " · " + signedXP(xp));
}

function wearXP(points) {
  return points.find((point) => point.directXP !== undefined)?.directXP ?? 0;
}

function careXPGroup(label) {
  if (label.startsWith("Self-perception")) return null;
  if (label.startsWith("Hair care")) return "hair";
  if (label.startsWith("Face care")) return "face";
  if (label.startsWith("Body skincare") || label.startsWith("Skincare")) return "skin";
  if (label.startsWith("Getting ready") || label.startsWith("Personal touches")) return "extras";
  return "essentials";
}
// Only positive care points earn XP. Accumulate hundredths to avoid rounding drift.
function careCreditTotals(points) {
  const totals = Object.fromEntries(Object.keys(careXPNames).map((key) => [key, 0]));
  for (const { label, p, directXP } of points) {
    // Direct XP replaces the old daily essentials credit for this entry.
    if (directXP !== undefined) continue;
    const group = careXPGroup(label);
    if (group && p > 0) totals[group] += Math.round(p * 100);
  }
  return totals;
}
function carePositive(points) {
  const positive = points.filter((point) => point.p > 0);
  return Math.min(
    DAILY_CARE_CHA_CAP,
    positive.reduce((sum, point) => sum + point.p, 0),
  );
}
function previewCareCredit(group, points, multiplier) {
  const saved = state.careXP[group];
  const combined = saved.carry + points;
  return {
    xp: saved.xp,
    added: Math.floor(combined / CARE_XP_COST) * multiplier,
    carry: combined % CARE_XP_COST,
    points,
  };
}

function careXPPreview(date, points = carePoints(date)) {
  const totals = careCreditTotals(points);

  return Object.fromEntries(
    Object.entries(totals).map(([group, points]) => [
      group,
      previewCareCredit(group, points, xpFactor(date)),
    ]),
  );
}
function careCHA(points) {
  return carePositive(points) + points.filter((x) => x.p < 0).reduce((n, x) => n + x.p, 0);
}
function settleCare(date) {
  const points = carePoints(date),
    preview = careXPPreview(date, points);
  adjust(date, WEAR_XP_LABEL, wearXP(points));
  const positive = carePositive(points);
  if (positive) addAttr(date, "CHA", positive, "Care · daily practice");
  for (const x of points) if (x.p < 0) addAttr(date, "CHA", x.p, x.label);
  for (const [k, v] of Object.entries(preview)) {
    state.careXP[k].carry = v.carry;
    state.careXP[k].xp += v.added;
    if (v.added) adjust(date, careXPNames[k] + " · care XP", v.added);
  }
}
