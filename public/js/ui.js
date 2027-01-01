"use strict";
// Render dashboard, skills, rewards, attributes and settings.
function applyDecay() {} // consistency is settled only during the morning reset

let tab = "today",
  mode = "current",
  historyLimit = 8,
  toastTimer;
function notify(msg) {
  $("toast").textContent = msg;
  $("toast").hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => ($("toast").hidden = true), 3500);
}
function minutesFor(id = null, days = null) {
  const d = gameDay();
  return state.logs.reduce(
    (sum, l) =>
      sum +
      ((id === null ? isProductive(l.activity) : l.activity === id) &&
      (days === null || (diff(d, l.date) >= 0 && diff(d, l.date) < days))
        ? l.minutes
        : 0),
    0,
  );
}
function setTab(t) {
  tab = t;
  document.querySelectorAll(".page").forEach((p) => (p.hidden = p.id !== t));
  document
    .querySelectorAll(".nav button")
    .forEach((b) => b.classList.toggle("active", b.dataset.tab === t));
  applyDecay();
  render();
  window.scrollTo(0, 0);
}
// Viewing a past day never moves the game's settlement clock.
let selectedDate = null;
const viewDate = () => (validPast(selectedDate) ? selectedDate : gameDay());
function selectDate(date) {
  selectedDate = validPast(date) ? date : null;
  $("scoreDate").value = selectedDate || "";
  render();
  window.scrollTo(0, 0);
}
function refreshLevelBadge(now = Date.now()) {
  const age = now - state.levelUpAt;
  $("newLevel").hidden = !(
    age >= 0 &&
    age < 86400000 &&
    getLevel(xpTotal()).level === state.highest
  );
}

function renderLevelUp() {
  refreshLevelBadge();
  const crossing = pendingLevelUp;
  pendingLevelUp = null;
  if (crossing?.game !== state) return;
  const gained = state.highest - crossing.from;
  $("levelJourney").textContent = lvl(crossing.from) + " → " + lvl(state.highest);
  $("levelEggs").textContent = "+" + gained + (gained === 1 ? " golden egg" : " golden eggs");
  $("levelSparks").innerHTML = Array.from(
    { length: 32 },
    (_, i) =>
      `<i style="--angle:${i * 11.25}deg;--reach:${100 + (i % 5) * 20}px;animation-delay:${(i % 3) * 80}ms"></i>`,
  ).join("");
  if (!$("celebration").open) $("celebration").showModal();
}

