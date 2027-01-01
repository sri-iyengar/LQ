"use strict";
// Validate browser saves and imported backups before using them.
function validCharacterXP(value, scale = 1000) {
  return (
    Number.isFinite(value) && Math.abs(value) <= 1e12 && Math.round(value * scale) / scale === value
  );
}
function validateV2(s, fractionalXP = false) {
  const int = (n, min = 0, max = 1e12) => Number.isInteger(n) && n >= min && n <= max,
    num = (n, min = -1e12, scale = 100) =>
      Number.isFinite(n) &&
      n >= min &&
      n <= 1e12 &&
      (fractionalXP ? validCharacterXP(n, scale) : Number.isInteger(n * 4)),
    str = (x, max = 200) => typeof x === "string" && x.length > 0 && x.length <= max,
    dt = (x) =>
      typeof x === "string" &&
      /^\d{4}-\d{2}-\d{2}$/.test(x) &&
      Number.isFinite(ordinal(x)) &&
      dayAdd(x, 0) === x;
  if (
    !s ||
    ![1, 2].includes(s.version) ||
    !Array.isArray(s.activities) ||
    !Array.isArray(s.rewards) ||
    !Array.isArray(s.logs) ||
    !Array.isArray(s.redemptions)
  )
    return false;
  if (
    s.activities.length < 1 ||
    s.activities.length > activityLimit ||
    s.rewards.length > 100 ||
    !s.activities.every(
      (a) =>
        a &&
        str(a.id) &&
        str(a.name, 60) &&
        str(a.icon, 12) &&
        typeof a.archived === "boolean" &&
        num(a.xp, -1e12, a.schedule === "stretch" ? 1000 : 100) &&
        int(a.carry, 0, 59) &&
        num(a.lifetimeXp, 0, a.schedule === "stretch" ? 1000 : 100) &&
        num(a.lost, 0) &&
        Math.round((a.xp + a.lost) * 1000) === Math.round(a.lifetimeXp * 1000) &&
        (a.last === null || dt(a.last)),
    )
  )
    return false;
  const ids = new Set(s.activities.map((a) => a.id));
  const stretches = new Set(s.activities.filter((a) => a.schedule === "stretch").map((a) => a.id));
  if (ids.size !== s.activities.length) return false;
  if (
    !s.logs.every(
      (l) =>
        l &&
        str(l.id) &&
        (ids.has(l.activity) || (s.version === 2 && !isProductive(l.activity))) &&
        dt(l.date) &&
        (l.cleanBank < 0 && fractionalXP
          ? l.minutes === 0 && l.started === undefined
          : l.journal === true
            ? l.minutes === 0 && [0.5, 1].includes(l.xp) && l.started === undefined
            : int(l.minutes, 1, 1440)) &&
        num(l.xp, 0, stretches.has(l.activity) ? 1000 : 100) &&
        (l.activity !== LIFE || l.xp === 0) &&
        (l.started === undefined || (Number.isSafeInteger(l.started) && l.started >= 0)) &&
        typeof l.note === "string" &&
        l.note.length <= 300,
    )
  )
    return false;
  if (
    !s.rewards.every(
      (r) => r && str(r.id) && str(r.name, 100) && int(r.eggs, 1, 100000) && int(r.price, 0, 1e9),
    )
  )
    return false;
  if (
    !s.redemptions.every(
      (r) =>
        r &&
        str(r.id) &&
        str(r.name, 100) &&
        int(r.eggs, 1, 100000) &&
        int(r.price, 0, 1e9) &&
        dt(r.date),
    )
  )
    return false;
  if (s.version === 1) {
    if (!int(s.highest, -30, 970) || !s.activities.every((a) => a.xp >= 0 && a.carry < 10))
      return false;
  } else {
    if (
      !int(s.highest, START, 965) ||
      !dt(s.gameDay) ||
      !dt(s.penaltyStart) ||
      ![240, 360].includes(s.allowance) ||
      !int(s.bank, 0, 600) ||
      !int(s.overflow, 0, 119) ||
      !validCharacterXP(s.extraXP) ||
      !Array.isArray(s.adjustments) ||
      !s.adjustments.every(
        (e) =>
          e &&
          dt(e.date) &&
          str(e.label, 150) &&
          validCharacterXP(e.xp) &&
          (e.wearReason === undefined || str(e.wearReason, 100)) &&
          (e.careAction === undefined || (Object.hasOwn(careXPNames, e.careAction) && e.xp > 0)),
      )
    )
      return false;
    if (
      !s.activities.every(
        (a) =>
          ["none", "weekly", "gap"].includes(a.rule) &&
          int(a.target, 0, 365) &&
          (a.unpairedMiss == null || dt(a.unpairedMiss)) &&
          (a.missedDates === undefined ||
            (Array.isArray(a.missedDates) &&
              a.missedDates.length <= MISS_WINDOW &&
              a.missedDates.every(
                (d, i, dates) => dt(d) && d < s.gameDay && (!i || d > dates[i - 1]),
              ))) &&
          [10, 15, 60].includes(a.step) &&
          [0.5, 1].includes(a.rate) &&
          a.carry < a.step &&
          (a.starts === null || dt(a.starts)) &&
          (a.rule !== "weekly" || (a.target >= 1 && a.target <= 7)),
      )
    )
      return false;
  }
  if (s.redemptions.reduce((n, r) => n + r.eggs, 0) > s.highest + (s.version === 1 ? 30 : 35))
    return false;
  return (
    s.timer === null ||
    (s.timer &&
      (s.timer.targetMinutes === undefined || int(s.timer.targetMinutes, 1, 1440)) &&
      (ids.has(s.timer.activity) || (s.version === 2 && !isProductive(s.timer.activity))) &&
      Number.isFinite(s.timer.started) &&
      s.timer.started > 0)
  );
}

