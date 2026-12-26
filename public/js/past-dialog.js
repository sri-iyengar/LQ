"use strict";
// Choose a date and enter historical activities and care.
function pastDialog(selected = dayAdd(gameDay(), -1)) {
  const max = dayAdd(gameDay(), -1),
    min = dayAdd(gameDay(), -3650);
  if (!validPast(selected)) selected = max;
  openDialog(
    '<h2>Past day logs</h2><p class="muted">Add missed entries without changing today. Previously settled deductions, entertainment bank, exercise stages and Collapse history stay as they were.</p><div class="field"><label for="pastDate">Date</label><input id="pastDate" type="date" min="' +
      min +
      '" max="' +
      max +
      '" value="' +
      selected +
      '" required></div><div id="pastSummary" class="past-summary"></div><form id="pastForm"><div class="field"><label for="pastType">What did you do?</label><select id="pastType">' +
      active()
        .map((a) => '<option value="' + esc(a.id) + '">' + esc(a.name) + "</option>")
        .join("") +
      '<option value="' +
      ENT +
      '">Entertainment</option><option value="__care">Personal care</option></select></div><div id="pastFields"></div><button type="submit" class="primary" style="width:100%">Save past entry</button></form>',
  );
  const d = () => $("pastDate").value;
  function summary() {
    const date = d(),
      logs = state.logs.filter((l) => l.date === date),
      care = careRecord(date);
    const list = logs
      .map((l) => {
        const a = state.activities.find((x) => x.id === l.activity);
        return (
          '<div class="history"><span>' +
          esc(l.activity === ENT ? "Entertainment" : a?.name || "Activity") +
          "</span><span>" +
          esc(l.steps !== undefined ? fmt(l.steps) + " steps" : duration(l.minutes)) +
          (l.activity === ENT ? "" : " · +" + fmt(l.xp) + " XP") +
          "</span></div>"
        );
      })
      .join("");
    const names = [
      care.bath ? "Bathing" : null,
      brushCount(date) ? "Brushing ×" + brushCount(date) : null,
      ...state.careItems
        .filter((x) => careItemCount(date, x))
        .map((x) => x.name + " ×" + careItemCount(date, x)),
      care.wear >= 0 ? "Invisalign logged" : null,
      care.mirror >= 0 ? "Self-perception logged" : null,
    ].filter(Boolean);
    $("pastSummary").innerHTML =
      '<div class="eyebrow">Already recorded</div>' +
      (list || '<p class="muted">No activity sessions.</p>') +
      (names.length ? '<p class="muted">Care: ' + esc(names.join(", ")) + "</p>" : "");
  }
  function careField() {
    const k = $("pastCareItem").value,
      date = d(),
      c = careRecord(date),
      item = state.careItems.find((x) => x.id === k);
    let choices = [];
    if (k === "bath") choices = c.bath ? [] : [[1, "Completed"]];
    else if (k === "brush")
      choices = [1, 2, 3].filter((n) => n > brushCount(date)).map((n) => [n, n + " total today"]);
    else if (k === "wear") choices = c.wear >= 0 ? [] : wearLabels().map((x, i) => [i, x]);
    else if (k === "mirror")
      choices = c.mirror >= 0 ? [] : ["Negative", "Neutral", "Great"].map((x, i) => [i, x]);
    else if (item)
      choices = [1, ...(twiceCare(item.group) ? [2] : [])]
        .filter((n) => n > careItemCount(date, item))
        .map((n) => [n, n + " total today"]);
    $("pastCareVal").innerHTML = choices.length
      ? choices.map(([v, n]) => '<option value="' + v + '">' + esc(n) + "</option>").join("")
      : '<option value="">Already recorded</option>';
  }
  function fields() {
    const id = $("pastType").value,
      date = d(),
      a = active().find((x) => x.id === id);
    summary();
    if (id === "__care") {
      $("pastFields").innerHTML =
        '<p class="muted">Enter the total completed on that date. Previously recorded care counts cannot be removed here.</p><label for="pastCareItem">Care action</label><select id="pastCareItem"><option value="bath">Bathing</option><option value="brush">Brush teeth</option><option value="wear">Invisalign</option><option value="mirror">Self-perception</option>' +
        state.careItems
          .filter((x) => !x.archived)
          .map(
            (x) =>
              '<option value="' + esc(x.id) + '">' + esc(x.group + " · " + x.name) + "</option>",
          )
          .join("") +
        '</select><div class="field"><label for="pastCareVal">Total / choice</label><select id="pastCareVal"></select></div>' +
        (date < state.careStart
          ? '<p class="muted">Care tracking was not active on this date.</p>'
          : "");
      $("pastCareItem").onchange = careField;
      careField();
    } else if (a?.schedule === "walking") {
      $("pastFields").innerHTML =
        '<div class="field"><label for="pastValue">Daily step total (completed thousands)</label><select id="pastValue">' +
        walkingBands()
          .filter((n) => n > stepTotal(id, date))
          .map((n) => '<option value="' + n + '">' + fmt(n) + " steps</option>")
          .join("") +
        '</select></div><p class="muted">Goal for this day · ' +
        fmt(walkingProgress(a, date).goal) +
        " steps. Only the increase over a saved band earns XP.</p>";
    } else {
      const hrs = a?.step === 60;
      $("pastFields").innerHTML =
        '<div class="field"><label for="pastValue">' +
        (hrs ? "Hours completed" : "Minutes completed") +
        '</label><input id="pastValue" type="number" min="' +
        (hrs ? 0.5 : 1) +
        '" max="' +
        (hrs ? 24 : 1440) +
        '" step="' +
        (hrs ? 0.5 : 1) +
        '" required></div><div class="field"><label for="pastNote">Note (optional)</label><input id="pastNote" maxlength="300"></div><p class="muted">' +
        (id === ENT
          ? "Recorded for history only; past entertainment allowance is not recalculated."
          : "Uses the activity XP rate currently configured, including any historical recovery multiplier.") +
        "</p>";
    }
  }
  $("pastDate").onchange = fields;
  $("pastType").onchange = fields;
  fields();
  $("pastForm").onsubmit = (e) => {
    e.preventDefault();
    const date = d(),
      id = $("pastType").value,
      a = active().find((x) => x.id === id);
    if (!validPast(date)) return notify("Choose a date before the current game day");
    let ok = false;
    if (id === "__care") {
      if ($("pastCareVal").value !== "")
        ok = addPastCare(date, $("pastCareItem").value, Number($("pastCareVal").value));
    } else if (a?.schedule === "walking") ok = addPastSteps(date, id, Number($("pastValue").value));
    else if ($("pastValue").value !== "")
      ok = addPastSession(
        date,
        id,
        Math.round(Number($("pastValue").value) * (a?.step === 60 ? 60 : 1)),
        $("pastNote").value,
      );
    if (ok) fields();
    else notify("No new valid entry to save");
  };
}
