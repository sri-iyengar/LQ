"use strict";
// Activity targets, attributes, walking, exercise and logging.
const duration = (m) => Math.floor(m / 60) + "h" + (m % 60 ? " " + (m % 60) + "m" : "");
const timeFor = (id, d) =>
  state.logs.reduce((n, l) => n + (l.activity === id && l.date === d ? l.minutes : 0), 0);

const stepTotal = (id, d) =>
  state.logs.reduce((n, l) => n + (l.activity === id && l.date === d ? l.steps || 0 : 0), 0);
function requirements(a, d) {
  const age = a.activation === null ? 0 : Math.max(0, diff(d, a.activation));
  let min = a.minimum,
    stretch = a.stretch,
    sessions = 1;
  if (a.schedule === "walking") {
    min = 6000;
    stretch = 8000;
  }
  if (a.schedule === "exercise") {
    const hist = state.exercise.history.filter((x) => x.date <= d);
    min = STAGES[hist.at(-1)?.stage || 0].min;
    stretch = 2 * min;
  }
  if (a.schedule === "study") {
    min = age < 30 ? 30 : age < 60 ? 45 : age < 90 ? 60 : age < 120 ? 90 : 120;
    stretch = Math.ceil(min * 1.5);
  }
  if (a.schedule === "meditation") {
    min = age < 30 ? 10 : age < 60 ? 15 : age < 90 ? 20 : age < 120 ? 15 : 20;
    sessions = age < 90 ? 1 : 2;
    stretch = sessions === 1 ? 2 * min : sessions * min + 10;
  }
  return { min, stretch, sessions };
}
function did(a, d) {
  if (a.activation === null || d < a.activation) return false;
  const r = requirements(a, d);
  if (a.schedule === "walking") return stepTotal(a.id, d) >= r.min;
  if (r.sessions > 1)
    return (
      state.logs.filter((l) => l.activity === a.id && l.date === d && l.minutes >= r.min).length >=
      r.sessions
    );
  return timeFor(a.id, d) >= r.min;
}
function exceeded(a, d) {
  const r = requirements(a, d);
  return (
    r.stretch > 0 &&
    did(a, d) &&
    (a.schedule === "walking" ? stepTotal(a.id, d) : timeFor(a.id, d)) >= r.stretch
  );
}
function minLabel(a, d) {
  const r = requirements(a, d);
  return a.schedule === "walking"
    ? fmt(r.min) + " steps"
    : r.sessions > 1
      ? r.sessions + " × " + r.min + " min"
      : a.step === 60
        ? duration(r.min)
        : r.min + " min";
}
function addAttr(date, attr, points, label) {
  if (!points) return;
  state.attrScores[attr] = Math.round((state.attrScores[attr] + points) * 100) / 100;
  state.attrChanges.push({ date, attr, points, label });
}

function qualifying(d) {
  return active().filter((a) => did(a, d));
}
function attributeProjection(d) {
  const scores = { ...state.attrScores },
    q = qualifying(d);
  if (d < state.attrStart) return scores;
  for (const k of new Set(q.map((a) => a.attr)))
    if ((state.qualDays[k] + 1) % 10 === 0) scores[k]++;
  if (q.length >= 2 && (state.journey.endDays + 1) % 10 === 0) scores.END++;
  if (q.some((a) => exceeded(a, d)) && (state.journey.willDays + 1) % 10 === 0) scores.WIL++;
  scores.CHA = Math.round((scores.CHA + careCHA(carePoints(d))) * 100) / 100;
  return scores;
}
function settleAttributes(d, penalized) {
  if (d < state.attrStart) return;
  const q = qualifying(d);
  for (const k of new Set(q.map((a) => a.attr))) {
    state.qualDays[k]++;
    if (state.qualDays[k] % 10 === 0) addAttr(d, k, 1, "10 qualifying " + k + " days");
  }
  if (q.length >= 2 && !penalized) {
    state.journey.endDays++;
    if (state.journey.endDays % 10 === 0) addAttr(d, "END", 1, "10 consistency days");
  }
  if (q.some((a) => exceeded(a, d))) {
    state.journey.willDays++;
    if (state.journey.willDays % 10 === 0) addAttr(d, "WIL", 1, "10 days beyond commitment");
  }
}

