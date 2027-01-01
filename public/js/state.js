"use strict";
// Create new games and migrate older saves.
function mkActivity(name, icon, rule = "none", target = 0, step = 10, rate = 1, starts = null) {
  return {
    id: uid(),
    name,
    icon,
    rule,
    target,
    step,
    rate,
    starts,
    archived: false,
    xp: 0,
    carry: 0,
    lifetimeXp: 0,
    lost: 0,
    last: null,
  };
}
const mkReward = (eggs, price) => ({
  id: uid(),
  name: "Reward up to " + money(price),
  eggs,
  price,
});
function defaults(d) {
  return definitions.map((x) => mkActivity(...x, x[0] === "Exercise" ? null : d));
}
function freshV2(d = day()) {
  return {
    version: 2,
    activities: defaults(d),
    rewards: [mkReward(5, 250), mkReward(10, 600), mkReward(20, 1500), mkReward(30, 2500)],
    logs: [],
    redemptions: [],
    highest: START,
    penaltyStart: d,
    gameDay: d,
    allowance: 360,
    bank: 0,
    overflow: 0,
    extraXP: 0,
    adjustments: [],
    timer: null,
  };
}
function migrateV2(s, d = day()) {
  if (s.version === 2) return s;
  if (s.version !== 1) throw Error("Unknown save version");
  const n = freshV2(d);
  n.rewards = s.rewards;
  n.logs = s.logs;
  n.redemptions = s.redemptions;
  n.highest = s.highest - 5;
  n.timer = s.timer;
  const aliases = {
    walk: "walking",
    meditation: "meditate",
    journal: "journaling",
    selfreflection: "journaling",
    work: "officework",
    strengthtraining: "exercise",
  };
  const used = new Set();
  n.activities = s.activities.map((a) => {
    let k = norm(a.name);
    k = aliases[k] || k;
    const def = definitions.find((x) => norm(x[0]) === k && !used.has(k));
    if (def) {
      used.add(k);
      const b = mkActivity(...def, def[0] === "Exercise" && !a.last ? null : n.penaltyStart);
      return {
        ...b,
        id: a.id,
        archived: a.archived,
        xp: a.xp,
        carry: Math.min(b.step - 1, a.carry),
        lifetimeXp: a.lifetimeXp,
        lost: a.lost,
        last: a.last,
      };
    }
    return {
      ...mkActivity(a.name, a.icon, "none", 0, 10, 1, n.penaltyStart),
      id: a.id,
      archived: a.archived,
      xp: a.xp,
      carry: a.carry,
      lifetimeXp: a.lifetimeXp,
      lost: a.lost,
      last: a.last,
    };
  });
  for (const x of definitions)
    if (!used.has(norm(x[0])))
      n.activities.push(mkActivity(...x, x[0] === "Exercise" ? null : n.penaltyStart));
  n.allowance = n.highest >= 0 ? 240 : 360;
  return n;
}
function defaultCareItems() {
  return careItemDefaults.map(([id, group, name, points]) => ({
    id,
    group,
    name,
    points,
    custom: false,
    archived: false,
  }));
}
function addCareSchema(s) {
  if (!Array.isArray(s.careItems)) {
    s.careItems = defaultCareItems();
    const legacy = new Set(["Basic routine", "Intermediate step", "Advanced step"]);
    for (const name of new Set((s.skinLists || []).flat()))
      if (
        !legacy.has(name) &&
        !s.careItems.some((x) => x.group === "skin" && norm(x.name) === norm(name))
      )
        s.careItems.push({
          id: "custom_" + uid(),
          group: "skin",
          name,
          points: 0.05,
          custom: true,
          archived: false,
        });
  }
  if (!s.careItems.some((x) => x.id === "extra_clothes") && s.careItems.length < 200)
    s.careItems.push({
      id: "extra_clothes",
      group: "extras",
      name: "Dressed up / clothes",
      points: 0.05,
      custom: false,
      archived: false,
    });
  if (!s.careXP)
    s.careXP = Object.fromEntries(Object.keys(careXPNames).map((k) => [k, { xp: 0, carry: 0 }]));
  return s;
}

function guessAttr(name) {
  const n = name.toLowerCase();
  if (/yoga|walk|workout|training|exercise|swim|jog|run|strength|sport/.test(n)) return "STR";
  if (/study|learn|read|code|work|math|language|course/.test(n)) return "INT";
  if (/meditat|journal|reflect|mindful/.test(n)) return "WIS";
  if (/social|speaking|communicat|conversation|network|care|dress/.test(n)) return "CHA";
  return "CRE";
}
function extendActivity(a, d) {
  const config = attrDefaults[norm(a.name)] || [guessAttr(a.name), 10, 20, "fixed"];
  const activation = config[3] === "exercise" && !a.last ? null : d;
  return {
    ...a,
    attr: config[0],
    minimum: config[1],
    stretch: config[2],
    schedule: config[3],
    activation,
  };
}
function extendState(s, d) {
  s.version = 3;
  s.activities = s.activities.map((a) => extendActivity(a, d));
  s.attrStart = d;
  s.perStart = s.gameDay;
  s.attrScores = Object.fromEntries(ATTRS.map((x) => [x[0], 0]));
  s.qualDays = Object.fromEntries(ACTIVE.map((x) => [x, 0]));
  s.attrChanges = [];
  s.careStart = d;
  s.care = {};
  s.skinLists = [
    ["Basic routine"],
    ["Basic routine", "Intermediate step"],
    ["Basic routine", "Intermediate step", "Advanced step"],
  ];
  s.milestones = [];
  return addCareSchema(s);
}

