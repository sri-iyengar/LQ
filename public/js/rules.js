"use strict";
// Activity defaults, progression stages and care scoring.
const JOURNEY_END = "2027-12-31";
// Optional session labels only. Scoring always uses the parent activity ID.
const STUDY_TRACKS = { theory: "Study Theory", career: "Study Career" };
const STUDY_MODES = {
  theory: {
    peruse: "Peruse",
    reread: "Re-read",
    recall: "Recall",
    associate: "Associate",
    answer: "Apply · Exam answer",
  },
  career: {
    learn: "Learn a concept",
    review: "Review code",
    recall: "Recall",
    associate: "Associate",
    code: "Apply · Solve / code",
    debug: "Debug",
    interview: "Mock interview",
  },
};
function validStudyTag(activity, tag) {
  if (tag === undefined) return true;
  if (activity?.schedule !== "study" || typeof tag !== "string") return false;
  const [track, mode, ...extra] = tag.split(".");
  return (
    Object.hasOwn(STUDY_TRACKS, track) &&
    !extra.length &&
    (mode === undefined || Object.hasOwn(STUDY_MODES[track], mode))
  );
}
const ENTERTAINMENT_BLOCK = 10;
const MENTAL_LABELS = ["Negative", "Neutral", "Great"];
const REFLECTIONS = [
  { id: "fatigued", key: "fatiguedDates", label: "Fatigued", group: "Energy & body" },
  { id: "procrastinated", key: "procrastinatedDates", label: "Procrastinated", group: "Focus & motivation" },
  { id: "activeDay", key: "activeDates", label: "Active", group: "Energy & body" },
  { id: "pushedThrough", key: "pushedThroughDates", label: "Pushed through", group: "Focus & motivation" },
  { id: "rested", key: "restedDates", label: "Rested", group: "Energy & body" },
  { id: "distracted", key: "distractedDates", label: "Distracted", group: "Focus & motivation" },
  { id: "focused", key: "focusedDates", label: "Focused", group: "Focus & motivation" },
  { id: "energized", key: "energizedDates", label: "Energized", group: "Energy & body" },
  { id: "restless", key: "restlessDates", label: "Restless", group: "Energy & body" },
  { id: "unwell", key: "unwellDates", label: "Unwell", group: "Energy & body" },
  { id: "inPain", key: "inPainDates", label: "In pain", group: "Energy & body" },
  { id: "motivated", key: "motivatedDates", label: "Motivated", group: "Focus & motivation" },
  { id: "stuck", key: "stuckDates", label: "Stuck", group: "Focus & motivation" },
  { id: "mentallyFoggy", key: "mentallyFoggyDates", label: "Mentally foggy", group: "Focus & motivation" },
  { id: "creative", key: "creativeDates", label: "Creative", group: "Focus & motivation" },
  { id: "calm", key: "calmDates", label: "Calm", group: "Mood" },
  { id: "happy", key: "happyDates", label: "Happy", group: "Mood" },
  { id: "content", key: "contentDates", label: "Content", group: "Mood" },
  { id: "hopeful", key: "hopefulDates", label: "Hopeful", group: "Mood" },
  { id: "proud", key: "proudDates", label: "Proud", group: "Mood" },
  { id: "anxious", key: "anxiousDates", label: "Anxious", group: "Mood" },
  { id: "overwhelmed", key: "overwhelmedDates", label: "Overwhelmed", group: "Mood" },
  { id: "frustrated", key: "frustratedDates", label: "Frustrated", group: "Mood" },
  { id: "sad", key: "sadDates", label: "Sad", group: "Mood" },
  { id: "numb", key: "numbDates", label: "Numb", group: "Mood" },
  { id: "connected", key: "connectedDates", label: "Connected", group: "Connection" },
  { id: "lonely", key: "lonelyDates", label: "Lonely", group: "Connection" },
  { id: "supported", key: "supportedDates", label: "Supported", group: "Connection" },
  { id: "sociallyDrained", key: "sociallyDrainedDates", label: "Socially drained", group: "Connection" },
  { id: "enjoyedSolitude", key: "enjoyedSolitudeDates", label: "Enjoyed solitude", group: "Connection" },
];

// Block zero has its own expiring pool. Block one starts a new pool that
// receives two more light days at every subsequent fixed boundary.
function lightDaysGranted(block) {
  return 3 + Math.max(0, block - 1) * 2;
}

