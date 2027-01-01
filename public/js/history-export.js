"use strict";

const historyRanges = [
  ["today", "Today"],
  ["week", "Past week"],
  ["1", "Past month"],
  ["2", "Past 2 months"],
  ["3", "Past 3 months"],
  ["6", "Past 6 months"],
];

// Use the open game date, even after midnight. Count backwards from the
// exclusive end and clamp short months instead of overflowing into March.
function historyStart(end, range) {
  if (range === "today") return end;
  if (range === "week") return dayAdd(end, -6);
  const [year, month, date] = dayAdd(end, 1).split("-").map(Number);
  const target = month - 1 - Number(range);
  const last = new Date(Date.UTC(year, target + 1, 0)).getUTCDate();
  return new Date(Date.UTC(year, target, Math.min(date, last))).toISOString().slice(0, 10);
}

function historyReport(range) {
  const end = gameDay(),
    start = historyStart(end, range);
  const names = new Map(state.activities.map((a) => [a.id, a.name]));
  names.set(LIFE, "Life");
  names.set(ENT, "Entertainment");
  const studyIds = new Set(state.activities.filter((a) => a.schedule === "study").map((a) => a.id));
  const studyTags = new Set();
  const logs = state.logs
    .filter((l) => l.date >= start && l.date <= end)
    .sort((a, b) => a.date.localeCompare(b.date));
  const byDate = new Map(),
    totals = new Map();
  for (const log of logs) {
    if (!byDate.has(log.date)) byDate.set(log.date, []);
    byDate.get(log.date).push(log);
    if (log.minutes) totals.set(log.activity, (totals.get(log.activity) || 0) + log.minutes);
  }
  const activities = [...totals.keys()].sort((a, b) => totals.get(b) - totals.get(a));
  const reflections = reflectionEntries().filter((r) => r.date >= start && r.date <= end);
  const care = careHistoryEntries().filter((r) => r.date >= start && r.date <= end);
  const days = [];
  // Don't count time before the journey began as missing. Keep backdated sessions.
  for (let date = start; date <= end; date = dayAdd(date, 1)) {
    const entries = byDate.get(date) || [];
    const marks = reflections.filter((r) => r.date === date).map((r) => r.label);
    if (
      date < state.journey.start &&
      !entries.length &&
      !marks.length &&
      !care.some((r) => r.date === date)
    )
      continue;
    const minutes = new Map();
    for (const log of entries)
      minutes.set(log.activity, (minutes.get(log.activity) || 0) + log.minutes);
    const studyMinutes = new Map();
    for (const log of entries) {
      if (!studyIds.has(log.activity)) continue;
      const tag = log.study || "";
      studyTags.add(tag);
      studyMinutes.set(tag, (studyMinutes.get(tag) || 0) + log.minutes);
    }
    days.push({ date, marks, minutes, studyMinutes, ...timeBudget(date, entries) });
  }
  const rest = days.filter(d => recoveryDay(d.date)).map(d => ({date:d.date, recovery:true}));
  const entries = [...logs, ...reflections, ...care, ...rest].sort((a, b) => a.date.localeCompare(b.date));
  return {
    start,
    end,
    logs,
    entries,
    names,
    activities,
    totals,
    days,
    studyIds,
    studyTags: [...studyTags].sort(),
  };
}