function upgradeJourney(s, d) {
  if (s.journey) return s;
  const today = s.gameDay || d;
  s.recovery = newRecovery(today);
  s.journey = { start: today, endDays: 0, willDays: 0, continuity: { start: today, days: {} } };
  for (const a of s.activities) {
    const v = PLAN[norm(a.name)];
    if (v) {
      a.rule = a.schedule === "exercise" ? "weekly" : "gap";
      a.target = v[0];
      a.step = v[1];
      a.rate = v[2];
      a.carry = Math.min(a.carry, a.step - 1);
      a.starts = a.schedule === "exercise" && !a.last ? null : today;
    } else if (a.rule === "weekly") {
      a.rule = "gap";
      a.target = Math.max(1, Math.ceil(7 / a.target));
      a.starts = today;
    }
    if (a.schedule === "walking") {
      a.minimum = WALKING_GOALS[0];
      a.stretch = 8000;
    }
  }
  const ex = s.activities.find((a) => a.schedule === "exercise");
  s.exercise = {
    stage: 0,
    qualified: 0,
    start: ex?.last ? today : null,
    history: [{ date: today, stage: 0 }],
    penalties: [],
  };
  s.collapse = {
    peak: s.activities.reduce((n, a) => n + a.xp, s.extraXP),
    events: [],
    until: null,
    lostEggs: 0,
    stable: START,
    candidate: START,
    days: 0,
  };
  s.overflow = 0;
  return s;
}
// Stable IDs let independent browsers upgrade the same older save consistently.
function addStretchQuests(s) {
  for (const { id, name, icon, target } of STRETCH_QUESTS) {
    if (s.activities.some((a) => a.id === id)) continue;
    s.activities.push({
      ...mkActivity(name, icon, "weekly", target, 10, 0.5),
      id,
      schedule: "stretch",
      minimum: STRETCH_MINUTES,
      attr: "STR",
      stretch: 0,
      activation: null,
      missedDates: [],
    });
  }
  return s;
}
function fresh(d = day()) {
  return addStretchQuests(upgradeJourney(extendState(freshV2(d), d), d));
}

// Reprice old reading blocks once, keeping each date's recorded recovery rate.
function migrateReading(a, logs) {
  const days = new Map();
  for (const log of logs) {
    if (log.activity !== a.id || log.carryDelta === undefined) continue;
    if (!days.has(log.date)) days.set(log.date, []);
    days.get(log.date).push(log);
  }
  for (const sessions of days.values()) {
    if (!sessions.some(l => l.carryDelta)) continue;
    const paid = sessions.reduce((sum, l) => sum + l.xp, 0);
    const paidMinutes = sessions.reduce((sum, l) => sum + l.minutes - l.carryDelta, 0);
    const rate = paidMinutes > 0 ? paid / paidMinutes : 0;
    let waiting = 0, unlocked = false;
    for (const log of sessions) {
      waiting += log.minutes;
      unlocked ||= log.xp > 0;
      log.carryDelta = 0;
      if (!unlocked) continue;
      const xp = roundXP(waiting * rate);
      const delta = xp - log.xp;
      a.xp = roundXP(a.xp + delta);
      a.lifetimeXp = roundXP(a.lifetimeXp + delta);
      log.xp = xp;
      waiting = 0;
    }
  }
  a.carry = 0;
}

function migrate(s, d = day()) {
  const updated = upgradeJourney(
    s.version === 3 ? addCareSchema(s) : extendState(migrateV2(s, d), d),
    d,
  );
  // Legacy willDays stays frozen. Its unfinished block seeds the overall streak.
  updated.journey.continuity ??= { start: updated.gameDay, days: {} };
  updated.recovery ??= newRecovery(updated.gameDay);
  updated.perStart ??= updated.gameDay;
  updated.attrScores.PER ??= 0;
  // Retain legacy timed entries, balances and custom settings.
  for (const a of updated.activities) {
    if (isReading(a)) migrateReading(a, updated.logs);
    if (isOffice(a) && !a.officeMinimumFrom && a.minimum === 60) {
      a.officeMinimumFrom = updated.gameDay;
      a.minimum = OFFICE_MINIMUM;
    }
    if (a.schedule === "fixed" && norm(a.name) === "journaling") a.schedule = "journal";
  }
  // End the old Sunday delay at the first open game day. Keep settled history intact.
  if (updated.penaltyStart > updated.gameDay) updated.penaltyStart = updated.gameDay;
  return addStretchQuests(updated);
}