function render() {
  if (tab === "brain") renderBrain();
  const date = viewDate(),
    past = date !== gameDay(),
    lv = getLevel(xpTotal()),
    act = active();
  $("dateBar").hidden = tab !== "today" && tab !== "care";
  $("dateBar").classList.toggle("past", past);
  $("viewDate").value = date;
  $("viewDate").max = gameDay();
  $("viewDate").min = dayAdd(gameDay(), -3650);
  $("previousDate").disabled = date === $("viewDate").min;
  $("nextDate").disabled = !past;
  $("backToday").hidden = $("editFullDay").hidden = !past;
  $("deleteDay").hidden = !past || !hasDayEntries(date);
  $("dateMode").textContent = past
    ? "Past day · Add entries or edit Life and entertainment time."
    : "Today · Activities and care";
  $("questTitle").textContent = past ? "Quests · " + date : "Daily quests";
  $("snapshotCard").hidden = $("addQuick").hidden = $("newDay").hidden = past;
  $("dateLabel").textContent = new Date(date + "T12:00:00").toLocaleDateString(undefined, {
    weekday: "long",
    month: "short",
    day: "numeric",
  });
  $("headerEggs").textContent = fmt(eggs());
  $("level").textContent = lvl(lv.level);
  renderLevelUp();
  $("xpText").textContent = fmt(xpTotal() - lv.base) + " / " + fmt(lv.next - lv.base) + " XP";
  $("nextText").textContent = "Next: " + lvl(lv.level + 1);
  $("xpFill").style.width =
    Math.max(0, Math.min(100, (100 * (xpTotal() - lv.base)) / (lv.next - lv.base))) + "%";
  $("dayMin").textContent =
    fmt(
      state.logs.reduce(
        (sum, l) => sum + (l.date === date && isProductive(l.activity) ? l.minutes : 0),
        0,
      ),
    ) + "m";
  $("weekMin").textContent = fmt(minutesFor(null)) + "m";
  $("dayCount").textContent = act.filter((a) => did(a, date)).length + "/" + act.length;
  const e = entSettlement();
  $("gameDay").textContent = (past ? "Viewing · " : "Game day · ") + date;
  $("pastLog").textContent = past ? "Fill full day" : "+ Past day";
  const journey = journeyProgress();
  $("weekInfo").textContent = past ? "Open game day · " + gameDay() : journey.label;
  const extension = diff(journey.end, JOURNEY_END);
  $("planFinish").textContent = "Plan finish · " + journey.finish;
  $("planExtension").textContent = extension
    ? `+${extension} ${extension === 1 ? "day" : "days"} from recovery`
    : "";
  renderGarden(journey);
  const c = state.collapse,
    loss = Math.max(0, c.peak - xpTotal()),
    limit = collapseLimit(gameDay());
  $("stableLevel").textContent = lvl(c.stable);
  $("collapseStatus").textContent = recovering()
    ? "After Collapse · half XP through " + c.until
    : fmt(loss) +
      " / " +
      limit +
      " XP drawdown toward Collapse · " +
      c.days +
      "/14 checkpoint days";
  $("collapseFill").style.width = Math.min(100, (loss / limit) * 100) + "%";
  if (frozen(gameDay())) $("collapseStatus").textContent += " · Collapse protected today";
  $("newDay").disabled = day() <= date || !!state.timer;
  $("entToday").textContent = duration(e.used) + " / " + duration(e.available);
  $("entFill").style.width = Math.min(100, (e.used / e.available) * 100) + "%";
  $("bankText").textContent = "Saved bank: " + duration(state.bank);
  $("entPenalty").textContent = e.penalty ? "Pending −" + e.penalty + " XP" : "No pending penalty";
  $("bankHint").textContent =
    "If you end the day now: " +
    duration(e.bank) +
    " banked" +
    (e.overflow ? " · " + duration(e.overflow) + " overflow discarded" : "") +
    (e.excess ? " · " + duration(e.excess) + " over allowance" : "");
  if (frozen(gameDay()))
    $("bankHint").textContent = "Day frozen · No entertainment deduction or bank change.";
  if (past) {
    $("entToday").textContent = duration(timeFor(ENT, date));
    $("bankText").textContent = "Recorded on " + date;
    $("entPenalty").textContent = "";
    $("bankHint").textContent = "Late entries leave the bank unchanged.";
  }
  $("entFill").hidden = past;
  renderEntertainmentDays(date);
  renderTimeBudget(date);
  renderScoreLog();
  renderPenalties();
  // Use the same awards as Activity History, including carry and recovery rates.
  const dailyXP = new Map();
  const dailyPER = new Map(dailyEffort(date).map((e) => [e.perActivity, e.points]));
  for (const log of state.logs) {
    if (log.date === date) dailyXP.set(log.activity, (dailyXP.get(log.activity) ?? 0) + log.xp);
  }
  $("tasks").innerHTML = act.length
    ? act
        .map((a) => {
          if (a.schedule === "journal") {
            const award = journalAward(a, date);
            const minutes = timeFor(a.id, date);
            const logged = minutes ? duration(minutes) : "Logged";
            const info = award ? logged + (past ? "" : " today") + " · ✓" : "Not logged";
            return `<div class="task"><div class="taskicon">${esc(a.icon)}</div>
              <div class="grow"><label for="journal-check" class="name">${esc(a.name)}</label>
              <div class="muted ${award ? "done" : ""}">${info} · ${fmt(dailyXP.get(a.id) ?? 0)} XP</div>
              <div class="muted tiny">${past ? (award ? "Completed" : "Past day") : ruleStatusHtml(a)} · ${signedXP(journalXP(date))} once daily · ${esc(a.attr)} progress</div></div>
              <input type="checkbox" id="journal-check" data-journal="${esc(a.id)}" ${award ? "checked" : ""} ${award && (past || !award.journal) ? "disabled" : ""}>
              <button data-log="${esc(a.id)}">+ Time</button></div>`;
          }
          const m = a.schedule === "walking" ? stepTotal(a.id, date) : timeFor(a.id, date);
          const cleaning = isCleaning(a) && !past ? cleaningBank(a) : null;
          const covered = !m && isCleaning(a) && did(a, date);
          const earned = roundXP(dailyXP.get(a.id) ?? 0);
          const reading = isReading(a) && !past;
          const limit = dailyBaseCap(a) * (past ? pastFactor(date) : xpFactor());
          return (
            '<div class="task"><div class="taskicon">' +
            esc(a.icon) +
            '</div><div class="grow"><div class="name">' +
            esc(a.name) +
            '</div><div class="muted ' +
            (reading ? (did(a, date) ? "done" : "") : m || covered ? "done" : "") +
            '">' +
            (reading
              ? fmt(m) + " of " + minLabel(a, date) + " today" + (did(a, date) ? " · ✓" : "")
              : m
              ? (a.schedule === "walking"
                  ? fmt(m) + " steps"
                  : a.step === 60
                    ? duration(m)
                    : fmt(m) + " min") +
                (past ? " recorded" : " today") +
                (did(a, date) ? " · ✓" : "")
              : covered
                ? "Covered by bank · ✓"
                : cleaning?.used
                  ? bankDescription(-cleaning.used)
                  : "Not logged") +
            " · " +
            fmt(earned) +
            " XP" +
            (dailyPER.has(a.id) ? " · +" + fmt(dailyPER.get(a.id)) + " PER" : "") +
            (Number.isFinite(limit)
              ? " · " + fmt(limit) + " XP cap" + (earned >= limit ? " reached" : "")
              : "") +
            '</div><div class="muted tiny">' +
            (past ? (did(a, date) ? "Completed" : "Past day") : ruleStatusHtml(a)) +
            (cleaning
              ? " · " + cleaning.remaining + " min left"
              : reading || (!past && a.schedule === "stretch" && !a.activation)
                ? ""
                : " · minimum " + esc(minLabel(a, date))) +
            "</div>" +
            (a.schedule === "study" && m ? studyDaySummary(a, date) : "") +
            (cleaning ? cleaningStatus(a, cleaning, m) : "") +
            "</div>" +
            (isOffice(a) ? '<button class="quiet" data-office-days="1">Holidays</button>' : "") +
            '<button data-log="' +
            esc(a.id) +
            '" aria-label="Log ' +
            esc(a.name) +
            '">' +
            (a.schedule === "walking" ? "Log steps" : "+ Log") +
            "</button></div>"
          );
        })
        .join("")
    : '<div class="empty">Add an activity to begin.</div>';
  $("timerCard").hidden = past || !state.timer;
  if (state.timer) {
    $("timerName").textContent =
      state.timer.activity === LIFE
        ? "Life"
        : state.timer.activity === ENT
          ? "Entertainment"
          : state.timer.study
            ? studyLabel(state.timer.study)
            : state.activities.find((a) => a.id === state.timer.activity)?.name || "Session";
  }
  tick();
  const lifeOnly = $("historyFilter").value === "life";
  const reflectionsOnly = $("historyFilter").value === "reflections";
  const careOnly = $("historyFilter").value === "care";
  const reflections = lifeOnly || careOnly ? [] : reflectionEntries();
  const care = lifeOnly || reflectionsOnly ? [] : careHistoryEntries();
  const careDates = new Set(care.map((row) => row.date));
  $("calendar").innerHTML = Array.from({ length: 28 }, (_, i) => {
    const d = dayAdd(gameDay(), i - 27),
      count = state.logs
        .filter((l) => l.date === d && (!lifeOnly || l.activity === LIFE))
        .reduce((sum, l) => sum + l.minutes, 0);
    const marks = reflections.filter((r) => r.date === d).map((r) => r.label);
    const hit = careOnly
      ? careDates.has(d)
      : reflectionsOnly
        ? marks.length > 0
        : lifeOnly
          ? count > 0
          : journey.logged.has(d);
    return (
      '<button class="day ' +
      (recoveryDay(d) ? "rest-day " : "") +
      (hit ? "hit " : "") +
      (d === date ? "now" : "") +
      '" data-pastdate="' +
      d +
      '" ' +
      (d === date ? "aria-current=true" : "") +
      ' title="' +
      d +
      (recoveryDay(d) ? " · Recovery Day" : "") +
      ": " +
      (careOnly
        ? hit
          ? "Care logged"
          : "No Care logged"
        : reflectionsOnly
          ? esc(marks.join(", ") || "Unmarked")
          : esc([count + " min", ...marks].join(", "))) +
      '" aria-label="Open logs for ' +
      d +
      '">' +
      Number(d.slice(-2)) +
      "</button>"
    );
  }).join("");
  const sessions =
    reflectionsOnly || careOnly
      ? []
      : state.logs.filter((l) => !lifeOnly || l.activity === LIFE).reverse();
  const logs = [...reflections, ...care, ...sessions]
    .filter((entry) => !past || entry.date === date)
    .sort((a, b) => b.date.localeCompare(a.date));
  $("history").innerHTML = logs.length
    ? logs.slice(0, historyLimit).map(historyRow).join("")
    : lifeOnly
      ? '<div class="empty">No Life sessions here. Use + Life above to log one.</div>'
      : '<div class="empty">No entries for this view.</div>';
  $("moreHistory").hidden = logs.length <= historyLimit;
  renderAttributes();
  renderCare();
  const chosen = state.moods?.[date] ?? [];
  const recent = new Set(Object.keys(state.moods ?? {}).sort().reverse().flatMap(d => state.moods[d]));
  const phrases = [...chosen, ...[...recent].filter(p => !chosen.includes(p)).slice(0, 6)];
  $("myMoods").innerHTML = phrases.map(p => {
    const active = chosen.includes(p);
    return `<button data-mood="${esc(p)}" aria-pressed="${active}" class="${active ? "active" : ""}">${active ? "✓ " : ""}${esc(p)}</button>`;
  }).join("");
  $("moodHelp").textContent = phrases.length ? "Tap a phrase to add or remove it for this day." : "";
  $("mentalChoices").innerHTML =
    MENTAL_LABELS.map((label, i) => {
      const selected = state.mentalRatings?.[date] === i;
      return `<button data-mental="${i}" aria-pressed="${selected}" class="${selected ? "active" : ""}">${label}</button>`;
    }).join("") + '<button data-mental="-1" class="quiet">Clear</button>';
  for (const { id, key } of REFLECTIONS) {
    const dates = state[key] ?? [];
    $(id).disabled = false;
    $(id).checked = dates.includes(date);
    $(id + "Count").textContent =
      dates.length + (dates.length === 1 ? " day" : " days") + " marked all time";
  }
  renderSkills();
  renderTodos();
  renderRewards();
  renderRecovery(date);
  renderSettings();
  renderSnapshot();
}
// Reflections are dated notes, separate from timed and scored sessions.
function reflectionEntries() {
  const moods = Object.entries(state.moods ?? {}).flatMap(([date, phrases]) =>
    phrases.map(phrase => ({date, label: "Mood · " + phrase})));
  return moods.concat(REFLECTIONS.flatMap(({ key, label }) =>
    (state[key] ?? []).map((date) => ({ date, label })),
  ));
}
// Read the recorded actions directly. Projected deductions aren't activity entries.
function careHistoryEntries() {
  const rows = [];
  for (const [date, record] of Object.entries(state.care)) {
    const actions = [];
    const add = (name, count) => {
      if (count) actions.push(name + (count > 1 ? " ×" + count : ""));
    };
    add("Bathing", record.bath);
    add("Brushing", brushCount(date));
    for (const [group, name] of Object.entries(careGroupNames)) {
      const items = checkedItems(date, group);
      for (const item of items) add(name + " · " + item.name, item.count);
      if (!items.length) add(name, group === "extras" ? record.ready : record[group]);
    }
    for (const [key, action] of Object.entries(repeatableCare))
      add(action.name, repeatCount(date, key));
    const mirror = ["Negative", "Neutral", "Great"][record.mirror];
    if (mirror) actions.push("Physical self-perception · " + mirror);
    const wear = WEAR_RULES[record.wear];
    if (wear) rows.push({ date, label: "Invisalign", details: [wear.label] });
    if (actions.length) rows.push({ date, label: "Care", details: actions });
  }
  for (const [date, value] of Object.entries(state.mentalRatings ?? {}))
    rows.push({ date, label: "Mental self-perception", details: [MENTAL_LABELS[value]] });
  return rows;
}
function historyRow(entry) {
  if (entry.activity !== undefined) return sessionRow(entry);
  if (entry.details)
    return `<div class="history"><div class="grow">
    <div class="row between"><span class="name">${entry.label}</span>
    <button class="history-date" data-pastdate="${esc(entry.date)}">${esc(entry.date)}</button></div>
    <div class="muted" style="overflow-wrap:anywhere">${entry.details.map(esc).join(" • ")}</div>
    </div><button class="quiet session-edit" data-caredate="${esc(entry.date)}">View care</button></div>`;
  return `<div class="history"><div class="grow"><div class="name">${esc(entry.label)}</div>
    <button class="history-date" data-pastdate="${esc(entry.date)}">${esc(entry.date)}</button>
    </div><span class="muted">Care reflection</span></div>`;
}
function sessionRow(l) {
  const a = state.activities.find((a) => a.id === l.activity);
  return (
    '<div class="history"><div class="grow"><div class="name">' +
    esc(
      l.study
        ? studyLabel(l.study)
        : l.activity === LIFE
          ? "Life"
          : l.activity === ENT
            ? "Entertainment"
            : a?.name || "Activity",
    ) +
    '</div><div class="muted">' +
    '<button class="history-date" data-pastdate="' +
    esc(l.date) +
    '">' +
    esc(l.date) +
    "</button>" +
    (l.note ? " · " + esc(l.note) : "") +
    '</div></div><div style="text-align:right"><div>' +
    (l.journal
      ? "Completed"
      : l.steps !== undefined
        ? fmt(l.steps) + " steps"
        : l.cleanBank < 0
          ? bankDescription(l.cleanBank)
          : l.minutes + " min" + (l.cleanBank ? " · " + bankDescription(l.cleanBank) : "")) +
    '</div><div class="muted">' +
    (l.activity === LIFE || l.journalTime
      ? "Time only"
      : l.activity === ENT
        ? "Allowance"
        : "+" + fmt(l.xp) + " XP") +
    (canEditTime(l)
      ? '<button class="quiet session-edit" data-editminutes="' + esc(l.id) + '">Edit</button>'
      : a?.schedule === "study"
        ? '<button class="quiet session-edit" data-retag="' + esc(l.id) + '">Label</button>'
        : "") +
    "</div></div></div>"
  );
}
function lifetimeSkillRow({ a, v }, max) {
  const volume =
    a.schedule === "walking"
      ? fmt(state.logs.reduce((sum, l) => sum + (l.activity === a.id ? l.steps || 0 : 0), 0)) +
        " steps"
      : duration(minutesFor(a.id));
  return `<div class="skillrow">
    <div class="row between"><span class="name">${esc(a.icon)} ${esc(a.name)}${a.archived ? " (archived)" : ""}</span>
    <span class="num">${fmt(v)} XP</span></div>
    <div class="track"><div class="fill" style="width:${(100 * v) / max}%;background:#83d5bd"></div></div>
    <div class="muted">${volume} recorded${a.lost ? " · " + fmt(a.lost) + " XP deducted" : ""}</div>
  </div>`;
}