function historyRows(report, daily) {
  const { entries, names, activities, days, studyIds, studyTags } = report;
  if (daily)
    return [
      [
        "Game date",
        "Accounted (min)",
        "Unaccounted (min)",
        "Over 16h (min)",
        ...activities.map((id) => names.get(id) + " (logged min)"),
        ...studyTags.map((tag) => "Of Study (min) · " + studyLabel(tag)),
        "Recovery Day",
        "Physical self-perception",
        "Mental self-perception",
        "Personal moods",
        ...REFLECTIONS.map((r) => r.label),
      ],
      ...days.map((d) => [
        d.date,
        d.used,
        d.remaining,
        d.excess,
        ...activities.map((id) => d.minutes.get(id) || 0),
        ...studyTags.map((tag) => d.studyMinutes.get(tag) || 0),
        recoveryDay(d.date) ? "Yes" : "",
        ["Negative", "Neutral", "Great"][careRecord(d.date).mirror] || "",
        MENTAL_LABELS[state.mentalRatings?.[d.date]] || "",
        (state.moods?.[d.date] ?? []).join("\n"),
        ...REFLECTIONS.map((r) => (d.marks.includes(r.label) ? "Yes" : "")),
      ]),
    ];
  return [
    [
      "Game date",
      "Activity",
      "Entry",
      "Minutes",
      "Steps",
      "Session XP",
      "Timer start (UTC)",
      "Note",
      "Cleaning bank change (min)",
      "Study track",
      "Study practice",
    ],
    ...entries.map((l) => {
      if (l.recovery) return [l.date, "Recovery Day", "Recovery", "", "", "", "", "", "", "", ""];
      if (l.activity === undefined && l.details)
        return [l.date, l.label, "Care log", "", "", "", "", l.details.join(" • "), "", "", ""];
      if (l.activity === undefined)
        return [l.date, l.label, "Care reflection", "", "", "", "", "", "", "", ""];
      return [
        l.date,
        names.get(l.activity),
        l.cleanBank < 0
          ? "Cleaning bank"
          : l.journal
            ? "Completion"
            : l.steps !== undefined
              ? "Steps"
              : l.started !== undefined
                ? "Timer"
                : "Manual",
        l.minutes || "",
        l.steps ?? "",
        l.xp,
        l.started === undefined ? "" : new Date(l.started).toISOString(),
        l.note,
        l.cleanBank ?? "",
        ...(studyIds.has(l.activity) ? studyParts(l.study) : ["", ""]),
      ];
    }),
  ];
}

function historyCSV(rows) {
  // Quote text, preserve line breaks and keep user notes from running as formulas.
  function cell(value) {
    if (typeof value === "number") return String(value);
    const text = String(value ?? "");
    const prefix = /^\s*[=+@-]/.test(text) ? "'" : "";
    return '"' + prefix + text.replaceAll('"', '""') + '"';
  }
  return "\uFEFF" + rows.map((row) => row.map(cell).join(",")).join("\r\n") + "\r\n";
}

function downloadHistory(report, daily) {
  const csv = historyCSV(historyRows(report, daily));
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `Life_Quest_${daily ? "daily" : "sessions"}_${report.start}_to_${report.end}.csv`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

function historyExportDialog() {
  openDialog(`<h2>Export activity history</h2>
    <label for="historyRange">Period ending on your open game day</label>
    <select id="historyRange">${historyRanges.map(([value, label]) => `<option value="${value}">${label}</option>`).join("")}</select>
    <div id="historySummary" aria-live="polite"></div>
    <p class="muted">Sessions include Study track and practice. Daily totals break down the same Study minutes by label. Both files include Care reflections. Blank reflections are unmarked.</p>
    <div class="form-actions"><button id="saveSessions" class="primary">Sessions CSV</button>
    <button id="saveDaily">Daily totals CSV</button></div>`);
  const select = $("historyRange");
  select.value = "week";
  function update() {
    const report = historyReport(select.value);
    const { start, end, activities, totals, names, days, entries } = report;
    const used = days.reduce((sum, d) => sum + d.used, 0);
    const remaining = days.reduce((sum, d) => sum + d.remaining, 0);
    const overlap = [...totals.values()].reduce((sum, m) => sum + m, 0) - used;
    $("historySummary").innerHTML =
      `<p class="muted">${start === end ? end : start + " – " + end} · ${entries.length} ${entries.length === 1 ? "entry" : "entries"} · ${days.length} game ${days.length === 1 ? "day" : "days"}</p>
      <strong>${duration(used)} accounted · ${duration(remaining)} unaccounted</strong>
      ${activities.map((id) => `<div class="row between skillrow"><span>${esc(names.get(id))}</span><span class="num">${duration(totals.get(id))}</span></div>`).join("")}
      ${overlap ? `<p class="muted">Activity times include ${duration(overlap)} of overlapping timers. Accounted time counts it once.</p>` : ""}
      ${entries.length ? "" : '<p class="muted">No entries for this period.</p>'}`;
    $("saveSessions").disabled = !entries.length;
    $("saveDaily").disabled = !days.length;
    $("saveSessions").onclick = () => downloadHistory(report, false);
    $("saveDaily").onclick = () => downloadHistory(report, true);
  }
  select.onchange = update;
  update();
}
