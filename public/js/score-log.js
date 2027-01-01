"use strict";

// Read the existing records instead of maintaining another copy of the scores.
// An activity's current XP already includes its penalties. Start with sessions
// here so each deduction appears only once, from the adjustments list.
function scoreDays(dateFilter = "", type = "") {
  const days = new Map();
  function record(date, unit, amount, reason) {
    if (!amount || (dateFilter && date !== dateFilter)) return;
    if (!days.has(date)) days.set(date, { date, totals: new Map(), entries: [] });
    const { totals, entries } = days.get(date);
    const total = (totals.get(unit) || 0) + amount;
    totals.set(unit, unit === "XP" ? roundXP(total) : roundAttribute(total));
    entries.push({ unit, amount, reason });
  }

  if (type !== "attr") {
    const names = new Map(state.activities.map((activity) => [activity.id, activity.name]));
    for (const session of state.logs) {
      if (!session.xp) continue;
      const activity = names.get(session.activity) || "Activity";
      const effort = session.journal
        ? "Completed"
        : session.steps === undefined
          ? duration(session.minutes)
          : fmt(session.steps) + " steps";
      const description =
        session.cleanBank < 0
          ? bankDescription(session.cleanBank)
          : effort + (session.cleanBank ? " · " + bankDescription(session.cleanBank) : "");
      record(session.date, "XP", session.xp, activity + " · " + description);
    }
    for (const { date, label, xp, wearReason, reversed } of state.adjustments) {
      if (reversed) continue;
      const wear =
        label === WEAR_XP_LABEL && (wearReason || WEAR_RULES[careRecord(date).wear]?.label);
      record(date, "XP", xp, wear ? "Invisalign · " + wear : label);
    }
  }
  if (type !== "xp") {
    for (const { date, attr, points, label, reversed } of state.attrChanges)
      if (!reversed) record(date, attr, points, label);
    for (const award of dailyEffort(gameDay()))
      record(gameDay(), "PER", award.points, award.label + " · pending");
  }
  return [...days.values()].sort((a, b) => b.date.localeCompare(a.date));
}

function scoreBadge(unit, amount) {
  const sign = amount > 0 ? "+" : "";
  const tone = amount < 0 ? "loss" : amount > 0 ? "gain" : "";
  return `<span class="score-value ${tone}">${sign}${fmt(amount)} ${esc(unit)}</span>`;
}

let scoreDayLimit = 5;
function renderScoreLog() {
  const days = scoreDays($("scoreDate").value, $("scoreType").value);
  $("moreScores").hidden = days.length <= scoreDayLimit;
  $("scoreLog").innerHTML =
    days
      .slice(0, scoreDayLimit)
      .map(({ date, totals, entries }, index) => {
        const badges = [...totals].map(([unit, amount]) => scoreBadge(unit, amount)).join("");
        const rows = entries
          .map(
            ({ reason, unit, amount }) =>
              `<li><span>${esc(reason)}</span>${scoreBadge(unit, amount)}</li>`,
          )
          .join("");
        return `<details class="score-day" ${index === 0 ? "open" : ""}>
      <summary>${esc(date)}<span class="score-totals">${badges}</span></summary>
      <button class="quiet" data-pastdate="${esc(date)}">Open this day</button>
      <ul>${rows}</ul></details>`;
      })
      .join("") || '<div class="empty">No scores recorded for this selection.</div>';
}
