"use strict";
// Settle each completed day before advancing the date.
function closeDay(date, loggedDay) {
  let penalized = false;
  settleCare(date);
  if (loggedDay) {
    const entertainment = entSettlement();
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
      const start = [activity.starts, activity.activation, state.journey.start].sort().at(-1),
        interval = Math.max(1, activity.target),
        idle = idleRun(
          date,
          (x) => did(activity, x),
          start,
          (d) => questFrozen(d, activity.id),
        );
      if (idle >= interval && idle % interval === 0) {
        adjust(date, activity.name + " · missed " + interval + "-day interval", -1, activity);
        addAttr(date, "END", -0.25, activity.name + " · consistency missed");
        penalized = true;
      }
    }
  }
  settleAttributes(date, penalized);
  syncHighest(date);
  settleCollapse(date);
}

function advanceDay(to = day()) {
  if (to <= gameDay()) return false;
  if (state.timer) return false;
  const start = gameDay();
  for (let date = start; date < to; date = dayAdd(date, 1)) closeDay(date, date === start);
  state.gameDay = to;
  state.allowance = latePhase() ? 240 : 360;
  save();
  render();
  return true;
}