function renderSkills() {
  const lifetime = mode === "lifetime";
  const act = lifetime ? state.activities : active(),
    entries = act.map((a) => ({
      a,
      v: lifetime
        ? a.lifetimeXp
        : mode === "current"
          ? Math.max(0, a.xp)
          : a.schedule === "walking"
            ? 0
            : mode === "week"
              ? minutesFor(a.id, 7)
              : mode === "month"
                ? minutesFor(a.id, 30)
                : minutesFor(a.id),
    }));
  const rawMax = Math.max(1, ...entries.map((e) => e.v));
  const step =
    rawMax <= 5
      ? 1
      : rawMax <= 25
        ? 5
        : rawMax <= 100
          ? 20
          : Math.pow(10, Math.floor(Math.log10(rawMax))) / 2;
  const max = Math.ceil(rawMax / step) * step,
    unit = mode === "current" || lifetime ? "XP" : "min";
  let n = entries.length,
    R = 87,
    cx = 170,
    cy = 143;
  const point = (i, r) => [
    cx + R * r * Math.sin((i * 2 * Math.PI) / n),
    cy - R * r * Math.cos((i * 2 * Math.PI) / n),
  ];
  const coords = (r) => entries.map((_, i) => point(i, r).join(",")).join(" ");
  let s = "<title>Skill map: " + esc(unit) + "</title>";
  if (n >= 3) {
    for (let j = 1; j <= 4; j++)
      s +=
        '<polygon points="' +
        coords(j / 4) +
        '" fill="none" stroke="#52616d" stroke-opacity=".5"/>';
    entries.forEach((e, i) => {
      const p = point(i, 1);
      s +=
        '<line x1="' +
        cx +
        '" y1="' +
        cy +
        '" x2="' +
        p[0] +
        '" y2="' +
        p[1] +
        '" stroke="#52616d" stroke-opacity=".5"/>';
    });
    s +=
      '<polygon points="' +
      entries.map((e, i) => point(i, e.v / max).join(",")).join(" ") +
      '" fill="#83d5bd" fill-opacity=".26" stroke="#83d5bd" stroke-width="2.5"/>';
    entries.forEach((e, i) => {
      const p = point(i, e.v / max),
        l = point(i, 1.3),
        label = e.a.name.length > 13 ? e.a.name.slice(0, 11) + "…" : e.a.name;
      s +=
        '<circle cx="' +
        p[0] +
        '" cy="' +
        p[1] +
        '" r="4" fill="#83d5bd"/><text x="' +
        l[0] +
        '" y="' +
        (l[1] - 3) +
        '" text-anchor="middle">' +
        esc(label) +
        '</text><text x="' +
        l[0] +
        '" y="' +
        (l[1] + 11) +
        '" text-anchor="middle" style="fill:#83d5bd;font-size:10px">' +
        fmt(e.v) +
        "</text>";
    });
  } else {
    entries.forEach((e, i) => {
      let y = 80 + i * 60;
      s +=
        '<text x="20" y="' +
        y +
        '">' +
        esc(e.a.name) +
        " · " +
        fmt(e.v) +
        " " +
        unit +
        '</text><rect x="20" y="' +
        (y + 10) +
        '" width="300" height="9" rx="4" fill="#10151b"/><rect x="20" y="' +
        (y + 10) +
        '" width="' +
        (300 * e.v) / max +
        '" height="9" rx="4" fill="#83d5bd"/>';
    });
    if (!n) s += '<text x="170" y="145" text-anchor="middle">No active skills</text>';
  }
  $("radar").innerHTML = s;
  $("radarCaption").textContent = lifetime
    ? "Lifetime skill XP before deductions · Care shown separately below"
    : "Outer edge = " +
      fmt(max) +
      " " +
      unit +
      " · " +
      (mode === "current"
        ? "Current skill XP after decay"
        : mode === "week"
          ? "Minutes in the last 7 days"
          : mode === "month"
            ? "Minutes in the last 30 days"
            : "All recorded minutes") +
      " · Walking steps shown separately below";
  $("currentXp").textContent = fmt(xpTotal());
  const skillsEarned = state.activities.reduce((s, a) => s + a.lifetimeXp, 0);
  // Older saves can have activity losses from before adjustment history began.
  const skillLoss = state.activities.reduce((sum, activity) => sum + activity.lost, 0);
  const otherLoss = state.adjustments
    .filter(({ label }) =>
      [
        WEAR_XP_LABEL,
        "Entertainment exceeded allowance",
        "Collapse · checkpoint rollback",
      ].includes(label),
    )
    .reduce((sum, entry) => sum + Math.max(0, -entry.xp), 0);
  // extraXP already includes character-wide penalties. Add those back once,
  // while each skill's lifetimeXp already excludes the effect of skill losses.
  const otherEarned = roundXP(state.extraXP + otherLoss);
  $("lifetimeXp").textContent = fmt(roundXP(skillsEarned + otherEarned));
  $("lostXp").textContent = fmt(roundXP(skillLoss + otherLoss));
  const careRows = Object.entries(careXPNames).map(([key, name]) => [name, state.careXP[key].xp]);
  const wearEarned = state.adjustments.reduce(
    (sum, e) => sum + (e.label === WEAR_XP_LABEL ? Math.max(0, e.xp) : 0),
    0,
  );
  careRows.push(["Invisalign", roundXP(wearEarned)]);
  const careEarned = roundXP(careRows.reduce((sum, [, xp]) => sum + xp, 0));
  const other = roundXP(otherEarned - careEarned);
  $("xpBreakdown").textContent =
    "Earned · Skills " +
    fmt(skillsEarned) +
    " XP · Care " +
    fmt(careEarned) +
    " XP" +
    (other ? " · Other adjustments " + fmt(other) + " XP" : "");
  if (lifetime) {
    $("skillList").innerHTML =
      entries.map((entry) => lifetimeSkillRow(entry, max)).join("") +
      "<h3>Care · " +
      fmt(careEarned) +
      " XP</h3>" +
      careRows
        .map(
          ([name, xp]) =>
            `<div class="skillrow row between"><span>${esc(name)}</span><span class="num">${fmt(xp)} XP</span></div>`,
        )
        .join("");
    return;
  }
  $("skillList").innerHTML = entries
    .map(({ a, v }) => {
      return (
        '<div class="skillrow"><div class="row between"><span class="name">' +
        esc(a.icon) +
        " " +
        esc(a.name) +
        '</span><span class="num">' +
        (mode !== "current" && a.schedule === "walking"
          ? fmt(
              state.logs.reduce(
                (n, l) =>
                  n +
                  (l.activity === a.id &&
                  diff(gameDay(), l.date) >= 0 &&
                  diff(gameDay(), l.date) < (mode === "week" ? 7 : 30)
                    ? l.steps || 0
                    : 0),
                0,
              ),
            ) + " steps"
          : fmt(mode === "current" ? a.xp : v) + " " + unit) +
        '</span></div><div class="track"><div class="fill" style="width:' +
        (100 * v) / max +
        '%;background:#83d5bd"></div></div><div class="row between"><span class="status">' +
        ruleStatusHtml(a) +
        '</span><span class="muted">' +
        (a.schedule === "journal"
          ? "1 base XP per day"
          : a.schedule === "walking"
            ? minLabel(a, gameDay())
            : timedSkillHint(a)) +
        '</span></div><div class="muted">' +
        esc(continuityLabel(a)) +
        "</div></div>"
      );
    })
    .join("");
}
function renderRewards() {
  renderFreezes();
  let e = eggs(),
    next = state.rewards
      .map((r) => r.eggs)
      .filter((n) => n > e)
      .sort((a, b) => a - b)[0];
  $("eggTotal").textContent = fmt(e);
  $("eggSummary").textContent =
    fmt(state.highest - START) +
    " earned · " +
    fmt(spent()) +
    " redeemed · " +
    fmt(state.collapse.lostEggs) +
    " lost · highest level " +
    lvl(state.highest);
  $("eggProgress").style.width = (next ? Math.min(100, (e / next) * 100) : 100) + "%";
  $("eggNext").textContent = next
    ? fmt(next - e) + " more eggs to the next locked reward"
    : state.rewards.length
      ? "All reward tiers unlocked"
      : "Add a reward to set a goal";
  $("rewardList").innerHTML = state.rewards.length
    ? state.rewards
        .slice()
        .sort((a, b) => a.eggs - b.eggs)
        .map(
          (r) =>
            '<div class="reward"><i class="egg"></i><div class="grow"><div class="name">' +
            esc(r.name) +
            '</div><div class="muted">' +
            r.eggs +
            " eggs · limit " +
            money(r.price) +
            '</div><button class="quiet subtlebutton" data-editreward="' +
            esc(r.id) +
            '">Edit</button></div><button class="primary" data-redeem="' +
            esc(r.id) +
            '" ' +
            (e < r.eggs ? "disabled" : "") +
            ">" +
            (e < r.eggs ? r.eggs - e + " to go" : "Redeem") +
            "</button></div>",
        )
        .join("")
    : '<div class="empty">No rewards yet.</div>';
  $("redemptions").innerHTML = state.redemptions.length
    ? state.redemptions
        .slice()
        .reverse()
        .map(
          (r) =>
            '<div class="history"><div><div class="name">' +
            esc(r.name) +
            '</div><div class="muted">' +
            r.date +
            (r.recovery ? " · Recovery Bank" : r.freeze ? " · Freeze exchange" : " · limit " + money(r.price)) +
            '</div></div><span class="pill">−' +
            r.eggs +
            (r.eggs === 1 ? " egg" : " eggs") +
            "</span></div>",
        )
        .join("")
    : '<div class="empty">No rewards redeemed yet.</div>';
}
function renderAttributes() {
  const scores = attributeProjection(gameDay());
  const max = Math.max(1, ...ATTRS.map(([k]) => Math.max(0, scores[k]))),
    cx = 170,
    cy = 140,
    r = 100,
    n = ATTRS.length,
    point = (i, f) => [
      cx + r * f * Math.sin((i * 2 * Math.PI) / n),
      cy - r * f * Math.cos((i * 2 * Math.PI) / n),
    ],
    poly = (f) => ATTRS.map((_, i) => point(i, f).join(",")).join(" ");
  let html = "<title>Attribute points: practice and consistency</title>";
  for (let i = 1; i <= 4; i++)
    html +=
      '<polygon points="' + poly(i / 4) + '" fill="none" stroke="#52616d" stroke-opacity=".6"/>';
  ATTRS.forEach(([k], i) => {
    const p = point(i, 1),
      l = point(i, 1.23);
    html +=
      '<line x1="' +
      cx +
      '" y1="' +
      cy +
      '" x2="' +
      p[0] +
      '" y2="' +
      p[1] +
      '" stroke="#52616d"/><text x="' +
      l[0] +
      '" y="' +
      (l[1] - 3) +
      '" text-anchor="middle" style="fill:#e4b66b;font-weight:700">' +
      k +
      '</text><text x="' +
      l[0] +
      '" y="' +
      (l[1] + 10) +
      '" text-anchor="middle">' +
      fmt(scores[k]) +
      "</text>";
  });
  html +=
    '<polygon points="' +
    ATTRS.map(([k], i) => point(i, Math.max(0, scores[k]) / max).join(",")).join(" ") +
    '" fill="#e4b66b" fill-opacity=".25" stroke="#e4b66b" stroke-width="2.5"/>';
  $("attrRadar").innerHTML = html;
  $("attrCaption").textContent =
    "Outer ring = " +
    fmt(max) +
    " points · live projection; negative scores shown as zero on chart";
  $("attrTiles").innerHTML = ATTRS.map(
    ([k, name]) =>
      '<div class="attrtile"><span class="muted">' +
      k +
      " · " +
      name +
      '</span><strong class="' +
      (scores[k] < 0 ? "negative" : "") +
      '">' +
      fmt(scores[k]) +
      '</strong><span class="muted">' +
      (ACTIVE.includes(k)
        ? (state.qualDays[k] % 10) + "/10 qualifying days"
        : k === "WIL"
          ? "Any quest · " + continuityLabel()
          : k === "PER"
            ? "Next bonuses · " +
              ["END", "WIL"]
                .map((source) => fmt(perseveranceProgress(source).partial) + "/1 " + source)
                .join(" · ")
            : "Passive") +
      "</span></div>",
  ).join("");
  $("milestones").innerHTML = state.milestones.length
    ? state.milestones
        .map(
          (m) =>
            '<div class="mastery"><div class="row between"><div class="grow"><div class="name">' +
            esc(m.name) +
            '</div><div class="muted">' +
            m.attr +
            " · " +
            (m.completed ? "Completed " + esc(m.completed) : "Not yet demonstrated") +
            '</div></div><button data-milestone="' +
            esc(m.id) +
            '">Edit</button></div>' +
            (m.evidence
              ? '<div class="muted" style="margin-top:6px">' + esc(m.evidence) + "</div>"
              : "") +
            "</div>",
        )
        .join("")
    : '<div class="empty">Add a real-world milestone, such as passing an exam or completing a project. Record evidence when achieved. No automatic XP is awarded.</div>';
}
function ruleStatusHtml(a) {
  return esc(ruleStatus(a)).replace(
    /(?:Miss today: −|If you finish today below goal, ).*$/,
    '<strong class="miss-warning">$&</strong>',
  );
}

