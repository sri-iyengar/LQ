"use strict";

const ACCOUNTABLE_MINUTES = (24 - 8) * 60;

// Timer sessions have absolute start times, even if the game day spans midnight.
// Manual entries have no known interval and can only be added as durations.
function timeBudget(date) {
  let manual = 0;
  const intervals = [];
  for (const log of state.logs) {
    if (log.date !== date || !log.minutes || log.steps !== undefined) continue;
    if (log.started === undefined) manual += log.minutes;
    else intervals.push([log.started, log.started + log.minutes * 60000]);
  }
  intervals.sort((a, b) => a[0] - b[0]);
  let covered = 0,
    end = 0;
  for (const [start, stop] of intervals) {
    covered += Math.max(0, stop - Math.max(start, end));
    end = Math.max(end, stop);
  }
  const used = manual + Math.round(covered / 60000);
  return {
    used,
    remaining: Math.max(0, ACCOUNTABLE_MINUTES - used),
    excess: Math.max(0, used - ACCOUNTABLE_MINUTES),
  };
}

function budgetRemainingText(budget) {
  return (
    duration(budget.remaining) +
    " unaccounted" +
    (budget.excess ? " · " + duration(budget.excess) + " over budget" : "")
  );
}
function budgetText(budget) {
  return duration(budget.used) + " / 16h accounted · " + budgetRemainingText(budget);
}
function renderTimeBudget(date) {
  const budget = timeBudget(date);
  $("budgetRemaining").textContent = budgetRemainingText(budget);
  $("budgetUsed").textContent = duration(budget.used) + " / 16h accounted · 8h reserved for rest";
  $("budgetFill").style.width = (100 * budget.remaining) / ACCOUNTABLE_MINUTES + "%";
  $("lifeTime").textContent = "Life · " + duration(timeFor(LIFE, date)) + " · Time only";
}

function canEditTime(log) {
  return log.steps === undefined && (!isProductive(log.activity) || log.date === gameDay());
}

function editTime(id, minutes) {
  const log = state.logs.find((entry) => entry.id === id);
  if (!log || !canEditTime(log) || !Number.isInteger(minutes) || minutes < 0 || minutes > 1440)
    return false;
  if (isProductive(log.activity)) {
    // Reconstruct the open day's starting carry. Never rewrite a settled session.
    const activity = state.activities.find((a) => a.id === log.activity);
    if (!activity || activity.archived || !activity.rate) return false;
    const sessions = state.logs.filter((l) => l.activity === log.activity && l.date === log.date);
    const rate = activity.rate * xpFactor();
    let carry = activity.carry;
    for (const session of sessions) carry += (session.xp / rate) * activity.step - session.minutes;
    if (!Number.isInteger(carry) || carry < 0 || carry >= activity.step) return false;
    for (const session of sessions) {
      const total = carry + (session === log ? minutes : session.minutes);
      const xp = Math.floor(total / activity.step) * rate;
      const delta = xp - session.xp;
      activity.xp += delta;
      activity.lifetimeXp += delta;
      session.xp = xp;
      carry = total % activity.step;
    }
    activity.carry = carry;
  }
  if (minutes) log.minutes = minutes;
  else state.logs.splice(state.logs.indexOf(log), 1);
  if (isProductive(log.activity)) {
    const activity = state.activities.find((a) => a.id === log.activity);
    activity.last =
      state.logs
        .filter((l) => l.activity === activity.id)
        .map((l) => l.date)
        .sort()
        .at(-1) ?? null;
    if (!activity.last && activity.schedule === "exercise" && state.exercise.start === gameDay()) {
      activity.activation = activity.starts = state.exercise.start = null;
      if (state.exercise.history.length > 1 && state.exercise.history.at(-1).date === gameDay())
        state.exercise.history.pop();
    }
    syncHighest();
  }
  save();
  render();
  return true;
}

function timeDialog(id) {
  const log = state.logs.find((l) => l.id === id);
  if (!log || !canEditTime(log)) return;
  openDialog(`<h2>Edit session · ${esc(log.date)}</h2>
    <form id="editTimeForm"><label>Minutes<input type="number" id="editMinutes" min="1" max="1440" value="${log.minutes}" required></label>
    <p class="muted" id="timeEditHint">${isProductive(log.activity) ? "This updates today's activity XP and minutes." : "Closed penalties and the entertainment bank stay unchanged."}</p>
    <div class="form-actions"><button class="primary" type="submit">Save</button>
    <button class="danger" id="removeSession" type="button">Delete</button></div></form>`);
  function apply(minutes) {
    if (editTime(id, minutes)) closeDialog();
    else
      $("timeEditHint").textContent =
        "This edit would change previously settled XP. No changes saved.";
  }
  $("editTimeForm").onsubmit = (e) => {
    e.preventDefault();
    apply(Number($("editMinutes").value));
  };
  $("removeSession").onclick = () => {
    if (confirm("Delete this session?")) apply(0);
  };
}