// Replay only claims, never game scores. This also validates imported history.
function entertainmentPlan(claims = [], today, pauses = state.recovery?.days ?? {}) {
  if (!Array.isArray(claims)) return null;
  if (!claims.length) return { started: false, canClaimTen: true, light: lightDaysGranted(0) };
  const start = claims[0]?.date;
  const skipped = Object.entries(pauses).filter(([d]) => d >= start && d <= today);
  let previous = "",
    lastTen = -1,
    firstUsed = 0,
    laterUsed = 0;
  for (const claim of claims) {
    const date = claim?.date;
    if (
      typeof date !== "string" ||
      !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
      !Number.isFinite(ordinal(date)) ||
      dayAdd(date, 0) !== date ||
      date <= previous ||
      date > today
    )
      return null;
    previous = date;
    // Honor purchases already made before a later historical correction.
    const paused = claim.paused ?? skipped.filter(([d, at]) => d < date && at < date).length;
    if (!Number.isInteger(paused) || paused < 0 || paused > diff(date, start)) return null;
    const block = Math.floor((diff(date, start) - paused) / ENTERTAINMENT_BLOCK);
    if (claim.hours === 10) {
      if (lastTen >= block) return null;
      lastTen = block;
    } else if (claim.hours === 8) {
      const used = block === 0 ? ++firstUsed : ++laterUsed;
      if (used > lightDaysGranted(block)) return null;
    } else return null;
  }
  const elapsed = diff(today, start) - skipped.filter(([d]) => d < today).length;
  const block = Math.floor(elapsed / ENTERTAINMENT_BLOCK);
  return {
    started: true,
    block,
    next: dayAdd(today, ENTERTAINMENT_BLOCK - (elapsed % ENTERTAINMENT_BLOCK) + Number(!!pauses[today])),
    canClaimTen: lastTen < block,
    light: lightDaysGranted(block) - (block === 0 ? firstUsed : laterUsed),
    hours: previous === today ? claims.at(-1).hours : 0,
  };
}
const SPROUT_LEVEL = 1;
const WALKING_GOALS = [4000, 5000, 6000];
const WALKING_STREAK_DAYS = 10;
const MISS_WINDOW = 7;
const STRETCH_QUESTS = [
  { id: "stretch-morning", name: "Morning stretches", icon: "🌅", target: 5 },
  { id: "stretch-evening", name: "Evening stretches", icon: "🌙", target: 4 },
];
const STRETCH_MINUTES = 5;
const activityLimit = 40 + STRETCH_QUESTS.length;
function freeMisses(a) {
  return a.schedule === "stretch" ? MISS_WINDOW - a.target : 1;
}
function rollingPenalty(a, count) {
  return missPenalty(count - freeMisses(a) + 1);
}
// Count the miss being settled plus the preceding six game dates.
function missPenalty(count) {
  if (count < 2) return null;
  if (count === 2) return { label: "Mild penalty", xp: 0.5, end: 0.1 };
  return { label: "Heavy penalty", xp: count === 3 ? 1.5 : 2 * (count - 3), end: 0.4 };
}
const WILLPOWER = { days: 10, overall: 0.5, perQuest: 1 };
const definitions = [
  ["Walking", "🚶", "none", 0, 10, 1],
  ["Exercise", "🏋", "weekly", 4, 10, 1],
  ["Study", "📚", "gap", 2, 10, 1],
  ["Meditate", "☾", "weekly", 5, 10, 1],
  ["Create", "✎", "weekly", 1, 10, 1],
  ["Read / Learn", "📖", "weekly", 1, 10, 1],
  ["Clean / Organize", "🧹", "weekly", 5, 10, 1],
  ["Journaling", "✍", "weekly", 2, 10, 1],
  ["Office work", "💼", "gap", 2, 60, 0.5],
];
const ATTRS = [
  ["STR", "Strength"],
  ["INT", "Intelligence"],
  ["WIS", "Wisdom"],
  ["CRE", "Creativity"],
  ["CHA", "Charisma"],
  ["END", "Endurance"],
  ["WIL", "Willpower"],
  ["PER", "Perseverance"],
];
const ACTIVE = ATTRS.slice(0, 5).map((x) => x[0]);

const PER_BLOCK = 0.01;
const PER_ATTRIBUTE = 0.1;
function perseveranceBlock(a) {
  if (a.schedule === "journal") return 0;
  if (a.schedule === "walking") return 1000;
  if (["exercise", "meditation", "stretch"].includes(a.schedule)) return 2;
  if (isCleaning(a)) return 5;
  return a.step === 60 ? 60 : 10;
}