// Validate the running balance in game-date order. Deposits cannot cover
// their own date, and withdrawals can only fill the outstanding minimum.
function validCleaningBank(s) {
  const transfers = s.logs.filter((l) => l?.cleanBank !== undefined);
  if (!transfers.length) return true;
  const ids = new Set(transfers.map((l) => l.activity));
  for (const id of ids) {
    const a = s.activities.find((a) => a?.id === id);
    if (!isCleaning(a)) return false;
    let balance = 0,
      date,
      available,
      remaining;
    const logs = s.logs
      .filter((l) => l?.activity === id)
      .sort((x, y) => (x.date < y.date ? -1 : x.date > y.date ? 1 : 0));
    for (const log of logs) {
      if (log.date !== date) {
        date = log.date;
        available = balance;
        remaining = a.minimum;
      }
      if (log.cleanBank !== undefined) {
        const amount = log.cleanBank;
        if (
          !Number.isInteger(amount) ||
          !amount ||
          date > s.gameDay ||
          log.steps !== undefined ||
          log.journal ||
          log.journalTime ||
          !Number.isInteger(log.carryDelta)
        )
          return false;
        if (amount < 0) {
          if (log.minutes !== 0 || -amount > remaining || -amount > available) return false;
          available += amount;
        } else if (amount > log.minutes - remaining || (log.minutes === amount && log.xp !== 0))
          return false;
        balance += amount;
        if (balance < 0 || balance > CLEAN_BANK_LIMIT) return false;
      }
      remaining = Math.max(0, remaining - creditedMinutes(log));
    }
  }
  return true;
}

const TODO_SIZES = ["Small", "Medium", "Large", "Huge"];
function validTodos(s) {
  const items = s.todos === undefined ? [] : s.todos;
  if (!Array.isArray(items)) return false;
  const ids = new Set();
  const parents = new Set();
  const parts = new Map();
  for (const item of items) {
    if (!item || typeof item.id !== "string" || !item.id || ids.has(item.id) ||
        typeof item.title !== "string" || !item.title.trim() || item.title.length > 120) return false;
    if (item.size !== undefined && !TODO_SIZES.includes(item.size)) return false;
    if (item.highEffort !== undefined && typeof item.highEffort !== "boolean") return false;
    if (item.part !== undefined && (!Number.isSafeInteger(item.part) || item.part < 1)) return false;
    if (item.previousId !== undefined) {
      if (!parts.has(item.previousId) || parents.has(item.previousId) ||
          item.part !== parts.get(item.previousId) + 1) return false;
      parents.add(item.previousId);
    }
    if (item.part) parts.set(item.id, item.part);
    if (item.steps !== undefined && (!Array.isArray(item.steps) ||
        !item.steps.every(step => step && typeof step.title === "string" &&
          step.title.trim() && step.title.length <= 120 && typeof step.done === "boolean"))) return false;
    ids.add(item.id);
  }
  return s.adjustments.every(e => e.todoId === undefined ||
    (ids.delete(e.todoId) && e.date <= s.gameDay && e.xp > 0 && !e.careAction)) &&
    [...parents].every(id => !ids.has(id));
}

