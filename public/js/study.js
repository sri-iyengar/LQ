"use strict";

function studyParts(tag) {
  const [track, mode] = (tag || "").split(".");
  return [
    STUDY_TRACKS[track] || "Unclassified",
    STUDY_MODES[track]?.[mode] || "",
  ];
}
const studyLabel = (tag) => studyParts(tag).filter(Boolean).join(" · ");

function studyFields(prefix) {
  return `<div class="study-fields">
    <label>Study track<select id="${prefix}Track"></select></label>
    <label>Practice<select id="${prefix}Mode"></select></label>
  </div>`;
}

function studyOptions(items, blank) {
  return (
    `<option value="">${blank}</option>` +
    Object.entries(items)
      .map(([id, name]) => `<option value="${id}">${esc(name)}</option>`)
      .join("")
  );
}

function bindStudy(prefix, tag = "") {
  const track = $(prefix + "Track"),
    mode = $(prefix + "Mode");
  const [group, skill] = tag.split(".");
  track.innerHTML = studyOptions(STUDY_TRACKS, "Unclassified");
  track.value = group;
  track.onchange = () => {
    mode.innerHTML = studyOptions(STUDY_MODES[track.value] || {}, "General");
    mode.value = "";
    mode.disabled = !track.value;
  };
  track.onchange();
  if (skill) mode.value = skill;
  return () =>
    track.value
      ? [track.value, mode.value].filter(Boolean).join(".")
      : undefined;
}

function studyDaySummary(activity, date) {
  const totals = new Map();
  for (const l of state.logs) {
    if (l.date !== date || l.activity !== activity.id) continue;
    const track = studyParts(l.study)[0];
    totals.set(track, (totals.get(track) || 0) + l.minutes);
  }
  return `<div class="muted tiny">${[...totals].map(([name, mins]) => name + " " + mins + "m").join(" · ")}</div>`;
}

// Changing only a label never invokes XP replay, including on closed dates.
function relabelStudy(log, tag) {
  if (
    !state.logs.includes(log) ||
    !validStudyTag(
      state.activities.find((a) => a.id === log.activity),
      tag,
    )
  )
    return false;
  const previous = log.study;
  if (previous === tag) return true;
  if (tag) log.study = tag;
  else delete log.study;
  save({ requireBrowserSave: true });
  if (!storageOK) {
    if (previous) log.study = previous;
    else delete log.study;
    notify("Could not save the study label.");
    return false;
  }
  render();
  return true;
}

function studyLabelDialog(id) {
  const log = state.logs.find((l) => l.id === id);
  if (
    !log ||
    !state.activities.some(
      (a) => a.id === log.activity && a.schedule === "study",
    )
  )
    return;
  openDialog(`<h2>Study · ${log.date} · ${log.minutes} min</h2>
    ${studyFields("label")}
    <p class="muted">Only the label changes. Time and settled scores stay the same.</p>
    <button class="primary" id="saveStudyLabel">Save label</button>`);
  const read = bindStudy("label", log.study);
  $("saveStudyLabel").onclick = () => {
    if (relabelStudy(log, read())) closeDialog();
  };
}
