// Home and vehicle profiles: where an existing loan stands today. Pure functions (uses loan.js), testable on their own.
// A loan is entered one of two ways:
//   current:  balance + monthly payment + next payment date (as of when it was typed in)
//   original: original amount + length + first payment date (+ payment, or it is worked out)
// Payments dated before today are assumed made, so the balance keeps itself up to date each month:
// in "current" mode with the payment + extra, in "original" mode with the regular payment only.
(function (root) {
  const Loan = root.Loan || (typeof require !== 'undefined' ? require('./loan.js') : null);
  const r2 = Loan.r2;
  const num = v => (v === '' || v == null ? NaN : +v);
  const pd = s => { const [y, m, d] = String(s).split('-').map(Number); return new Date(y, m - 1, d || 1); };
  function addMonths(base, n) { const d = new Date(base.getFullYear(), base.getMonth() + n, 1); const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate(); d.setDate(Math.min(base.getDate(), last)); return d; }

  // a: {kind, value, price, hasLoan, loan:{mode,balance,payment,next,amount,term,unit,first,apr,extra}, pmi, escrow, tax, ins}
  function status(a, today) {
    const L = a.loan || {};
    if (!a.hasLoan) return null;
    const apr = num(L.apr) || 0, extra = Math.max(0, num(L.extra) || 0);
    let B0, pay, D0, term, pastExtra, original = null;
    if (L.mode === 'original') {
      const amt = num(L.amount), n = L.unit === 'months' ? Math.round(num(L.term)) : Math.round(num(L.term) * 12);
      if (!(amt > 0) || !(n > 0) || !L.first) return { err: 'Enter the original loan amount, its length and the first payment date.' };
      const given = num(L.payment) > 0;
      pay = given ? r2(num(L.payment)) : r2(Loan.payment(amt, apr, n));
      B0 = r2(amt); D0 = pd(L.first); term = given ? undefined : n; pastExtra = 0; original = { amount: amt, n };
    } else {
      B0 = r2(num(L.balance)); pay = r2(num(L.payment));
      if (!(B0 >= 0) || !(pay > 0) || !L.next) return { err: 'Enter the current balance, the monthly payment and the next payment date.' };
      D0 = pd(L.next); pastExtra = extra;
    }
    // a payment rounded to the cent can leave a sliver month; termMonths folds it into the last payment
    const sch = (loan, x, t) => Loan.schedule({ loan, apr, payment: pay, extra: x, term: t || Loan.termMonths(loan, apr, pay + x) });
    const full = sch(B0, pastExtra, term);
    if (full.stuck && !full.rows.length) return { err: `A $${pay.toFixed(2)} payment does not cover the monthly interest ($${r2(B0 * apr / 1200).toFixed(2)}). Check the payment and rate.` };
    let made = 0; while (made < full.rows.length && addMonths(D0, made) < today) made++;
    const bal = made ? full.rows[made - 1].balance : B0;
    const paidInterest = r2(full.rows.slice(0, made).reduce((s, r) => s + r.interest, 0));
    const next = addMonths(D0, made);
    const base = { pay, apr, extra, made, bal, next, paidInterest, original };
    if (bal <= 0) return { ...base, paidOff: true, payoffDate: made ? addMonths(D0, made - 1) : D0 };
    const left = sch(bal, 0, term ? term - made : 0);
    const withX = extra > 0 ? sch(bal, extra) : null;
    const sched = withX || left;
    if (sched.stuck) return { err: 'At this payment the loan never gets paid off. Check the payment and rate.' };
    const isHome = a.kind === 'home';
    const escrowMo = isHome && a.escrow ? r2((num(a.tax) || 0) / 12 + (num(a.ins) || 0) / 12) : 0;
    // PMI: a monthly amount while the balance is above 80% of the purchase price (or value, if no price)
    const pmi = isHome ? Math.max(0, num(a.pmi) || 0) : 0, cap = 0.8 * (num(a.price) || num(a.value) || 0);
    let pmiMonths = 0;
    if (pmi) sched.rows.forEach((r, i) => { const before = i ? sched.rows[i - 1].balance : bal; if (!cap || before > cap) pmiMonths = i + 1; });
    const monthly = r2(pay + extra + escrowMo + (pmiMonths ? pmi : 0));
    const lastRow = sched.rows[sched.rows.length - 1];
    const lastAmt = r2(lastRow.paid + escrowMo + (pmiMonths >= sched.months ? pmi : 0));
    return { ...base, sched, left, withX, months: sched.months, end: addMonths(next, sched.months - 1),
      interestLeft: sched.totalInterest, savedByExtra: withX ? r2(left.totalInterest - withX.totalInterest) : 0, monthsSaved: withX ? left.months - withX.months : 0,
      escrowMo, pmi, pmiMonths, pmiEnd: pmiMonths ? addMonths(next, pmiMonths - 1) : null, monthly, lastAmt,
      dateOf: m => addMonths(next, m - 1) };
  }
  root.Assets = { status, addMonths, pd };
  if (typeof module !== 'undefined') module.exports = root.Assets;
})(typeof window !== 'undefined' ? window : globalThis);
