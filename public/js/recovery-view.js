"use strict";

// A replacement changes both dates in one draft. Null means remove protection.
function recoveryPreview(target, remove = null) {
  const allowed = d => recoveryDate(d) && d >= state.journey.start &&
    (d === gameDay() || validPast(d));
  if (remove !== null && (!allowed(remove) || !recoveryDay(remove))) return null;
  if (target === null ? !remove : !allowed(target) || recoveryDay(target)) return null;
  const date = !target || (remove && remove < target) ? remove : target;
  const old = state,
    celebration = pendingLevelUp;
  const before = { xp: xpTotal(), eggs: eggs(), bank: state.bank, finish: journeyEnd() };
  const goals = new Map(),
    factors = new Map();
  for (let d = date; d <= gameDay(); d = dayAdd(d, 1)) {
    factors.set(d, d === gameDay() ? xpFactor() : pastFactor(d));
    const ids = new Set(state.logs.filter((l) => l.date === d).map((l) => l.activity));
    goals.set(
      d,
      new Map(
        state.activities
          .filter((a) => ids.has(a.id))
          .map((a) => [a.id, JSON.stringify(requirements(a, d))]),
      ),
    );
  }
  try {
    state = JSON.parse(JSON.stringify(old));
    const r = state.recovery;
    if (remove) {
      // Claims made while the old date was paused belong to their original block.
      const claims = state.entertainmentDays ?? [];
      for (const claim of claims) {
        if (claim.date <= r.days[remove] || remove < claims[0].date) continue;
        claim.paused ??= Object.entries(r.days).filter(([d, at]) =>
          d >= claims[0].date && d < claim.date && at < claim.date).length;
      }
      r.entries = r.entries.filter(e => e.date !== remove);
      delete r.days[remove];
    }
    if (target) {
      r.entries.push({ date: target, at: gameDay() });
      r.days[target] = gameDay();
    }
    const excess = new Set();
    if (!recoveryBalance(state, remove ? excess : null)) return null;
    if (date < gameDay()) replayRecovery(old, date, goals, factors);
    else if (recovering()) {
      state.collapse.until = collapseEnd(state.collapse.events.at(-1).date);

      for (const a of state.activities) {
        if (a.schedule === "walking" || a.schedule === "journal") continue;
        const logs = state.logs.filter((l) => l.activity === a.id && l.date === date);
        a.carry = startingCarry(a, logs, factors.get(date));
      }
      correctDirectXP(date, factors.get(date), xpFactor(), goals.get(date));
      syncCareActions();
      syncHighest();
    }
    // Refund at confirmation time. Purchases still existed during historical closes.
    if (excess.size) {
      r.refunds ??= [];
      for (const id of excess) r.refunds.push({ id, at: gameDay(), eggs: r.cost });
      state.redemptions = state.redemptions.filter(order => !excess.has(order.id));
      r.entries = r.entries.filter(entry => !excess.has(entry.order));
    }
    if (!validate(state)) return null;
    return {
      draft: state,
      refund: excess.size * r.cost,
      date,
      closing: remove === gameDay() ? previewDayChange(dayAdd(gameDay(), 1)) : null,
      before,
      after: { xp: xpTotal(), eggs: eggs(), bank: state.bank, finish: journeyEnd() },
      estimated: date < gameDay() && (!old.recovery.closes[date] || date < old.recovery.start),
    };
  } finally {
    state = old;
    pendingLevelUp = celebration;
  }
}

function commitRecovery(draft, previous) {
  if (!draft || JSON.stringify(state) !== previous || !validate(draft)) return false;
  const original = state;
  state = draft;
  save({ requireBrowserSave: true });
  if (!storageOK) {
    state = original;
    notify("Could not save. Your balance is unchanged.");
    return false;
  }
  render();
  return true;
}

