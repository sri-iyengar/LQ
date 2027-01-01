"use strict";

function hasDayEntries(date) {
  return (
    Object.hasOwn(state.care, date) ||
    !!state.moods?.[date]?.length ||
    state.mentalRatings?.[date] !== undefined ||
    REFLECTIONS.some(({ key }) => state[key]?.includes(date)) ||
    state.logs.some((log) => log.date === date)
  );
}

// The old care ledger used group names. Earlier late entries used the action name.
function recordedCareGroup(entry) {
  if (entry.careAction) return entry.careAction;
  const name = entry.label.replace(/ · (late )?care XP$/, "");
  const group = Object.keys(careXPNames).find((k) => careXPNames[k] === name);
  if (group) return group;
  if (["Brushing", "Bathing"].includes(name)) return "essentials";
  const matches = new Set(
    state.careItems.filter((item) => item.name === name).map((item) => item.group),
  );
  if (matches.size === 1) return [...matches][0];
  throw Error("Cannot identify an older care award safely. No changes saved.");
}

function removeDaySessions(date) {
  const removed = state.logs.filter((log) => log.date === date);
  state.logs = state.logs.filter((log) => log.date !== date);
  state.attrChanges = state.attrChanges.filter((entry) => {
    if (entry.date !== date || !entry.perActivity) return true;
    state.attrScores.PER = roundAttribute(state.attrScores.PER - entry.points);
    return false;
  });
  for (const activity of state.activities) {
    const sessions = removed.filter((log) => log.activity === activity.id);
    if (!sessions.length) continue;
    const xp = sessions.reduce((sum, log) => sum + log.xp, 0);
    activity.xp = roundXP(activity.xp - xp);
    activity.lifetimeXp = roundXP(activity.lifetimeXp - xp);
    // Undo only unspent fractional minutes. Never rescore another day's sessions.
    if (activity.schedule !== "walking" && activity.schedule !== "journal" && activity.rate) {
      const carry = startingCarry(activity, sessions, pastFactor(date));
      if (Number.isInteger(carry)) activity.carry = Math.max(0, Math.min(activity.step - 1, carry));
    }
    if (activity.last === date) {
      activity.last =
        state.logs
          .filter((log) => log.activity === activity.id && (log.steps === undefined || log.xp > 0))
          .map((log) => log.date)
          .sort()
          .at(-1) ?? null;
    }
  }
}

function removeDayCare(date) {
  // A retained wear deduction must keep its original reason after the form is cleared.
  const wear = WEAR_RULES[careRecord(date).wear];
  for (const entry of state.adjustments) {
    if (entry.date === date && entry.label === WEAR_XP_LABEL && entry.xp < 0 && wear)
      entry.wearReason ??= wear.label;
  }
  delete state.care[date];
  if (state.mentalRatings) delete state.mentalRatings[date];
  if (state.moods) delete state.moods[date];
  for (const { key } of REFLECTIONS)
    if (state[key]) state[key] = state[key].filter((d) => d !== date);
  state.adjustments = state.adjustments.filter((entry) => {
    if (entry.todoId || entry.date !== date || entry.xp <= 0) return true;
    if (entry.label !== WEAR_XP_LABEL) {
      if (!entry.careAction && !/ · (late )?care XP$/.test(entry.label)) return true;
      const account = state.careXP[recordedCareGroup(entry)];
      account.xp = roundXP(account.xp - entry.xp);
    }
    state.extraXP = roundXP(state.extraXP - entry.xp);
    return false;
  });
  state.attrChanges = state.attrChanges.filter((entry) => {
    // Remove direct Care rewards while keeping earned continuity milestones.
    const repeatReward = Object.values(repeatableCare).some(
      (action) => entry.attr === action.attr && entry.label.startsWith(action.name + " · "),
    );
    if (
      entry.date !== date ||
      (entry.attr !== "CHA" && !repeatReward) ||
      (entry.points <= 0 && !repeatReward) ||
      entry.label.startsWith("10 qualifying ")
    )
      return true;
    state.attrScores[entry.attr] = roundAttribute(state.attrScores[entry.attr] - entry.points);
    return false;
  });
}

