"use strict";
// Check once for the first entry. Further repetitions use the counter.
function repeatableCheck(key, name, detail, count, rewardText) {
  return `<div class="dualcare repeatable">
    <label><input type="checkbox" data-repeat="${esc(key)}" ${count ? "checked" : ""}>
      <span class="grow"><span class="name">${esc(name)}</span>
        <span class="muted" style="display:block">${esc(detail)}</span>
        <span class="carepoints">${esc(rewardText)} each</span></span>
    </label>
    <button class="quiet" data-repeatminus="${esc(key)}" aria-label="Remove one ${esc(name)}" ${!count || validPast(viewDate()) ? "disabled" : ""}>−</button>
    <span class="counter">${fmt(count)}</span>
    <button data-repeatplus="${esc(key)}" aria-label="Add one ${esc(name)}">+</button>
  </div>`;
}

// Render and edit current-day care entries.
function renderCare() {
  const d = viewDate(),
    past = d !== gameDay(),
    c = careRecord(d),
    stage = skinStage(d),
    points = carePoints(d),
    pending = careAttribute(points, "CHA"),
    will = careAttribute(points, "WIL");
  const willText = will
    ? " · " + (will > 0 ? "+" : "") + fmt(will) + " WIL" + (past ? "" : " pending")
    : "";
  $("careScore").textContent = fmt(attributeProjection(d).CHA);
  $("careDate").textContent = d;
  $("careHint").textContent =
    (state.attrScores.CHA < 0 ? "Personal-care consistency needs attention. " : "") +
    "Confirmed: " +
    fmt(state.attrScores.CHA) +
    " CHA · today’s pending " +
    (pending >= 0 ? "+" : "") +
    fmt(pending) +
    " CHA" +
    willText;

  const factor = past ? pastFactor(d) : xpFactor(d);
  const reward = (base, attr = "CHA", key) => {
    const value = careAttributeValue(d, base, attr, key);
    return (
      (value > 0 ? "+" : "") +
      value.toFixed(3).replace(/0$/, "") +
      " " +
      attr +
      " · " +
      signedXP(roundXP(careBaseXP(base, key) * factor))
    );
  };
  const xpLine = (group) =>
    past ? "Recorded on " + d : fmt(state.careXP[group].xp) + " XP earned";
  let wearTotal = 0,
    actionsToday = 0,
    converted = 0;
  for (const entry of state.adjustments) {
    if (entry.label === WEAR_XP_LABEL) wearTotal += entry.xp;
    if (entry.date !== d) continue;
    if (entry.careAction) actionsToday += entry.xp;
    if (entry.label.endsWith("· carried care XP")) converted += entry.xp;
  }
  const earned = Object.values(state.careXP).reduce((sum, group) => sum + group.xp, wearTotal);
  const wear = wearXP(points);
  $("careXPValue").textContent = fmt(roundXP(earned)) + " XP";
  const logged =
    Number(!!c.bath) +
    Object.keys(repeatableCare).reduce((sum, key) => sum + repeatCount(d, key), 0) +
    brushCount(d) +
    Number(c.wear >= 0) +
    Number(c.mirror >= 0) +
    state.careItems.reduce((sum, item) => sum + careItemCount(d, item), 0);
  $("careQuest").classList.toggle("done", logged > 0);
  $("careQuest").textContent = logged
    ? logged +
      (logged === 1 ? " entry today" : " entries today") +
      " · ✓ · " +
      fmt(roundXP(actionsToday)) +
      " XP"
    : "Not logged today";
  const wearNote = wear ? " · Invisalign " + signedXP(wear) + " at day close" : "";
  $("careQuestScore").textContent =
    (pending > 0 ? "+" : "") + fmt(pending) + " CHA pending" + willText + wearNote;
  $("careXPNote").textContent =
    "Actions today " +
    signedXP(roundXP(actionsToday)) +
    (converted ? " · Prior progress " + signedXP(roundXP(converted)) : "") +
    wearNote +
    (factor < 1 ? " · Recovery rate" : "");
  const walking = active().find((a) => a.schedule === "walking");
  if (past) {
    const changes = state.attrChanges.filter((x) => x.date === d && x.attr === "CHA");
    const cha = roundAttribute(changes.reduce((sum, x) => sum + x.points, 0));
    const dayXP = state.adjustments
      .filter((x) => x.date === d && (x.label === WEAR_XP_LABEL || x.label.endsWith("care XP")))
      .reduce((sum, x) => sum + x.xp, 0);
    $("careScore").textContent = fmt(cha);
    $("careHint").textContent = "Recorded CHA change · " + d;
    $("careQuest").textContent =
      logged + " logged · " + d + (logged ? " · ✓" : "") + " · " + fmt(roundXP(dayXP)) + " XP";
    $("careQuestScore").textContent = fmt(cha) + " CHA" + willText;
    $("careXPValue").textContent = signedXP(dayXP);
    $("careXPNote").textContent = "Recorded for this date. New entries apply immediately.";
  }
  $("walkingCare").hidden = !walking;
  $("walkingCare").innerHTML = walking
    ? '<label class="carecheck"><input type="checkbox" id="walkGoal" ' +
      (did(walking, d) ? "checked" : "") +
      '><div class="grow"><div class="name">' +
      minLabel(walking, d) +
      ' reached</div><div class="muted">' +
      fmt(stepTotal(walking.id, d)) +
      " recorded · " +
      walkingBonusLabel(factor) +
      " · Update in Today → Walking → Log steps</div></div></label>"
    : "";
  const check = (key, title, detail = "", points = null) =>
    '<label class="carecheck"><input type="checkbox" data-care="' +
    esc(key) +
    '" ' +
    (c[key] ? "checked" : "") +
    '><div class="grow"><div class="name">' +
    esc(title) +
    "</div>" +
    (detail ? '<div class="muted">' + esc(detail) + "</div>" : "") +
    "</div>" +
    (points === null ? "" : '<span class="carepoints">' + reward(points) + "</span>") +
    "</label>";

  const groupChecks = (group) => {
    const items = state.careItems.filter((x) => x.group === group && !x.archived);
    if (!twiceCare(group))
      return items.map((item) => check(careKey(item.id), item.name, "", item.points)).join("");
    return items
      .map((item) => {
        const count = careItemCount(d, item);
        return (
          '<div class="dualcare"><div><div class="name">' +
          esc(item.name) +
          '</div><span class="carepoints">' +
          reward(item.points) +
          ' per session</span></div><button class="quiet" data-careminus="' +
          esc(item.id) +
          '" aria-label="Remove one ' +
          esc(item.name) +
          '" ' +
          (count === 0 ? "disabled" : "") +
          '>−</button><span class="counter">' +
          count +
          '/2</span><button data-careplus="' +
          esc(item.id) +
          '" aria-label="Add one ' +
          esc(item.name) +
          '" ' +
          (count === 2 ? "disabled" : "") +
          ">+</button></div>"
        );
      })
      .join("");
  };

  const grouped = (key, name, target, gap) =>
    '<div class="caregroup"><div class="row between"><div class="grow"><div class="name">' +
    esc(name) +
    '</div><div class="muted">' +
    (careFrozen(d, key)
      ? "Frozen"
      : careGap(d, key) + " inactive days · penalty every " + (gap + 1) + " days") +
    '</div><div class="muted">' +
    esc(xpLine(key)) +
    '</div></div><button data-addcare="' +
    key +
    '" class="quiet subtlebutton">+ Checkbox</button></div>' +
    groupChecks(key) +
    "</div>";
  $("careChecks").innerHTML =
    '<div class="name">Daily essentials</div><div class="muted">' +
    esc(xpLine("essentials")) +
    "</div>" +
    check(
      "bath",
      "Bathing",
      careFrozen(d, "bath")
        ? "Frozen"
        : careGap(d, "bath") + " inactive days · penalty every 3 days",
      0.1,
    ) +
    Object.entries(repeatableCare)
      .map(([key, action]) =>
        repeatableCheck(
          key,
          action.name,
          action.detail,
          repeatCount(d, key),
          reward(action.points, action.attr, key),
        ),
      )
      .join("") +
    grouped("hair", "Hair", 3, 2) +
    grouped("face", "Face care", 5, 2) +
    '<div class="caregroup"><div class="dualcare"><div><div class="name">Brush teeth</div><div class="muted">Target: ' +
    (careFrozen(d, "brush") ? "Frozen" : brushTarget(d) + " per day") +
    '</div><span class="carepoints">' +
    reward(0.05) +
    ' per session</span></div><button class="quiet" data-brushminus="1" aria-label="Remove one brushing" ' +
    (brushCount(d) === 0 ? "disabled" : "") +
    '>−</button><span class="counter">' +
    brushCount(d) +
    '/3</span><button data-brushplus="1" aria-label="Add one brushing" ' +
    (brushCount(d) === 3 ? "disabled" : "") +
    ">+</button></div></div>";
  $("skinTitle").textContent = "Body skincare";
  $("skinStage").textContent = xpLine("skin");
  $("skinChecks").innerHTML = groupChecks("skin");
  $("extraCareChecks").innerHTML = groupChecks("extras");
  $("extraCareXP").textContent = xpLine("extras");

  $("alignerChoices").innerHTML =
    wearLabels(d)
      .map(
        (x, i) =>
          '<button data-wear="' +
          i +
          '" class="' +
          (c.wear === i ? "active" : "") +
          '">' +
          x +
          "</button>",
      )
      .join("") + '<button data-wear="-1" class="quiet">Clear</button>';
  $("mirrorChoices").innerHTML =
    ["Negative", "Neutral", "Great"]
      .map(
        (x, i) =>
          '<button data-mirror="' +
          i +
          '" class="' +
          (c.mirror === i ? "active" : "") +
          '">' +
          x +
          "</button>",
      )
      .join("") + '<button data-mirror="-1" class="quiet">Clear</button>';
  if (past) {
    document
      .querySelectorAll(
        "#care input:checked,#care [data-careminus],#care [data-brushminus],#care [data-addcare],#care [data-wear='-1'],#care [data-mirror='-1']",
      )
      .forEach((control) => (control.disabled = true));
    for (const key of ["wear", "mirror"])
      if (c[key] >= 0)
        document
          .querySelectorAll("#care [data-" + key + "]")
          .forEach((control) => (control.disabled = true));
  }
  $("careHistory").innerHTML =
    state.attrChanges
      .filter((x) => !past || x.date === d)
      .slice(-12)
      .reverse()
      .map(
        (x) =>
          '<div class="history"><div class="grow"><span class="name">' +
          esc(x.label) +
          '</span><div class="muted">' +
          esc(x.date) +
          '</div></div><span class="' +
          (x.points < 0 ? "negative" : "status") +
          '">' +
          (x.points > 0 ? "+" : "") +
          fmt(x.points) +
          " " +
          x.attr +
          "</span></div>",
      )
      .join("") ||
    '<div class="empty">Adjustments are finalized when you start the next game day.</div>';
}