function walkingXP(total) {
  return total < 6000 ? 0 : 1 + Math.floor((total - 6000) / 1000) * 0.5;
}
function logSteps(a, total) {
  if (!a || a.archived || !Number.isInteger(total) || total < 0 || total > 100000) return false;
  total = Math.floor(total / 1000) * 1000;
  if (total < 6000) total = 0;
  if (a.activation === null) a.activation = gameDay();
  const old = state.logs.find(
      (l) => l.activity === a.id && l.date === gameDay() && l.steps !== undefined,
    ),
    newXP = walkingXP(total) * xpFactor(),
    earned = newXP - (old?.xp || 0);
  a.xp += earned;
  a.lifetimeXp += earned;
  if (total >= 6000) a.last = gameDay();
  if (old) {
    old.steps = total;
    old.xp = newXP;
  } else if (total)
    state.logs.push({
      id: uid(),
      activity: a.id,
      date: gameDay(),
      steps: total,
      minutes: 0,
      xp: newXP,
      note: "Daily step band",
    });
  syncHighest();
  save();
  render();
  return true;
}

function countWeek(a, d) {
  const start = sunday(d);
  let n = 0;
  for (let i = 0; i < 7; i++) if (did(a, dayAdd(start, i))) n++;
  return n;
}
function streak(a, d) {
  let n = 0;
  for (let i = 0; i < 3650 && did(a, dayAdd(d, -i)); i++) n++;
  return n;
}
function entSettlement() {
  const used = timeFor(ENT, gameDay()),
    limit = state.allowance,
    available = limit + state.bank,
    excess = Math.max(0, used - available),
    rate = limit === 240 ? 2 : 1;
  return {
    used,
    available,
    excess,
    bank: Math.min(600, Math.max(0, available - used)),
    overflow: Math.max(0, available - used - 600),
    penalty: gameDay() < state.penaltyStart ? 0 : Math.floor(excess / 60) * rate,
  };
}

function rollingExercise(a, d) {
  let n = 0;
  for (let i = 0; i < 7; i++) if (did(a, dayAdd(d, -i))) n++;
  return n;
}
function changeStage(stage, date) {
  const e = state.exercise;
  e.stage = stage;
  e.qualified = 0;
  e.start = date;
  e.history.push({ date, stage });
  e.penalties = [];
}
function settleExercise(a, d) {
  const e = state.exercise;
  if (a.activation === null || d < a.activation || a.starts === null || d < a.starts) return false;
  if (e.start === null) {
    e.start = a.activation;
    e.history.push({ date: a.activation, stage: e.stage });
  }
  const stage = STAGES[e.stage],
    last = e.penalties.at(-1);
  if (
    d >= state.penaltyStart &&
    diff(d, e.start) >= 6 &&
    rollingExercise(a, d) < stage.target &&
    (!last || diff(d, last) >= 3)
  ) {
    adjust(d, a.name + " · rolling shortfall", -1, a);
    addAttr(d, "END", -0.25, a.name + " · consistency missed");
    e.qualified = 0;
    e.penalties.push(d);
    if (e.stage > 0 && e.penalties.filter((x) => diff(d, x) < 30).length >= 3)
      changeStage(e.stage - 1, dayAdd(d, 1));
    return true;
  }
  if (did(a, d)) {
    e.qualified++;
    if (stage.promote && e.qualified >= stage.promote) changeStage(e.stage + 1, dayAdd(d, 1));
  }
  return false;
}
function logActivity(id, minutes, note = "") {
  if (!Number.isInteger(minutes) || minutes < 1 || minutes > 1440) return false;
  if (id === ENT) {
    state.logs.push({
      id: uid(),
      activity: ENT,
      date: gameDay(),
      minutes,
      xp: 0,
      note: note.slice(0, 300),
    });
    save();
    render();
    notify(duration(minutes) + " entertainment logged");
    return true;
  }
  const a = state.activities.find((a) => a.id === id);
  if (!a || a.archived || a.schedule === "walking") return false;
  if (a.activation === null) a.activation = gameDay();
  const combined = a.carry + minutes,
    earned = Math.floor(combined / a.step) * a.rate * xpFactor();
  a.carry = combined % a.step;
  a.xp += earned;
  a.lifetimeXp += earned;
  a.last = gameDay();
  if (a.starts === null) a.starts = gameDay();
  if (a.schedule === "exercise" && state.exercise.start === null) {
    state.exercise.start = gameDay();
    state.exercise.history.push({ date: gameDay(), stage: state.exercise.stage });
  }
  state.logs.push({
    id: uid(),
    activity: id,
    date: gameDay(),
    minutes,
    xp: earned,
    note: note.slice(0, 300),
  });
  const gained = syncHighest();
  save();
  render();
  notify(
    gained
      ? "Level up! +" + gained + " golden " + (gained === 1 ? "egg" : "eggs")
      : duration(minutes) + " logged · +" + fmt(earned) + " XP",
  );
  return true;
}
