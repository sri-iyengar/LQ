"use strict";
// Connect controls and browser events after all scripts have loaded.
document.addEventListener("click", function handleButtonClick(event) {
  const button = event.target.closest("button");
  if (!button) return;
  const action = button.dataset;
  if (action.tab) setTab(action.tab);
  else if (action.thaw) {
    if (changeFreeze(gameDay(), action.thaw, true)) freezeDialog();
  } else if (action.editminutes) timeDialog(action.editminutes);
  else if (action.retag) studyLabelDialog(action.retag);
  else if (action.pastdate) selectDate(action.pastdate);
  else if (action.editrecovery) editRecoveryDialog(action.editrecovery);
  else if (action.undorecovery) recoveryDialog(null, action.undorecovery);
  else if (action.caredate) {
    selectDate(action.caredate);
    setTab("care");
  } else if (action.repeatplus) changeRepeatCount(action.repeatplus, 1);
  else if (action.repeatminus) changeRepeatCount(action.repeatminus, -1);
  else if (action.brushplus) changeBrushCount(1);
  else if (action.brushminus) changeBrushCount(-1);
  else if (action.careplus) changeCareCount(action.careplus, 1);
  else if (action.careminus) changeCareCount(action.careminus, -1);
  else if (action.addcare) careItemDialog(action.addcare);
  else if (action.milestone) milestoneDialog(action.milestone);
  else if (action.wear !== undefined) setCare("wear", Number(action.wear));
  else if (action.mirror !== undefined) setCare("mirror", Number(action.mirror));
  else if (action.mental !== undefined) setMentalRating(Number(action.mental));
  else if (action.mood !== undefined) saveMood(action.mood, true);
  else if (action.useclean) useCleaningDialog(action.useclean);
  else if (action.log) logDialog(action.log);
  else if (action.officeDays) officeDaysDialog();
  else if (action.mode) {
    mode = action.mode;
    document
      .querySelectorAll("[data-mode]")
      .forEach((x) => x.classList.toggle("active", x.dataset.mode === mode));
    renderSkills();
  } else if (action.editactivity) activityDialog(action.editactivity);
  else if (action.editreward) rewardDialog(action.editreward);
  else if (action.redeem) redeem(action.redeem);
});

function setMentalRating(value) {
  const previous = state.mentalRatings;
  const ratings = { ...previous };
  if (value === -1) delete ratings[viewDate()];
  else if (MENTAL_LABELS[value]) ratings[viewDate()] = value;
  else return;
  state.mentalRatings = ratings;
  save({ requireBrowserSave: true });
  if (!storageOK) {
    state.mentalRatings = previous;
    notify("Could not save your reflection.");
  }
  render();
}

function saveMood(value, toggle = false) {
  const phrase = value.trim();
  if (!phrase || phrase.length > 160) return false;
  const date = viewDate();
  const previous = state.moods;
  const selected = new Set(previous?.[date]);
  if (toggle && selected.has(phrase)) selected.delete(phrase);
  else selected.add(phrase);
  state.moods = { ...previous };
  if (selected.size) state.moods[date] = [...selected];
  else delete state.moods[date];
  save({ requireBrowserSave: true });
  if (!storageOK) {
    state.moods = previous;
    notify("Could not save your mood.");
    return false;
  }
  render();
  return true;
}
$("moodForm").onsubmit = event => {
  event.preventDefault();
  if (saveMood($("moodPhrase").value)) $("moodPhrase").value = "";
};

$("dailyState").innerHTML = [...new Set(REFLECTIONS.map(r => r.group))].map(group =>
  `<details ${group === "Mood" ? "" : "open"}><summary>${group === "Mood" ? "Preset moods" : group}</summary>${REFLECTIONS.filter(r => r.group === group).map(
  ({ id, label }) =>
    `<label class="row between skillrow"><span><input type="checkbox" id="${id}"> ${label}</span>
  <span class="muted" id="${id}Count"></span></label>`,
  ).join("")}</details>`,
).join("");
for (const { id, key } of REFLECTIONS) {
  $(id).onchange = () => {
    const previous = state[key];
    const dates = new Set(previous);
    if ($(id).checked) dates.add(viewDate());
    else dates.delete(viewDate());
    state[key] = [...dates].sort();
    save({ requireBrowserSave: true });
    if (!storageOK) {
      state[key] = previous;
      notify("Could not save your reflection.");
    }
    render();
  };
}

