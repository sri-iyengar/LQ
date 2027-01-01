"use strict";
// Character XP, level progression, rewards and collapse recovery.
const gameDay = () => state.gameDay;
const xpTotal = () => roundXP(state.activities.reduce((s, a) => s + a.xp, state.extraXP));
const threshold = (i) => Math.round(200 * (Math.pow(1.05, i) - 1));
function getLevel(totalXP) {
  let levelIndex = 0;
  const maxLevelIndex = 1000;
  while (levelIndex < maxLevelIndex && totalXP >= threshold(levelIndex + 1)) levelIndex++;
  return {
    level: levelIndex + START,
    base: threshold(levelIndex),
    next: threshold(levelIndex + 1),
  };
}

function recovering(d = gameDay()) {
  return (
    !!state.collapse.until && d <= state.collapse.until && d > state.collapse.events.at(-1)?.date
  );
}
function xpFactor(d = gameDay()) {
  return recovering(d) && !recoveryDay(d) ? 0.5 : 1;
}
// Only a live crossing queues a celebration. Loading a save restores just the badge.
let pendingLevelUp = null;
function syncHighest(d = gameDay()) {
  const currentLevel = getLevel(xpTotal()).level,
    old = state.highest;
  if (currentLevel > old) {
    if (pendingLevelUp?.game !== state) pendingLevelUp = { game: state, from: old };
    state.highest = currentLevel;
    state.levelUpAt = Date.now();
  }
  if (!recovering(d)) state.collapse.peak = Math.max(state.collapse.peak, xpTotal());
  return Math.max(0, currentLevel - old);
}
function recentCollapses(d) {
  return state.collapse.events.filter((x) => diff(d, x.date) >= 0 && activeDistance(d, x.date) < 30).length;
}
function collapseLimit(d = gameDay()) {
  return Math.max(5, 15 - 5 * recentCollapses(d));
}
function collapseEnd(date) {
  let end = dayAdd(date, 3);
  for (const d of Object.keys(state.recovery.days).sort())
    if (d > date && d <= end) end = dayAdd(end, 1);
  return end;
}
function settleCollapse(d) {
  const c = state.collapse;
  if (recovering(d)) {
    if (d === c.until) {
      c.peak = xpTotal();
      c.until = null;
    }
    return;
  }
  // Recovery still expires on schedule. A frozen day cannot trigger a new
  // Collapse or count as a free checkpoint day.
  if (frozen(d) || recoveryDay(d)) return;
  const repeat = recentCollapses(d);
  if (roundXP(c.peak - xpTotal()) >= collapseLimit(d)) {
    const lostEggs = eggs(),
      lostBank = state.bank;
    let rollback = 0;
    c.lostEggs += lostEggs;
    state.bank = 0;
    if (repeat >= 2) {
      rollback = roundXP(Math.max(0, xpTotal() - threshold(c.stable - START)));
      if (rollback) adjust(d, "Collapse · checkpoint rollback", -rollback);
    }
    c.events.push({ date: d, lostEggs, lostBank, rollback });
    c.until = collapseEnd(d);
    c.peak = xpTotal();
    c.days = 0;
    return;
  }
  const level = getLevel(xpTotal()).level,
    check = START + 5 * Math.floor((level - START) / 5);
  if (check > c.stable) {
    if (c.candidate > c.stable && check >= c.candidate) c.days++;
    else {
      c.candidate = check;
      c.days = 1;
    }
    if (c.days >= 14) {
      c.stable = c.candidate;
      c.days = 0;
    }
  } else {
    c.candidate = c.stable;
    c.days = 0;
  }
}

const spent = () => state.redemptions.reduce((s, r) => s + r.eggs, 0);
const eggs = () => Math.max(0, state.highest - START - spent() - state.collapse.lostEggs);
const latePhase = () => state.highest >= 0;
function adjust(date, label, xp, a = null) {
  if (!xp || (xp < 0 && recoveryDay(date))) return;
  if (a && xp < 0) {
    a.xp = roundXP(a.xp + xp);
    a.lost = roundXP(a.lost - xp);
  } else if (a) {
    a.xp = roundXP(a.xp + xp);
    a.lifetimeXp = roundXP(a.lifetimeXp + xp);
  } else state.extraXP = roundXP(state.extraXP + xp);
  const entry = { date, label, xp, ...(a ? { questId: a.id } : {}) };
  state.adjustments.push(entry);
  return entry;
}
const active = () => state.activities.filter((a) => !a.archived);
