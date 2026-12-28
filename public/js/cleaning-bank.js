"use strict";

// Derive balances from sessions, so loading or refreshing never pays twice.
function cleaningBank(a) {
  let balance = 0,
    deposited = 0,
    used = 0,
    credited = 0;
  for (const log of state.logs) {
    if (log.activity !== a.id) continue;
    const amount = log.cleanBank || 0;
    balance += amount;
    if (log.date !== gameDay()) continue;
    credited += creditedMinutes(log);
    deposited += Math.max(0, amount);
    used += Math.max(0, -amount);
  }
  const remaining = Math.max(0, a.minimum - credited);
  return {
    balance,
    deposited,
    used,
    remaining,
    use: Math.min(remaining, balance - deposited),
    deposit: (minutes) => Math.max(0, Math.min(minutes - remaining, CLEAN_BANK_LIMIT - balance)),
  };
}

function bankDescription(amount) {
  return amount > 0 ? amount + " min banked" : -amount + " min from bank";
}

function cleaningStatus(a, bank, minutes) {
  const { balance, remaining, use, deposited, used } = bank;
  const left = remaining - use;
  return `<div class="muted tiny">Cleaning bank · ${balance}/${CLEAN_BANK_LIMIT} min${deposited ? " · " + deposited + " saved today" : ""}${used && minutes ? " · " + used + " used today" : ""}</div>
    ${
      use
        ? `<div class="clean-use"><button class="quiet" data-useclean="${esc(a.id)}">Use bank · ${use} min</button>
      <span class="muted tiny">${left ? left + " min left after use" : "Covers today"}</span></div>`
        : ""
    }`;
}

function useCleaningDialog(id) {
  const a = active().find((x) => x.id === id);
  if (selectedDate || !isCleaning(a)) return;
  const { use, remaining, balance } = cleaningBank(a);
  if (!use) return;
  const left = remaining - use;
  const award = timedAward(a, gameDay(), use);
  openDialog(`<h2>Use ${use} banked minutes?</h2>
    <p>${left ? "Clean " + left + " more min today to qualify and unlock XP." : "This completes today’s cleaning commitment. " + signedXP(award.xp) + "."}</p>
    <p class="muted">${balance - use} min will remain in the bank. No time is added to today’s budget.${left ? " If plans change, return the minutes from Activity history before closing today." : ""}</p>
    <div class="form-actions"><button id="cancelUseClean">Cancel</button>
      <button class="primary" id="confirmUseClean">Use ${use} min</button></div>`);
  $("cancelUseClean").onclick = closeDialog;
  $("confirmUseClean").onclick = () => {
    if (cleaningBank(a).use === use && logActivity(id, 0, "", undefined, "use")) closeDialog();
  };
}

function cleaningChoice(a, minutes) {
  const { deposit, balance } = cleaningBank(a);
  const amount = deposit(minutes);
  if (!amount) return null;
  const now = timedAward(a, gameDay(), minutes);
  const banked = timedAward(a, gameDay(), minutes - amount);
  return {
    earn: "Earn " + fmt(now.xp) + " XP",
    bank: "Bank " + amount + " min · " + signedXP(banked.xp),
    hint:
      "Bank " +
      balance +
      "/" +
      CLEAN_BANK_LIMIT +
      " min. Save extra minutes for tomorrow or later. They earn XP when you use them to meet a daily minimum." +
      (balance + amount === CLEAN_BANK_LIMIT ? " Overflow earns normal XP." : ""),
  };
}

function finishCleaningTimer(timer, minutes, choice) {
  openDialog(`<h2>Clean / Organize · ${minutes} min</h2>
    <p class="muted">${choice.hint}</p>
    <div class="form-actions"><button class="primary" id="earnClean">${choice.earn}</button>
    <button id="bankClean">${choice.bank}</button></div>`);
  function finish(mode) {
    if (state.timer !== timer) return;
    state.timer = null;
    if (logActivity(timer.activity, minutes, "Timed session", timer.started, mode)) closeDialog();
    else state.timer = timer;
  }
  $("earnClean").onclick = () => finish("earn");
  $("bankClean").onclick = () => finish("bank");
}