function validate(s) {
  if (!s || ![1, 2, 3].includes(s.version)) return false;
  if (s.levelUpAt !== undefined && (!Number.isSafeInteger(s.levelUpAt) || s.levelUpAt < 0))
    return false;
  if (s.version !== 3)
    return (
      validateV2(s) &&
      s.timer?.study === undefined &&
      s.logs.every((l) => l.cleanBank === undefined && l.study === undefined)
    );
  const int = (n, min = 0, max = 1e9) => Number.isInteger(n) && n >= min && n <= max,
    dt = (x) =>
      typeof x === "string" && /^\d{4}-\d{2}-\d{2}$/.test(x) && Number.isFinite(ordinal(x)),
    validString = (x, n = 200) => typeof x === "string" && x.length > 0 && x.length <= n;
  if (!Array.isArray(s.logs) || !Array.isArray(s.activities)) return false;
  const studies = new Map(
    s.activities.filter((a) => a?.schedule === "study").map((a) => [a.id, a]),
  );
  const validTag = (entry) => validStudyTag(studies.get(entry.activity), entry.study);
  if (s.timer && !validTag(s.timer)) return false;
  const journalDates = new Map();
  if (
    s.officeHolidays !== undefined &&
    (!Array.isArray(s.officeHolidays) ||
      !s.officeHolidays.every((d) => dt(d) && dayAdd(d, 0) === d) ||
      new Set(s.officeHolidays).size !== s.officeHolidays.length)
  )
    return false;
  const journals = new Set(s.activities.filter((a) => a?.schedule === "journal").map((a) => a.id));
  for (const log of s.logs) {
    if (!log || !validTag(log)) return false;
    if (
      log.carryDelta !== undefined &&
      (!int(log.carryDelta, -59, 59) ||
        !isProductive(log.activity) ||
        log.steps !== undefined ||
        log.journal ||
        log.journalTime)
    )
      return false;
    if (log.journal !== undefined || log.journalTime !== undefined) {
      if (!journals.has(log.activity) || log.steps !== undefined) return false;
      if (log.journalTime !== undefined && (log.journalTime !== true || log.xp !== 0)) return false;
      if (log.journal !== undefined && log.journal !== true) return false;
    }
    if (journals.has(log.activity) && log.xp > 0) {
      const key = log.activity + "|" + log.date;
      // Old saves may have several paid timed sessions. Never mix those with a new daily award.
      if (journalDates.has(key) && (log.journal || journalDates.get(key))) return false;
      journalDates.set(key, !!log.journal);
    }
  }
  if (
    s.retainedQualifications !== undefined &&
    (!s.retainedQualifications ||
      typeof s.retainedQualifications !== "object" ||
      Array.isArray(s.retainedQualifications) ||
      !Object.entries(s.retainedQualifications).every(
        ([date, keys]) =>
          dt(date) &&
          Array.isArray(keys) &&
          keys.length <= ATTRS.length &&
          keys.every((key) => ATTRS.some(([id]) => id === key)),
      ))
  )
    return false;
  const stepLogs = s.logs.filter((l) => l && l.steps !== undefined);
  if (
    !stepLogs.every(
      (l) =>
        int(l.steps, 0, 100000) &&
        l.minutes === 0 &&
        Number.isFinite(l.xp) &&
        l.xp >= 0 &&
        Number.isInteger(l.xp * 4) &&
        l.xp <= 100 &&
        dt(l.date) &&
        s.activities.some((a) => a.id === l.activity && a.schedule === "walking"),
    )
  )
    return false;
  if (!validateV2({ ...s, version: 2, logs: s.logs.filter((l) => l.steps === undefined) }, true))
    return false;
  if (
    (s.moods !== undefined && (!s.moods || typeof s.moods !== "object" ||
      Array.isArray(s.moods) || !Object.entries(s.moods).every(([date, phrases]) =>
        dt(date) && dayAdd(date, 0) === date && date <= s.gameDay &&
        Array.isArray(phrases) && phrases.length && new Set(phrases).size === phrases.length &&
        phrases.every(p => typeof p === "string" && p.trim() && p.length <= 160)))) ||
    (s.mentalRatings !== undefined &&
      (!s.mentalRatings ||
        typeof s.mentalRatings !== "object" ||
        Array.isArray(s.mentalRatings) ||
        !Object.entries(s.mentalRatings).every(
          ([d, v]) => dt(d) && dayAdd(d, 0) === d && d <= s.gameDay && int(v, 0, 2),
        ))) ||
    !REFLECTIONS.every(({ key }) => {
      const dates = s[key];
      return (
        dates === undefined ||
        (Array.isArray(dates) &&
          dates.every((d) => dt(d) && dayAdd(d, 0) === d && d <= s.gameDay) &&
          new Set(dates).size === dates.length)
      );
    }) ||
    !validTodos(s) ||
    !validFreezes(s) ||
    !validRecovery(s) ||
    !validCleaningBank(s) ||
    !entertainmentPlan(s.entertainmentDays, s.gameDay, s.recovery?.days ?? {})
  )
    return false;
  if (
    !dt(s.attrStart) ||
    !dt(s.careStart) ||
    !s.attrScores ||
    !ATTRS.every(
      ([k]) =>
        (k === "PER" && s.perStart === undefined && s.attrScores.PER === undefined) ||
        Number.isFinite(s.attrScores[k]),
    ) ||
    !s.qualDays ||
    !ACTIVE.every((k) => int(s.qualDays[k]))
  )
    return false;
  if (
    !s.activities.every(
      (a) =>
        ACTIVE.includes(a.attr) &&
        (a.createCap === undefined || a.createCap === true) &&
        int(a.minimum, 1, 100000) &&
        (a.officeMinimumFrom === undefined || dt(a.officeMinimumFrom)) &&
        int(a.stretch, 0, 100000) &&
        ["walking", "exercise", "study", "meditation", "fixed", "journal", "stretch"].includes(
          a.schedule,
        ) &&
        (a.schedule !== "stretch" ||
          (STRETCH_QUESTS.some((q) => q.id === a.id && q.target === a.target) &&
            a.rule === "weekly" &&
            a.minimum === STRETCH_MINUTES &&
            a.step === 10 &&
            a.rate === 0.5)) &&
        (a.activation === null || dt(a.activation)),
    )
  )
    return false;
  if (
    !Array.isArray(s.attrChanges) ||
    !s.attrChanges.every(
      (x) =>
        x &&
        dt(x.date) &&
        ATTRS.some((y) => y[0] === x.attr) &&
        validString(x.label) &&
        Number.isFinite(x.points),
    )
  )
    return false;
  if (!validPerseverance(s)) return false;
  if (
    !s.care ||
    typeof s.care !== "object" ||
    Array.isArray(s.care) ||
    !Object.entries(s.care).every(
      ([d, c]) =>
        dt(d) &&
        c &&
        typeof c === "object" &&
        Object.entries(c).every(([k, v]) => {
          if (Object.hasOwn(repeatableCare, k))
            return (
              (k === "socialization" && typeof v === "boolean") ||
              (Number.isSafeInteger(v) && v >= 0)
            );
          return ["wear", "mirror"].includes(k)
            ? int(v, -1, 3)
            : k === "brushCount"
              ? int(v, 0, 3)
              : typeof v === "boolean";
        }),
    )
  )
    return false;
  if (
    !Array.isArray(s.skinLists) ||
    s.skinLists.length !== 3 ||
    !s.skinLists.every(
      (list) =>
        Array.isArray(list) &&
        list.length >= 1 &&
        list.length <= 12 &&
        list.every((x) => validString(x, 80)),
    )
  )
    return false;
  if (
    s.careItems !== undefined &&
    (!Array.isArray(s.careItems) ||
      s.careItems.length > 200 ||
      new Set(s.careItems.map((x) => x?.id)).size !== s.careItems.length ||
      !s.careItems.every(
        (x) =>
          x &&
          validString(x.id, 100) &&
          /^[a-zA-Z0-9_]+$/.test(x.id) &&
          Object.hasOwn(careGroupNames, x.group) &&
          validString(x.name, 80) &&
          [0.05, 0.1, 0.2].includes(x.points) &&
          typeof x.custom === "boolean" &&
          typeof x.archived === "boolean",
      ))
  )
    return false;
  if (
    s.careXP !== undefined &&
    (!s.careXP ||
      !Object.keys(careXPNames).every(
        (k) =>
          s.careXP[k] &&
          validCharacterXP(s.careXP[k].xp) &&
          s.careXP[k].xp >= 0 &&
          int(s.careXP[k].carry, 0, LEGACY_CARE_XP_COST - 1),
      ))
  )
    return false;
  if (s.journey !== undefined) {
    const j = s.journey,
      e = s.exercise,
      c = s.collapse;
    if (j?.continuity !== undefined) {
      const history = j.continuity;
      const ids = new Set(s.activities.map((a) => a.id));
      if (
        !history ||
        !dt(history.start) ||
        history.start > s.gameDay ||
        !history.days ||
        typeof history.days !== "object" ||
        Array.isArray(history.days) ||
        !Object.entries(history.days).every(
          ([date, quests]) =>
            dt(date) &&
            date >= history.start &&
            date < s.gameDay &&
            Array.isArray(quests) &&
            quests.length > 0 &&
            new Set(quests).size === quests.length &&
            quests.every((id) => ids.has(id)),
        )
      )
        return false;
    }
    if (
      !j ||
      !dt(j.start) ||
      !int(j.endDays) ||
      !int(j.willDays) ||
      !e ||
      !int(e.stage, 0, 2) ||
      !int(e.qualified) ||
      !(e.start === null || dt(e.start)) ||
      !Array.isArray(e.history) ||
      !e.history.every((x) => x && dt(x.date) && int(x.stage, 0, 2)) ||
      !Array.isArray(e.penalties) ||
      !e.penalties.every(dt)
    )
      return false;
    if (
      !c ||
      !Number.isFinite(c.peak) ||
      !int(c.lostEggs) ||
      c.lostEggs + s.redemptions.reduce((n, x) => n + x.eggs, 0) > s.highest - START ||
      !int(c.stable, START, 965) ||
      !int(c.candidate, START, 965) ||
      !int(c.days) ||
      !(c.until === null || dt(c.until)) ||
      !Array.isArray(c.events) ||
      !c.events.every(
        (x) =>
          x &&
          dt(x.date) &&
          int(x.lostEggs) &&
          int(x.lostBank, 0, 600) &&
          Number.isFinite(x.rollback),
      )
    )
      return false;
  }
  return (
    Array.isArray(s.milestones) &&
    s.milestones.every(
      (m) =>
        m &&
        validString(m.id) &&
        validString(m.name, 120) &&
        ACTIVE.includes(m.attr) &&
        typeof m.evidence === "string" &&
        m.evidence.length <= 500 &&
        (m.completed === null || dt(m.completed)),
    )
  );
}

