"use strict";
// Settle each completed day before advancing the date.
function closeDay(date, loggedDay, replay = null) {
  const used = replay?.used ?? timeFor(ENT, date);
  rememberClose(date, loggedDay, used);
  let penalized = false;
  if (!replay) settleCare(date);
  else {
    // Preserve direct awards. Removing protection also restores logged care costs.
    if (state.attrChanges.some(e => e.date === date && e.attr === "WIL" && e.points > 0))
      creditPerseverance(date, "WIL");
    const points = carePoints(date);
    if (replay.unprotected && wearXP(points) < 0) adjust(date, WEAR_XP_LABEL, wearXP(points));
    for (const point of points)
      if (point.p < 0 && (replay.unprotected || point.label.includes(" · missed ")))
        addAttr(date, point.attr ?? "CHA", point.p, point.label);
  }
  if (recoveryDay(date)) {
    for (const a of active())
      if (a.schedule === "exercise" && did(a, date)) settleExercise(a, date);
    settleAttributes(date, false, replay?.retained);
    syncHighest(date);
    return;
  }
  if (loggedDay) {
    const hours = state.entertainmentDays?.find(c => c.date === date)?.hours || 0;
    const entertainment = entSettlement(hours, used);
    state.bank = entertainment.bank;
    adjust(date, "Entertainment exceeded allowance", -entertainment.penalty);
    if (entertainment.penalty) penalized = true;
    if (!frozen(date)) state.overflow = 0;
  }
  for (const activity of state.activities) {
    if (
      activity.archived ||
      activity.rule === "none" ||
      activity.starts === null ||
      activity.activation === null ||
      date < activity.starts ||
      date < activity.activation
    )
      continue;
    if (officeDayOff(activity, date)) continue;
    if (questFrozen(date, activity.id) && !did(activity, date)) continue;
    if (activity.schedule === "exercise") {
      if (settleExercise(activity, date)) penalized = true;
      continue;
    }

    if (activity.schedule === "walking") {
      if (!did(activity, date)) {
        const goal = walkingProgress(activity, date).goal;
        adjust(date, "Walking · " + fmt(goal) + " steps not reached", -1, activity);
        addAttr(date, "STR", -0.25, "Walking · target missed");
        penalized = true;
      }
      continue;
    }
    if (usesRollingMisses(activity)) {
      const misses = recentMisses(activity, date);
      delete activity.unpairedMiss;
      activity.missedDates = misses;
      if (did(activity, date)) continue;
      misses.push(date);
      const penalty = rollingPenalty(activity, misses.length);
      if (penalty) {
        const reason =
          activity.name +
          " · " +
          penalty.label +
          " · " +
          misses.length +
          " misses in 7 days from " +
          misses[0];
        adjust(date, reason, -penalty.xp, activity);
        addAttr(date, "END", -penalty.end, reason);
        penalized = true;
      }
      continue;
    }
    if (activity.rule === "gap") {
      const interval = Math.max(1, activity.target),
        idle = gapDays(activity, date);
      const penalty = gapPenalty(idle, interval, activity);
      if (penalty) {
        adjust(date, activity.name + " · missed " + interval + "-day interval", -penalty.xp, activity);
        addAttr(date, "END", -penalty.end, activity.name + " · consistency missed");
        penalized = true;
      }
    }
  }
  settleAttributes(date, penalized, replay?.retained);
  syncHighest(date);
  settleCollapse(date);
}

function settleThrough(to) {
  const start = gameDay();
  for (let date = start; date < to; date = dayAdd(date, 1)) closeDay(date, date === start);
}

// Run the actual settlement on a disposable copy. No saves or level celebrations.
function previewDayChange(to) {
  const original = state,
    celebration = pendingLevelUp,
    initial = xpTotal();
  try {
    state = JSON.parse(JSON.stringify(original));
    settleThrough(to);
    const changes = [];
    for (const { date, label, xp } of state.adjustments.slice(original.adjustments.length)) {
      const reason =
        label === WEAR_XP_LABEL
          ? "Invisalign · " + (WEAR_RULES[careRecord(date).wear]?.label || "Wear")
          : label.replace(" · Mild penalty · ", " · ").replace(" · Heavy penalty · ", " · ");
      changes.push({ date, label: reason, amount: xp, unit: "XP" });
    }
    for (const { date, label, points, attr } of state.attrChanges.slice(
      original.attrChanges.length,
    )) {
      if (points < 0) changes.push({ date, label, amount: points, unit: attr });
    }
    return {
      changes,
      total: xpTotal(),
      delta: roundXP(xpTotal() - initial),
      bank: state.bank,
      collapses: state.collapse.events.slice(original.collapse.events.length),
    };
  } finally {
    state = original;
    pendingLevelUp = celebration;
  }
}

function advanceDay(to = day()) {
  if (to <= gameDay()) return false;
  if (state.timer) return false;
  settleThrough(to);
  state.gameDay = to;
  state.allowance = latePhase() ? 240 : 360;
  save();
  render();
  return true;
}
