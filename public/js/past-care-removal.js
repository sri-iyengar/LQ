"use strict";

// A pair logged together has one combined award. A later addition has its own
// award. Remove the newest session at its recorded rate, including recovery.
function previewPastCareRemoval(date, item) {
  if (!validPast(date) || !twiceCare(item.group) || item.archived) return null;
  const count = careItemCount(date, item);
  if (!count) return null;
  const draft = JSON.parse(JSON.stringify(state));
  const label = careGroupNames[item.group] + " · " + item.name;
  const pair = label + " ×2";
  const awards = draft.adjustments.filter(
    (a) =>
      a.date === date &&
      a.careAction === item.group &&
      a.xp > 0 &&
      [
        label + " · care XP",
        pair + " · care XP",
        label + " · late care XP",
        item.name + " · late care XP",
      ].includes(a.label),
  );
  const award = awards.at(-1);
  if (!award || awards.length > count) return null;
  const units = count - awards.length + 1;
  const late = award.label.endsWith(" · late care XP");
  if (!late && (units === 2) !== (award.label === pair + " · care XP")) return null;
  const attrLabel = late
    ? award.label.replace(/ · late care XP$/, " · late entry")
    : award.label.slice(0, -" · care XP".length);
  const matches = draft.attrChanges.filter(
    (a) => a.date === date && a.attr === "CHA" && a.label === attrLabel && a.points > 0,
  );
  // Older late entries may share a name across groups. Never guess which to undo.
  if (matches.length !== awards.filter((a) => a.label === award.label).length) return null;
  const attr = matches.at(-1);
  const xp = roundXP(award.xp / units);
  const cha = roundAttribute(attr.points / units);
  if (roundXP(xp * units) !== award.xp || roundAttribute(cha * units) !== attr.points) return null;
  if (units === 2) {
    award.xp = xp;
    attr.points = cha;
    if (!late) {
      award.label = label + " · care XP";
      attr.label = label;
    }
  } else {
    draft.adjustments.splice(draft.adjustments.indexOf(award), 1);
    draft.attrChanges.splice(draft.attrChanges.indexOf(attr), 1);
  }
  draft.care[date][careKey(item.id)] = count === 2;
  draft.care[date][careSecondKey(item.id)] = false;
  const account = draft.careXP[item.group];
  account.xp = roundXP(account.xp - xp);
  draft.extraXP = roundXP(draft.extraXP - xp);
  draft.attrScores.CHA = roundAttribute(draft.attrScores.CHA - cha);
  return validate(draft) ? { draft, label, count, xp, cha } : null;
}

function confirmPastCareRemoval(date, item) {
  const preview = previewPastCareRemoval(date, item);
  if (!preview) return notify("Could not identify the original award safely. Nothing changed.");
  const { draft, label, count, xp, cha } = preview;
  const original = JSON.stringify(state);
  openDialog(`<h2>Remove one session?</h2>
    <p>${esc(label)} · ${date}</p>
    <p class="num">${count} → ${count - 1} sessions · −${fmt(xp)} XP · −${fmt(cha)} CHA</p>
    <p class="muted">Other entries, settled penalties, rewards and Collapse stay unchanged.</p>
    <div class="form-actions"><button id="cancelCareRemoval">Cancel</button>
    <button id="removeOneCare" class="danger">Remove one</button></div>`);
  $("cancelCareRemoval").onclick = closeDialog;
  $("removeOneCare").onclick = () => {
    if (!$("dialog").open) return;
    closeDialog();
    if (viewDate() !== date || JSON.stringify(state) !== original)
      return notify("The game changed. Review the entry again.");
    const previous = state;
    state = draft;
    save({ requireBrowserSave: true });
    if (!storageOK) {
      state = previous;
      return notify("Could not save. Nothing removed.");
    }
    render();
    notify("Removed one " + item.name + " session · " + date);
  };
}
