"use strict";
// Activity targets, attributes, walking, exercise and logging.
const duration = (m) => Math.floor(m / 60) + "h" + (m % 60 ? " " + (m % 60) + "m" : "");
const timeFor = (id, d) =>
  state.logs.reduce((n, l) => n + (l.activity === id && l.date === d ? l.minutes : 0), 0);

const stepTotal = (id, d) =>
  state.logs.reduce((n, l) => n + (l.activity === id && l.date === d ? l.steps || 0 : 0), 0);
function requirements(a, d) {
  const age = a.activation === null ? 0 : Math.max(0, activeDistance(d, a.activation));
  let min = a.minimum,
    sessions = 1;
  if (isOffice(a) && d < a.officeMinimumFrom) min = 60;
  if (a.schedule === "walking") {
    min = walkingProgress(a, d).goal;
  }
  if (a.schedule === "exercise") {
    const hist = state.exercise.history.filter((x) => x.date <= d);
    min = STAGES[hist.at(-1)?.stage || 0].min;
  }
  if (a.schedule === "study") {
    min = age < 30 ? 30 : age < 60 ? 45 : age < 90 ? 60 : age < 120 ? 90 : 120;
  }
  if (a.schedule === "meditation") {
    min = age < 30 ? 10 : age < 60 ? 15 : age < 90 ? 20 : age < 120 ? 15 : 20;
    sessions = age < 90 ? 1 : 2;
  }
  return { min, sessions };
}
// Keep completions separate from optional time. A paid legacy session already
// occupies this date's award, even if it earned more than one XP.
function journalAward(a, date) {
  return state.logs.find((l) => l.activity === a.id && l.date === date && l.xp > 0);
}
function journalXP(date) {
  return date === gameDay() ? xpFactor() : pastFactor(date);
}
function setJournal(id, date, checked, finish = finishLog) {
  const a = active().find((x) => x.id === id && x.schedule === "journal");
  const past = date !== gameDay();
  if (!a || (past && !validPast(date))) return false;
  const existing = journalAward(a, date);
  if (checked === !!existing || (!checked && (past || !existing?.journal))) return false;
  const before = past && pastQual(date);
  const delta = checked ? journalXP(date) : -existing.xp;
  if (checked) {
    if (a.activation === null) a.activation = date >= state.journey.start ? date : gameDay();
    if (a.starts === null) a.starts = gameDay();
    if (!a.last || date > a.last) a.last = date;
    state.logs.push({
      id: uid(),
      activity: id,
      date,
      minutes: 0,
      journal: true,
      xp: delta,
      note: "",
    });
  } else {
    state.logs.splice(state.logs.indexOf(existing), 1);
    a.last =
      state.logs
        .filter((l) => l.activity === id && !l.journalTime)
        .map((l) => l.date)
        .sort()
        .at(-1) ?? null;
  }
  a.xp += delta;
  a.lifetimeXp += delta;
  if (past) creditPastQualification(date, before);
  return finish(date, a.name + " · " + signedXP(delta));
}
function logJournalTime(a, date, minutes, note, started, finish = finishLog) {
  const paid = journalAward(a, date);
  if (!paid && !setJournal(a.id, date, true, () => true)) return false;
  state.logs.push({
    id: uid(),
    activity: a.id,
    date,
    minutes,
    started,
    journalTime: true,
    xp: 0,
    note: note.slice(0, 300),
  });
  return finish(
    date,
    duration(minutes) + " logged · " + (paid ? "Already credited" : signedXP(journalXP(date))),
  );
}
function did(a, d) {
  if (a.activation === null || d < a.activation) return false;
  if (a.schedule === "journal") {
    return (
      !!journalAward(a, d) ||
      state.logs.reduce(
        (sum, l) => sum + (l.activity === a.id && l.date === d && !l.journalTime ? l.minutes : 0),
        0,
      ) >= a.minimum
    );
  }
  const r = requirements(a, d);
  if (a.schedule === "walking") return stepTotal(a.id, d) >= r.min;
  return meetsTimedMinimum(
    r,
    state.logs.filter((l) => l.activity === a.id && l.date === d),
  );
}
function meetsTimedMinimum(rule, sessions) {
  if (rule.sessions > 1)
    return sessions.filter((l) => l.minutes >= rule.min).length >= rule.sessions;
  return sessions.reduce((sum, l) => sum + creditedMinutes(l), 0) >= rule.min;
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
function addAttr(date, attr, points, label, details = {}) {
  if (!points || (points < 0 && recoveryDay(date))) return;
  state.attrScores[attr] = roundAttribute(state.attrScores[attr] + points);
  state.attrChanges.push({ date, attr, points, label, ...details });
  if (date >= state.perStart && points > 0 && (attr === "END" || attr === "WIL"))
    creditPerseverance(date, attr);
}

function qualifying(d) {
  return active().filter((a) => did(a, d));
}
function attributeProjection(d) {
  const scores = { ...state.attrScores },
    q = qualifying(d);
  if (d < state.attrStart) return scores;
  if (d === gameDay())
    scores.PER = roundAttribute(scores.PER + dailyEffort(d).reduce((n, e) => n + e.points, 0));
  for (const k of new Set(q.map((a) => a.attr)))
    if ((state.qualDays[k] + 1) % 10 === 0) scores[k]++;
  if (q.length >= 2 && (state.journey.endDays + 1) % 10 === 0) scores.END++;
  for (const award of continuityAwards(d, q)) scores.WIL += award.points;
  const points = carePoints(d);
  for (const attr of ["CHA", "WIL"])
    scores[attr] = roundAttribute(scores[attr] + careAttribute(points, attr));
  return scores;
}
function settleAttributes(d, penalized, retained = []) {
  if (d < state.attrStart) return;
  for (const a of state.activities) settleEffort(a, d);
  const q = qualifying(d);
  for (const a of state.activities)
    if (retained.includes(a.id) && !q.includes(a)) q.push(a);
  for (const k of new Set(q.map((a) => a.attr))) {
    state.qualDays[k]++;
    if (state.qualDays[k] % 10 === 0) addAttr(d, k, 1, "10 qualifying " + k + " days");
  }
  if (q.length >= 2 && !penalized) {
    state.journey.endDays++;
    if (state.journey.endDays % 10 === 0) addAttr(d, "END", 1, "10 consistency days");
  }
  creditContinuity(d, q);
}

// Only earlier dates can raise today's goal. A gap resets the count, never the stage.
function walkingProgress(activity, date) {
  function hasMissBetween(from, to) {
    if (!from || diff(to, from) <= 1) return false;
    for (let d = dayAdd(from, 1); d < to; d = dayAdd(d, 1))
      if (!recoveryDay(d) && !questFrozen(d, activity.id)) return true;
    return false;
  }
  const records = state.logs
    .filter(
      (log) =>
        log.activity === activity.id &&
        log.steps !== undefined &&
        log.date < date &&
        (!activity.activation || log.date >= activity.activation),
    )
    .sort((a, b) => a.date.localeCompare(b.date));
  let stage = 0,
    consecutive = 0,
    previous;
  for (const log of records) {
    if (hasMissBetween(previous, log.date)) consecutive = 0;
    if (log.steps >= WALKING_GOALS[stage]) consecutive++;
    else if (!recoveryDay(log.date) && !questFrozen(log.date, activity.id)) consecutive = 0;
    previous = log.date;
    if (consecutive === WALKING_STREAK_DAYS) {
      stage++;
      consecutive = 0;
      if (stage === WALKING_GOALS.length - 1) break;
    }
  }
  if (hasMissBetween(previous, date)) consecutive = 0;
  return { goal: WALKING_GOALS[stage], next: WALKING_GOALS[stage + 1], consecutive };
}

function walkingBands() {
  const first = WALKING_GOALS[0];
  return Array.from({ length: (100000 - first) / 1000 + 1 }, (_, i) => first + i * 1000);
}

function walkingXP(total, goal) {
  return total < goal ? 0 : 1 + Math.floor((total - goal) / 1000) * 0.5;
}

function walkingBonusLabel(factor) {
  return signedXP(0.5 * factor) + " per additional 1,000 steps above your goal";
}

function updateOpenWalk(activity, entry, total, goal) {
  const xp = walkingXP(total, goal) * xpFactor();
  const change = xp - entry.xp;
  activity.xp += change;
  activity.lifetimeXp += change;
  entry.steps = total;
  entry.xp = xp;
  if (total >= goal) activity.last = gameDay();
  return change;
}

function logSteps(a, total) {
  if (!a || a.archived || !Number.isInteger(total) || total < 0 || total > 100000) return false;
  total = Math.floor(total / 1000) * 1000;
  if (total < WALKING_GOALS[0]) total = 0;
  if (a.activation === null) a.activation = gameDay();
  const goal = walkingProgress(a, gameDay()).goal;
  let entry = state.logs.find(
    (l) => l.activity === a.id && l.date === gameDay() && l.steps !== undefined,
  );
  if (!entry && total) {
    entry = {
      id: uid(),
      activity: a.id,
      date: gameDay(),
      steps: total,
      minutes: 0,
      xp: 0,
      note: "Daily step band",
    };
    state.logs.push(entry);
  }
  if (entry) updateOpenWalk(a, entry, total, goal);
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
  for (let i = 0; i < 3650; i++) {
    const date = dayAdd(d, -i);
    if (did(a, date)) n++;
    else if (!recoveryDay(date)) break;
  }
  return n;
}
function entSettlement(hours = entertainmentPlan(state.entertainmentDays, gameDay()).hours, used = timeFor(ENT, gameDay())) {
  const limit = state.allowance,
    available = hours ? hours * 60 : limit + state.bank,
    excess = Math.max(0, used - available),
    rate = limit === 240 ? 2 : 1;
  if (recoveryDay(gameDay()) || frozen(gameDay()))
    return { used, available, excess: 0, bank: state.bank, overflow: 0, penalty: 0 };
  return {
    used,
    available,
    excess,
    bank: hours ? state.bank : Math.min(600, Math.max(0, available - used)),
    overflow: hours ? 0 : Math.max(0, available - used - 600),
    // Round once on the whole day's overtime, regardless of session count.
    penalty: Math.round((excess * rate * 100) / 60) / 100,
  };
}

const isWeekend = (date) => [0, 6].includes(new Date(date + "T00:00:00Z").getUTCDay());
function officeDayOff(a, date) {
  return isOffice(a) && (isWeekend(date) || !!state.officeHolidays?.includes(date));
}
function gapPenalty(idle, interval, activity) {
  return idle >= interval && (activity.schedule === "journal" || idle % interval === 0) ? { xp: 1, end: 0.25 } : null;
}

function gapDays(a, date) {
  const start = [a.starts, a.activation, state.journey.start].sort().at(-1);
  return idleRun(
    date,
    (d) => did(a, d),
    start,
    (d) => questFrozen(d, a.id) || officeDayOff(a, d),
  );
}
function usesRollingMisses(a) {
  return (
    (a.schedule === "stretch" && a.rule === "weekly") ||
    (a.rule === "gap" && a.target === 2 && !["walking", "exercise", "journal"].includes(a.schedule))
  );
}

// Only a qualifying date starts a stretch quest. A first backfill can earn
// credit on its date without inventing missed commitments before today.
function activateTimedQuest(a, date, minutes) {
  if (a.schedule === "stretch" && timeFor(a.id, date) + minutes < a.minimum) return;
  if (a.activation === null) a.activation = date >= state.journey.start ? date : gameDay();
  if (a.starts === null) a.starts = gameDay();
}

// Only closed dates can contribute misses before the current date. Late
// qualifications affect future decisions without changing settled charges.
function recentMisses(a, date) {
  const start = [a.starts, a.activation, state.journey.start, previousActiveDate(date, MISS_WINDOW - 1)]
    .sort()
    .at(-1);
  if (a.missedDates !== undefined || a.unpairedMiss !== undefined) {
    const dates = a.missedDates ?? (a.unpairedMiss ? [a.unpairedMiss] : []);
    return dates.filter((d) => d >= start && d < date && !recoveryDay(d) && !questFrozen(d, a.id) && !did(a, d));
  }
  // Older saves only recorded deductions. Carry forward the most recent
  // unused miss without reopening or collecting charges for closed dates.
  for (let d = dayAdd(date, -1); d >= start; d = dayAdd(d, -1)) {
    if (
      state.adjustments.some((e) => e.date === d && e.label === a.name + " · missed 2-day interval")
    )
      break;
    if (!recoveryDay(d) && !questFrozen(d, a.id) && !did(a, d)) return [d];
  }
  return [];
}

// A protected rest date occupies no slot in the exercise window. Actual
// workouts still count, including on a day the player has protected.
function exerciseWindow(a, d) {
  const dates = [];
  let workouts = 0;
  for (let date = d; dates.length < 7; date = dayAdd(date, -1)) {
    if (did(a, date)) workouts++;
    else if (recoveryDay(date) || questFrozen(date, a.id)) continue;
    dates.push(date);
  }
  return { workouts, dates };
}
function rollingExercise(a, d) {
  return exerciseWindow(a, d).workouts;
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
  if (recoveryDay(d) && !did(a, d)) return false;
  if (a.activation === null || d < a.activation || a.starts === null || d < a.starts) return false;
  if (e.start === null) {
    e.start = a.activation;
    e.history.push({ date: a.activation, stage: e.stage });
  }
  const stage = STAGES[e.stage],
    last = e.penalties.at(-1),
    windowDays = exerciseWindow(a, d);
  if (
    !recoveryDay(d) && !questFrozen(d, a.id) &&
    windowDays.dates[6] >= e.start &&
    windowDays.workouts < stage.target &&
    (!last || windowDays.dates[3] >= last)
  ) {
    adjust(d, a.name + " · rolling shortfall", -1, a);
    addAttr(d, "END", -0.25, a.name + " · consistency missed");
    e.qualified = 0;
    e.penalties.push(d);
    if (e.stage > 0 && e.penalties.filter((x) => activeDistance(d, x) < 30).length >= 3)
      changeStage(e.stage - 1, dayAdd(d, 1));
    return true;
  }
  if (did(a, d)) {
    e.qualified++;
    if (stage.promote && e.qualified >= stage.promote) changeStage(e.stage + 1, dayAdd(d, 1));
  }
  return false;
}
// Only older sessions have a one-to-one conversion between XP and paid blocks.
// A capped session can contain hours that neither earn XP nor carry forward.
function startingCarry(activity, sessions, factor) {
  if (isReading(activity)) return 0;
  return sessions.reduce((carry, session) => {
    const change =
      session.carryDelta ??
      session.minutes - (session.xp / (activity.rate * factor)) * activity.step;
    return carry - change;
  }, activity.carry);
}
function dailyBaseCap(activity) {
  return activity.createCap || norm(activity.name) === "create" ? CREATE_DAILY_XP : Infinity;
}
function timedRules(activity, date) {
  const goal = requirements(activity, date);
  const office = activity.step === 60;
  const increment = office
    ? 60
    : activity.schedule === "meditation" || isReading(activity)
      ? 1
      : activity.step === 15 || activity.schedule === "stretch"
        ? 5
        : 10;
  return { goal, office, increment, cap: dailyBaseCap(activity) };
}

function timedAward(activity, date, minutes) {
  const factor = date === gameDay() ? xpFactor() : pastFactor(date);
  const sessions = state.logs.filter((log) => log.date === date && log.activity === activity.id);
  return scoreMinutes(activity, date, minutes, factor, sessions, activity.carry);
}

function scoreMinutes(activity, date, minutes, factor, sessions, carry) {
  const { goal, office, increment, cap } = timedRules(activity, date);
  if (!office && !meetsTimedMinimum(goal, [...sessions, { minutes }]))
    return { xp: 0, carryDelta: 0 };

  // Unlock this date's waiting sessions once. Legacy logs already paid
  // complete blocks and stored any remainder in the activity's carry.
  const waiting =
    office || meetsTimedMinimum(goal, sessions)
      ? 0
      : sessions.reduce(
          (sum, l) => sum + (l.carryDelta === 0 && !l.xp ? creditedMinutes(l) : 0),
          0,
        );
  if (isReading(activity))
    return { xp: roundXP((waiting + minutes) * readingRate(activity, factor)), carryDelta: 0 };
  const total = carry + waiting + minutes;
  const paid = roundXP(sessions.reduce((sum, l) => sum + l.xp, 0));
  const limit = cap * factor;
  if (paid >= limit) return { xp: 0, carryDelta: 0 };
  const rate = (activity.rate * factor * increment) / activity.step;
  // Round cumulative awards so three cleaning blocks always give 1 base XP.
  const blocks = Math.round(paid / rate) + Math.floor(total / increment);
  const target =
    activity.schedule === "stretch"
      ? roundXP(blocks * rate)
      : Math.round(blocks * rate * 100) / 100;
  const xp = Math.max(0, roundXP(Math.min(target, limit) - paid));
  const remaining = target >= limit ? 0 : total % increment;
  return { xp, carryDelta: remaining - carry };
}

function timedRewardHint(activity, date, minutes) {
  const { goal, office, increment, cap } = timedRules(activity, date);
  const sessions = state.logs.filter((l) => l.date === date && l.activity === activity.id);
  if (!office && !meetsTimedMinimum(goal, [...sessions, { minutes }]))
    return isCleaning(activity) && date === gameDay()
      ? "0 XP · " +
          (cleaningBank(activity).remaining - minutes) +
          " more min needed after this session."
      : "0 XP until " +
          minLabel(activity, date) +
          " on this date. Earlier sessions on this date count.";
  const factor = date === gameDay() ? xpFactor() : pastFactor(date);
  const award = scoreMinutes(activity, date, minutes, factor, sessions, activity.carry);
  if (isReading(activity))
    return `Earn ${fmt(award.xp)} XP · ${fmt(readingRate(activity, factor))} XP per minute · ${goal.min} min daily minimum`;
  const paid = sessions.reduce((sum, l) => sum + l.xp, 0);
  const detail =
    paid + award.xp >= cap * factor
      ? fmt(cap * factor) + " XP daily cap reached. Extra time is recorded only."
      : activity.carry + award.carryDelta + " min carried forward · " + increment + " min per step";
  return "Earn " + fmt(award.xp) + " XP · " + detail;
}

function timedSkillHint(activity) {
  if (isReading(activity))
    return `${minLabel(activity, gameDay())} daily minimum · ${fmt(readingRate(activity, xpFactor()))} XP per minute`;
  const { increment, cap, office } = timedRules(activity, gameDay());
  const hint =
    !office && !did(activity, gameDay())
      ? isCleaning(activity)
        ? cleaningBank(activity).remaining + " min to XP"
        : "XP at " + minLabel(activity, gameDay())
      : activity.carry + "/" + increment + " min to XP";
  return hint + (Number.isFinite(cap) ? " · " + fmt(cap * xpFactor()) + " XP/day max" : "");
}

function applyTimedAward(activity, award, previousXP = 0) {
  const delta = award.xp - previousXP;
  activity.carry += award.carryDelta;
  activity.xp = roundXP(activity.xp + delta);
  activity.lifetimeXp = roundXP(activity.lifetimeXp + delta);
}

function logActivity(id, minutes, note = "", started, choice = "earn", study) {
  if (
    study !== undefined &&
    !validStudyTag(
      active().find((a) => a.id === id),
      study,
    )
  )
    return false;
  const useBank = choice === "use";
  if (!Number.isInteger(minutes) || minutes < 0 || minutes > 1440 || (minutes === 0) !== useBank)
    return false;
  let transfer = 0;
  if (choice !== "earn") {
    const cleaning = active().find((a) => a.id === id);
    if (!isCleaning(cleaning)) return false;
    const bank = cleaningBank(cleaning);
    transfer = useBank ? -bank.use : bank.deposit(minutes);
    if (!transfer || (useBank && started !== undefined)) return false;
  }
  if (!isProductive(id)) {
    state.logs.push({
      id: uid(),
      activity: id,
      date: gameDay(),
      minutes,
      xp: 0,
      note: note.slice(0, 300),
      started,
    });
    save();
    render();
    notify(duration(minutes) + (id === LIFE ? " Life logged" : " entertainment logged"));
    return true;
  }
  const a = state.activities.find((a) => a.id === id);
  if (!a || a.archived || a.schedule === "walking") return false;
  if (a.schedule === "journal") return logJournalTime(a, gameDay(), minutes, note, started);
  activateTimedQuest(a, gameDay(), minutes);
  const award = timedAward(a, gameDay(), minutes - transfer);
  applyTimedAward(a, award);
  a.last = gameDay();
  if (a.schedule === "exercise" && state.exercise.start === null) {
    state.exercise.start = gameDay();
    state.exercise.history.push({ date: gameDay(), stage: state.exercise.stage });
  }
  state.logs.push({
    id: uid(),
    activity: id,
    date: gameDay(),
    minutes,
    ...award,
    ...(transfer ? { cleanBank: transfer } : {}),
    ...(study ? { study } : {}),
    note: note.slice(0, 300),
    started,
  });
  const gained = syncHighest();
  save();
  render();
  notify(
    gained
      ? "Level up! +" + gained + " golden " + (gained === 1 ? "egg" : "eggs")
      : (transfer ? bankDescription(transfer) : duration(minutes) + " logged") +
          " · +" +
          fmt(award.xp) +
          " XP",
  );
  return true;
}
