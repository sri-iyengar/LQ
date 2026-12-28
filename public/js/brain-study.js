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

function studyPractice(activity, date, track = "", mode = "") {
  const groups = new Map(),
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
    minutes += log.minutes;
  }
  return { groups, days, minutes };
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
  const { groups, days, minutes } = studyPractice(quest, date, track, mode);
  const paths = [...groups].map(([tag]) => ({
    route: studyRoute(tag),
    practiced: true,
  }));
  const prompt = studyPrompts[mode];
  if (!paths.length && prompt)
    paths.push({ route: studyRoute(track + "." + mode), practiced: false });
  const single = !!prompt;
  $("brainArt").innerHTML = brainDrawing(paths, days.size, !single);
  const skills = [...new Set(paths.flatMap((p) => p.route))];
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
