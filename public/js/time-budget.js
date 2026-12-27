"use strict";

const ACCOUNTABLE_MINUTES = (24 - 8) * 60;

// Units are only a display choice. Game logic and saved records use whole minutes.
function durationField(key, label) {
  return `<label for="${key}">${esc(label)}</label>
    <div class="duration-field">
      <input type="number" id="${key}" inputmode="decimal" placeholder="0">
      <select id="${key}Unit" aria-label="${esc(label)} unit">
        <option value="min">Minutes</option><option value="hr">Hours</option>
      </select>
    </div>`;
}
function durationMinutes(key) {
  const value = Number($(key).value);
  return $(key + "Unit").value === "hr" ? Math.round(value * 60) : value;
}
function bindDuration(
  key,
  initial,
  { saved, hours = false, onChange = () => {}, onUnit = () => {} } = {},
) {
  const input = $(key),
    unit = $(key + "Unit");
  const min = saved ?? 1,
    max = (saved ?? 0) + 1440;
  input.required = min > 0;
  let inHours = hours;
  let priorMinutes = "";
  function show(minutes, asHours) {
    inHours = asHours;
    unit.value = asHours ? "hr" : "min";
    input.min = asHours ? min / 60 : min;
    input.max = asHours ? max / 60 : max;
    input.step = asHours ? "any" : "1";
    // Only prefill hours that convert exactly in at most two decimal places.
    // Switching back without typing restores the original minute count.
    priorMinutes = asHours && minutes % 3 !== 0 ? minutes : "";
    input.placeholder = asHours ? "Enter hours" : "0";
    input.value = minutes === "" || priorMinutes !== "" ? "" : asHours ? minutes / 60 : minutes;
    onUnit(asHours);
    onChange();
  }
  unit.onchange = () => {
    const minutes =
      input.value === "" ? priorMinutes : Math.round(Number(input.value) * (inHours ? 60 : 1));
    show(minutes, unit.value === "hr");
  };
  input.oninput = () => {
    priorMinutes = "";
    onChange();
  };
  show(initial, hours);
}

// Timer sessions have absolute start times, even if the game day spans midnight.
// Manual entries have no known interval and can only be added as durations.
function timeBudget(date, logs = state.logs) {
  let manual = 0;
  const intervals = [];
  for (const log of logs) {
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
  $("fillLife").disabled = !budget.remaining;
  $("fillLife").textContent = budget.remaining
    ? "Add remaining " + duration(budget.remaining) + " to Life"
    : "No time remaining";
  const sessions = state.logs.filter((log) => log.date === date && log.activity === LIFE);
  $("lifeTime").textContent =
    "Life sessions (" +
    sessions.length +
    ") · " +
    duration(timeFor(LIFE, date)) +
    (sessions.length ? " · View & edit" : " · Time only");
  $("lifeSessions").innerHTML = sessions.length
    ? sessions.reverse().map(sessionRow).join("")
    : '<p class="muted">No Life sessions for this date. Choose + Life to add one.</p>';
}

function canEditTime(log) {
  if (log.journalTime) return log.date === gameDay();
  if (
    log.journal ||
    state.activities.some((a) => a.id === log.activity && a.schedule === "journal")
  )
    return false;
  return log.steps === undefined && (!isProductive(log.activity) || log.date === gameDay());
}

function editTime(id, minutes, note) {
  const log = state.logs.find((entry) => entry.id === id);
  if (!log || !canEditTime(log) || !Number.isInteger(minutes) || minutes < 0 || minutes > 1440)
    return false;
  if (isProductive(log.activity) && !log.journalTime) {
    if (minutes === log.minutes) return true;
    // Reconstruct the open day's starting carry. Never rewrite a settled session.
    const activity = state.activities.find((a) => a.id === log.activity);
    if (!activity || activity.archived || !activity.rate) return false;
    const sessions = state.logs.filter((l) => l.activity === log.activity && l.date === log.date);
    const carry = startingCarry(activity, sessions, xpFactor());
    if (!Number.isInteger(carry) || carry < 0 || carry >= activity.step) return false;
    activity.carry = carry;
    const earlier = [];
    for (const session of sessions) {
      const duration = session === log ? minutes : session.minutes;
      const award = duration
        ? scoreMinutes(activity, log.date, duration, xpFactor(), earlier, activity.carry)
        : { xp: 0, carryDelta: 0 };
      applyTimedAward(activity, award, session.xp);
      Object.assign(session, award, { minutes: duration });
      if (duration) earlier.push(session);
    }
  }
  if (minutes) {
    log.minutes = minutes;
    if (log.activity === LIFE && typeof note === "string") log.note = note.slice(0, 300);
  } else state.logs.splice(state.logs.indexOf(log), 1);
  if (isProductive(log.activity) && !log.journalTime) {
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
  const life = log.activity === LIFE;
  openDialog(`<h2>Edit ${life ? "Life" : "session"} · ${esc(log.date)}</h2>
    <form id="editTimeForm">${durationField("editMinutes", "Duration")}
    ${life ? '<div class="field"><label for="editLifeNote">Note (optional)</label><input id="editLifeNote" maxlength="300" placeholder="Add a note"></div>' : ""}
    <p class="muted" id="timeEditHint">${log.journalTime ? "Changing or deleting time leaves the Journaling checkbox unchanged." : life ? "Life counts toward your time budget only." : isProductive(log.activity) ? "This updates today's activity XP and minutes." : "Closed penalties and the entertainment bank stay unchanged."}</p>
    <div class="form-actions"><button class="primary" type="submit">Save</button>
    <button class="danger" id="removeSession" type="button">Delete</button></div></form>`);
  bindDuration("editMinutes", log.minutes);
  if (life) $("editLifeNote").value = log.note;
  function apply(minutes) {
    if (editTime(id, minutes, life ? $("editLifeNote").value : undefined)) closeDialog();
    else
      $("timeEditHint").textContent =
        "This edit would change previously settled XP. No changes saved.";
  }
  $("editTimeForm").onsubmit = (e) => {
    e.preventDefault();
    const minutes = durationMinutes("editMinutes");
    if (minutes > 0) apply(minutes);
  };
  $("removeSession").onclick = () => {
    if (confirm("Delete this session?")) apply(0);
  };
}