$("viewDate").onchange = (event) => selectDate(event.target.value);
$("previousDate").onclick = () => selectDate(dayAdd(viewDate(), -1));
$("nextDate").onclick = () => selectDate(dayAdd(viewDate(), 1));
$("backToday").onclick = () => selectDate(gameDay());
$("editFullDay").onclick = () => pastDialog(viewDate());
$("deleteDay").onclick = () => deleteDayDialog(viewDate());
$("pastLog").onclick = () => pastDialog(selectedDate || dayAdd(gameDay(), -1));
$("downloadSnapshot").onclick = downloadSnapshot;
$("exportHistory").onclick = historyExportDialog;
$("copySnapshot").onclick = copySnapshot;
$("closeDialog").onclick = closeDialog;
$("addQuick").onclick = $("addActivity").onclick = () => activityDialog();
$("addReward").onclick = () => rewardDialog();
$("manageFreeze").onclick = $("useFreeze").onclick = freezeDialog;
$("buyTasks").onclick = () => buyFreeze("task");
$("buyDay").onclick = () => buyFreeze("day");
$("scoreDate").onchange = () => {
  scoreDayLimit = 5;
  selectDate($("scoreDate").value);
};
$("scoreType").onchange = () => {
  scoreDayLimit = 5;
  renderScoreLog();
};
$("resetScores").onclick = () => {
  $("scoreDate").value = $("scoreType").value = "";
  scoreDayLimit = 5;
  if (selectedDate) selectDate(gameDay());
  else renderScoreLog();
};
$("moreScores").onclick = () => {
  scoreDayLimit += 10;
  renderScoreLog();
};
$("historyFilter").onchange = () => {
  historyLimit = 8;
  render();
};
$("claimTen").onclick = () => previewEntertainmentDay(10);
$("claimLight").onclick = () => previewEntertainmentDay(8);
$("undoEntDay").onclick = () => previewEntertainmentDay(0);
$("moreHistory").onclick = () => {
  historyLimit += 20;
  render();
};
$("finishTimer").onclick = () => {
  if (!state.timer) return;
  const t = state.timer,
    m = Math.floor((Date.now() - t.started) / 60000);
  if (m < 1) return notify("Log at least one full minute");
  const minutes = Math.min(m, 1440);
  const a = state.activities.find((x) => x.id === t.activity);
  if (a && isReading(a) &&
      !confirm(`Stop the Read / Learn timer and log ${minutes} min? Choose Cancel to keep reading.`)) return;
  const choice = isCleaning(a) && cleaningChoice(a, minutes);
  if (choice) return finishCleaningTimer(t, minutes, choice);
  state.timer = null;
  if (a?.schedule === "walking") {
    save();
    render();
    notify("Walking now uses steps; enter today’s step total.");
  } else logActivity(t.activity, minutes, "Timed session", t.started, "earn", t.study);
  if (m > 1440) notify("Session logged at the 24-hour limit");
};
$("cancelTimer").onclick = () => {
  if (confirm("Cancel this timer without logging?")) {
    state.timer = null;
    save();
    render();
  }
};

$("logLife").onclick = () => logDialog(LIFE);
$("fillLife").onclick = () => {
  const date = viewDate();
  const { remaining } = timeBudget(date);
  if (!remaining) return;
  const added =
    date === gameDay() ? logActivity(LIFE, remaining) : addPastSession(date, LIFE, remaining);
  if (added) $("lifeDetails").open = true;
};
$("penaltySize").onchange = () => {
  penaltyPage = 0;
  renderPenalties();
};
$("prevPenalty").onclick = () => {
  penaltyPage--;
  renderPenalties();
};
$("nextPenalty").onclick = () => {
  penaltyPage++;
  renderPenalties();
};
$("logEnt").onclick = () => logDialog(ENT);
$("addMilestone").onclick = () => milestoneDialog();
$("editSkin").onclick = skinDialog;
document.addEventListener("change", (e) => {
  if (e.target.dataset?.journal) {
    if (!setJournal(e.target.dataset.journal, viewDate(), e.target.checked)) render();
  } else if (e.target.id === "walkGoal") {
    const a = active().find((x) => x.schedule === "walking");
    if (a && selectedDate) {
      if (!addPastSteps(viewDate(), a.id, walkingProgress(a, viewDate()).goal)) render();
      return;
    }
    if (a)
      logSteps(
        a,
        e.target.checked
          ? Math.max(walkingProgress(a, gameDay()).goal, stepTotal(a.id, gameDay()))
          : 0,
      );
  } else if (e.target.dataset?.repeat)
    changeRepeatCount(e.target.dataset.repeat, e.target.checked ? 1 : -1);
  else if (e.target.dataset?.care) setCare(e.target.dataset.care, e.target.checked);
});
$("newDay").onclick = () => {
  if (selectedDate || day() <= gameDay() || state.timer) return;
  const next = dayAdd(gameDay(), 1);
  if (next < day()) {
    openDialog(`<h2>Catch up after a gap</h2>
      <p>Finish logging ${gameDay()} before closing it. You can then fill Today and Care for each date in order.</p>
      <p class="muted">Jumping to today closes skipped dates immediately. Late entries cannot undo settled penalties or Collapse.</p>
      <div class="form-actions">
        <button class="primary" id="advanceOne">Open ${next}</button>
        <button id="advanceAll">Jump to ${day()}</button>
      </div>`);
    $("advanceOne").onclick = () => confirmDayChange(next);
    $("advanceAll").onclick = () => confirmDayChange(day());
    return;
  }
  confirmDayChange(next);
};

