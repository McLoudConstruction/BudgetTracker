// Loan amortization (vehicle or home). Pure functions, testable on their own.
// Standard fixed-rate math, r = APR / 12 / 100, n = number of monthly payments:
//   payment  P = L * r / (1 - (1 + r)^-n)          (P = L / n when r = 0)
//   term     n = -ln(1 - r*L/P) / ln(1 + r)        (needs P > r*L, else the loan never ends)
//   amount   L = P * (1 - (1 + r)^-n) / r          (L = P * n when r = 0)
// Schedule: each month interest = balance * r (to the cent), principal = payment - interest + extra,
// the last payment is only what is left.
(function (root) {
  const r2 = n => Math.round(+(+n).toFixed(6) * 100) / 100;
  const rate = apr => (+apr || 0) / 1200;
  function payment(L, apr, n) { const r = rate(apr); if (!(n > 0)) return NaN; return r === 0 ? L / n : L * r / (1 - Math.pow(1 + r, -n)); }
  function term(L, apr, P) { const r = rate(apr); if (!(P > 0)) return NaN; if (r === 0) return L / P; if (P <= r * L) return Infinity; return -Math.log(1 - r * L / P) / Math.log(1 + r); }
  function amount(P, apr, n) { const r = rate(apr); return r === 0 ? P * n : P * (1 - Math.pow(1 + r, -n)) / r; }

  // o: {loan, apr, payment, term (months, optional), extra, price, pmiRate (% per year), maxMonths}
  // PMI (homes): pmiRate% of the original loan per year, charged while balance > 80% of price.
  function schedule(o) {
    const r = rate(o.apr), pay = r2(o.payment), extra = Math.max(0, +o.extra || 0), rows = [];
    let bal = r2(o.loan), totI = 0, totP = 0, totPmi = 0;
    const pmiMo = o.pmiRate && o.price ? r2(o.loan * o.pmiRate / 100 / 12) : 0;
    for (let m = 1; bal > 0 && m <= (o.maxMonths || 1200); m++) {
      const interest = r2(bal * r);
      if (pay + extra <= interest) return { rows, stuck: true };
      let principal = r2(pay + extra - interest);
      if (principal > bal || (o.term && m >= o.term)) principal = bal; // last scheduled payment absorbs cent rounding, as lenders do
      const pmi = pmiMo && bal > 0.8 * o.price ? pmiMo : 0;
      bal = r2(bal - principal); totI = r2(totI + interest); totP = r2(totP + principal); totPmi = r2(totPmi + pmi);
      rows.push({ m, interest, principal, paid: r2(interest + principal), pmi, balance: bal });
    }
    return { rows, months: rows.length, totalInterest: totI, totalPrincipal: totP, totalPmi: totPmi, stuck: bal > 0 };
  }
  // Whole months for a payment; a payment rounded to the cent can leave a sliver (60.0003), which is
  // absorbed by the last payment, so values within 0.01 of a whole month round down.
  const termMonths = (L, apr, P) => { const n = term(L, apr, P); return isFinite(n) ? Math.ceil(n - 0.01) : n; };
  root.Loan = { payment, term, termMonths, amount, schedule, r2 };
  if (typeof module !== 'undefined') module.exports = root.Loan;
})(typeof window !== 'undefined' ? window : globalThis);
