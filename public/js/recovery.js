"use strict";

// A save keeps its original rates so a later configuration change cannot
// invalidate paid orders or reopen old monthly allocations.
const RECOVERY_RULES = { monthly: 4, capacity: 5, cost: 3 };
function newRecovery(date) {
  return { ...RECOVERY_RULES, start: date, entries: [], days: {}, closes: {} };
}
function recoveryDay(date) {
  return Object.hasOwn(state.recovery?.days ?? {}, date);
}
function activeDistance(to, from) {
  return (
    diff(to, from) -
    Object.keys(state.recovery?.days ?? {}).filter((date) => date >= from && date < to).length
  );
}
function previousActiveDate(date, count) {
  while (count) {
    date = dayAdd(date, -1);
    if (!recoveryDay(date)) count--;
  }
  return date;
}
function recoveryDate(d) {
  return (
    typeof d === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(d) &&
    Number.isFinite(ordinal(d)) &&
    dayAdd(d, 0) === d
  );
}
function monthNumber(d) {
  return Number(d.slice(0, 4)) * 12 + Number(d.slice(5, 7)) - 1;
}
// December's short launch month has a single day. If the first upgraded
// save opens later, that day is reserved for December and never auto-deposited.
const LAUNCH_MONTH = "2026-12";
function recoveryBalance(s = state, excessOrders = null) {
  const r = s.recovery;
  const history = [],
    sources = new Map(),
    rows = new Map();
  const purchases = new Map(s.redemptions.filter((x) => x.recovery).map((x) => [x.id, x]));
  function addMonth(month) {
    const row = {
      month,
      carry: 0,
      purchased: 0,
      used: 0,
      monthly: month === LAUNCH_MONTH ? 1 : r.monthly,
      bank: 0,
      transactions: [],
    };
    rows.set(month, row);
    history.push(row);
  }
  if (s.journey.start.slice(0, 7) <= LAUNCH_MONTH && r.start.slice(0, 7) > LAUNCH_MONTH)
    addMonth(LAUNCH_MONTH);
  for (let m = monthNumber(r.start); m <= monthNumber(s.gameDay); m++)
    addMonth(
      String(Math.floor(m / 12)).padStart(4, "0") + "-" + String((m % 12) + 1).padStart(2, "0"),
    );

  let previous = r.start;
  for (const entry of r.entries) {
    if (!recoveryDate(entry?.at) || entry.at < previous || entry.at > s.gameDay) return null;
    previous = entry.at;
    const current = rows.get(entry.at.slice(0, 7));
    if (entry.order !== undefined) {
      const order = purchases.get(entry.order);
      if (
        !order ||
        order.date !== entry.at ||
        order.eggs !== r.cost ||
        order.price ||
        order.freeze ||
        order.recovery !== true ||
        entry.date !== undefined
      )
        return null;
      purchases.delete(entry.order);
      current.transactions.push(entry.order);
    } else {
      const date = entry.date;
      if (
        !recoveryDate(date) ||
        date < s.journey.start ||
        date > entry.at ||
        sources.has(date) ||
        r.days[date] !== entry.at
      )
        return null;
      const month = date.slice(0, 7);
      const target = rows.get(month);
      if (target?.monthly) {
        target.monthly--;
        sources.set(date, month);
      } else {
        current.transactions.push(null);
        sources.set(date, "bank");
      }
      (target ?? current).used++;
    }
  }
  if (sources.size !== Object.keys(r.days).length || purchases.size) return null;
  let bank = 0,
    leftover = 0;
  for (const row of history) {
    row.carry = Math.min(leftover, r.capacity - bank);
    bank += row.carry;
    for (const order of row.transactions) {
      if (order === null) {
        if (!bank) return null;
        bank--;
      } else if (bank < r.capacity) {
        bank++;
        row.purchased++;
      } else if (excessOrders) {
        // Only an edit preview can unwind an excess purchase. Imports stay strict.
        excessOrders.add(order);
      } else return null;
    }
    delete row.transactions;
    row.bank = bank;
    leftover = row.month < r.start.slice(0, 7) ? 0 : row.monthly;
  }
  const { monthly } = history.at(-1);
  return { monthly, bank, total: monthly + bank, history, sources };
}
function recoveryQuote(date) {
  if (date < state.journey.start || recoveryDay(date)) return null;
  const { recovery } = state;
  return recoveryBalance({
    ...state,
    recovery: {
      ...recovery,
      entries: [...recovery.entries, { date, at: gameDay() }],
      days: { ...recovery.days, [date]: gameDay() },
    },
  });
}
function validRecovery(s) {
  const r = s.recovery;
  const orders = s.redemptions.filter((x) => x.recovery !== undefined);
  if (r === undefined) return !orders.length;
  const refunds = r?.refunds ?? [];
  const record = (x) => !!x && typeof x === "object" && !Array.isArray(x);
  if (
    !record(r) ||
    !Array.isArray(refunds) ||
    !refunds.every(x => typeof x?.id === "string" && recoveryDate(x.at) && x.at <= s.gameDay &&
      !s.redemptions.some(order => order.id === x.id) && x.eggs === r.cost) ||
    new Set(refunds.map(x => x.id)).size !== refunds.length ||
    !recoveryDate(s.journey?.start) ||
    !recoveryDate(r.start) ||
    r.start > s.gameDay ||
    ![r.monthly, r.capacity, r.cost].every((x) => Number.isInteger(x) && x > 0 && x <= 100000) ||
    !Array.isArray(r.entries) ||
    !record(r.days) ||
    !record(r.closes) ||
    !orders.every(
      (x) => x.recovery === true && s.redemptions.filter((y) => y.id === x.id).length === 1,
    ) ||
    !recoveryBalance(s)
  )
    return false;
  return (
    !s.adjustments.some((e) => !e.reversed && e.xp < 0 && r.days[e.date]) &&
    Array.isArray(s.attrChanges) &&
    !s.attrChanges.some((e) => e?.points < 0 && !e.reversed && r.days[e.date]) &&
    Array.isArray(s.collapse?.events) &&
    !s.collapse.events.some((e) => r.days[e?.date]) &&
    Object.entries(r.closes).every(
      ([d, c]) =>
        recoveryDate(d) &&
        d < s.gameDay &&
        record(c) &&
        typeof c.logged === "boolean" &&
        Number.isInteger(c.used) &&
        c.used >= 0 &&
        [240, 360].includes(c.allowance) &&
        Number.isInteger(c.bank) &&
        c.bank >= 0 &&
        c.bank <= 600 &&
        validRecoveryClose(s, d, c),
    )
  );
}

