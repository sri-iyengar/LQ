"use strict";

// A cleaning deposit retains actual minutes. A withdrawal adds zero.
// XP caps, carry, and recovery never change the amount of work recorded.
function effortAward(a, date) {
  const block = perseveranceBlock(a);
  if (date < state.perStart || !block) return null;
  const walking = a.schedule === "walking";
  const sessions = state.logs.filter((l) => l.activity === a.id && l.date === date);
  if (!sessions.length) return null;
  const rule = requirements(a, date);
  if (rule.sessions > 1 && !meetsTimedMinimum(rule, sessions)) return null;
  const actual = sessions.reduce((n, l) => n + (walking ? l.steps || 0 : l.minutes), 0);
  const extra = actual - rule.min * rule.sessions;
  const blocks = Math.floor(extra / block);
  if (blocks < 1) return null;
  return {
    perActivity: a.id,
    points: roundAttribute(blocks * PER_BLOCK),
    label: a.name + " · " + fmt(extra) + (walking ? " extra steps" : " extra min"),
  };
}

function dailyEffort(date) {
  if (date !== gameDay()) return state.attrChanges.filter((e) => e.date === date && e.perActivity);
  return state.activities.map((a) => effortAward(a, date)).filter(Boolean);
}

// Settle once per activity. Late entries credit only the unpaid difference.
function settleEffort(a, date) {
  const award = effortAward(a, date);
  if (!award) return;
  const paid = state.attrChanges.find((e) => e.date === date && e.perActivity === a.id);
  if (!paid) {
    addAttr(date, "PER", award.points, award.label, { perActivity: a.id });
  } else if (award.points > paid.points) {
    state.attrScores.PER = roundAttribute(state.attrScores.PER + award.points - paid.points);
    Object.assign(paid, award);
  }
}

// Use positive awards, not current balances. A penalty cannot erase progress
// or cause a previously paid milestone to be claimed a second time.
function perseveranceProgress(source, through = gameDay()) {
  let gained = 0,
    paid = 0;
  for (const entry of state.attrChanges) {
    if (entry.date > through || entry.date < state.perStart) continue;
    if (entry.attr === source && entry.points > 0) gained += entry.points;
    if (entry.perSource === source) paid += entry.points;
  }
  const earned = roundAttribute(gained);
  return {
    partial: roundAttribute(earned % 1),
    due: roundAttribute(Math.floor(earned) * PER_ATTRIBUTE - paid),
  };
}

function creditPerseverance(date, source) {
  const { due } = perseveranceProgress(source, date > gameDay() ? date : gameDay());
  if (due > 0) addAttr(date, "PER", due, source + " · full points earned", { perSource: source });
}