const careDefaults = [
  ["bath", "Bathing", 5, 2],
  ["hair", "Hair care", 3, 2],
  ["face", "Face care", 5, 2],
];
const careGroupNames = {
  hair: "Hair",
  face: "Face care",
  skin: "Body skincare",
  extras: "Getting ready",
};
const careXPNames = { essentials: "Daily essentials", ...careGroupNames };
const CARE_XP_PER_POINT = 2;
// Scale only the CHA awarded for a Care entry. Saved base values still price XP.
const CARE_CHA = { since: "2026-12-27", routine: 0.1, socialization: 0.5, smallReward: 0.001 };
const repeatableCare = {
  socialization: {
    name: "Socialization",
    detail: "Made time to meet someone in person.",
    attr: "CHA",
    points: 0.2,
  },
  comfortSteps: {
    name: "Step outside my comfort zone",
    detail: "Tried something new or faced a difficult task.",
    attr: "WIL",
    points: 0.05,
  },
  habitCorrections: {
    name: "Catch and correct a habit",
    detail:
      "I caught myself and chose differently, like leaving my phone locked or putting something back. Skip logging once it feels automatic.",
    attr: "WIL",
    points: 0.01,
  },
  habitSlips: {
    name: "Notice a habit slip",
    detail: "I noticed I followed an old habit, like unlocking my phone without a reason.",
    attr: "WIL",
    points: -0.005,
    baseXP: 0.002,
  },
};
const LEGACY_CARE_XP_COST = 50; // Old saves held up to 49 hundredths of CHA per group.
const careItemDefaults = [
  ["hair_wash", "hair", "Wash", 0.1],
  ["hair_condition", "hair", "Condition", 0.05],
  ["hair_spray", "hair", "Spray", 0.05],
  ["hair_oil", "hair", "Oil", 0.05],
  ["hair_salon", "hair", "Salon", 0.2],
  ["face_wash", "face", "Wash", 0.1],
  ["face_toner", "face", "Toner", 0.05],
  ["face_serum", "face", "Serum", 0.05],
  ["face_moisturizer", "face", "Moisturizer", 0.05],
  ["face_sunscreen", "face", "Sunscreen", 0.05],
  ["face_oil", "face", "Oil", 0.05],
  ["skin_cream_partial", "skin", "Partial cream", 0.05],
  ["skin_cream_full", "skin", "Full body cream", 0.1],
  ["skin_scrub_partial", "skin", "Partial scrub", 0.05],
  ["skin_scrub_full", "skin", "Full body scrub", 0.1],
  ["skin_sunscreen", "skin", "Body sunscreen", 0.05],
  ["skin_oil", "skin", "Body oil", 0.05],
  ["extra_clothes", "extras", "Dressed up / clothes", 0.05],
  ["extra_nails", "extras", "Nail polish", 0.05],
  ["extra_jewelry", "extras", "Jewelry", 0.05],
];
const OFFICE_MINIMUM = 180;
const isOffice = (a) => a.office === true || norm(a.name) === "officework";
const isReading = (a) => norm(a.name) === "readlearn" && a.schedule === "fixed";
const readingRate = (a, factor) => a.rate * factor / a.step;
const roundXP = (value) => Math.round(value * 1000) / 1000;
const attrDefaults = {
  walking: ["STR", 4000, 8001, "walking"],
  exercise: ["STR", 10, 20, "exercise"],
  study: ["INT", 30, 45, "study"],
  meditate: ["WIS", 10, 20, "meditation"],
  create: ["CRE", 20, 40, "fixed"],
  readlearn: ["INT", 15, 30, "fixed"],
  cleanorganize: ["CRE", 15, 30, "fixed"],
  journaling: ["WIS", 5, 0, "journal"],
  officework: ["INT", OFFICE_MINIMUM, 0, "fixed"],
};
const CREATE_DAILY_XP = 9;
const CLEAN_BANK_LIMIT = 105;
function isCleaning(a) {
  return a?.schedule === "fixed" && (a.cleaning === true || norm(a.name) === "cleanorganize");
}
// A deposit is positive, a withdrawal negative. Recorded time always stays actual.
const creditedMinutes = (log) => log.minutes - (log.cleanBank || 0);
const PLAN = {
  walking: [1, 10, 1],
  exercise: [2, 10, 1],
  study: [2, 10, 0.5],
  meditate: [2, 10, 1],
  create: [6, 10, 0.5],
  readlearn: [6, 10, 0.5],
  cleanorganize: [2, 15, 1],
  journaling: [4, 10, 1],
  officework: [3, 60, 0.5],
};
const STAGES = [
  { name: "Foundation", target: 2, min: 10, promote: 10 },
  { name: "Developing", target: 3, min: 20, promote: 15 },
  { name: "Established", target: 4, min: 30, promote: 0 },
];
// Saved wear values are indices. Keep this order compatible with existing backups.
const WEAR_XP_STEP = 0.25;
const WEAR_RULES = [
  {
    label: "Under 8 hours",
    charisma: -0.25,
    xp: -2 * WEAR_XP_STEP,
    since: "2026-12-27",
    previousXP: -0.25,
  },
  { label: "8 to under 15 hours", charisma: -0.1, xp: -WEAR_XP_STEP },
  { label: "15 to under 20 hours", charisma: 0.05, xp: WEAR_XP_STEP },
  { label: "20+ hours", charisma: 0.1, xp: 2 * WEAR_XP_STEP },
];
const WEAR_XP_LABEL = "Invisalign · logged wear";