// Verify the historical inputs before letting them participate in a correction.
function validRecoveryClose(s, date, c) {
  const level = (n) => Number.isInteger(n) && n >= START && n <= 965;
  const count = (n) => Number.isSafeInteger(n) && n >= 0;
  const optionalDate = (d) => d === null || recoveryDate(d);
  const ex = c.exercise,
    collapse = c.collapse;
  if (
    !level(c.highest) ||
    !count(c.end) ||
    !ACTIVE.every((k) => count(c.qual?.[k])) ||
    !collapse ||
    !Number.isFinite(collapse.peak) ||
    !level(collapse.stable) ||
    !level(collapse.candidate) ||
    !count(collapse.days) ||
    !count(collapse.lostEggs) ||
    !optionalDate(collapse.until) ||
    !count(ex?.stage) ||
    ex.stage >= STAGES.length ||
    !count(ex.qualified) ||
    !optionalDate(ex.start) ||
    !Array.isArray(ex.penalties) ||
    !ex.penalties.every(recoveryDate) ||
    !Array.isArray(c.misses) ||
    !c.misses.every(
      (pair) =>
        Array.isArray(pair) &&
        typeof pair[0] === "string" &&
        Array.isArray(pair[1]) &&
        pair[1].length <= MISS_WINDOW &&
        pair[1].every(recoveryDate),
    )
  )
    return false;
  if (!recoveryDate(c.rulesDate) || c.rulesDate > date) return false;
  if (c.rulesDate !== date)
    return c.rules === undefined && Array.isArray(s.recovery.closes[c.rulesDate]?.rules);
  return (
    Array.isArray(c.rules) &&
    c.rules.length <= activityLimit &&
    c.rules.every(
      (a) =>
        typeof a?.id === "string" &&
        typeof a.name === "string" &&
        a.name.length <= 60 &&
        ["none", "gap", "weekly"].includes(a.rule) &&
        count(a.target) &&
        a.target <= 365 &&
        optionalDate(a.starts) &&
        optionalDate(a.activation) &&
        typeof a.archived === "boolean" &&
        ACTIVE.includes(a.attr) &&
        count(a.minimum) &&
        a.minimum > 0 &&
        [10, 15, 60].includes(a.step) &&
        [0.5, 1].includes(a.rate) &&
        ["walking", "exercise", "study", "fixed", "journal", "meditation", "stretch"].includes(
          a.schedule,
        ),
    )
  );
}
