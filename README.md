# MoneyMap

MoneyMap is a responsive Nigerian savings and personal-money tracker built with React, Vite and Supabase. The first release is an MVP prototype: users can create an account, set savings goals, record income and expenses, and track progress in Nigerian naira.

## Product features

- Supabase email/password sign-up, sign-in and password reset.
- Private customer profiles, savings goals and transaction history.
- Goal contributions recorded atomically with their linked transaction.
- Dashboard with monthly income/expense chart and savings progress.
- Responsive layouts for phones and computers.
- Installable Progressive Web App with a web app manifest and service worker.
- MoneyMap Pro plan preview: proposed price ₦2,000/month and planned 7-day trial. Payments are not enabled.
- Savings Coach preview uses simple on-device rules and the records the customer entered. It is not yet connected to an AI model.

## Stack

- React 19 + Vite 8
- Supabase Auth + PostgreSQL + Row Level Security
- Supabase JavaScript client
- vite-plugin-pwa
- Lucide icons

## Run locally

1. Install Node.js 22.12 or later.
2. Run npm install.
3. Copy .env.example to .env if you want to override the built-in public Supabase connection values.
4. Run npm run dev.
5. Run npm run build to create the production bundle.

The Supabase project URL and publishable key are public client configuration. Never place a Supabase secret or service-role key in frontend code, GitHub, or a VITE_ variable.

## Supabase database

The live MoneyMap Supabase project has the schema applied. A fresh-project bootstrap reference is in supabase/schema.sql.

- Currency amounts are stored as integer kobo.
- RLS is enabled on every customer-facing table.
- Policies scope customer data to auth.uid().
- Goal contributions and deletion of linked savings transactions use database functions with invoker security.
- User records are not cached by the service worker.

## PWA

The Vite PWA plugin generates the web app manifest and service worker. Installability requires a secure HTTPS deployment (localhost is suitable for development). The app shell can be cached; private financial records are deliberately not stored in the offline cache.

## Current limitations before public launch

- No live subscription checkout or payment processing.
- The 7-day free trial is a product plan only; trial entitlements are not active.
- The Savings Coach is a rules-based preview, not a generative AI assistant yet.
- No bank account linking or automatic transaction imports.
- Add a real AI provider only through a protected server-side function and a server-side secret.
- Complete real-device testing, accessibility review, backup checks and privacy/legal review before accepting customers.

MoneyMap is a tracking tool, not a bank account or financial adviser. Users should never enter bank PINs, OTPs, card details or online banking passwords.
