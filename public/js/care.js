"use strict";
// Care actions post XP on edit. Attributes and Invisalign XP settle at day close.
const careRecord = (date) => state.care[date] || {};
// Older Socialization checkboxes are read as zero or one.
function repeatCount(date, key) {
  return Number(careRecord(date)[key] ?? 0);
}
function changeRepeatCount(key, delta) {
  if (!Object.hasOwn(repeatableCare, key)) return;
  const date = viewDate(),
    count = repeatCount(date, key) + delta;
  if (!Number.isSafeInteger(count) || count < 0) return;
  if (selectedDate) return addPastCare(date, key, count);
  setCare(key, count);
}
function careAge(date) {
  return Math.max(0, activeDistance(date, state.careStart));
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
  if (selectedDate) return addPastCare(viewDate(), "brush", brushCount(viewDate()) + delta);
  const date = gameDay(),
    record = state.care[date] || (state.care[date] = {});
  record.brushCount = Math.max(0, Math.min(3, brushCount(date) + delta));
  saveCareChange();
}

function idleRun(date, test, start, paused) {
  let n = 0;
  for (let i = 0; i < 36500; i++) {
    let prev = dayAdd(date, -i);
    if (prev < start) break;
    if (test(prev)) break;
    if (recoveryDay(prev)) continue;
    if (paused?.(prev)) continue;
    n++;
  }
  return n;
}
function careGap(date, key) {
  const test = key === "brush" ? brushed : (d) => careDone(d, key);
  return idleRun(date, test, [state.careStart, state.journey.start].sort().at(-1), (d) =>
    careFrozen(d, key),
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

function careAttributeValue(date, base, attr = "CHA", key) {
  if (base < 0 && (recoveryDay(date) || (key && frozen(date)))) return 0;
  if (attr !== "CHA" || date < CARE_CHA.since) return base;
  if (base === 0.05) return CARE_CHA.smallReward;
  const scale = key === "socialization" ? CARE_CHA.socialization : CARE_CHA.routine;
  return roundAttribute(base * scale);
}

function carePoints(date) {
  if (date < state.careStart && !state.care[date]) return [];
  const record = careRecord(date),
    items = [];
  const add = (p, label, count = 1) => {
    if (p) items.push({ p, label, count });
  };
  for (const [key, name, , gap] of careDefaults) {
    const checked = key === "bath" ? [] : checkedItems(date, key);
    if (checked.length)
      for (const item of checked) add(item.points, name + " · " + careItemLabel(item), item.count);
    else if (record[key]) add(0.1, name + " · completed");
    else if (
      !careFrozen(date, key) &&
      careGap(date, key) >= gap + 1 &&
      careGap(date, key) % (gap + 1) === 0
    )
      add(-0.2, name + " · missed " + (gap + 1) + "-day interval");
  }
  for (const [key, action] of Object.entries(repeatableCare)) {
    const count = repeatCount(date, key);
    if (count)
      items.push({
        p: action.points,
        count,
        key,
        attr: action.attr,
        label: action.name + " · " + count + " completed",
      });
  }
  const brushes = brushCount(date);
  if (brushes) add(0.05, "Brushing · " + brushes + " completed", brushes);
  if (
    !careFrozen(date, "brush") &&
    !brushed(date) &&
    careGap(date, "brush") >= 2 &&
    careGap(date, "brush") % 2 === 0
  )
    add(-0.2, "Brushing · missed 2-day interval");

  const skin = checkedItems(date, "skin");
  for (const item of skin) add(item.points, "Body skincare · " + careItemLabel(item), item.count);
  const stage = skinStage(date);
  if (!skin.length && state.skinLists[stage].every((_, i) => record["skin" + stage + "_" + i]))
    add(0.05, "Skincare · completed");
  const gettingReady = checkedItems(date, "extras");
  for (const item of gettingReady)
    add(item.points, "Getting ready · " + careItemLabel(item), item.count);
  if (record.ready && !gettingReady.length) add(0.05, "Getting ready · previous entry");

  const wear = WEAR_RULES[record.wear];
  if (wear)
    items.push({
      p: careFrozen(date, "wear") ? Math.max(0, wear.charisma) : wear.charisma,
      label: WEAR_XP_LABEL,
      directXP: wearRate(wear, date),
    });
  if (
    record.mirror !== undefined &&
    record.mirror >= 0 &&
    !(record.mirror === 0 && careFrozen(date, "mirror"))
  )
    add([-0.1, 0.05, 0.1][record.mirror], "Self-perception · logged");
  // Apply the CHA rate per action so two small rewards stay two small rewards.
  return items.map(({ p, count = 1, ...item }) => ({
    ...item,
    baseXP: roundXP(careBaseXP(p, item.key) * count),
    p: roundAttribute(careAttributeValue(date, p, item.attr, item.key) * count),
  }));
}

function signedXP(amount) {
  return (amount > 0 ? "+" : "") + fmt(amount) + " XP";
}

function wearRate(rule, date) {
  const xp = rule.since && date < rule.since ? rule.previousXP : rule.xp;
  return recoveryDay(date) || careFrozen(date, "wear") ? Math.max(0, xp) : xp;
}

function wearLabels(date) {
  return WEAR_RULES.map((rule) => rule.label + " · " + signedXP(wearRate(rule, date)));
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
// A slip rewards noticing the behavior independently of its WIL cost.
function careBaseXP(points, key) {
  return repeatableCare[key]?.baseXP ?? Math.max(0, points) * CARE_XP_PER_POINT;
}

// Compare recorded totals in thousandths of XP for late entries.
function careCreditTotals(points) {
  const totals = Object.fromEntries(Object.keys(careXPNames).map((key) => [key, 0]));
  for (const { label, baseXP, directXP } of points) {
    // Direct XP replaces the old daily essentials credit for this entry.
    if (directXP !== undefined) continue;
    const group = careXPGroup(label);
    if (group && baseXP > 0) totals[group] += Math.round(baseXP * 1000);
  }
  return totals;
}
function carePositive(points) {
  return points.reduce((sum, point) => sum + Math.max(0, point.p), 0);
}

function recordCareXP(date, group, label, xp) {
  if (!xp) return;
  const account = state.careXP[group];
  account.xp = roundXP(account.xp + xp);
  return adjust(date, label, xp);
}

// Replace only the open day's checkbox entries. Counts and corrections always
// resolve to the same net award, even across a refresh or backup restore.
function syncCareActions() {
  const date = gameDay();
  const previous = state.adjustments.filter((entry) => entry.date === date && entry.careAction);
  const current = [];
  for (const point of carePoints(date)) {
    if (point.baseXP <= 0 || point.directXP !== undefined) continue;
    const group = careXPGroup(point.label);
    if (!group) continue;
    current.push({
      group,
      label: point.label + " · care XP",
      xp: roundXP(point.baseXP * xpFactor(date)),
    });
  }
  if (
    previous.length === current.length &&
    current.every(
      ({ group, label, xp }, index) =>
        previous[index].careAction === group &&
        previous[index].label === label &&
        previous[index].xp === xp,
    )
  )
    return false;

  for (const entry of previous) {
    const account = state.careXP[entry.careAction];
    account.xp = roundXP(account.xp - entry.xp);
    state.extraXP = roundXP(state.extraXP - entry.xp);
  }
  state.adjustments = state.adjustments.filter((entry) => entry.date !== date || !entry.careAction);
  for (const { group, label, xp } of current) {
    recordCareXP(date, group, label, xp).careAction = group;
  }
  return true;
}

// A zero balance makes this conversion idempotent. Never replay a closed day.
function upgradeCareXP() {
  let converted = false;
  for (const [group, label] of Object.entries(careXPNames)) {
    const account = state.careXP[group];
    if (!account.carry) continue;
    const xp = roundXP(account.carry / LEGACY_CARE_XP_COST);
    recordCareXP(gameDay(), group, label + " · carried care XP", xp);
    account.carry = 0;
    converted = true;
  }
  const updated = syncCareActions();
  if (!updated && !converted) return false;
  syncHighest();
  return true;
}

function saveCareChange() {
  const before = xpTotal();
  if (syncCareActions()) syncHighest();
  const change = roundXP(xpTotal() - before);
  save();
  render();
  if (change) notify(signedXP(change) + " · " + fmt(xpTotal()) + " XP total");
}

function careAttribute(points, attr) {
  return roundAttribute(
    points.reduce((sum, point) => ((point.attr ?? "CHA") === attr ? sum + point.p : sum), 0),
  );
}
function settleCare(date) {
  const points = carePoints(date);
  // Checkbox XP was already posted. Only wear XP and attribute changes remain.
  adjust(date, WEAR_XP_LABEL, wearXP(points));
  for (const { p, label, attr = "CHA" } of points) addAttr(date, attr, p, label);
}