// Build the preview on a copy. Settled ten-day milestones survive deletion, so
// remember which counters were credited to prevent paying twice on re-entry.
function previewDayDeletion(date) {
  if (!validPast(date) || !hasDayEntries(date)) return null;
  const original = state;
  const before = xpTotal();
  try {
    state = JSON.parse(JSON.stringify(original));
    const q = pastQual(date);
    if (date >= state.attrStart && q.attrs.size) {
      state.retainedQualifications ??= {};
      const kept = new Set([...(state.retainedQualifications[date] || []), ...q.attrs]);
      if (q.end && !state.adjustments.some((e) => e.date === date && e.xp < 0)) kept.add("END");
      state.retainedQualifications[date] = [...kept];
    }
    removeDaySessions(date);
    removeDayCare(date);
    if (!validCleaningBank(state))
      throw Error("This date is needed for later Cleaning Bank entries. Nothing deleted.");
    if (!validate(state)) throw Error("The updated save failed validation. No changes saved.");
    return {
      draft: state,
      before,
      after: xpTotal(),
      will: roundAttribute(original.attrScores.WIL - state.attrScores.WIL),
      per: roundAttribute(original.attrScores.PER - state.attrScores.PER),
      cha: roundAttribute(original.attrScores.CHA - state.attrScores.CHA),
    };
  } finally {
    state = original;
  }
}

function deleteDayDialog(date) {
  let preview;
  try {
    preview = previewDayDeletion(date);
  } catch (error) {
    notify(error.message);
    return;
  }
  if (!preview) return;
  const { draft, before, after, cha, will, per } = preview;
  const previous = JSON.stringify(state);
  const rows = state.logs
    .filter((log) => log.date === date)
    .map((log) => {
      const name =
        log.activity === ENT
          ? "Entertainment"
          : log.activity === LIFE
            ? "Life"
            : state.activities.find((a) => a.id === log.activity)?.name;
      return (
        esc(name) +
        " · " +
        (log.cleanBank < 0
          ? bankDescription(log.cleanBank)
          : log.journal
            ? "Completed"
            : log.steps === undefined
              ? duration(log.minutes) +
                (log.cleanBank ? " · " + bankDescription(log.cleanBank) : "")
              : fmt(log.steps) + " steps")
      );
    });
  if (state.mentalRatings?.[date] !== undefined) rows.push("Mental self-perception");
  if (state.moods?.[date]?.length) rows.push("Personal moods");
  for (const { key, label } of REFLECTIONS)
    if (state[key]?.includes(date)) rows.push(label);
  if (state.care[date]) {
    const actions = carePoints(date).filter(
      (point) =>
        point.p > 0 ||
        point.key ||
        point.directXP !== undefined ||
        point.label.startsWith("Self-perception"),
    );
    rows.push("All Care entries");
    for (const point of actions)
      rows.push(
        esc(
          point.label === WEAR_XP_LABEL
            ? "Invisalign · " + WEAR_RULES[careRecord(date).wear].label
            : point.label,
        ),
      );
  }
  openDialog(`<h2>Delete entries for ${date}?</h2>
    <ul><li>${rows.join("</li><li>")}</li></ul>
    <p>${fmt(before)} → ${fmt(after)} XP (${signedXP(roundXP(after - before))}) · ${fmt(-cha || 0)} CHA${will ? " · " + fmt(-will) + " WIL" : ""}${per ? " · " + fmt(-per) + " PER" : ""}</p>
    <p>Level ${lvl(getLevel(before).level)} → ${lvl(getLevel(after).level)}</p>
    <p class="muted">Only this date’s entries and direct awards will be removed. Settled penalties, Collapse, bank, rewards, milestone credit and pooled care conversions stay. This can affect future streaks and XP drawdown.</p>
    <div class="form-actions"><button id="cancelDeletion">Cancel</button>
    <button id="confirmDeletion" class="danger">Delete ${date}</button></div>`);
  $("cancelDeletion").onclick = closeDialog;
  $("confirmDeletion").onclick = () => {
    closeDialog();
    try {
      if (
        viewDate() !== date ||
        JSON.stringify(state) !== previous ||
        localStorage.getItem(KEY) !== previous
      )
        return notify("Save changed. Refresh and review the date again.");
    } catch {
      return notify("Browser storage unavailable. Nothing deleted.");
    }
    const original = state;
    state = draft;
    save({ requireBrowserSave: true });
    if (!storageOK) {
      state = original;
      return notify("Could not save. Nothing deleted.");
    }
    render();
    notify("Deleted entries for " + date);
  };
}