function missCountdown(misses) {
  const days = MISS_WINDOW - activeDistance(gameDay(), misses[0]);
  const label = misses.length === 1 ? "Clears" : "One clears";
  return label + (days === 1 ? " tomorrow" : " in " + days + " days");
}

function ruleStatus(a) {
  if (recoveryDay(gameDay())) return "Optional today";
  if (officeDayOff(a, gameDay())) return "Day off · No Office penalty";
  if (questFrozen(gameDay(), a.id))
    return did(a, gameDay()) ? "Frozen · Completed" : "Frozen · Streak protected";
  if (a.rule === "none") return "No consistency penalty";
  if (a.schedule === "stretch" && a.activation === null)
    return (
      a.target + " days in 7 · Starts after " + a.minimum + " min in one day · No penalties yet"
    );
  if (a.activation === null || a.starts === null) return "Starts after activation";
  if (gameDay() < a.starts || gameDay() < a.activation)
    return "Starts " + (a.starts > a.activation ? a.starts : a.activation);
  if (a.schedule === "walking") {
    const { next, consecutive } = walkingProgress(a, gameDay());
    const reached = did(a, gameDay());
    const status = reached ? "Target reached" : "Target pending";
    if (!next) return status + " · Final goal";
    return (
      status +
      " · " +
      (consecutive + Number(reached)) +
      "/" +
      WALKING_STREAK_DAYS +
      " days toward " +
      fmt(next) +
      " steps"
    );
  }
  if (a.schedule === "exercise") {
    const e = state.exercise,
      stage = STAGES[e.stage];
    return (
      stage.name +
      " · " +
      rollingExercise(a, gameDay()) +
      "/" +
      stage.target +
      " rolling workouts" +
      (stage.promote ? " · " + e.qualified + "/" + stage.promote + " to advance" : "")
    );
  }
  if (usesRollingMisses(a)) {
    const misses = recentMisses(a, gameDay());
    const count = misses.length;
    let summary;
    if (a.schedule === "stretch") {
      let completed = 0;
      for (let d = gameDay(); d >= previousActiveDate(gameDay(), MISS_WINDOW - 1); d = dayAdd(d, -1))
        if (did(a, d)) completed++;
      summary = completed + "/" + a.target + " days in the last 7 · " + count + " missed";
    } else
      summary = count
        ? count +
          (count === 1 ? " miss" : " misses") +
          " in 7 days · " +
          missCountdown(misses)
        : "No misses in 7 days";
    if (did(a, gameDay())) return summary + " · Today complete";
    const penalty = rollingPenalty(a, count + 1);
    if (penalty)
      return summary + " · Miss today: −" + fmt(penalty.xp) + " XP, −" + fmt(penalty.end) + " END";
    if (a.schedule !== "stretch") return summary + " · First miss is free";
    const left = freeMisses(a) - count;
    return summary + " · " + left + " free " + (left === 1 ? "miss" : "misses") + " left";
  }
  const idle = gapDays(a, gameDay());
  const penalty = gapPenalty(idle, Math.max(1, a.target), a);
  if (isReading(a)) {
    if (did(a, gameDay())) return "Goal met. Missed days reset to zero.";
    const missed = Math.max(0, idle - 1);
    const logged = timeFor(a.id, gameDay());
    const remaining = requirements(a, gameDay()).min - logged;
    const goal = `Read ${remaining}${logged ? " more" : ""} min today`;
    const count = missed === 1 ? "1 day missed" : missed + " days missed";
    const interval = Math.max(1, a.target);
    const next = (Math.floor(missed / interval) + 1) * interval;
    const loss = gapPenalty(next, interval, a);
    const cost = `${fmt(loss.xp)} XP and ${fmt(loss.end)} END`;
    const progress = missed ? `${goal} to reset the count. ${count} so far. ` : `${goal}. `;
    if (penalty) return progress + "If you finish today below goal, you lose " + cost + ".";
    return progress + `No penalty today. At ${next} missed days, you lose ${cost}.`;
  }
  if (a.schedule === "journal") {
    if (did(a, gameDay())) return "Today complete";
    const missed = Math.max(0, idle - 1);
    const summary = missed === 0 ? "No misses" : missed === 1 ? "1 miss" : missed + " misses in a row";
    if (penalty)
      return summary + " · Miss today: −" + fmt(penalty.xp) + " XP, −" + fmt(penalty.end) + " END";
    const interval = Math.max(1, a.target);
    const next = (Math.floor(missed / interval) + 1) * interval;
    return summary + " · Miss today: No XP or END loss · Next penalty at " + next + " misses";
  }
  if (penalty)
    return (
      idle + (isOffice(a) ? " inactive workdays" : " inactive days") +
      " · Miss today: −" + fmt(penalty.xp) + " XP, −" + fmt(penalty.end) + " END"
    );
  if (isOffice(a)) return idle + " inactive workdays · penalty every " + a.target + " workdays";
  return idle + " inactive · penalty every " + Math.max(1, a.target) + " days";
}