function buyRecovery(order = uid()) {
  const { cost, capacity } = state.recovery;
  if (
    recoveryBalance().bank >= capacity ||
    eggs() < cost ||
    state.recovery.refunds?.some(r => r.id === order) ||
    state.redemptions.some((r) => r.id === order)
  )
    return false;
  const previous = JSON.stringify(state);
  if (!confirm("Exchange " + cost + " golden eggs for one banked Recovery Day?")) return false;
  const draft = JSON.parse(previous);
  draft.redemptions.push({
    id: order,
    recovery: true,
    date: gameDay(),
    eggs: cost,
    price: 0,
    name: "Recovery Day",
  });
  draft.recovery.entries.push({ at: gameDay(), order });
  return commitRecovery(draft, previous);
}

function editRecoveryDialog(date) {
  if (!recoveryDay(date)) return;
  openDialog(`<h2>Edit Recovery Day</h2>
    <p>Move protection from ${date}. All activities stay on their original dates.</p>
    <label for="recoveryTarget">New date</label>
    <input id="recoveryTarget" type="date" min="${state.journey.start}" max="${gameDay()}" value="${date}">
    <p id="recoveryError" role="status"></p>
    <div class="form-actions"><button id="cancelRecovery">Cancel</button>
    <button class="primary" id="reviewRecovery">Review change</button></div>`);
  $("cancelRecovery").onclick = closeDialog;
  $("reviewRecovery").onclick = () => {
    const target = $("recoveryTarget").value;
    if (!recoveryDate(target) || target < state.journey.start || target > gameDay() || recoveryDay(target)) {
      $("recoveryError").textContent = "Choose a different, unprotected game date.";
      return;
    }
    if (!recoveryDialog(target, date))
      $("recoveryError").textContent = "This change isn’t available. Check the monthly allowance and bank.";
  };
}

function recoveryDialog(target = viewDate(), remove = null) {
  const viewed = viewDate(), previous = JSON.stringify(state);
  const preview = recoveryPreview(target, remove);
  if (!preview) {
    notify("Could not prepare this change. Your save is unchanged.");
    return false;
  }
  const { before, after, draft, estimated, date, closing } = preview;
  const action = !remove ? "Use Recovery Day" : target ? "Move Recovery Day" : "Undo recovery";
  const balance = recoveryBalance(draft);
  const changes = ATTRS.filter(([k]) => state.attrScores[k] !== draft.attrScores[k]).map(
    ([k]) => k + " " + fmt(state.attrScores[k]) + " → " + fmt(draft.attrScores[k]),
  );
  const events = (s) =>
    s.collapse.events
      .filter((e) => e.date >= date)
      .map((e) => e.date)
      .join(", ") || "none";
  openDialog(`<h2>${remove ? action : "Recovery Day"} · ${remove || target}</h2>
    ${remove ? `<p>Normal rules return on ${remove}, including any applicable penalties. All activity and care logs stay on their original dates.</p>` :
    "<p>All penalties are suspended. Completed quests count as usual. Skipped quests keep their streaks.</p>"}
    ${target ? `<p>Protect ${target} using one ${balance.sources.get(target) === "bank" ? "banked day" : "monthly day from " + balance.sources.get(target)}.</p>` : ""}
    <p>After this change you’ll have ${balance.monthly} monthly and ${balance.bank} banked days left.</p>
    ${preview.refund ? `<p>Bank capacity reached. You’ll get ${preview.refund} golden eggs back for the excess purchase.</p>` : ""}
    ${closing ? `<p>If you close today now · ${signedXP(closing.delta)}${closing.collapses.length ? " · Collapse" : ""}. You can still log activities before closing.</p>` : ""}
    ${estimated ? "<p>Estimated correction. This save predates day-close records. Missing settings, counters and bank history are reconstructed from saved rules and activity dates.</p>" : ""}
    ${date < gameDay() ? "<p>Later days will be recalculated. Existing freezes and entertainment claims stay in place.</p>" : ""}
    <p>Journey finish · ${before.finish} → ${after.finish}</p>
    <p>XP ${fmt(before.xp)} → ${fmt(after.xp)} · Eggs ${before.eggs} → ${after.eggs}<br>
    Entertainment bank ${duration(before.bank)} → ${duration(after.bank)}</p>
    ${changes.length ? "<p>" + changes.join(" · ") + "</p>" : ""}
    ${events(state) !== events(draft) ? "<p>Collapse dates " + events(state) + " → " + events(draft) + "</p>" : ""}
    <div class="form-actions"><button id="cancelRecovery">Cancel</button>
    <button class="primary" id="confirmRecovery">${action}</button></div>`);
  $("cancelRecovery").onclick = closeDialog;
  $("confirmRecovery").onclick = () => {
    if (!$("dialog").open || viewDate() !== viewed) return;
    closeDialog();
    if (!commitRecovery(draft, previous)) notify("Save unchanged. Review the date again.");
    else if (target && remove) selectDate(target);
  };
  return true;
}

