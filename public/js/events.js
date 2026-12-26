"use strict";
// Connect controls and browser events after all scripts have loaded.
document.addEventListener("click", function handleButtonClick(event) {
  const button = event.target.closest("button");
  if (!button) return;
  const action = button.dataset;
  if (action.tab) setTab(action.tab);
  else if (action.pastdate) selectDate(action.pastdate);
  else if (action.brushplus) changeBrushCount(1);
  else if (action.brushminus) changeBrushCount(-1);
  else if (action.careplus) changeCareCount(action.careplus, 1);
  else if (action.careminus) changeCareCount(action.careminus, -1);
  else if (action.addcare) careItemDialog(action.addcare);
  else if (action.milestone) milestoneDialog(action.milestone);
  else if (action.wear !== undefined) setCare("wear", Number(action.wear));
  else if (action.mirror !== undefined) setCare("mirror", Number(action.mirror));
  else if (action.log) logDialog(action.log);
  else if (action.min) {
    $("minutes").value = action.min;
    $("minutes").dispatchEvent(new Event("input"));
  } else if (action.mode) {
    mode = action.mode;
    document
      .querySelectorAll("[data-mode]")
      .forEach((x) => x.classList.toggle("active", x.dataset.mode === mode));
    renderSkills();
  } else if (action.editactivity) activityDialog(action.editactivity);
  else if (action.editreward) rewardDialog(action.editreward);
  else if (action.redeem) redeem(action.redeem);
});

$("viewDate").onchange = (event) => selectDate(event.target.value);
$("previousDate").onclick = () => selectDate(dayAdd(viewDate(), -1));
$("nextDate").onclick = () => selectDate(dayAdd(viewDate(), 1));
$("backToday").onclick = () => selectDate(gameDay());
$("editFullDay").onclick = () => pastDialog(viewDate());
$("pastLog").onclick = () => pastDialog(selectedDate || dayAdd(gameDay(), -1));
$("downloadSnapshot").onclick = downloadSnapshot;
$("copySnapshot").onclick = copySnapshot;
$("closeDialog").onclick = closeDialog;
$("addQuick").onclick = $("addActivity").onclick = () => activityDialog();
$("addReward").onclick = () => rewardDialog();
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
  state.timer = null;
  const a = state.activities.find((x) => x.id === t.activity);
  if (a?.schedule === "walking") {
    save();
    render();
    notify("Walking now uses steps; enter today’s step total.");
  } else logActivity(t.activity, minutes, "Timed session");
  if (m > 1440) notify("Session logged at the 24-hour limit");
};
$("cancelTimer").onclick = () => {
  if (confirm("Cancel this timer without logging?")) {
    state.timer = null;
    save();
    render();
  }
};

$("logEnt").onclick = () => logDialog(ENT);
$("addMilestone").onclick = () => milestoneDialog();
$("editSkin").onclick = skinDialog;
document.addEventListener("change", (e) => {
  if (e.target.id === "walkGoal") {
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
  } else if (e.target.dataset?.care) setCare(e.target.dataset.care, e.target.checked);
});
$("newDay").onclick = () => {
  if (selectedDate || day() <= gameDay() || state.timer) return;
  const e = entSettlement();
  if (
    confirm(
      "End " +
        gameDay() +
        " and start " +
        day() +
        "? Bank after closing: " +
        duration(e.bank) +
        "." +
        (e.penalty ? " Entertainment penalty: −" + e.penalty + " XP." : ""),
    )
  ) {
    advanceDay();
    notify("New game day started");
  }
};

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
    if (confirm("Replace current progress with this backup?")) {
      selectedDate = null;
      state = updated;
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
    confirm("Reset all progress permanently? Export a backup first if you want to keep it.") &&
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
  $("newDay").disabled = day() <= gameDay() || !!state.timer;
}, 1000);
applyDecay();
render();
startBackups();
