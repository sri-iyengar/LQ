"use strict";

// Eggs are spent through the existing redemption ledger. Balances are derived
// from redemptions and dated uses, so reloading cannot grant another pack.
const FREEZE_PACKS = {
  task: { quantity: 3, name: "3 task freezes" },
  day: { quantity: 1, name: "1 full-day freeze" },
};
const careTargets = {
  bath: "Bathing",
  brush: "Brushing",
  hair: "Hair care",
  face: "Face care",
  wear: "Invisalign",
  mirror: "Self-perception",
};
function freezeTargets(activities) {
  return new Map([
    ...activities.map((a) => ["quest:" + a.id, a.name]),
    ...Object.entries(careTargets).map(([key, name]) => ["care:" + key, name]),
  ]);
}
function freezeBalance(s = state) {
  const balance = { task: 0, day: 0 };
  for (const r of s.redemptions) if (r.freeze) balance[r.freeze] += FREEZE_PACKS[r.freeze].quantity;
  for (const targets of Object.values(s.freezes ?? {})) {
    if (targets.includes("day")) balance.day--;
    else balance.task -= targets.length;
  }
  return balance;
}
function validFreezes(s) {
  const orders = s.redemptions.filter((r) => r.freeze !== undefined);
  if (
    !orders.every(
      (r) =>
        ["day", "task"].includes(r.freeze) && r.eggs === 1 && r.price === 0 && r.date <= s.gameDay,
    ) ||
    new Set(orders.map((r) => r.id)).size !== orders.length
  )
    return false;
  if (s.freezes === undefined) return true;
  if (!s.freezes || typeof s.freezes !== "object" || Array.isArray(s.freezes)) return false;
  const options = freezeTargets(s.activities);
  // Reject imports which use a freeze before its exchange, even if the final balance looks valid.
  orders.sort((a, b) => a.date.localeCompare(b.date));
  let orderIndex = 0;
  const available = { task: 0, day: 0 };
  for (const date of Object.keys(s.freezes).sort()) {
    const targets = s.freezes[date];
    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
      !Number.isFinite(ordinal(date)) ||
      dayAdd(date, 0) !== date ||
      date > s.gameDay ||
      !Array.isArray(targets) ||
      !targets.length ||
      new Set(targets).size !== targets.length
    )
      return false;
    if (targets.includes("day") ? targets.length !== 1 : targets.some((key) => !options.has(key)))
      return false;
    while (orderIndex < orders.length && orders[orderIndex].date <= date) {
      const kind = orders[orderIndex++].freeze;
      available[kind] += FREEZE_PACKS[kind].quantity;
    }
    const kind = targets.includes("day") ? "day" : "task";
    available[kind] -= targets.length;
    if (available[kind] < 0) return false;
  }
  return true;
}
function frozen(date, target = "day") {
  const uses = state.freezes?.[date];
  return !!uses && (uses.includes("day") || uses.includes(target));
}
const questFrozen = (date, id) => frozen(date, "quest:" + id);
const careFrozen = (date, key) => frozen(date, "care:" + key);

function saveFreezeChange(change) {
  const previous = state;
  state = JSON.parse(JSON.stringify(previous));
  change();
  if (validate(state)) {
    save({ requireBrowserSave: true });
    if (storageOK) {
      render();
      return true;
    }
  }
  state = previous;
  notify("Could not save. No eggs or freezes spent.");
  return false;
}
function buyFreeze(kind) {
  if (!Object.hasOwn(FREEZE_PACKS, kind) || eggs() < 1) return false;
  const pack = FREEZE_PACKS[kind];
  if (!confirm("Exchange 1 golden egg for " + pack.name + "? The exchange is permanent."))
    return false;
  return saveFreezeChange(() =>
    state.redemptions.push({
      id: uid(),
      date: gameDay(),
      freeze: kind,
      eggs: 1,
      price: 0,
      name: pack.name,
    }),
  );
}
function changeFreeze(date, target, undo = false) {
  if (date !== gameDay() || (recoveryDay(date) && !undo)) return false;
  const used = state.freezes?.[date] ?? [];
  if (undo) {
    if (!used.includes(target)) return false;
  } else {
    if (frozen(date, target)) return false;
    const balance = freezeBalance();
    if (target === "day") {
      if (!balance.day || used.length) return false;
    } else if (!balance.task || !freezeTargets(active()).has(target)) return false;
  }
  return saveFreezeChange(() => {
    state.freezes ??= {};
    const next = undo ? used.filter((t) => t !== target) : [...used, target];
    if (next.length) state.freezes[date] = next;
    else delete state.freezes[date];
  });
}
function freezeSummary(date) {
  const targets = state.freezes?.[date];
  if (!targets) return "";
  if (frozen(date)) return "Full day frozen";
  const names = freezeTargets(state.activities);
  return "Frozen · " + targets.map((t) => names.get(t)).join(", ");
}
function renderFreezes() {
  const balance = freezeBalance();
  $("freezeStock").textContent = balance.task + " task · " + balance.day + " full day available";
  $("buyTasks").disabled = $("buyDay").disabled = eggs() < 1;
  $("manageFreeze").hidden = viewDate() !== gameDay();
  const status = freezeSummary(viewDate());
  $("freezeStatus").hidden = !status;
  $("freezeStatus").textContent = status;
  const dates = Object.keys(state.freezes ?? {})
    .sort()
    .reverse();
  $("freezeHistory").hidden = !dates.length;
  $("freezeUses").innerHTML = dates
    .map((d) => `<p>${esc(d)} · ${esc(freezeSummary(d))}</p>`)
    .join("");
}
function freezeDialog() {
  const date = gameDay(),
    used = state.freezes?.[date] ?? [],
    balance = freezeBalance();
  const names = freezeTargets(state.activities);
  const options = [...freezeTargets(active())].filter(([key]) => !used.includes(key));
  openDialog(`<h2>Freezes · ${date}</h2>
    <p class="muted">Pause a task and its streak, or protect the whole day from deductions and Collapse. A frozen day keeps your bank unchanged. Completed quests still count. Undo before closing this date.</p>
    ${used.map((t) => `<div class="row between"><strong>${t === "day" ? "Full day" : esc(names.get(t))}</strong><button data-thaw="${esc(t)}">Undo</button></div>`).join("")}
    ${
      frozen(date)
        ? ""
        : `<div class="field"><label for="freezeTarget">Task · ${balance.task} available</label>
    <select id="freezeTarget"><option value="">Choose a task</option>${options.map(([key, name]) => `<option value="${esc(key)}">${esc(name)}</option>`).join("")}</select></div>
    <div class="form-actions">
      <button id="applyTask" disabled>Freeze task</button>
      <button id="applyDay" ${balance.day && !used.length ? "" : "disabled"}>Freeze day (${balance.day})</button>
    </div>${used.length ? "<p class='muted'>Undo task freezes first to use a full-day freeze.</p>" : ""}`
    }
    <button id="freezeShop" class="quiet">Reward shop · ${eggs()} eggs</button>`);
  if (!frozen(date)) {
    $("freezeTarget").onchange = () => {
      $("applyTask").disabled = !balance.task || !$("freezeTarget").value;
    };
    $("applyTask").onclick = () => {
      if (changeFreeze(date, $("freezeTarget").value)) freezeDialog();
    };
    $("applyDay").onclick = () => {
      if (changeFreeze(date, "day")) freezeDialog();
    };
  }
  $("freezeShop").onclick = () => {
    closeDialog();
    setTab("rewards");
  };
}
