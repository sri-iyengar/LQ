"use strict";

// Persist the inputs that cannot be inferred from an edited activity log.
// Rules are saved only when they change. Never nest a copy of the game.
const replayKeys = [
  "id",
  "name",
  "rule",
  "target",
  "starts",
  "activation",
  "archived",
  "minimum",
  "attr",
  "schedule",
  "step",
  "rate",
  "office",
  "cleaning",
  "officeMinimumFrom",
];
function replayRules() {
  return state.activities.map((a) =>
    Object.fromEntries(replayKeys.filter((k) => a[k] !== undefined).map((k) => [k, a[k]])),
  );
}
function rememberClose(date, logged, used) {
  const { closes } = state.recovery;
  const rules = replayRules();
  const previous = closes[dayAdd(date, -1)];
  const same =
    previous && JSON.stringify(closes[previous.rulesDate]?.rules) === JSON.stringify(rules);
  const { events, ...collapse } = state.collapse;
  const { history, ...exercise } = state.exercise;
  closes[date] = {
    logged,
    used,
    bank: state.bank,
    allowance: state.allowance,
    highest: state.highest,
    collapse,
    exercise: { ...exercise, penalties: [...exercise.penalties] },
    end: state.journey.endDays,
    qual: { ...state.qualDays },
    misses: state.activities
      .filter((a) => a.missedDates || a.unpairedMiss)
      .map((a) => [a.id, a.missedDates ?? [a.unpairedMiss]]),
    ...(same ? { rulesDate: previous.rulesDate } : { rulesDate: date, rules }),
  };
}

function reverseCharge(entry) {
  const a = entry.questId
    ? state.activities.find((a) => a.id === entry.questId)
    : state.activities.find(
        (a) =>
          a.lost >= -entry.xp &&
          (entry.label.startsWith(a.name + " · ") ||
            (a.schedule === "walking" && entry.label.startsWith("Walking · "))),
      );
  if (a) {
    a.xp = roundXP(a.xp - entry.xp);
    a.lost = roundXP(a.lost + entry.xp);
  } else state.extraXP = roundXP(state.extraXP - entry.xp);
}

function clearSettlement(from) {
  state.adjustments = state.adjustments.filter((e) => {
    if (
      e.reversed ||
      e.date < from ||
      e.xp >= 0 ||
      (e.label === WEAR_XP_LABEL && !recoveryDay(e.date))
    )
      return true;
    reverseCharge(e);
    return false;
  });
  state.attrChanges = state.attrChanges.filter((e) => {
    if (e.reversed || e.date < from) return true;
    const daily =
      e.perActivity ||
      e.perSource ||
      /^10 (qualifying|consistency) /.test(e.label) ||
      e.label.includes(" · 10 consecutive days");
    const penalty =
      e.points < 0 &&
      (recoveryDay(e.date) ||
        e.attr === "STR" ||
        e.attr === "END" ||
        e.label.includes(" · missed "));
    if (!daily && !penalty) return true;
    state.attrScores[e.attr] = roundAttribute(state.attrScores[e.attr] - e.points);
    return false;
  });
  const { days } = state.journey.continuity;
  for (const date of Object.keys(days)) if (date >= from) delete days[date];
}

