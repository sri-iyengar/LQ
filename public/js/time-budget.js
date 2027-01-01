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

function editTime(id, minutes, note, bankExtra, study) {
  const log = state.logs.find((entry) => entry.id === id);
  if (!log || !canEditTime(log) || !Number.isInteger(minutes) || minutes < 0 || minutes > 1440)
    return false;
  if (isProductive(log.activity) && !log.journalTime) {
    if (log.cleanBank < 0 && minutes) return false;
    if (
      study !== undefined &&
      !validStudyTag(
        state.activities.find((a) => a.id === log.activity),
        study || undefined,
      )
    )
      return false;
    if (minutes === log.minutes && !log.cleanBank && !bankExtra)
      return study === undefined || relabelStudy(log, study || undefined);
    // Reconstruct the open day's starting carry. Never rewrite a settled session.
    const activity = state.activities.find((a) => a.id === log.activity);
    if (!activity || activity.archived || !activity.rate) return false;
    const sessions = state.logs.filter((l) => l.activity === log.activity && l.date === log.date);
    const carry = startingCarry(activity, sessions, xpFactor());
    if (!Number.isInteger(carry) || carry < 0 || carry >= activity.step) return false;
    activity.carry = carry;
    const earlier = [];
    const cleaning = isCleaning(activity);
    let balance = cleaning
      ? cleaningBank(activity).balance - sessions.reduce((n, l) => n + (l.cleanBank || 0), 0)
      : 0;
    let remaining = activity.minimum;
    for (const session of sessions) {
      const duration = session === log ? minutes : session.minutes;
      // Rebuild the open day's transfers alongside its awards. Never create
      // new withdrawals or increase a different session's deposit.
      let transfer = 0;
      if (cleaning) {
        if (session.cleanBank < 0) {
          if (session !== log) transfer = -Math.min(remaining, -session.cleanBank);
        } else {
          const requested =
            session === log && bankExtra !== undefined
              ? bankExtra
                ? duration
                : 0
              : session.cleanBank || 0;
          transfer = Math.max(
            0,
            Math.min(requested, duration - remaining, CLEAN_BANK_LIMIT - balance),
          );
        }
        balance += transfer;
        remaining = Math.max(0, remaining - duration + transfer);
        if (transfer) session.cleanBank = transfer;
        else delete session.cleanBank;
      }
      const award =
        duration || transfer
          ? scoreMinutes(
              activity,
              log.date,
              duration - transfer,
              xpFactor(),
              earlier,
              activity.carry,
            )
          : { xp: 0, carryDelta: 0 };
      applyTimedAward(activity, award, session.xp);
      Object.assign(session, award, { minutes: duration });
      if (duration || transfer) earlier.push(session);
      else if (session !== log) state.logs.splice(state.logs.indexOf(session), 1);
    }
  }
  if (minutes) {
    log.minutes = minutes;
    if (study) log.study = study;
    else if (study === "") delete log.study;
    if (log.activity === LIFE && typeof note === "string") log.note = note.slice(0, 300);
  } else state.logs.splice(state.logs.indexOf(log), 1);
  if (isProductive(log.activity) && !log.journalTime) {
    const activity = state.activities.find((a) => a.id === log.activity);
    if (activity.schedule === "stretch") {
      if (activity.activation === gameDay() && timeFor(activity.id, gameDay()) < activity.minimum)
        activity.activation = activity.starts = null;
      else activateTimedQuest(activity, gameDay(), 0);
    }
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
  if (log.cleanBank < 0) {
    openDialog(`<h2>Return ${-log.cleanBank} min to the Cleaning Bank?</h2>
      <p class="muted">Today’s XP and cleaning requirement will update.</p>
      <div class="form-actions"><button id="keepCleaning">Cancel</button>
      <button class="primary" id="returnCleaning">Return minutes</button></div>`);
    $("keepCleaning").onclick = closeDialog;
    $("returnCleaning").onclick = () => {
      if (editTime(id, 0)) closeDialog();
    };
    return;
  }
  const life = log.activity === LIFE;
  const study = state.activities.some((a) => a.id === log.activity && a.schedule === "study");
  const cleaning = isCleaning(state.activities.find((a) => a.id === log.activity));
  openDialog(`<h2>Edit ${life ? "Life" : "session"} · ${esc(log.date)}</h2>
    <form id="editTimeForm">${study ? studyFields("editStudy") : ""}${durationField("editMinutes", "Duration")}
    ${cleaning ? '<label><input type="checkbox" id="editBank"> Bank extra minutes after the daily minimum</label>' : ""}
    ${life ? '<div class="field"><label for="editLifeNote">Note (optional)</label><input id="editLifeNote" maxlength="300" placeholder="Add a note"></div>' : ""}
    <p class="muted" id="timeEditHint">${log.journalTime ? "Changing or deleting time leaves the Journaling checkbox unchanged." : life ? "Life counts toward your time budget only." : isProductive(log.activity) ? "This updates today's activity XP and minutes." : "Closed penalties and the entertainment bank stay unchanged."}</p>
    <div class="form-actions"><button class="primary" type="submit">Save</button>
    <button class="danger" id="removeSession" type="button">Delete</button></div></form>`);
  const readStudy = study ? bindStudy("editStudy", log.study) : null;
  bindDuration("editMinutes", log.minutes);
  if (cleaning) $("editBank").checked = log.cleanBank > 0;
  if (life) $("editLifeNote").value = log.note;
  function apply(minutes) {
    if (
      editTime(
        id,
        minutes,
        life ? $("editLifeNote").value : undefined,
        cleaning ? $("editBank").checked : undefined,
        readStudy ? readStudy() || "" : undefined,
      )
    )
      closeDialog();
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
