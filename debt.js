// Debt payoff engine. Pure functions, no DOM, so it can be tested on its own.
// Model, per month, for every debt that still has a balance:
//   1. interest = balance x monthly rate, rounded to the cent, added to the balance.
//      Monthly rate = APR / 12, using the intro (promo) APR for the first `promoMonths` months if set.
//   2. every debt gets its minimum payment (or its whole balance if that is smaller)
//   3. whatever is left of the monthly budget goes to the first debt in the strategy's order;
//      if that clears it, the rest spills to the next one in the same month
// Avalanche looks at the rate each debt is charged that month, so a 0% intro card waits while other
// debts cost interest and moves up once its intro period is over.
// The monthly budget stays fixed at (sum of all starting minimums + extra), so when a debt is
// paid off its minimum "rolls" into the next target ("debt stacking").
(function (root) {
  const r2 = n => Math.round(n * 100) / 100;
  const MAX_MONTHS = 1200;
  const util = d => d.limit > 0 ? d.balance / d.limit : -1;
  const cfi = d => d.min > 0 ? d.balance / d.min : Infinity;

  // The rate a debt is charged in month m (1 = the first month of the plan)
  const rateAt = (d, m) => d.promoApr != null && d.promoApr !== '' && m <= (+d.promoMonths || 0) ? +d.promoApr : +d.apr || 0;
  const byRate = m => (a, b) => rateAt(b, m) - rateAt(a, m) || b.apr - a.apr || a.balance - b.balance;

  const STRATEGIES = {
    snowball: { label: 'Snowball', blurb: 'Smallest balance first. Quick wins keep you going', cmp: (a, b) => a.balance - b.balance || b.apr - a.apr },
    avalanche: { label: 'Avalanche', blurb: 'Highest interest rate first. Pays the least interest', cmp: byRate(1) },
    cashflow: { label: 'Cash flow index', blurb: 'Lowest balance ÷ minimum first, frees up monthly cash fastest', cmp: (a, b) => cfi(a) - cfi(b) || b.apr - a.apr },
    utilization: { label: 'Highest utilization', blurb: 'Card using the most of its limit first (credit score), then highest rate', cmp: (a, b) => util(b) - util(a) || b.apr - a.apr },
    custom: { label: 'My order', blurb: 'The order you set', cmp: (a, b) => (a.rank ?? 1e9) - (b.rank ?? 1e9) },
  };

  function order(debts, method) {
    const s = STRATEGIES[method] || STRATEGIES.snowball;
    return debts.slice().sort(s.cmp).map(x => x.id);
  }

  function norm(d) {
    return { id: d.id, name: d.name, balance: r2(+d.balance), apr: +d.apr || 0, min: r2(+d.min || 0), limit: +d.limit || 0,
      promoApr: d.promoApr === '' || d.promoApr == null ? null : +d.promoApr, promoMonths: +d.promoMonths || 0, rank: d.rank };
  }

  // method: a key of STRATEGIES, or 'minimum' (minimum payments only, nothing rolls over)
  function plan(debtsIn, extra, method) {
    const debts = debtsIn.map(norm).filter(d => d.balance > 0);
    const prio = order(debts, method === 'minimum' ? 'avalanche' : method);
    const bal = Object.fromEntries(debts.map(d => [d.id, d.balance]));
    const byId = Object.fromEntries(debts.map(d => [d.id, d]));
    const budget = r2(debts.reduce((s, d) => s + d.min, 0) + (method === 'minimum' ? 0 : Math.max(0, +extra || 0)));
    const months = [], paidOff = {};
    let totalInterest = 0, totalPaid = 0, stuck = false;
    for (let m = 1; m <= MAX_MONTHS; m++) {
      const open = prio.filter(id => bal[id] > 0);
      if (!open.length) break;
      if (method === 'avalanche') { const cmp = byRate(m); open.sort((a, b) => cmp(byId[a], byId[b])); }
      const rows = {};
      open.forEach(id => { const d = byId[id], i = r2(bal[id] * rateAt(d, m) / 1200);
        bal[id] = r2(bal[id] + i); rows[id] = { interest: i, payment: 0 }; });
      let left = budget;
      open.forEach(id => { const p = Math.min(byId[id].min, bal[id]); rows[id].payment = p; rows[id].min = p; bal[id] = r2(bal[id] - p); left = r2(left - p); });
      if (method !== 'minimum') for (const id of open) { if (left <= 0) break; const p = Math.min(left, bal[id]); rows[id].payment = r2(rows[id].payment + p); bal[id] = r2(bal[id] - p); left = r2(left - p); }
      open.forEach(id => { rows[id].extra = r2(rows[id].payment - rows[id].min); });
      const done = [];
      open.forEach(id => { rows[id].balance = bal[id]; if (bal[id] <= 0 && !paidOff[id]) { paidOff[id] = m; done.push(id); } });
      const interest = r2(open.reduce((s, id) => s + rows[id].interest, 0)), paid = r2(open.reduce((s, id) => s + rows[id].payment, 0));
      totalInterest = r2(totalInterest + interest); totalPaid = r2(totalPaid + paid);
      const row = { m, rows, interest, paid, balance: r2(prio.reduce((s, id) => s + bal[id], 0)), done, target: open.find(id => bal[id] > 0) || null };
      months.push(row);
      // Stop if the total is not going down (payments do not cover interest) once any promo period is over
      const promoLeft = debts.some(d => d.promoApr != null && m < d.promoMonths);
      if (!promoLeft && m > 1 && row.balance >= months[m - 2].balance && !done.length && paid <= interest) { stuck = true; break; }
    }
    const finished = prio.every(id => bal[id] <= 0);
    return { method, budget, months, paidOff, order: prio, totalInterest, totalPaid, finished, stuck: stuck || !finished, monthsToPayoff: finished ? months.length : null };
  }

  // Consolidation / balance transfer what-if: the chosen debts are replaced by one new debt.
  // New balance = moved balances + fee% (fee added to the new balance, as card issuers do).
  // Its minimum = the moved debts' minimums combined, so the monthly budget is unchanged.
  // It runs at introApr for introMonths, then at apr.
  function consolidate(debtsIn, ids, o) {
    const moved = debtsIn.filter(d => ids.includes(d.id) && +d.balance > 0);
    if (!moved.length) return null;
    const principal = r2(moved.reduce((s, d) => s + +d.balance, 0));
    const fee = r2(principal * (+o.fee || 0) / 100);
    const nd = { id: '__new', name: o.name || 'New loan / transfer card', balance: r2(principal + fee), apr: +o.apr || 0,
      min: r2(moved.reduce((s, d) => s + (+d.min || 0), 0)), promoApr: +o.introMonths > 0 ? (+o.introApr || 0) : null, promoMonths: +o.introMonths || 0, limit: 0 };
    return { debts: debtsIn.filter(d => !ids.includes(d.id)).concat(nd), fee, principal, newDebt: nd };
  }

  // Balance transfer: the fee is a percent of the amount moved, or a flat dollar amount, and is added to the new card.
  function transfer(amount, feeType, fee) {
    const amt = r2(+amount || 0), f = r2(feeType === 'flat' ? +fee || 0 : amt * (+fee || 0) / 100);
    return { amount: amt, fee: f, balance: r2(amt + f) };
  }

  // Level monthly payment that clears a balance in n months at a fixed rate (rounded up to the cent)
  function clearIn(balance, apr, n) {
    if (!(n > 0)) return null;
    const i = (+apr || 0) / 1200;
    return Math.ceil((i ? balance * i / (1 - Math.pow(1 + i, -n)) : balance / n) * 100 - 1e-6) / 100;
  }

  root.DebtPlan = { plan, order, consolidate, transfer, clearIn, rateAt, STRATEGIES, MAX_MONTHS };
  if (typeof module !== 'undefined') module.exports = root.DebtPlan;
})(typeof window !== 'undefined' ? window : globalThis);
