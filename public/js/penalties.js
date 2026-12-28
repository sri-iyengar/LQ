"use strict";

// Join the two existing ledgers for display, including legacy saves.
function penaltyHistory() {
  const attributes = new Map();
  for (const entry of state.attrChanges) {
    if (entry.points >= 0) continue;
    const key = entry.date + "|" + entry.label.split(" · ")[0];
    if (!attributes.has(key)) attributes.set(key, []);
    attributes.get(key).push(entry);
  }
  const rows = [];
  for (const entry of state.adjustments) {
    if (entry.xp >= 0) continue;
    const { date, label, xp } = entry;
    let [category, ...reason] = label.split(" · ");
    if (label === "Entertainment exceeded allowance") {
      category = "Entertainment";
      const claim = state.entertainmentDays?.find((c) => c.date === date);
      reason = [claim ? "Exceeded " + claim.hours + "h allowance" : "Exceeded allowance"];
    }
    if (label === WEAR_XP_LABEL)
      reason = [entry.wearReason || WEAR_RULES[careRecord(date).wear]?.label || "Logged wear"];
    const attribute = attributes.get(date + "|" + category)?.shift();
    rows.push({
      date,
      category,
      reason: reason.join(" · ") || "XP deduction",
      xp,
      attribute,
      reversed: entry.reversed === true,
    });
  }
  for (const entries of attributes.values()) {
    for (const attribute of entries) {
      const [category, ...reason] = attribute.label.split(" · ");
      rows.push({
        date: attribute.date,
        category,
        reason: reason.join(" · ") || "Attribute deduction",
        xp: 0,
        attribute,
        reversed: attribute.reversed === true,
      });
    }
  }
  return rows.reverse().sort((a, b) => b.date.localeCompare(a.date));
}

let penaltyPage = 0;
function renderPenalties() {
  const rows = penaltyHistory();
  const size = Number($("penaltySize").value) || 10;
  penaltyPage = Math.max(0, Math.min(penaltyPage, Math.ceil(rows.length / size) - 1));
  const start = penaltyPage * size;
  $("penaltyRange").textContent = rows.length
    ? start + 1 + "–" + Math.min(start + size, rows.length) + " of " + rows.length
    : "No penalties recorded";
  $("penaltyNav").hidden = rows.length <= size;
  $("prevPenalty").disabled = !start;
  $("nextPenalty").disabled = start + size >= rows.length;
  $("penalties").innerHTML = rows
    .slice(start, start + size)
    .map(
      ({ date, category, reason, xp, attribute, reversed }) =>
        `<div class="history"><div class="grow"><strong>${esc(category)}</strong>
    <div class="muted">${esc(date)} · ${esc(reason)}</div></div>
    <div class="penalty-amount">${signedXP(xp)}
    ${attribute ? "<br>" + fmt(attribute.points) + " " + esc(attribute.attr) : ""}
    <div class="${reversed ? "done" : "negative"}">${reversed ? "Reversed" : "Active"}</div></div></div>`,
    )
    .join("");
}