function renderRecovery(date) {
  const resting = recoveryDay(date),
    { monthly, bank, total, history } = recoveryBalance();
  const { cost, capacity, days } = state.recovery;
  $("today").classList.toggle("resting", resting);
  $("care").classList.toggle("resting", resting);
  $("recoveryTitle").textContent = resting ? "Recovery Mode · " + date : "Recovery Days";
  $("recoveryNote").textContent = resting
    ? "You’re fully protected from penalties. Skipped quests keep their streaks. Nothing is due today."
    : "Take a day off whenever you need it. Only completed quests advance.";
  $("recoveryBalance").textContent =
    monthly + " monthly · " + bank + " banked · " + total + " available";
  $("manageRecovery").hidden = !resting;
  $("editRecovery").onclick = () => editRecoveryDialog(date);
  $("undoRecovery").onclick = () => recoveryDialog(null, date);
  $("startRecovery").hidden = resting || date < state.journey.start;
  const quote = recoveryQuote(date);
  $("startRecovery").disabled = !quote;
  if (!resting && date < gameDay() && date >= state.journey.start)
    $("recoveryNote").textContent = !quote
      ? "No day available for this date."
      : quote.sources.get(date) === "bank"
        ? "This date will use a banked day."
        : "Uses the " + date.slice(0, 7) + " allowance. Later deposits will be recalculated.";
  $("startRecovery").textContent = date === gameDay() ? "Take a Recovery Day" : "Protect " + date;
  $("startRecovery").onclick = () => recoveryDialog(date);
  $("buyRecovery").textContent = "Bank one day · " + cost + " eggs";
  $("buyRecovery").disabled = bank >= capacity || eggs() < cost;
  $("buyRecovery").onclick = () => buyRecovery();
  $("recoveryHistory").innerHTML = [...history]
    .reverse()
    .map((row) => {
      const dates = Object.keys(days)
        .filter((d) => d.startsWith(row.month))
        .sort();
      const frequency = dates.length;
      const refunded = (state.recovery.refunds ?? []).filter(x => x.at.startsWith(row.month)).reduce((n,x) => n + x.eggs, 0);
      return `<p><strong>${row.month} · ${frequency} ${frequency === 1 ? "day" : "days"} of rest</strong><br>
      ${row.used} spent · ${row.carry} carried in · ${row.purchased} bought${refunded ? " · " + refunded + " eggs refunded" : ""}<br>
      ${row.monthly} monthly left · ${row.bank}/${capacity} banked</p>
      ${dates.map((d) => `<div class="row">
        <button class="quiet" data-pastdate="${d}">${d}</button>
        <button data-editrecovery="${d}" aria-label="Edit Recovery Day ${d}">Edit</button>
        <button class="quiet" data-undorecovery="${d}" aria-label="Delete Recovery Day ${d}">Delete</button>
      </div>`).join("")}`;
    })
    .join("");
  if ($("optionalLogs").dataset?.date !== date + resting || !resting) {
    $("optionalLogs").open = !resting;
    $("optionalLogs").setAttribute("data-date", date + resting);
  }
  if (resting) {
    $("manageFreeze").hidden = true;
    $("entDays").hidden = true;
    $("entPenalty").textContent = "Protected";
    $("bankHint").textContent = "Time is recorded. Your entertainment bank stays as it is.";
    $("questTitle").textContent = "Optional activities";
    $("dateMode").textContent = "Recovery Mode · Fully protected";
    $("careHint").textContent = "Recovery Mode · All care is optional and fully protected.";
    $("gardenHint").textContent = "Your garden is resting with you.";
  }
}