function confirmDayChange(target) {
  const before = JSON.stringify(state);
  const start = gameDay(),
    preview = previewDayChange(target);
  const dates = target !== dayAdd(start, 1);
  const title = (d) =>
    new Date(d + "T00:00:00Z").toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      timeZone: "UTC",
    });
  const frozenTasks = freezeSummary(start).replace(/^Frozen · /, "");
  const groups = new Map();
  for (const { date, label, amount, unit } of preview.changes) {
    const key = date + "|" + label.split(" · ")[0];
    if (!groups.has(key)) groups.set(key, { date, label, values: [] });
    groups
      .get(key)
      .values.push(
        `<strong class="${amount < 0 ? "negative" : "done"}">${amount > 0 ? "+" : "−"}${fmt(Math.abs(amount))} ${unit}</strong>`,
      );
  }
  const rows = [...groups.values()]
    .map(
      ({ date, label, values }) =>
        `<div class="row between skillrow"><span class="grow">${dates ? title(date) + " · " : ""}${esc(label)}</span>
    <span style="text-align:right;white-space:nowrap">${values.join("<br>")}</span></div>`,
    )
    .join("");
  const budget = timeBudget(start);
  openDialog(`<div class="eyebrow">Day in review · ${title(start)}</div>
    <h2>Ready for ${title(target)}?</h2>
    <p>${budget.remaining || budget.excess ? budgetText(budget) + ". No time penalty." : "All 16 hours accounted for."}</p>
    ${recoveryDay(start) ? "<p class=\"done\">Recovery Day · Full protection for " + title(start) + ".</p>" : ""}
    ${frozenTasks ? `<p class="done">${frozen(start) ? "Your full day is protected." : esc(frozenTasks) + " protected by your freeze."} You can still change this before closing.</p>` : ""}
    ${dates ? '<p class="negative">This closes all dates through ' + title(dayAdd(target, -1)) + ", including skipped days.</p>" : ""}
    <div class="row between"><strong>XP after closing</strong><strong>${fmt(preview.total)} XP (${signedXP(preview.delta)})</strong></div>
    ${rows || "<p>No deductions or extra XP at closing.</p>"}
    ${preview.collapses.map((c) => `<p class="negative">Collapse on ${title(c.date)} · ${c.lostEggs} eggs and ${duration(c.lostBank)} of banked time lost.</p>`).join("")}
    <p class="muted">Entertainment bank after closing · ${duration(preview.bank)}</p>
    <div class="form-actions"><button id="keepDay">Keep logging</button>
    <button class="primary" id="closeGameDay">Start ${title(target)}</button></div>`);
  $("keepDay").onclick = closeDialog;
  $("closeGameDay").onclick = () => {
    if (!$("dialog").open || state.timer || gameDay() !== start) return;
    if (JSON.stringify(state) !== before) return confirmDayChange(target);
    closeDialog();
    if (advanceDay(target)) notify("Started " + title(target));
  };
}

$("export").onclick = () => {
  applyDecay();
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" }),
    url = URL.createObjectURL(blob),
    a = document.createElement("a");
  a.href = url;
  a.download = "Life_Quest_backup_" + day() + ".json";
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  notify("Backup prepared");
};
$("import").onclick = () => $("fileInput").click();
$("fileInput").onchange = async (e) => {
  const f = e.target.files[0];
  if (!f) return;
  try {
    if (f.size > 10000000) throw Error();
    const data = JSON.parse(await f.text());
    if (!validate(data)) throw Error();
    const updated = migrate(data);
    if (!validate(updated)) throw Error();
    if (
      confirm(
        backupServer
          ? "Replace the shared game for every browser with this backup?"
          : "Replace current progress with this backup?",
      )
    ) {
      selectedDate = null;
      state = updated;
      upgradeCareXP();
      save();
      setTab("today");
      notify("Backup restored");
    }
  } catch (err) {
    notify("Invalid or incompatible backup");
  } finally {
    e.target.value = "";
  }
};
$("reset").onclick = () => {
  if (
    confirm(
      backupServer
        ? "Reset the shared game for every browser? Earlier backups will remain."
        : "Reset all progress permanently? Export a backup first if you want to keep it.",
    ) &&
    confirm("Confirm reset to level −35?")
  ) {
    selectedDate = null;
    state = fresh();
    save();
    setTab("today");
    notify("Game reset");
  }
};
window.addEventListener("focus", () => {
  applyDecay();
  render();
});
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) {
    applyDecay();
    render();
  }
});
setInterval(() => {
  tick();
  refreshLevelBadge();
  $("newDay").disabled = day() <= gameDay() || !!state.timer;
}, 1000);
function showGame() {
  if (hadSavedGame && upgradeCareXP()) save();
  applyDecay();
  render();
}
startBackups();
