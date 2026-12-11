// Debt payoff engine (snowball / avalanche). Pure functions, no DOM, so it can be tested on its own.
// Model, per month, for every debt that still has a balance:
//   1. interest = balance x APR / 12, rounded to the cent, added to the balance
//   2. every debt gets its minimum payment (or its whole balance if that is smaller)
//   3. whatever is left of the monthly budget goes to the target debt (smallest balance for
//      snowball, highest APR for avalanche); if that clears it, the rest spills to the next one
// The monthly budget stays fixed at (sum of all starting minimums + extra), so when a debt is
// paid off its minimum "rolls" into the next target. That rolling amount is the snowball.
(function (root) {
  const r2 = n => Math.round(n * 100) / 100;
  const MAX_MONTHS = 1200;

  function order(debts, method) {
    const d = debts.slice();
    if (method === 'avalanche') d.sort((a, b) => b.apr - a.apr || a.balance - b.balance);
    else d.sort((a, b) => a.balance - b.balance || b.apr - a.apr); // snowball: smallest balance first
    return d.map(x => x.id);
  }

  // method: 'snowball' | 'avalanche' | 'minimum' (minimum payments only, nothing rolls over)
  function plan(debtsIn, extra, method) {
    const debts = debtsIn.filter(d => +d.balance > 0).map(d => ({ id: d.id, name: d.name, balance: r2(+d.balance), apr: +d.apr || 0, min: r2(+d.min || 0) }));
    const prio = order(debts, method);
    const bal = Object.fromEntries(debts.map(d => [d.id, d.balance]));
    const byId = Object.fromEntries(debts.map(d => [d.id, d]));
    const budget = r2(debts.reduce((s, d) => s + d.min, 0) + (method === 'minimum' ? 0 : Math.max(0, +extra || 0)));
    const months = [], paidOff = {};
    let totalInterest = 0, totalPaid = 0, stuck = false;
    for (let m = 1; m <= MAX_MONTHS; m++) {
      const open = prio.filter(id => bal[id] > 0);
      if (!open.length) break;
      const rows = {};
      open.forEach(id => { const i = r2(bal[id] * byId[id].apr / 1200); bal[id] = r2(bal[id] + i); rows[id] = { interest: i, payment: 0 }; });
      let left = budget;
      open.forEach(id => { const p = Math.min(byId[id].min, bal[id]); rows[id].payment = p; bal[id] = r2(bal[id] - p); left = r2(left - p); });
      if (method !== 'minimum') for (const id of open) { if (left <= 0) break; const p = Math.min(left, bal[id]); rows[id].payment = r2(rows[id].payment + p); bal[id] = r2(bal[id] - p); left = r2(left - p); }
      const done = [];
      open.forEach(id => { rows[id].balance = bal[id]; if (bal[id] <= 0 && !paidOff[id]) { paidOff[id] = m; done.push(id); } });
      const interest = r2(open.reduce((s, id) => s + rows[id].interest, 0)), paid = r2(open.reduce((s, id) => s + rows[id].payment, 0));
      totalInterest = r2(totalInterest + interest); totalPaid = r2(totalPaid + paid);
      months.push({ m, rows, interest, paid, balance: r2(prio.reduce((s, id) => s + bal[id], 0)), done, target: open.find(id => bal[id] > 0) || null });
      // Stop early if balances are not going down at all (payments do not cover interest)
      if (m > 1 && months[m - 1].balance >= months[m - 2].balance && !done.length && months[m - 1].paid <= months[m - 1].interest) { stuck = true; break; }
    }
    const finished = prio.every(id => bal[id] <= 0);
    return { method, budget, months, paidOff, order: prio, totalInterest, totalPaid, finished, stuck: stuck || !finished, monthsToPayoff: finished ? months.length : null };
  }

  root.DebtPlan = { plan, order, MAX_MONTHS };
  if (typeof module !== 'undefined') module.exports = root.DebtPlan;
})(typeof window !== 'undefined' ? window : globalThis);
