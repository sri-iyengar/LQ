"use strict";

// Illustrative task demands, not anatomical connections or readiness scores.
// Keep overlapping operations visible across modes, including both kinds of reading.
const studyPrompts = {
  peruse: [
    "vision attention language",
    "After a first pass, cover the page and name the central idea.",
  ],
  reread: [
    "vision attention language memory",
    "Before rereading, predict the next point. Check what you missed.",
  ],
  recall: [
    "attention memory language",
    "Close your notes, explain the idea, then check the gaps against the source.",
  ],
  associate: [
    "memory reasoning language",
    "Compare two ideas. Give one example where the distinction matters.",
  ],
  answer: [
    "memory reasoning planning language",
    "Try a past question without notes under a time limit. Check the answer against the marking criteria.",
  ],
  learn: [
    "attention language reasoning",
    "Explain the concept with a small example. Predict what changes when one input changes.",
  ],
  review: [
    "vision attention reasoning",
    "Trace unfamiliar code by hand. Predict its output, then run it.",
  ],
  code: [
    "reasoning planning attention",
    "Solve an unfamiliar problem without hints. Run edge cases and explain the trade-offs.",
  ],
  debug: [
    "attention reasoning planning memory",
    "Predict the cause before running a test. Check whether the fix prevents the failure.",
  ],
  interview: [
    "language reasoning memory planning",
    "Try a timed mock interview. Review correctness, clarity and where you needed hints.",
  ],
};

function studyRoute(tag) {
  const mode = tag.split(".")[1];
  // Unclassified time is real effort but gives no evidence of a particular method.
  return (studyPrompts[mode]?.[0] || "attention").split(" ");
}

// Keep untried routes in the overview, but never add them to practice totals.
function studyPaths(
  groups,
  track = "",
  mode = "",
  parent,
  datesByTag = new Map(),
) {
  const tags = new Set();
  for (const [group, methods] of Object.entries(STUDY_MODES)) {
    if (track && track !== group) continue;
    for (const method of Object.keys(methods)) {
      if (!mode || mode === method) tags.add(group + "." + method);
    }
  }
  for (const tag of groups.keys()) tags.add(tag);
  return [...tags].map((tag) => ({
    tag,
    name: tag ? studyLabel(tag) : "Study (unclassified)",
    route: studyRoute(tag),
    practiced: groups.has(tag),
    dates: datesByTag.get(tag),
    parent,
  }));
}

// Identical skill pairs may belong to several modes, so show each label separately.
function studyOverview(paths) {
  const modes = new Map();
  for (const p of paths) {
    if (p.tag?.includes(".") && !modes.get(p.tag)?.practiced)
      modes.set(p.tag, p);
  }
  if (!modes.size) return "";
  const rows = Object.entries(STUDY_TRACKS)
    .map(([track, name]) => {
      const items = [...modes.values()].filter((p) =>
        p.tag.startsWith(track + "."),
      );
      if (!items.length) return "";
      return `<div class="study-overview-row"><strong>${name}</strong>
      ${items
        .map((p) => {
          const label = studyParts(p.tag)[1].replace("Apply · ", "");
          const description =
            p.name +
            (p.practiced ? " · Logged" : " · Preview") +
            " · " +
            p.route.map((key) => brainNodes[key][4]).join(" / ");
          return `<span class="${p.practiced ? "logged" : "untried"}" title="${description}" aria-label="${description}">${p.practiced ? "✓ " : ""}${label}</span>`;
        })
        .join("")}</div>`;
    })
    .join("");
  return `<div class="study-overview">${rows}
    <p class="muted">${[...modes.values()].some((p) => !p.practiced) ? "Purple dots show Study modes with no entry yet. A lit link can also belong to another mode." : "All listed modes have at least one entry."}</p></div>`;
}

function studyPractice(activity, date, track = "", mode = "") {
  const groups = new Map(),
    datesByTag = new Map(),
    days = new Map();
  let minutes = 0;
  for (const log of state.logs) {
    if (log.activity !== activity.id || !isBrainPractice(log, date)) continue;
    const tag = log.study || "";
    const [group, method] = tag.split(".");
    if (track && track !== (group || "unclassified")) continue;
    if (mode && mode !== (method || "general")) continue;
    days.set(log.date, (days.get(log.date) || 0) + log.minutes);
    groups.set(tag, (groups.get(tag) || 0) + log.minutes);
    if (!datesByTag.has(tag)) datesByTag.set(tag, new Set());
    datesByTag.get(tag).add(log.date);
    minutes += log.minutes;
  }
  return { groups, days, minutes, datesByTag };
}