// Saves without any PER fields predate the feature and are migrated on load.
function validPerseverance(s) {
  const awards = s.attrChanges.filter(
    (e) => e.attr === "PER" || e.perActivity !== undefined || e.perSource !== undefined,
  );
  if (s.perStart === undefined) return s.attrScores.PER === undefined && !awards.length;
  if (
    typeof s.perStart !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(s.perStart) ||
    !Number.isFinite(ordinal(s.perStart)) ||
    dayAdd(s.perStart, 0) !== s.perStart ||
    s.perStart > s.gameDay
  )
    return false;
  const seen = new Set();
  let total = 0;
  for (const e of awards) {
    if (
      e.attr !== "PER" ||
      e.date < s.perStart ||
      e.date > s.gameDay ||
      e.points <= 0 ||
      !validCharacterXP(e.points, 100)
    )
      return false;
    if (e.perActivity !== undefined) {
      const key = e.date + "|" + e.perActivity;
      if (
        e.date === s.gameDay ||
        seen.has(key) ||
        e.perSource !== undefined ||
        !s.activities.some((a) => a.id === e.perActivity)
      )
        return false;
      seen.add(key);
    } else if (!["END", "WIL"].includes(e.perSource) || !validCharacterXP(e.points, 10))
      return false;
    total += e.points;
  }
  return roundAttribute(total) === s.attrScores.PER;
}