// Before close records existed, use the saved continuity IDs and dated events
// to estimate the opening counters. Keep every score before the correction.
function legacyOpening(old, from) {
  const events = old.collapse.events.filter((e) => e.date < from);
  const last = events.at(-1);
  const history = old.exercise.history.filter((e) => e.date <= from);
  const stage = history.at(-1)?.stage ?? 0;
  const start =
    old.exercise.start && old.exercise.start <= from
      ? old.exercise.start
      : (history.at(-1)?.date ?? null);
  const qual = { ...old.qualDays };
  let end = old.journey.endDays;
  for (const [d, ids] of Object.entries(old.journey.continuity.days)) {
    if (d < from) continue;
    const attrs = new Set(old.activities.filter((a) => ids.includes(a.id)).map((a) => a.attr));
    for (const attr of attrs) qual[attr] = Math.max(0, qual[attr] - 1);
    if (ids.length > 1 && !old.adjustments.some((e) => e.date === d && e.xp < 0)) end--;
  }
  const losses = events.reduce((n, e) => n + e.lostEggs, 0);
  const before = old.adjustments.filter((e) => e.date < from);
  const penalties = before
    .filter((e) => e.date >= start && e.label.endsWith(" · rolling shortfall"))
    .map((e) => e.date);
  const exercise = old.activities.find((a) => a.schedule === "exercise");
  const qualified = Object.entries(old.journey.continuity.days).filter(
    ([d, ids]) =>
      d < from && d >= start && d > (penalties.at(-1) ?? "") && ids.includes(exercise?.id),
  ).length;
  let bank = 0;
  for (let d = old.journey.start; d < from; d = dayAdd(d, 1)) {
    if (events.some((e) => e.date === d)) bank = 0;
    else if (!frozen(d) && !recoveryDay(d) && !old.entertainmentDays?.some((c) => c.date === d))
      bank = Math.max(0, Math.min(600, bank + old.allowance - timeFor(ENT, d)));
  }
  const until = last && collapseEnd(last.date);
  const unchanged = events.length === old.collapse.events.length;
  const checkpointDays = unchanged ? Math.max(0, old.collapse.days - diff(old.gameDay, from)) : 0;
  return {
    bank,
    qual,
    end: Math.max(0, end),
    highest: old.highest,
    collapse: {
      stable: old.collapse.stable,
      candidate: unchanged ? old.collapse.candidate : old.collapse.stable,
      days: checkpointDays,
      peak: unchanged ? Math.max(xpTotal(), old.collapse.peak - directXP(old.gameDay)) : xpTotal(),
      until: until >= from ? until : null,
      lostEggs: losses,
    },
    exercise: { start, stage, qualified, penalties },
    misses: old.activities.filter(usesRollingMisses).map((a) => {
      const dates = [];
      for (let d = previousActiveDate(from, 6); d < from; d = dayAdd(d, 1))
        if (
          a.activation &&
          a.starts &&
          d >= a.activation &&
          d >= a.starts &&
          !recoveryDay(d) &&
          !did(a, d) &&
          !officeDayOff(a, d) &&
          !questFrozen(d, a.id)
        )
          dates.push(d);
      return [a.id, dates];
    }),
  };
}

function restoreOpening(old, date) {
  const c = old.recovery.closes[date] ?? legacyOpening(old, date);
  state.bank = c.bank;
  state.highest = c.highest;
  state.qualDays = { ...c.qual };
  state.journey.endDays = c.end;
  state.collapse = { ...c.collapse, events: state.collapse.events.filter((e) => e.date < date) };
  state.exercise = {
    ...c.exercise,
    penalties: [...c.exercise.penalties],
    history: old.exercise.history.filter((e) => e.date <= date),
  };
  const misses = new Map(c.misses);
  for (const a of state.activities) {
    delete a.unpairedMiss;
    if (misses.has(a.id)) a.missedDates = [...misses.get(a.id)];
    else delete a.missedDates;
  }
}

function directXP(date) {
  return roundXP(
    state.logs.reduce((n, l) => n + (l.date === date ? l.xp : 0), 0) +
      state.adjustments.reduce((n, e) => n + (e.date === date ? e.xp : 0), 0),
  );
}

