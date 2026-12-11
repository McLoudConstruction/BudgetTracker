// Take-home pay estimate from a yearly salary. Pure functions + a yearly data table, testable on their own.
// UPDATE EACH YEAR: copy TAX[2026] to the new year and change the numbers; nothing else needs to change.
//
// Sources for 2026 (checked 2026-12-11):
//   Federal brackets, standard deduction: IRS, "IRS releases tax inflation adjustments for tax year 2026, including
//     amendments from the One, Big, Beautiful Bill" and Rev. Proc. 2025-32 (https://www.irs.gov/pub/irs-drop/rp-25-32.pdf)
//   Child tax credit $2,200 per child, $500 other dependents, phase-out $50 per $1,000 over $200k ($400k joint): IRC §24 as amended by OBBBA
//   Social Security wage base $184,500: SSA, https://www.ssa.gov/oact/COLA/cbb.html ; rates 6.2% / Medicare 1.45%,
//     Additional Medicare 0.9% over $200k ($250k joint): IRS Topic 560 / 751
//   State rates, brackets, standard deductions, exemptions and credits as of Jan 1, 2026: Tax Foundation,
//     "State Individual Income Tax Rates and Brackets, 2026" (https://taxfoundation.org/data/all/state/state-income-tax-rates-2026/),
//     which compiles each state revenue department's published schedules.
// Simplifications (it is an estimate): one employer, wages only; state taxable income = wages - pre-tax 401(k)/health
// - state standard deduction - exemptions (PA does not let 401(k) contributions reduce state wages); head of household
// uses the single state schedule; phase-outs and recaptures are ignored except Connecticut's personal exemption;
// local income taxes are a flat % you can type in.
(function (root) {
  const r2 = n => Math.round(+(+n).toFixed(6) * 100) / 100;
  // state schedule rows: [income where the rate starts, rate %]; anything below the first row is untaxed
  const flat = r => [[0, r]];
  const S = (name, s, m, o) => ({ name, s, m: m || s, std: [0, 0], ex: [0, 0], dep: 0, cr: [0, 0], crDep: 0, ...(o || {}) });
  const NONE = name => ({ name, none: true });
  const TAX = {
    2026: {
      year: 2026,
      fed: {
        std: { single: 16100, mfj: 32200, hoh: 24150 },
        brackets: {
          single: [[0, 10], [12400, 12], [50400, 22], [105700, 24], [201775, 32], [256225, 35], [640600, 37]],
          mfj: [[0, 10], [24800, 12], [100800, 22], [211400, 24], [403550, 32], [512450, 35], [768700, 37]],
          hoh: [[0, 10], [17700, 12], [67450, 22], [105700, 24], [201750, 32], [256200, 35], [640600, 37]],
        },
        ctc: 2200, odc: 500, ctcPhase: { single: 200000, mfj: 400000, hoh: 200000 },
      },
      fica: { ss: 6.2, ssBase: 184500, med: 1.45, addl: 0.9, addlFrom: { single: 200000, mfj: 250000, hoh: 200000 } },
      states: {
        AL: S('Alabama', [[0, 2], [500, 4], [3000, 5]], [[0, 2], [1000, 4], [6000, 5]], { std: [3000, 8500], ex: [1500, 3000], dep: 1000 }),
        AK: NONE('Alaska'),
        AZ: S('Arizona', flat(2.5), null, { std: [8350, 16700], crDep: 100 }),
        AR: S('Arkansas', [[0, 2], [4600, 3.9]], null, { std: [2470, 4940], cr: [29, 58], crDep: 29 }),
        CA: S('California', [[0, 1], [11079, 2], [26264, 4], [41452, 6], [57542, 8], [72724, 9.3], [371479, 10.3], [445771, 11.3], [742953, 12.3], [1000000, 13.3]],
          [[0, 1], [22158, 2], [52528, 4], [82904, 6], [115084, 8], [145448, 9.3], [742958, 10.3], [891542, 11.3], [1000000, 12.3], [1485906, 13.3]], { std: [5540, 11080], cr: [153, 306], crDep: 153 }),
        CO: S('Colorado', flat(4.4), null, { std: [16100, 32200] }),
        CT: S('Connecticut', [[0, 2], [10000, 4.5], [50000, 5.5], [100000, 6], [200000, 6.5], [250000, 6.9], [500000, 6.99]],
          [[0, 2], [20000, 4.5], [100000, 5.5], [200000, 6], [400000, 6.5], [500000, 6.9], [1000000, 6.99]], { ex: [15000, 24000], exPhase: [30000, 48000] }),
        DE: S('Delaware', [[2000, 2.2], [5000, 3.9], [10000, 4.8], [20000, 5.2], [25000, 5.55], [60000, 6.6]], null, { std: [3250, 6500], cr: [110, 220], crDep: 110 }),
        DC: S('District of Columbia', [[0, 4], [10000, 6], [40000, 6.5], [60000, 8.5], [250000, 9.25], [500000, 9.75], [1000000, 10.75]], null, { std: [16100, 32200] }),
        FL: NONE('Florida'),
        GA: S('Georgia', flat(5.19), null, { std: [12000, 24000], dep: 4000 }),
        HI: S('Hawaii', [[0, 1.4], [9600, 3.2], [14400, 5.5], [19200, 6.4], [24000, 6.8], [36000, 7.2], [48000, 7.6], [125000, 7.9], [175000, 8.25], [225000, 9], [275000, 10], [325000, 11]],
          [[0, 1.4], [19200, 3.2], [28800, 5.5], [38400, 6.4], [48000, 6.8], [72000, 7.2], [96000, 7.6], [250000, 7.9], [350000, 8.25], [450000, 9], [550000, 10], [650000, 11]], { std: [4400, 8800], ex: [1144, 2288], dep: 1144 }),
        ID: S('Idaho', [[4811, 5.3]], [[9622, 5.3]], { std: [16100, 32200] }),
        IL: S('Illinois', flat(4.95), null, { ex: [2925, 5850], dep: 2925 }),
        IN: S('Indiana', flat(2.95), null, { ex: [1000, 2000], dep: 1000 }),
        IA: S('Iowa', flat(3.8), null, { std: [16100, 32200], cr: [40, 80], crDep: 40 }),
        KS: S('Kansas', [[0, 5.2], [23000, 5.58]], [[0, 5.2], [46000, 5.58]], { std: [3605, 8240], ex: [9160, 18320], dep: 2320 }),
        KY: S('Kentucky', flat(3.5), null, { std: [3360, 3360] }),
        LA: S('Louisiana', flat(3), null, { std: [12875, 25750] }),
        ME: S('Maine', [[0, 5.8], [27399, 6.75], [64849, 7.15]], [[0, 5.8], [54849, 6.75], [129749, 7.15]], { std: [8350, 16700], ex: [5300, 10600], crDep: 305 }),
        MD: S('Maryland', [[0, 2], [1000, 3], [2000, 4], [3000, 4.75], [100000, 5], [125000, 5.25], [150000, 5.5], [250000, 5.75], [500000, 6.25], [1000000, 6.5]],
          [[0, 2], [1000, 3], [2000, 4], [3000, 4.75], [150000, 5], [175000, 5.25], [225000, 5.5], [300000, 5.75], [600000, 6.25], [1200000, 6.5]], { std: [3350, 6700], ex: [3200, 6400], dep: 3200, note: 'Maryland counties add a local income tax (about 2.25%–3.3%); type yours in Local tax.' }),
        MA: S('Massachusetts', [[0, 5], [1083150, 9]], null, { ex: [4400, 8800], dep: 1000 }),
        MI: S('Michigan', flat(4.25), null, { ex: [5900, 11800], dep: 5900, note: 'Some Michigan cities (Detroit, Grand Rapids and others) add a city income tax; type it in Local tax.' }),
        MN: S('Minnesota', [[0, 5.35], [33310, 6.8], [109430, 7.85], [203150, 9.85]], [[0, 5.35], [48700, 6.8], [193480, 7.85], [337930, 9.85]], { std: [15300, 30600], dep: 5300 }),
        MS: S('Mississippi', [[10000, 4]], null, { std: [2300, 4600], ex: [6000, 12000], dep: 1500 }),
        MO: S('Missouri', [[1348, 2], [2696, 2.5], [4044, 3], [5392, 3.5], [6740, 4], [8088, 4.5], [9436, 4.7]], null, { std: [16100, 32200], note: 'Kansas City and St. Louis add a 1% earnings tax; type 1 in Local tax if it applies.' }),
        MT: S('Montana', [[0, 4.7], [47500, 5.65]], [[0, 4.7], [95000, 5.65]], { std: [16100, 32200] }),
        NE: S('Nebraska', [[0, 2.46], [4130, 3.51], [24760, 4.55]], [[0, 2.46], [8250, 3.51], [49530, 4.55]], { std: [8850, 17700], cr: [176, 352], crDep: 176 }),
        NV: NONE('Nevada'),
        NH: NONE('New Hampshire'),
        NJ: S('New Jersey', [[0, 1.4], [20000, 1.75], [35000, 3.5], [40000, 5.53], [75000, 6.37], [500000, 8.97], [1000000, 10.75]],
          [[0, 1.4], [20000, 1.75], [50000, 2.45], [70000, 3.5], [80000, 5.53], [150000, 6.37], [500000, 8.97], [1000000, 10.75]], { ex: [1000, 2000], dep: 1500 }),
        NM: S('New Mexico', [[0, 1.5], [5500, 3.2], [16500, 4.3], [33500, 4.7], [66500, 4.9], [210000, 5.9]], [[0, 1.5], [8000, 3.2], [25000, 4.3], [50000, 4.7], [100000, 4.9], [315000, 5.9]], { std: [16100, 32200], dep: 4000 }),
        NY: S('New York', [[0, 3.9], [8500, 4.4], [11700, 5.15], [13900, 5.4], [80650, 5.9], [215400, 6.85], [1077550, 9.65], [5000000, 10.3], [25000000, 10.9]],
          [[0, 3.9], [17150, 4.4], [23600, 5.15], [27900, 5.4], [161550, 5.9], [323200, 6.85], [2155350, 9.65], [5000000, 10.3], [25000000, 10.9]], { std: [8000, 16050], dep: 1000, note: 'New York City and Yonkers add their own income tax; type it in Local tax.' }),
        NC: S('North Carolina', flat(3.99), null, { std: [12750, 25500] }),
        ND: S('North Dakota', [[48475, 1.95], [244825, 2.5]], [[80975, 1.95], [298075, 2.5]], { std: [16100, 32200] }),
        OH: S('Ohio', [[26050, 2.75]], null, { ex: [2400, 4800], dep: 2400, note: 'Most Ohio cities add a municipal income tax (often 1%–2.5%); type yours in Local tax.' }),
        OK: S('Oklahoma', [[3750, 2.5], [4900, 3.5], [7200, 4.5]], [[7500, 2.5], [9800, 3.5], [14400, 4.5]], { std: [6350, 12700], ex: [1000, 2000], dep: 1000 }),
        OR: S('Oregon', [[0, 4.75], [4550, 6.75], [11400, 8.75], [125000, 9.9]], [[0, 4.75], [9100, 6.75], [22800, 8.75], [250000, 9.9]], { std: [2910, 5820], cr: [256, 512], crDep: 256 }),
        PA: S('Pennsylvania', flat(3.07), null, { taxes401k: true, note: 'Pennsylvania taxes 401(k) contributions, and most towns add a local earned income tax (often around 1%); type it in Local tax.' }),
        RI: S('Rhode Island', [[0, 3.75], [82050, 4.75], [186450, 5.99]], null, { std: [11200, 22400], ex: [5250, 10500], dep: 5250 }),
        SC: S('South Carolina', [[0, 0], [3640, 3], [18230, 6]], null, { std: [8350, 16700], dep: 4930 }),
        SD: NONE('South Dakota'),
        TN: NONE('Tennessee'),
        TX: NONE('Texas'),
        UT: S('Utah', flat(4.5), null, { cr: [966, 1932], dep: 2111 }),
        VT: S('Vermont', [[0, 3.35], [49400, 6.6], [119700, 7.6], [249700, 8.75]], [[0, 3.35], [82500, 6.6], [199450, 7.6], [304000, 8.75]], { std: [7650, 15300], ex: [5300, 10600], dep: 5300 }),
        VA: S('Virginia', [[0, 2], [3000, 3], [5000, 5], [17000, 5.75]], null, { std: [8750, 17500], ex: [930, 1860], dep: 930 }),
        WA: NONE('Washington'),
        WV: S('West Virginia', [[0, 2.22], [10000, 2.96], [25000, 3.33], [40000, 4.44], [60000, 4.82]], null, { ex: [2000, 4000], dep: 2000 }),
        WI: S('Wisconsin', [[0, 3.5], [15110, 4.4], [51950, 5.3], [332720, 7.65]], [[0, 3.5], [20150, 4.4], [69260, 5.3], [443630, 7.65]], { std: [13960, 25840], ex: [700, 1400], dep: 700 }),
        WY: NONE('Wyoming'),
      },
    },
  };
  const LATEST = 2026;
  const PERIODS = { weekly: 52, biweekly: 26, semimonthly: 24, monthly: 12 };

  // tax on `income` with a schedule of [start, rate%] rows
  function bracketTax(income, rows) {
    let t = 0;
    for (let i = 0; i < rows.length; i++) {
      const [lo, rate] = rows[i], hi = i + 1 < rows.length ? rows[i + 1][0] : Infinity;
      if (income > lo) t += (Math.min(income, hi) - lo) * rate / 100;
    }
    return t;
  }

  // p: {salary, freq, status single|mfj|hoh, state, k401Pct, k401Amt (per paycheck), health (per paycheck), kids, otherDeps, localPct, year}
  function estimate(p) {
    const T = TAX[p.year] || TAX[LATEST], n = PERIODS[p.freq] || 26, st = ['single', 'mfj', 'hoh'].includes(p.status) ? p.status : 'single';
    const gross = Math.max(0, +p.salary || 0), kids = Math.max(0, Math.floor(+p.kids || 0)), oth = Math.max(0, Math.floor(+p.otherDeps || 0));
    const k401 = Math.min(gross, (+p.k401Pct || 0) / 100 * gross + (+p.k401Amt || 0) * n), health = Math.min(gross - k401, (+p.health || 0) * n);
    // federal income tax
    const fedTaxable = Math.max(0, gross - k401 - health - T.fed.std[st]);
    const fedBefore = bracketTax(fedTaxable, T.fed.brackets[st]);
    const agi = gross - k401 - health, over = Math.max(0, agi - T.fed.ctcPhase[st]);
    const credits = Math.max(0, kids * T.fed.ctc + oth * T.fed.odc - Math.ceil(over / 1000) * 50);
    const fed = Math.max(0, fedBefore - credits);
    // FICA: Section 125 health premiums are not FICA wages; 401(k) contributions are
    const ficaWages = gross - health;
    const ss = Math.min(ficaWages, T.fica.ssBase) * T.fica.ss / 100;
    const med = ficaWages * T.fica.med / 100 + Math.max(0, ficaWages - T.fica.addlFrom[st]) * T.fica.addl / 100;
    // state
    const S = T.states[p.state] || null;
    let state = 0, stTaxable = 0;
    if (S && !S.none) {
      const j = st === 'mfj' ? 1 : 0, wages = gross - health - (S.taxes401k ? 0 : k401);
      let ex = S.ex[j];
      if (S.exPhase) ex = Math.max(0, ex - Math.ceil(Math.max(0, wages - S.exPhase[j]) / 1000) * 1000);
      stTaxable = Math.max(0, wages - S.std[j] - ex - (kids + oth) * S.dep);
      state = Math.max(0, bracketTax(stTaxable, st === 'mfj' ? S.m : S.s) - S.cr[j] - (kids + oth) * S.crDep);
    }
    const local = Math.max(0, gross - k401 - health) * Math.max(0, +p.localPct || 0) / 100;
    const y = { gross, k401, health, fed: r2(fed), ss: r2(ss), med: r2(med), state: r2(state), local: r2(local) };
    y.taxes = r2(y.fed + y.ss + y.med + y.state + y.local);
    y.net = r2(gross - k401 - health - y.taxes);
    const per = k => r2(y[k] / n);
    const check = {}; ['gross', 'k401', 'health', 'fed', 'ss', 'med', 'state', 'local', 'taxes'].forEach(k => check[k] = per(k));
    check.net = r2(check.gross - check.k401 - check.health - check.taxes);
    return { year: T.year, periods: n, status: st, stateName: S ? S.name : '', noStateTax: !!(S && S.none), stateNote: S && S.note || '',
      year_: y, check, fedTaxable, stTaxable, credits, effective: gross ? y.taxes / gross : 0, marginalFed: (T.fed.brackets[st].filter(r => fedTaxable > r[0]).pop() || [0, 10])[1] };
  }
  const states = (year) => Object.entries((TAX[year] || TAX[LATEST]).states).map(([k, v]) => ({ code: k, name: v.name, none: !!v.none })).sort((a, b) => a.name.localeCompare(b.name));
  root.Tax = { estimate, bracketTax, states, TAX, LATEST, PERIODS, r2 };
  if (typeof module !== 'undefined') module.exports = root.Tax;
})(typeof window !== 'undefined' ? window : globalThis);
