# Denge Cloud

Denge Cloud is a mobile-first personal-finance Progressive Web App (PWA) for desktop browsers and Android.

## Requirements

- Node.js 22
- npm

## Local development

    npm install
    npm run dev

## Verification and production build

    npm run check
    npm run build
    npm run preview

The production bundle is written to dist/. Vercel deploys this directory using vercel.json.

## Source layout

- index.html: the single Vite HTML entry point.
- src/main.js: JavaScript and stylesheet entry point.
- src/app/legacy-runtime.js: current application UI and compatibility runtime.
- src/app/finance-core.js: shared ledger, account balance, credit and loan calculations.
- src/app/reconciliation-core.js: courier settlement and reconciliation rules.
- src/app/data-safety.js: backup validation, restore integrity, conflict merge and deletion tombstones.
- src/styles/: application styles.
- public/: the canonical deployable static assets, cloud client, export tools, service worker and PWA manifest.
- api/notifications/: Vercel notification endpoints.
- supabase/migrations/: versioned database migrations; routine web releases do not run database migrations.
- tests/: finance, reconciliation, account lifecycle and data-safety regression tests.

## Data safety

Account balances are derived from opening balances and the signed transaction ledger. Do not update cached/display balances independently when saving a transaction.

The public browser configuration may contain only the Supabase project URL and publishable/anon key. Never expose a service-role key, database password or server secret in browser code.

Routine code cleanup and frontend deployment must not truncate, reset or delete Supabase users, account records, transactions, cloud snapshots or migration history.
