# Budget Tracker

A personal budget tracker for recurring and one-time expenses, with a projection of future expenses against income.

- `index.html` is the page layout, `app.css` the styles and `app.js` the app (static files, no build step).
- `season.js` holds seasonal bill amounts (12 monthly values per utility, blank months filled from a pattern scaled to entered bills).
- `loan.js` is the loan amortization math (payment, term, amount, schedule with extra payments and PMI) used by the Loan calculator page.
- `assets.js` works out where an existing home or vehicle loan stands today (balance after the payments already made, payoff date, interest left, PMI and escrow) for the Home & vehicles page. Those loans are added to Recurring expenses, the projection and Debt paydown on the fly, not copied, so editing or deleting the profile updates everything.
- `tax.js` estimates take-home pay from a yearly salary: 2026 federal brackets, standard deduction and child credit, Social Security (wage base) and Medicare (plus the 0.9% additional tax), and every state's 2026 income tax (Tax Foundation table). The Take-home pay page puts each salary's net paycheck on Recurring expenses as income on the fly. **Each January:** add a new `TAX[year]` entry (copy the last one, update numbers from the IRS Rev. Proc., SSA wage base and Tax Foundation state table) and set `LATEST`.
- `debt.js` is the debt payoff math (snowball, avalanche, cash flow index, highest utilization, custom order, consolidation what-if) used by the Debt paydown page.
- Data and login are handled by Supabase. Only the public "publishable" key is in the page; access is restricted by row-level security so each account can only read its own data, and sign-ups are limited to an allow list. Everything (items, cards, debts, settings) is one JSON record per user; missing fields get defaults, so older data still loads.
- Accounts: checking and savings balances. Savings are "do not touch" by default and are left out of the projection, which starts from the spendable (checking) total. An older single starting balance becomes a "Checking" account automatically.
- Shared household: the owner invites people from Settings. `supabase/functions/manage-users` (a Supabase Edge Function, using the service key from its own environment, never the page) allow-lists the email, creates the login, emails an invite (or returns a one-time link if email cannot be sent) and adds them to `household_members`; row-level security (`supabase/migrations/`) lets household members read and write the owner's budget row. Saves merge with changes someone else made in the meantime.
- `bills.js` is the Bills checklist page: every bill due in a month (recurring expenses, home and vehicle loans, card minimums) with a box to tick when paid. Ticks are stored in `paid[]` as `{id:'<item id>@<date>', on, amt}`, so a plan-vs-actual feature can build on them later.
- `networth.js` is the Net worth page: accounts, investments and home/vehicle values minus cards, debts and loan balances. A snapshot for the current month (`nwSnaps[]`) is refreshed on every save and kept when the month ends; earlier months can be typed in.
- `charts.js` is a small shared SVG line and bar chart. Pages kept in their own files add themselves to `PAGES`, `EXTRA_RENDER` and `DASH_TILES` in app.js.
- `vercel.json` adds security headers when hosted on Vercel.