function changeCareCount(id, delta) {
  const item = state.careItems.find((x) => x.id === id && !x.archived);
  if (!item || !twiceCare(item.group)) return;
  const d = viewDate(),
    current = careItemCount(d, item),
    next = Math.max(0, Math.min(2, current + delta));
  if (next === current) return;
  if (selectedDate) {
    if (!addPastCare(d, id, next)) notify("Check the saved session limit for this day.");
    return;
  }
  const pairs = [
    ["skin_cream_partial", "skin_cream_full"],
    ["skin_scrub_partial", "skin_scrub_full"],
  ];
  const pair = pairs.find((x) => x.includes(id));
  if (pair && delta > 0) {
    const other = state.careItems.find((x) => x.id === pair.find((k) => k !== id));
    if (other && next + careItemCount(d, other) > 2)
      return notify(
        "Maximum two total sessions for this care action. Remove a partial or full entry first.",
      );
  }
  const c = state.care[d] || (state.care[d] = {});
  c[careKey(id)] = next >= 1;
  c[careSecondKey(id)] = next >= 2;
  saveCareChange();
}
function setCare(k, v) {
  if (selectedDate) {
    const key = k.startsWith("careitem_") ? k.slice("careitem_".length) : k;
    if (!addPastCare(viewDate(), key, typeof v === "boolean" ? Number(v) : v)) render();
    return;
  }
  const c = state.care[gameDay()] || (state.care[gameDay()] = {});
  c[k] = v;
  if (v === true) {
    const pairs = [
      ["skin_cream_partial", "skin_cream_full"],
      ["skin_scrub_partial", "skin_scrub_full"],
    ];
    for (const [a, b] of pairs) {
      for (const suffix of ["", "_pm"]) {
        if (k === careKey(a) + suffix) c[careKey(b) + suffix] = false;
        if (k === careKey(b) + suffix) c[careKey(a) + suffix] = false;
      }
    }
  }
  saveCareChange();
}
