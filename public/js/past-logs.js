"use strict";
// Credit late entries without replaying previous day settlements.
// Closed-day settlements, checkpoint history and bank balances are not replayed.
function validPast(d) {
  return (
    typeof d === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(d) &&
    Number.isFinite(ordinal(d)) &&
    dayAdd(d, 0) === d &&
    d < gameDay() &&
    diff(gameDay(), d) <= 3650
  );
}
function pastFactor(d) {
  if (recoveryDay(d)) return 1;
  return state.collapse.events.some((e) => diff(d, e.date) >= 1 && activeDistance(d, e.date) <= 3) ? 0.5 : 1;
}
function pastQual(d) {
  const q = qualifying(d);
  return {
    attrs: new Set(q.map((a) => a.attr)),
    end: q.length >= 2,
    quests: q,
  };
}
function creditPastQualification(d, before) {
  if (d < state.attrStart) return;
  const credited = state.retainedQualifications?.[d] || [];
  const after = pastQual(d);
  for (const k of after.attrs)
    if (!before.attrs.has(k) && !credited.includes(k)) {
      state.qualDays[k]++;
      if (state.qualDays[k] % 10 === 0)
        addAttr(d, k, 1, "10 qualifying " + k + " days · late entry");
    }
  const penalties = state.adjustments.some((x) => x.date === d && x.xp < 0);
  if (after.end && !before.end && !penalties && !credited.includes("END")) {
    state.journey.endDays++;
    if (state.journey.endDays % 10 === 0) addAttr(d, "END", 1, "10 consistency days · late entry");
  }
  creditContinuity(
    d,
    after.quests.filter((a) => !before.quests.includes(a)),
  );
}
function finishLog(d, message) {
  syncHighest();
  save();
  render();
  notify(message);
  return true;
}
// Apply a whole date to a draft. No partial XP, saves or notifications if a row fails.
function savePastDay(date, entries) {
  if (!validPast(date)) return "Choose a date before the current game day.";
  if (!entries.length) return "Enter at least one new activity or care action.";
  const original = state;
  const deferSave = () => true;
  let committed = false;
  try {
    state = JSON.parse(JSON.stringify(original));
    for (const { kind, id, value, note, label, study } of entries) {
      let ok = false;
      if (kind === "journal" && value === 1) ok = setJournal(id, date, true, deferSave);
      if (kind === "time") ok = addPastSession(date, id, value, note, deferSave, study);
      if (kind === "steps") ok = addPastSteps(date, id, value, deferSave);
      if (kind === "care") ok = addPastCare(date, id, value, deferSave);
      if (!ok) {
        const hint = id.startsWith("skin_")
          ? " Partial and full versions share a two-session limit."
          : "";
        return "Check " + label + ". No changes were saved." + hint;
      }
    }
    syncHighest();
    if (!validate(state)) return "Could not validate the day. No changes were saved.";
    save({ requireBrowserSave: true });
    if (!storageOK)
      return "Browser storage failed. Your entries are still here. Free up space and retry.";
    committed = true;
    return "";
  } finally {
    if (!committed) state = original;
  }
}
function addPastSession(d, id, minutes, note = "", finish = finishLog, study) {
  if (
    study !== undefined &&
    !validStudyTag(
      active().find((a) => a.id === id),
      study,
    )
  )
    return false;
  if (!validPast(d) || !Number.isInteger(minutes) || minutes < 1 || minutes > 1440) return false;
  if (!isProductive(id)) {
    state.logs.push({
      id: uid(),
      activity: id,
      date: d,
      minutes,
      xp: 0,
      note: note.slice(0, 300),
    });
    return finish(
      d,
      id === LIFE ? "Life time saved" : "Past entertainment recorded; bank unchanged",
    );
  }
  const a = active().find((x) => x.id === id);
  if (!a || a.schedule === "walking") return false;
  if (a.schedule === "journal") return logJournalTime(a, d, minutes, note, undefined, finish);
  const before = pastQual(d),
    award = timedAward(a, d, minutes);
  applyTimedAward(a, award);
  if (!a.last || d > a.last) a.last = d;
  // A late first session starts the forward penalty clock, not retroactive penalties.
  activateTimedQuest(a, d, minutes);
  if (a.schedule === "exercise" && state.exercise.start === null) {
    state.exercise.start = gameDay();
    state.exercise.history.push({ date: gameDay(), stage: state.exercise.stage });
  }
  state.logs.push({
    id: uid(),
    activity: id,
    date: d,
    minutes,
    ...award,
    ...(study ? { study } : {}),
    note: note.slice(0, 300),
  });
  creditPastQualification(d, before);
  settleEffort(a, d);
  return finish(d, "Past session logged · +" + fmt(award.xp) + " XP");
}
function addPastSteps(d, id, total, finish = finishLog) {
  if (
    !validPast(d) ||
    !Number.isInteger(total) ||
    total < WALKING_GOALS[0] ||
    total > 100000 ||
    total % 1000
  )
    return false;
  const a = active().find((x) => x.id === id && x.schedule === "walking");
  if (!a) return false;
  const old = state.logs.find((l) => l.activity === id && l.date === d && l.steps !== undefined);
  if (total <= stepTotal(id, d)) return false;
  const before = pastQual(d);
  const goal = walkingProgress(a, d).goal;
  const today = state.logs.find(
    (log) => log.activity === id && log.date === gameDay() && log.steps !== undefined,
  );
  const previousGoal = today && walkingProgress(a, gameDay()).goal;
  // Preserve previously awarded XP, even when an older date was filled in later.
  const earned = (walkingXP(total, goal) - walkingXP(old?.steps || 0, goal)) * pastFactor(d);
  const newXP = (old?.xp || 0) + earned;
  a.xp += earned;
  a.lifetimeXp += earned;
  if (total >= goal && (!a.last || d > a.last)) a.last = d;
  if (a.activation === null) a.activation = d >= state.journey.start ? d : gameDay();
  if (old) {
    old.steps = total;
    old.xp = newXP;
  } else
    state.logs.push({
      id: uid(),
      activity: id,
      date: d,
      minutes: 0,
      steps: total,
      xp: newXP,
      note: "Daily step band",
    });
  creditPastQualification(d, before);
  settleEffort(a, d);
  let message = "Past walking updated · " + signedXP(earned);
  if (today) {
    const newGoal = walkingProgress(a, gameDay()).goal;
    if (previousGoal !== newGoal) {
      const change = updateOpenWalk(a, today, today.steps, newGoal);
      message += " · Today’s goal " + fmt(newGoal) + " steps (" + signedXP(change) + ")";
    }
  }
  return finish(d, message);
}
function addPastCare(d, key, value, finish = finishLog) {
  if (!validPast(d)) return false;
  const c = careRecord(d),
    before = carePoints(d),
    oldTotals = careCreditTotals(before);
  let update = {};
  const repeat = Object.hasOwn(repeatableCare, key) ? repeatableCare[key] : null;
  if (repeat) {
    if (!Number.isSafeInteger(value) || value <= repeatCount(d, key)) return false;
    update[key] = value;
  } else if (key === "bath") {
    if (c[key] || value !== 1) return false;
    update[key] = true;
  } else if (key === "brush") {
    if (!Number.isInteger(value) || value <= brushCount(d) || value > 3) return false;
    update.brushCount = value;
  } else if (key === "wear" || key === "mirror") {
    if (
      c[key] >= 0 ||
      !Number.isInteger(value) ||
      value < 0 ||
      value > (key === "wear" ? WEAR_RULES.length - 1 : 2)
    )
      return false;
    update[key] = value;
  } else {
    const item = state.careItems.find((x) => x.id === key && !x.archived);
    if (
      !item ||
      !Number.isInteger(value) ||
      value <= careItemCount(d, item) ||
      value > (twiceCare(item.group) ? 2 : 1)
    )
      return false;
    const pair = [
      ["skin_cream_partial", "skin_cream_full"],
      ["skin_scrub_partial", "skin_scrub_full"],
    ].find((x) => x.includes(key));
    if (pair) {
      const other = state.careItems.find((x) => x.id === pair.find((k) => k !== key));
      if (other && value + careItemCount(d, other) > 2) return false;
    }
    update[careKey(key)] = true;
    if (twiceCare(item.group)) update[careSecondKey(key)] = value === 2;
  }
  state.care[d] = { ...c, ...update };
  const after = carePoints(d),
    totals = careCreditTotals(after);
  const change = repeat
    ? roundAttribute(
        (after.find((p) => p.key === key)?.p ?? 0) - (before.find((p) => p.key === key)?.p ?? 0),
      )
    : roundAttribute(carePositive(after) - carePositive(before));
  const names = {
    bath: "Bathing",
    brush: "Brushing",
    wear: "Invisalign",
    mirror: "Self-perception",
  };
  const item = state.careItems.find((item) => item.id === key);
  // Qualify names like Wash and Oil, which also exist in Hair.
  const label =
    item && twiceCare(item.group)
      ? careGroupNames[item.group] + " · " + item.name
      : (repeat?.name ?? names[key] ?? item?.name ?? "Care");
  if (change > 0 || (repeat && change < 0)) {
    addAttr(d, repeat?.attr ?? "CHA", change, label + " · late entry");
  }
  if (key === "wear" || key === "mirror") {
    const label = key === "wear" ? "Invisalign" : "Self-perception",
      negative = after.find((x) => x.label.startsWith(label) && x.p < 0);
    if (
      negative &&
      !state.attrChanges.some(
        (x) => x.date === d && x.points < 0 && x.label.startsWith(label + " · "),
      )
    )
      addAttr(d, "CHA", negative.p, negative.label + " · late entry");
  }
  // A different care entry on the same day must never replay the wear adjustment.
  let xp = key === "wear" ? wearXP(after) : 0;
  if (
    xp < 0 &&
    state.adjustments.some((x) => x.date === d && x.label === WEAR_XP_LABEL && x.xp < 0)
  )
    xp = 0;
  adjust(d, WEAR_XP_LABEL, xp);
  for (const k of Object.keys(totals)) {
    // The original day was already settled. Credit only newly logged points.
    const delta = Math.max(0, totals[k] - oldTotals[k]);
    const added = roundXP((delta / 1000) * pastFactor(d));
    if (added) recordCareXP(d, k, label + " · late care XP", added).careAction = k;
    xp = roundXP(xp + added);
  }
  return finish(d, "Past care recorded · " + signedXP(xp));
}
