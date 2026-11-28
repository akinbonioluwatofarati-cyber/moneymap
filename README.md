# MoneyMap

A responsive savings and personal-finance Progressive Web App for people building better saving habits.

## Stack
- React + Vite
- Supabase Auth and Postgres with Row Level Security
- vite-plugin-pwa for installability and offline app-shell caching

## Setup
1. Install dependencies: `npm install`
2. Copy `.env.example` to `.env`.
3. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` to your Supabase project URL and publishable key.
4. Run `npm run dev`; create a production build with `npm run build`.

## Supabase
The initial migrations create profiles, savings_goals, and money_transactions. Row Level Security restricts each signed-in user to their own rows. Amounts are stored as integer kobo to avoid floating-point currency errors. Goal contributions are recorded through a database function so updating the goal and adding the transaction happen together.

## PWA
The Vite PWA plugin generates a service worker and web app manifest. The app can be installed from a supported browser when deployed over HTTPS. The first version caches the app shell; personal financial records are not cached for offline access.

## Safety
- Never expose a Supabase service-role key in frontend environment variables.
- Do not enter bank PINs, passwords, OTPs or card details.
- Subscription and payment processing are intentionally not enabled in this prototype.
- This is a savings-tracking tool, not financial advice or a bank account.