function renderSettings() {
  $("activitySettings").innerHTML = state.activities
    .map(
      (a) =>
        '<div class="task"><div class="taskicon">' +
        esc(a.icon) +
        '</div><div class="grow"><div class="name">' +
        esc(a.name) +
        '</div><div class="muted">' +
        (a.archived ? "Archived" : ruleStatusHtml(a)) +
        '</div></div><button data-editactivity="' +
        esc(a.id) +
        '" class="quiet">Edit</button></div>',
    )
    .join("");
}
let timerAudio, alertedStart;
const appTitle = document.title;
const countdownLabel = minutes => minutes < 60 ? minutes + " min" : duration(minutes);
function enableTimerAlert() {
  if (!window.AudioContext) return;
  try {
    timerAudio ??= new window.AudioContext();
    timerAudio.resume().catch(() => {});
  } catch {
    // The visual alert still works when audio is unavailable.
  }
}
function countdownAlert() {
  notify("Countdown complete. Still tracking your time.");
  if (timerAudio?.state !== "running") return;
  const tone = timerAudio.createOscillator(), volume = timerAudio.createGain();
  const now = timerAudio.currentTime;
  tone.frequency.value = 740;
  volume.gain.setValueAtTime(0, now);
  volume.gain.linearRampToValueAtTime(0.12, now + 0.02);
  volume.gain.exponentialRampToValueAtTime(0.0001, now + 0.9);
  tone.connect(volume).connect(timerAudio.destination);
  tone.start(now);
  tone.stop(now + 1);
}
function tick() {
  if (!state.timer) {
    if (document.title !== appTitle) document.title = appTitle;
    return;
  }
  const s = Math.max(0, Math.floor((Date.now() - state.timer.started) / 1000));
  const target = state.timer.targetMinutes;
  const reached = !!target && s >= target * 60;
  const display = target && !reached ? target * 60 - s : s;
  const clock = String(Math.floor(display / 60)).padStart(2, "0") + ":" + String(display % 60).padStart(2, "0");
  $("timerTime").textContent = clock;
  $("timerMode").textContent = reached ? "Total elapsed" : target ? "Time left" : "Counting up";
  document.title = clock + (reached ? " · Time’s up" : target ? " left" : " elapsed") + " · " + appTitle;
  $("timerAlert").hidden = !reached;
  if (reached && alertedStart !== state.timer.started) {
    alertedStart = state.timer.started;
    $("timerAlert").textContent = countdownLabel(target) + " countdown complete. Tracking extra time until you finish.";
    countdownAlert();
  }
  const activity = state.activities.find(a => a.id === state.timer.activity);
  const goal = $("timerGoal");
  goal.hidden = !activity || !isReading(activity) || reached;
  if (goal.hidden) return;
  const total = timeFor(activity.id, gameDay()) + Math.floor(s / 60);
  const message = total >= activity.minimum
    ? "Goal met · Timer still running. Finish & log when you’re done."
    : `The timer will keep running past your ${activity.minimum} min daily goal.`;
  if (goal.textContent !== message) goal.textContent = message;
}
