"use strict";

// Keep the original totals alongside their controls so reopening a day cannot double-credit it.
function pastDayFields(date) {
  const rows = [];
  function field(kind, id, label, saved, choices = null, checkbox = false) {
    const key = "pastRow" + rows.length;
    const studyRow =
      kind === "time" && state.activities.some((a) => a.id === id && a.schedule === "study");
    rows.push({ key, kind, id, label, saved, studyRow });
    const name = esc(label);
    if (checkbox) {
      return `<label class="past-check"><input type="checkbox" id="${key}"
        ${saved ? "checked disabled" : ""} />${name}</label>`;
    }
    if (choices) {
      const options = choices.filter(([value]) => value >= saved);
      return `<label>${name}<select id="${key}" ${options.length === 1 ? "disabled" : ""}>
        ${options
          .map(
            ([value, text]) =>
              `<option value="${value}" ${saved === value ? "selected" : ""}>${esc(text)}</option>`,
          )
          .join("")}</select></label>`;
    }
    if (kind === "care") {
      return `<label>${name}<input type="number" id="${key}" min="${saved}" step="1"
        value="${saved}" required inputmode="numeric" /></label>`;
    }
    return `<div>${durationField(key, label)}
      ${studyRow ? "<small>Label for additional minutes only</small>" + studyFields(key) : ""}
      <details><summary>Note</summary><input id="${key}Note" maxlength="300"
        aria-label="${name} note" placeholder="Optional session note" /></details></div>`;
  }
  function group(title, controls) {
    return `<fieldset><legend>${esc(title)}</legend><div class="past-grid">${controls.join("")}</div></fieldset>`;
  }
  function counts(max) {
    return Array.from({ length: max + 1 }, (_, count) => [count, count + " ×"]);
  }
  const activities = active().map((activity) => {
    const { id, name } = activity;
    if (activity.schedule === "journal")
      return (
        field("journal", id, name, Number(!!journalAward(activity, date)), null, true) +
        field("time", id, name + " time (optional)", timeFor(id, date))
      );
    if (activity.schedule !== "walking") return field("time", id, name, timeFor(id, date));
    const saved = stepTotal(id, date);
    const bands = [...new Set([0, saved, ...walkingBands()])].sort((a, b) => a - b);
    return field(
      "steps",
      id,
      name + " · goal " + fmt(walkingProgress(activity, date).goal),
      saved,
      bands.map((value) => [value, fmt(value) + " steps"]),
    );
  });
  activities.push(field("time", LIFE, "Life", timeFor(LIFE, date)));
  activities.push(field("time", ENT, "Entertainment", timeFor(ENT, date)));
  let html = group("Activities", activities);
  {
    const record = careRecord(date);
    function rating(key, label, options) {
      const saved = record[key] ?? -1;
      const choices = options.map((text, i) => [i, text]);
      return field(
        "care",
        key,
        label,
        saved,
        saved >= 0 ? [choices[saved] ?? [saved, "Already logged"]] : [[-1, "Unlogged"], ...choices],
      );
    }
    html += group("Daily care", [
      field("care", "bath", "Bathing", Number(!!record.bath), null, true),
      ...Object.entries(repeatableCare).map(([key, action]) =>
        field("care", key, action.name, repeatCount(date, key)),
      ),
      field("care", "brush", "Brushing", brushCount(date), counts(3)),
      rating("wear", "Invisalign", wearLabels(date)),
      rating("mirror", "Physical self-perception", ["Negative", "Neutral", "Great"]),
    ]);
    for (const [id, title] of Object.entries(careGroupNames)) {
      const items = state.careItems.filter((item) => !item.archived && item.group === id);
      if (items.length)
        html += group(
          title,
          items.map((item) =>
            field("care", item.id, item.name, careItemCount(date, item), counts(2), !twiceCare(id)),
          ),
        );
    }
  }
  return { html, rows };
}

function pastChanges(rows) {
  const entries = [];
  for (const row of rows) {
    const input = $(row.key);
    const total =
      row.kind === "time"
        ? durationMinutes(row.key)
        : input.type === "checkbox"
          ? Number(input.checked)
          : Number(input.value);
    if (total === row.saved) continue;
    // Step and care functions take totals. Timed sessions take additional minutes.
    const timed = row.kind === "time";
    entries.push({
      ...row,
      value: timed ? total - row.saved : total,
      study: row.readStudy?.(),
      note: timed ? $(row.key + "Note").value : "",
    });
  }
  return entries;
}

function pastDialog(selected = dayAdd(gameDay(), -1)) {
  const max = dayAdd(gameDay(), -1);
  if (!validPast(selected)) selected = max;
  openDialog(`<h2>Log a past day</h2>
    <form id="pastForm">
      <label>Game date<input id="pastDate" type="date" min="${dayAdd(gameDay(), -3650)}" max="${max}" value="${selected}" required /></label>
      <p class="muted">Enter the full day's totals. Saved entries are filled in. Only increases count.
      Closed penalties and the entertainment bank stay unchanged.</p>
      <div id="pastFields"></div>
      <div class="past-footer">
        <div id="pastError" role="alert"></div>
        <button class="primary" type="submit">Save day</button>
      </div>
    </form>`);
  let rows;
  const dateInput = $("pastDate");
  function loadDate(date) {
    const fields = pastDayFields(date);
    selected = date;
    rows = fields.rows;
    $("pastFields").innerHTML = fields.html;
    for (const row of rows) {
      if (row.kind === "time") bindDuration(row.key, row.saved || "", { saved: row.saved });
      if (row.studyRow) row.readStudy = bindStudy(row.key);
    }
    $("pastError").textContent = "";
  }
  loadDate(selected);
  $("dialog").scrollTop = 0;
  dateInput.onchange = () => {
    if (!validPast(dateInput.value) || dateInput.value === selected) return;
    const edited =
      pastChanges(rows).length ||
      rows.some((row) => row.kind === "time" && $(row.key + "Note").value);
    if (edited && !confirm("Discard unsaved entries and switch dates?")) {
      dateInput.value = selected;
      return;
    }
    loadDate(dateInput.value);
  };
  $("pastForm").onsubmit = (event) => {
    event.preventDefault();
    if (dateInput.value !== selected) return dateInput.onchange();
    const error = savePastDay(selected, pastChanges(rows));
    if (error) {
      $("pastError").textContent = error;
      return;
    }
    closeDialog();
    selectDate(selected);
    notify("Saved entries for " + selected);
  };
}
