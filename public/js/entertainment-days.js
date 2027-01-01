"use strict";

function renderEntertainmentDays(date) {
  const past = date !== gameDay();
  $("entDays").hidden = past;
  if (past) {
    const claim = state.entertainmentDays?.find((c) => c.date === date);
    if (claim) $("bankText").textContent = claim.hours + "h day · " + date;
    return;
  }
  const plan = entertainmentPlan(state.entertainmentDays, date);
  const locked = !!plan.hours || frozen(date);
  $("claimTen").disabled = locked || !plan.canClaimTen;
  $("claimLight").disabled = locked || !plan.light;
  $("claimLight").textContent = plan.started
    ? "Claim 8h · " + plan.light + " left"
    : "Claim 8h day";
  $("undoEntDay").hidden = !plan.hours;
  $("claimTen").textContent = plan.hours === 10 ? "10h active" : "Claim 10h day";
  if (plan.hours === 8) $("claimLight").textContent = "8h active · " + plan.light + " left";
  if (plan.hours && !frozen(date))
    $("bankHint").textContent = "Bank untouched · Normal penalties after " + plan.hours + "h.";
  $("entDayHint").textContent = plan.started
    ? "Block " +
      (plan.block + 1) +
      " · Resets " +
      plan.next +
      " with one 10h day and " +
      (plan.block === 0 ? 3 : 2) +
      " new 8h days." +
      (plan.block === 0 ? " Unused 8h days expire." : " Unused 8h days carry over.")
    : "Either claim starts 10 days with one 10h day and three 8h days.";
}

function previewEntertainmentDay(hours) {
  const date = gameDay();
  const previous = state.entertainmentDays;
  const current = previous ?? [];
  const plan = entertainmentPlan(current, date);
  if (recoveryDay(date) || selectedDate || (hours ? frozen(date) || plan.hours : !plan.hours)) return;
  const claims = hours ? [...current, { date, hours }] : current.slice(0, -1);
  const next = entertainmentPlan(claims, date);
  if (!next) return;
  const preview = entSettlement(hours);
  const title = hours ? "Claim a " + hours + "h day?" : "Undo today’s " + plan.hours + "h claim?";
  const info = hours
    ? "Your bank stays untouched. Overtime beyond " +
      hours +
      "h costs " +
      (state.allowance === 240 ? 2 : 1) +
      " XP per hour, calculated by the minute. Other commitments stay active."
    : "Your normal entertainment rules return. " +
      (next.started
        ? "This claim becomes available again."
        : "This cancels the start of your schedule.");
  openDialog(`<h2>${title}</h2>
    <p>${date} · ${duration(preview.used)} logged · ${duration(preview.available)} total allowance</p>
    <p class="muted">${info}</p>
    ${hours && !plan.started ? `<p>${next.light} light days (8h) remain in this block.${next.canClaimTen ? ' Your 10h day is still available.' : ''} The next block starts ${next.next}.</p>` : ""}
    <p>Pending penalty · ${entSettlement().penalty} XP → ${preview.penalty} XP</p>
    <div class="form-actions"><button id="cancelEntDay">Cancel</button>
    <button class="primary" id="confirmEntDay">${hours ? "Claim " + hours + "h" : "Undo claim"}</button></div>`);
  $("cancelEntDay").onclick = closeDialog;
  $("confirmEntDay").onclick = () => {
    if (
      !$("dialog").open ||
      date !== gameDay() ||
      selectedDate ||
      recoveryDay(date) || (hours && frozen(date)) ||
      previous !== state.entertainmentDays
    )
      return;
    state.entertainmentDays = claims;
    save({ requireBrowserSave: true });
    if (!storageOK) {
      state.entertainmentDays = previous;
      return notify("Could not save. Your claim is unchanged.");
    }
    closeDialog();
    render();
  };
}
