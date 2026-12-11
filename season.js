// Seasonal amounts for monthly bills (utilities). Pure functions, testable on their own.
// A monthly item may carry `monthly`: 12 amounts, January..December. Blank (null) months are filled
// from a pattern scaled to the bills that were entered.
(function (root) {
  const r2 = n => Math.round(+(+n).toFixed(6) * 100) / 100; // toFixed(6) first so 21.874999.. rounds like 21.875
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  // Rough shapes (relative size of each month's bill, Jan..Dec). Starting points only; real bills win.
  const PATTERNS = {
    electricAC: { label: 'Electric, with central AC (summer high)', shape: [0.9, 0.85, 0.8, 0.8, 0.95, 1.25, 1.5, 1.5, 1.2, 0.85, 0.8, 0.9] },
    electricHeat: { label: 'Electric, heat pump / electric heat (winter and summer high)', shape: [1.45, 1.35, 1.05, 0.8, 0.8, 1.05, 1.25, 1.25, 1.0, 0.8, 0.95, 1.35] },
    gasHeat: { label: 'Gas, with gas furnace (winter high, summer near zero)', shape: [2.2, 2.0, 1.5, 0.8, 0.4, 0.25, 0.2, 0.2, 0.3, 0.7, 1.4, 2.05] },
    water: { label: 'Water / sewer (summer a bit higher)', shape: [0.9, 0.85, 0.9, 0.95, 1.05, 1.15, 1.25, 1.2, 1.05, 0.95, 0.85, 0.9] },
    flat: { label: 'Same every month', shape: Array(12).fill(1) },
  };
  const has = v => v !== null && v !== undefined && v !== '' && !isNaN(+v);

  // Fill blank months. scale = (sum of entered bills) / (sum of pattern for those months);
  // each blank month = pattern x scale. If nothing is entered, `typical` is the yearly average bill.
  function fill(values, patternKey, typical) {
    const shape = (PATTERNS[patternKey] || PATTERNS.flat).shape;
    const v = Array.from({ length: 12 }, (_, i) => has(values && values[i]) ? +values[i] : null);
    const known = v.map((x, i) => x == null ? null : i).filter(i => i != null);
    let scale;
    if (known.length) scale = known.reduce((s, i) => s + v[i], 0) / known.reduce((s, i) => s + shape[i], 0);
    else { const avgShape = shape.reduce((s, x) => s + x, 0) / 12; scale = (+typical || 0) / avgShape; }
    return v.map((x, i) => x == null ? r2(shape[i] * scale) : r2(x));
  }
  const average = m => r2(m.reduce((s, x) => s + (+x || 0), 0) / 12);
  // Amount of an item on a given date (seasonal monthly items use that calendar month's amount)
  const amountOn = (it, d) => it.freq === 'monthly' && Array.isArray(it.monthly) && it.monthly.length === 12 ? +it.monthly[d.getMonth()] || 0 : +it.amount;
  // Average per month, used for "per month" totals
  const perMonthAvg = it => it.freq === 'monthly' && Array.isArray(it.monthly) && it.monthly.length === 12 ? average(it.monthly) : null;

  root.Season = { PATTERNS, MONTHS, fill, average, amountOn, perMonthAvg };
  if (typeof module !== 'undefined') module.exports = root.Season;
})(typeof window !== 'undefined' ? window : globalThis);