// Show exposure to exam-like tasks without turning logged time into a grade.
function studyRehearsals(quest, date, track) {
  const checks = [
    ["theory", "answer", "Exam answers"],
    ["career", "code", "Coding problems"],
    ["career", "interview", "Mock interviews"],
  ];
  return checks
    .filter(([group]) => !track || group === track)
    .map(([group, method, title]) => {
      const { days } = studyPractice(quest, date, group, method);
      const last = [...days.keys()].sort().at(-1);
      const summary = last
        ? days.size + (days.size === 1 ? " day" : " days") + " · Last " + last
        : "No entries";
      return `<div class="row between muted"><span>${title}</span><span>${summary}</span></div>`;
    })
    .join("");
}

function renderStudyBrain(quest, date, start) {
  const panel = $("brainStudy");
  if (!panel.innerHTML) {
    panel.innerHTML = studyFields("explore");
    const track = $("exploreTrack");
    track.innerHTML = studyOptions(
      { ...STUDY_TRACKS, unclassified: "Unclassified" },
      "Both tracks",
    );
    track.onchange = () => {
      $("exploreMode").value = "";
      renderBrain();
    };
    $("exploreMode").onchange = renderBrain;
  }
  const track = $("exploreTrack").value;
  const select = $("exploreMode");
  const modes = STUDY_MODES[track];
  const mode = modes ? select.value : "";
  select.innerHTML = studyOptions(
    modes ? { ...modes, general: "General" } : {},
    "All practice",
  );
  select.disabled = !modes;
  select.value = mode;
  const { groups, days, minutes, datesByTag } = studyPractice(
    quest,
    date,
    track,
    mode,
  );
  const paths = studyPaths(groups, track, mode, undefined, datesByTag);
  const prompt = studyPrompts[mode];
  const single = !!prompt;
  renderPracticeMap(paths, days, date, !single, new Set([quest.id]), groups);
  const skills = [
    ...new Set(
      paths.filter((p) => single || p.practiced).flatMap((p) => p.route),
    ),
  ];
  const rows = [...groups]
    .sort((a, b) => b[1] - a[1])
    .map(([tag, m]) => {
      const [name, method] = studyParts(tag);
      return `<div class="study-row"><div class="row between">
      <span>${name}${method ? " · " + method : ""}</span><strong>${m}m</strong></div>
      <div class="track"><div class="fill" style="width:${(100 * m) / minutes}%"></div></div></div>`;
    })
    .join("");
  const tip =
    prompt?.[1] ||
    (track === "career"
      ? studyPrompts.interview[1]
      : track === "theory"
        ? studyPrompts.answer[1]
        : "For exam prep, check a timed answer against a marking guide. For interviews, try an unseen problem and review your explanation.");
  $("brainInfo").innerHTML = `
    <div class="brain-numbers">
      <div><strong>${days.get(date) || 0} min</strong>On this date</div>
      <div><strong>${days.size}</strong>Practice days</div>
      <div><strong>${minutes >= 60 ? duration(minutes) : minutes + " min"}</strong>Total study</div>
    </div>
    ${brainBars(days, date, start, (n) => n + " min")}
    ${!mode && track !== "unclassified" ? studyOverview(paths) : ""}
    <h2>Study mix</h2>
    ${rows || '<p class="muted">No matching sessions through this date.</p>'}
    ${!single && groups.size ? '<p class="muted">Mint links appear in one practice type. Gold links appear in several.</p>' : ""}
    ${[...groups.keys()].some((tag) => !tag.includes(".")) ? '<p class="muted">Sessions without a practice label show only a general attention marker.</p>' : ""}
    <div class="brain-keys">${skills
      .map(
        (
          key,
        ) => `<details><summary style="color:${brainNodes[key][5]}">${brainNodes[key][4]}</summary>
      <p>${brainExamples[key]}</p></details>`,
      )
      .join("")}</div>
    ${!mode && track !== "unclassified" ? "<h2>Applied practice</h2>" + studyRehearsals(quest, date, track) : ""}
    <div class="brain-tip"><div class="eyebrow">Check your readiness</div>${tip}</div>
    <p class="muted">Time shows practice. Readiness depends on how accurately you perform without help.</p>`;
}
