# Budget Tracker

A personal budget tracker for recurring and one-time expenses, with a projection of future expenses against income.

- `index.html` is the whole app (static page, no build step).
- Data and login are handled by Supabase. Only the public "publishable" key is in the page; access is restricted by row-level security so each account can only read its own data, and sign-ups are limited to an allow list.
- `vercel.json` adds security headers when hosted on Vercel.
- `debt.js` is the debt payoff math (snowball and avalanche) used by the "Debt paydown" tab. Debts are stored in the same private per-user record as the budget (`debts`, `debtExtra`, `debtMethod` fields), so older data still loads.
