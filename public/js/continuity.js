"use strict";

// Settled dates remember the IDs that qualified then, even if a quest is renamed
// or its minimum changes later. An omitted ID means the overall streak.
function adjacentDays(date, direction, id) {
  const { start, days } = state.journey.continuity;
  let count = 0;
  for (let d = dayAdd(date, direction); ; d = dayAdd(d, direction)) {
    if (d < start) {
      if (direction === -1 && id === undefined) count += state.journey.willDays % WILLPOWER.days;
      break;
    }
    const saved = days[d];
    if (!saved || (id !== undefined && !saved.includes(id))) {
      if (recoveryDay(d) || (id === undefined ? frozen(d) : questFrozen(d, id))) continue;
      break;
    }
    count++;
  }
  return count;
}

// A late entry can join two streaks. Ignore full blocks already paid on either side.
function completesBlock(date, id) {
  const left = adjacentDays(date, -1, id) % WILLPOWER.days;
  const right = adjacentDays(date, 1, id) % WILLPOWER.days;
  // A frozen gap already joined both sides. Filling it adds one day, not a second bridge.
  if (recoveryDay(date) || (id === undefined ? frozen(date) : questFrozen(date, id)))
    return (left + 1 + right) % WILLPOWER.days === 0;
  return left + 1 + right >= WILLPOWER.days;
}

function continuityAwards(date, quests) {
  const { start, days } = state.journey.continuity;
  if (date < start || !quests.length) return [];
  const saved = days[date] ?? [];
  const awards = [];
  const label = WILLPOWER.days + " consecutive days";
  if (!saved.length && completesBlock(date))
    awards.push({ points: WILLPOWER.overall, label: "Any quest · " + label });
  for (const quest of quests) {
    if (!saved.includes(quest.id) && completesBlock(date, quest.id))
      awards.push({ points: WILLPOWER.perQuest, label: quest.name + " · " + label });
  }
  return awards;
}

function creditContinuity(date, quests) {
  const { start, days } = state.journey.continuity;
  if (date < start || !quests.length) return;
  for (const { label, points } of continuityAwards(date, quests))
    addAttr(date, "WIL", points, label + (date < gameDay() ? " · late entry" : ""));
  days[date] = [...new Set([...(days[date] ?? []), ...quests.map((a) => a.id)])];
}

function continuityLabel(quest) {
  const today = gameDay();
  const completed = quest ? did(quest, today) : qualifying(today).length > 0;
  const progress = (adjacentDays(today, -1, quest?.id) % WILLPOWER.days) + Number(completed);
  return (
    progress +
    "/" +
    WILLPOWER.days +
    " days · +" +
    (quest ? WILLPOWER.perQuest : WILLPOWER.overall) +
    " WIL"
  );
}