// Reprice only affected days. The original minutes, notes, tags, steps and
// cleaning transfers stay attached to the same session IDs.
function correctDirectXP(date, oldFactor, factor, oldGoals) {
  for (const a of state.activities) {
    const sessions = state.logs.filter((l) => l.activity === a.id && l.date === date);
    if (!sessions.length) continue;
    const goal = requirements(a, date);
    const changed = oldGoals?.get(a.id) !== JSON.stringify(goal);
    if (factor === oldFactor && !changed && !a.repriceCarry) {
      a.carry += sessions.reduce((n, l) => n + (l.carryDelta ?? 0), 0);
      continue;
    }
    const earlier = [];
    const originalCarry = a.carry + sessions.reduce((n, l) => n + (l.carryDelta ?? 0), 0);
    for (const l of sessions) {
      let xp = roundXP((l.xp * factor) / oldFactor);
      if (l.steps !== undefined) xp = walkingXP(l.steps, goal.min) * factor;
      else if (l.carryDelta !== undefined && a.schedule !== "journal") {
        const award = scoreMinutes(a, date, creditedMinutes(l), factor, earlier, a.carry);
        xp = award.xp;
        a.carry += award.carryDelta;
        l.carryDelta = award.carryDelta;
      }
      const delta = xp - l.xp;
      a.xp = roundXP(a.xp + delta);
      a.lifetimeXp = roundXP(a.lifetimeXp + delta);
      l.xp = xp;
      earlier.push(l);
    }
    if (a.carry !== originalCarry) a.repriceCarry = true;
  }
  if (oldFactor !== factor) {
    for (const entry of state.adjustments) {
      if (entry.date !== date || (!entry.careAction && !entry.todoId)) continue;
      const xp = roundXP((entry.xp * factor) / oldFactor);
      const group = state.careXP[entry.careAction];
      if (group) group.xp = roundXP(group.xp + xp - entry.xp);
      state.extraXP = roundXP(state.extraXP + xp - entry.xp);
      entry.xp = xp;
    }
  }
}

function replayRecovery(old, from, goals, factors) {
  const today = old.gameDay;
  const activities = state.activities;
  const orders = state.redemptions;
  const rules = replayRules();
  clearSettlement(from);
  // Temporarily hold future earnings out of peak, checkpoint and egg calculations.
  const earnings = new Map();
  for (let d = from; d <= today; d = dayAdd(d, 1)) {
    earnings.set(d, directXP(d));
    state.extraXP = roundXP(state.extraXP - earnings.get(d));
  }
  restoreOpening(old, from);
  for (const a of activities) {
    const changes = state.logs.filter((l) => l.activity === a.id && l.date >= from);
    a.carry -= changes.reduce((n, l) => n + (l.carryDelta ?? 0), 0);
    a.carry = Math.max(0, Math.min(a.step - 1, a.carry));
  }
  for (let date = from; date <= today; date = dayAdd(date, 1)) {
    const close = old.recovery.closes[date];
    const config = old.recovery.closes[close?.rulesDate]?.rules ?? rules;
    for (const a of activities) {
      const settings = config.find((x) => x.id === a.id);
      if (!settings) a.archived = true;
      else
        for (const key of replayKeys) {
          if (Object.hasOwn(settings, key)) a[key] = settings[key];
          else delete a[key];
        }
    }
    state.gameDay = date;
    state.redemptions = orders.filter((r) => r.date <= date);
    state.extraXP = roundXP(state.extraXP + earnings.get(date));
    if (date === from && recovering(date))
      state.collapse.until = collapseEnd(state.collapse.events.at(-1).date);
    const factor = xpFactor(date);
    correctDirectXP(date, factors.get(date), factor, goals.get(date));
    syncHighest(date);
    if (date === today) break;
    state.allowance = date === from && close ? close.allowance : latePhase() ? 240 : 360;
    const retained = old.retainedQualifications?.[date] ? old.journey.continuity.days[date] : [];
    closeDay(date, close?.logged ?? true, {
      used: close?.used ?? timeFor(ENT, date),
      retained,
      unprotected: !!old.recovery.days[date] && !recoveryDay(date),
    });
  }
  for (const a of activities) delete a.repriceCarry;
  state.redemptions = orders;
  state.highest = Math.max(old.highest, state.highest);
  state.allowance = latePhase() ? 240 : 360;
  // Never revoke a completed purchase when a corrected event moves in time.
  let excess = state.collapse.lostEggs + spent() - (state.highest - START);
  for (const event of [...state.collapse.events].reverse()) {
    if (excess <= 0) break;
    const restored = Math.min(excess, event.lostEggs);
    event.lostEggs -= restored;
    state.collapse.lostEggs -= restored;
    excess -= restored;
  }
}
