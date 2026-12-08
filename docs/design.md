# Pillowfund — System Design

Exported Dec 2, 2026. The source of truth for product and architecture decisions. Diagrams from the original doc are described in words here.

## Overview

Pillowfund is a privacy-first budgeting web app: data is encrypted in the browser, the server stores only ciphertext, and encrypted sync across devices is the only paid feature.

**Goals**

- Fast manual entry and CSV import, fully usable offline.
- End-to-end encrypted sync that a non-technical person can set up in minutes.
- Learn React, C# and AWS on a real product; run for roughly $0–30 a month.

**Not in the MVP:** bank linking, the mobile app, receipt scanning, split transactions, currency conversion (accounts can be in EUR or UAH, but totals count only the main currency until conversion arrives), real-time sync, shared budgets, savings goals.

**Constraints**

- One developer at about 10 hours a week, alongside a job search.
- EU users: GDPR applies, and VAT is handled by the payment provider.
- Strict end-to-end encryption rules out server-side search, analytics on user data, and password reset by email.

## Architecture

The app's CloudFront domain serves the static app from S3, `/api/*` goes to API Gateway and a .NET Lambda, and only that Lambda touches DynamoDB.

```
Browser (React app, IndexedDB, Web Crypto)
   │
CloudFront (app.pillowfund.com) ──► S3 (static app files, built by Vite)
   │ /api/*
API Gateway HTTP API (throttling) ──► Lambda (ASP.NET Core) ──► DynamoDB (one table, ciphertext only)
                                            ├──► Amazon SES (verification emails, account notices)
                                            └──► SSM Parameter Store (webhook secret, signing key)
Paddle (checkout overlay in the browser; billing webhooks ──► API)
```

- **Browser:** React + TypeScript (Vite); data in IndexedDB (Dexie); encryption and CSV parsing in a Web Worker so the UI stays smooth; Argon2id via WebAssembly, AES-GCM via Web Crypto.
- **Two origins:** `pillowfund.com` is a static Astro site (landing, pricing, privacy policy, bank export guides) that reuses the app's React components and may carry privacy-friendly analytics. `app.pillowfund.com` serves the React app and `/api/*` from one origin, so there's no CORS, session cookies stay first-party, and the origin that holds keys runs a strict CSP with no third-party scripts.
- **API:** ASP.NET Core minimal APIs on Lambda (arm64), behind an API Gateway HTTP API with throttling. Scales to zero when idle. Publishes an OpenAPI spec; the TypeScript client is generated from it.
- **Data:** one DynamoDB table, on-demand capacity, with point-in-time recovery for backups.
- **Outside services:** SES for account emails, Paddle for checkout and billing webhooks, SSM Parameter Store for secrets, CloudWatch for logs and alarms.

**Code layout:** one monorepo with per-language roots.

```
pillowfund/
  web/                  pnpm workspace
    apps/web            React app (Vite, shadcn/ui, Tailwind)
    apps/site           Astro site
    apps/mobile         Expo (React Native), later
    packages/core       domain logic: no UI, no browser APIs
    packages/theme      Lavender dusk design tokens
    packages/api-client generated from the API's OpenAPI spec
  backend/              one .NET solution
    Api/                ASP.NET Core on Lambda
    Api.Tests/          xUnit
    Infra/              AWS CDK in C#
  docs/
  justfile              one entry point across both sides
```

- `packages/core` holds everything that isn't UI (data model, crypto, sync and merge, CSV import, payee names, money formatting, English and Ukrainian strings) with no browser APIs, and storage behind an interface so it runs on IndexedDB today and SQLite on a phone later.
- `apps/mobile` joins later as an Expo (React Native) app: it shares `packages/core`, with its own native UI styled by NativeWind.
- `packages/theme` holds the colors, type and spacing, so the web app, the site and the mobile app all read the same tokens.
- Tooling: pnpm workspaces, a root `justfile`, CI path filters. No Nx; add Turborepo only if builds get slow.

## Encryption and keys

One random vault key encrypts all data; the password and the recovery code each only wrap it, so the server never holds anything that decrypts.

```
Password ──Argon2id (~1 s)──► Master key ──HKDF──┬─► Auth key ──► server stores a hash of it
                                                 └─► Wrap key (never leaves the browser) ──wraps──┐
Recovery code ──HKDF──┬─► Recovery auth key ──► server stores a hash of it                     │
                      └─► Recovery wrap key ──wraps────────────────────────────────────────────┤
                                                                                                ▼
                                              Vault key (random AES-256) ──encrypts──► each record (AES-256-GCM)
Server stores only: auth key hash, recovery auth key hash, vault key wrapped twice, encrypted records.
```

**Signup**

1. Argon2id turns the password into a master key, split with HKDF into an auth key and a wrap key.
2. The browser generates a random vault key and wraps it with the wrap key.
3. The server stores a hash of the auth key and the wrapped vault key.

**Unlock on a new device:** the server returns the salt; the browser derives both keys, proves itself with the auth key, receives the wrapped vault key and unwraps it locally.

**Password change:** re-wrap the vault key with the new wrap key; no data is re-encrypted.

**Recovery Kit**

- Shown before sync is enabled, with a confirm step (type back the last group); until then, a gentle reminder to save it.
- A random 256-bit code shown as 13 groups of 4 characters (e.g. `K7QM-29XD-…`), in a downloadable PDF and printable sheet. Never emailed, never stored readable on the server.
- The recovery code is split with HKDF into a recovery wrap key and a recovery auth key; the server stores only a hash of the recovery auth key and the second wrapped copy of the vault key.
- To recover: email + recovery code → the server checks the hash → returns the wrapped copy → the browser unwraps it and sets a new password.
- Regenerating the Kit re-wraps the vault key; the old code stops working.

**Both lost:** "Reset vault" keeps the account, email and subscription, wipes the encrypted data, and issues a new vault key and Kit. An unlocked device with local data can re-import it.

**Later, not MVP:** resetting the password from a still-unlocked device, confirmed by email.

## Auth and sessions

Being signed in and being unlocked are separate: the session tells the server who you are, while the vault key that decrypts data lives only in the browser.

**Login**

1. The browser asks for the account's salt and key-derivation settings (`/api/auth/prelogin`). Unknown emails get a stable fake salt, so the endpoint never reveals who has an account.
2. The browser derives the auth key and sends it; the server hashes it with a per-user salt and compares.
3. On success the server returns the wrapped vault key and starts a session.

**Sessions**

- Access token: a short-lived JWT (15 minutes), kept in memory only.
- Refresh token: in an `httpOnly`, `Secure`, `SameSite=Strict` cookie, rotated on every use, stored as a session item with a 30-day TTL.
- Logout deletes the session item and the local key, and asks whether to also clear data on this device.

**Unlocking**

- By default the vault key exists only in memory; closing the tab locks the app, and unlocking takes the password again.
- "Keep this device unlocked for 30 days" (off by default) stores the vault key in IndexedDB as a non-extractable key, with the note: *Anyone using this browser can see your budget. Only use on your personal device.*

**Email verification:** a one-time token emailed via SES, valid 24 hours; required before sync is enabled. The app is usable locally right away.

**Abuse limits:** API Gateway throttling on all routes, plus a per-email counter that pauses login for 15 minutes after 10 failed attempts.

## Data model

Each entity below is one record, encrypted and synced on its own; sync metadata (field stamps, tombstones) lives in a wrapper the sync layer handles, so the domain types stay clean.

```ts
// Money is always an integer in minor units (cents, kopiykas), never a float.
type Cents = number;

// Supported currencies; each has two decimal places.
type Currency = 'EUR' | 'UAH';

interface Account {
  id: string;
  name: string;                  // "Swedbank card"
  type: 'cash' | 'checking' | 'savings' | 'credit';
  currency: Currency;            // fixed once the account has transactions
  openingBalance: Cents;         // what the bank showed at the end of openingDate
  openingDate: string;           // 'YYYY-MM-DD'; only later transactions change the balance
  archived: boolean;
}

interface Category {
  id: string;                    // fixed IDs for the default set
  name: string;                  // "Groceries"
  group: string;                 // "Food"
  kind: 'expense' | 'income';
  archived: boolean;
}

interface Transaction {
  id: string;
  accountId: string;
  date: string;                  // 'YYYY-MM-DD', local date
  amount: Cents;                 // negative = money out; in the account's currency
  payee: string;                 // free text, autocompleted from history
  categoryId: string | null;     // null = uncategorized
  note?: string;
  transferId?: string;           // links the two sides of a transfer
  importHash?: string;           // CSV duplicate detection
  importId?: string;             // shared by one import's transactions, for Undo
  bankText?: string;             // imported only: the bank's payee text, cleaned up ("rimi lietuva"); names the next import's rows
  createdAt: string;             // ISO timestamp, UTC: when it was added; orders a day's transactions
}

interface Budget {
  id: string;                    // deterministic: `${month}:${categoryId}`
  month: string;                 // 'YYYY-MM'
  categoryId: string;
  amount: Cents;                 // a monthly limit, no rollover; in the main currency
}

interface ImportPreset {
  id: string;                    // deterministic: hash of the normalized header
  name: string;                  // "Swedbank CSV"
  header: string[];              // the file's header row, to recognize it next time
  columns: { date: number; amount: number; payee: number; note?: number };
  dateFormat: string;            // 'YYYY-MM-DD' | 'DD.MM.YYYY'
  decimalSeparator: '.' | ',';
  currency?: Currency;           // known for bundled bank presets
}

// A single record of app settings
interface Settings {
  id: 'settings';
  name?: string;                 // optional, for the greeting
  mainCurrency: Currency;        // budgets and totals
  monthStartDay: number;         // 1, or payday, e.g. 25
}
```

**Rules**

- Money is integer cents everywhere; floats never touch amounts.
- Records that two offline devices could both create get deterministic IDs (budgets, default categories, settings), so sync merges them instead of duplicating.
- A transfer is two linked transactions sharing a `transferId`; it never counts as spending.
- `monthStartDay` lets people budget payday to payday. Every month total, filter and heading uses budget months:
  - A budget month runs from the start day to the day before the next one. Start days 1 to 31 are allowed; in a month shorter than the start day, the budget month starts on that month's last day (31 starts on 28 or 29 February).
  - With start days 1 to 15 a budget month is named after the month it starts in (5 Dec – 4 Jan is December); with 16 to 31, after the month it ends in (25 Dec – 24 Jan is January, the month that payday's money is for). Consecutive budget months always get consecutive names, so none is skipped or named twice.
  - When the start day isn't 1, a budget month's name is shown with its dates under it ("January", then "25 Dec – 24 Jan").
  - Budgets are keyed by the budget month's name, so changing the start day relabels nothing stored.
- The optional name lives in the encrypted Settings record, so the server never sees it; account emails use a generic greeting. Without a name, the greeting says "friend" ("Good evening, friend").

**Bank formats and payee names**

- **Bank formats are global and curated:** formats for the main Baltic and Ukrainian banks (Swedbank, SEB, Luminor, Revolut, Monobank, PrivatBank) ship with the app as code (a header signature and a row reader each, since banks differ in fee columns, sign columns, row types and dates) and are recognized by the CSV's header row. A user's own preset, a stored `ImportPreset`, is recognized by its saved header and overrides the bundled format. The UI never lists the banks by name ("Most bank exports are recognized automatically"). Later, an opt-in "Share this format" sends only header names and settings for review; never automatic, since some bank exports carry personal details in their top lines.
- **Payee names resolve on the device, in order:** the name on the latest transaction with the same bank text (so a rename in Review or in the editor reaches the next import, and Undo of an import forgets the renames made in it; transfer sides never teach a name), then a bundled merchant dictionary of public chains (Rimi, Maxima, Bolt, Telia…) with clean names and default categories, then cleanup heuristics (strip UAB, AB, SIA; fix capitals), then the raw bank text.
- **Categories are guessed the same way everywhere** (quick add, the editor, import), in order: what that payee was filed under last time, wherever that was; a known chain's default; the card's merchant category code; a category named in the text ("40 groceries"); everyday words ("coffee"). Only active categories of the right kind count.
- **A file's balance can fix the starting point:** when a bank file shows the balance (a running balance column, or an opening balance row), Review offers the latest end-of-day balance as the account's opening balance and date, unticked. It's offered only when it's on or after the current starting date, since starting earlier would count transactions Pillowfund may not have, and not while a payment from that day or before is still pending, since it would later land before the starting point; accepting saves in the same write as the import, and Undo restores the old starting point.
- **Nothing is learned from users' data on the server.** It only holds ciphertext, and where people shop is exactly what Pillowfund promises to keep private.

**Currencies**

Each account has one currency, EUR or UAH, and its transactions inherit it; budgets and totals use one main currency from Settings.

- **Where the currency comes from:** first setup asks for the main currency, guessing UAH when a preferred language names Ukraine as the region (`uk-UA`, `ru-UA`) and EUR otherwise (by region, not language: a Ukrainian in Vilnius spends euros). New accounts default to the main currency. CSV import detects the file's currency from the bank preset, then header hints (Monobank's `(UAH)`) or a single-valued currency column, and otherwise asks.
- **No silent mismatches:** importing a file in one currency into an account in another is stopped with a kind explanation and an offer to import into a new account in the file's currency. Rows in other currencies within one file are unticked by default, like duplicates. Card payments abroad import the amount in the card's currency, which is what changed the balance.
- **Unsupported currencies on import:** a file entirely in an unsupported currency stops at the upload step with a kind explanation that names it and the supported ones ("This file is in Polish złoty. Pillowfund supports euros and hryvnias for now."), plus an opt-in way to ask for it, since the app has no analytics to show which currencies people need. Rows in an unsupported currency inside a mixed file are unticked and can't be ticked, with a note ("3 rows in US dollars are skipped"). Detection reads both letter codes and the numeric ISO codes many banks use (`978` EUR, `980` UAH).
- **Typed amounts** ignore the marks of supported currencies (€, ₴, EUR, UAH, грн) because the account decides the currency; an amount marked with another currency (`120 zł`) is rejected, never read as a number in the account's currency.
- **Changing currencies:** an account's currency is fixed once it has transactions (relabelling history would corrupt its balance); while empty it can change. Changing the main currency relabels budget limits without converting them, with a warning that says so.
- **Transfers between currencies** need nothing extra: each side is in its own account's currency (−€50 from Swedbank, +₴2,300 on Monobank).
- **In the MVP, totals count only main-currency accounts:** left to spend, budgets, category spending and Insights. Amounts always show in their own currency; account balances show in theirs, with a badge when it differs from the main currency; the Transactions summary bar gives one line per currency in the filter and never adds them together. When another currency is present, Home and Budgets say so in one quiet line ("Monobank isn't counted in budgets yet: it's in hryvnias").
- **After launch, conversion:** the API fetches official daily rates (NBU for UAH, ECB for EUR) and caches them; the app keeps the rates it needs on the device for offline use; each transaction converts at the rate of its own date, so history doesn't shift. Rates are public data, fetched through our API so the browser never calls a third party. No data migration is needed.
- **Adding a currency:** one with two decimal places takes its code in the supported list and its typed abbreviations, if any; `Intl` provides formatting, symbols and localized names, and the tests cover every listed currency. Currencies with no or three decimals (yen, Kuwaiti dinar) need formatting and parsing changes first, which a test guards. Synced records may carry a currency an older app version doesn't know: it shows the amount in that currency and leaves it out of totals, and never fails.

**Agreed for MVP:** monthly budget limits without rollover; payees as free text with autocomplete.

**Later:** split transactions, added together with the receipt scanner, since bank CSVs only carry totals.

## Sync and conflicts

The app is offline-first: every write lands in local storage instantly, and sync runs in the background on unlock, a few seconds after a change, and when the tab regains focus.

**How it works**

1. Each record (transaction, category, budget) has a random ID created on the device. Its fields, each with a change stamp, are encrypted together as one blob.
2. The server keeps a version counter per vault. A push saves the changed blobs and bumps the counter; each blob remembers the version it was written at.
3. A pull asks for everything newer than the device's last seen version, then merges locally.

**Conflict rule:** last write wins per field. If the amount changed on the phone and the category on the laptop, both edits survive; only edits to the same field compete.

**Rules that prevent bugs**

- Balances are never stored, only computed from transactions, so they can't conflict or drift.
- Deletes become tombstones so other devices learn about them; purged after about 90 days, and a device offline longer does a full resync.
- Change stamps use a hybrid logical clock (wall time plus a counter that never runs backwards), since device clocks can be off.
- No real-time push (websockets) in the MVP.

**Notes for build step 10** (from sizing a 5-year vault in Dec 2026: 7,200 transactions for typical use, 21,000 for heavy use)

- Pulls are paged. A new device's first pull is about 7 MB of JSON for a typical vault and about 20 MB for a heavy one, over Lambda's 6 MB response limit. Each page follows DynamoDB's own 1 MB query pages, with a cursor for the next.
- Keep change stamps compact: a stamp on every field roughly doubles a record (about 290 bytes to about 610 as text), so a heavy vault grows from about 8.5 MB to about 15 MB on each device.
- Decide what the "by version" index projects. Copying each encrypted blob into it doubles server storage (about 18 MB to 37 MB for a heavy user); projecting only keys and the version keeps one copy, at the cost of a batch fetch after each page. Either costs pennies at this scale.

**What the server can see:** record count, blob sizes and sync times, never contents. The privacy policy says so in one line.

## Storage and API

One DynamoDB table holds every item type, keyed so each access pattern is a single Get or Query; a local "by version" index makes sync pulls one strongly consistent Query.

| PK | SK | Holds | Used for |
| --- | --- | --- | --- |
| `USER#<id>` | `PROFILE` | Email, auth hash, salt, wrapped vault keys, recovery hash, plan, renewal date | Profile, keys, plan |
| `EMAIL#<email>` | `EMAIL` | userId | Login lookup, unique emails |
| `PADDLE#<customerId>` | `PADDLE` | userId | Payment webhooks |
| `SESSION#<id>` | `SESSION` | userId, expiry (TTL) | Refresh tokens |
| `TOKEN#<id>` | `VERIFY` | userId, expiry (TTL) | Email verification |
| `VAULT#<userId>` | `META` | Current version | Sync push |
| `VAULT#<userId>` | `REC#<recordId>` | Encrypted blob, version, tombstone TTL | Sync push and pull |

**How the key patterns work**

- **Unique emails:** signup writes `USER#` and `EMAIL#` in one transaction that fails if `EMAIL#` already exists.
- **Safe concurrent pushes:** a push is one transaction that sets the vault version to N+1 only if it is still N, and writes each changed record with N+1. A failed push means another device got there first: pull, merge, retry. Transactions cap at 100 items, so pushes go in chunks of 99.
- **Self-cleaning:** tombstones (90 days), sessions and verification tokens carry a TTL, and DynamoDB deletes them for free.
- **Lapsed accounts:** a daily Lambda scans for profiles lapsed over 90 days and deletes their vault items; a scan is fine at this scale.

**Endpoints**

| Method | Path | Purpose |
| --- | --- | --- |
| POST | `/api/auth/signup` | Create account: auth hash, salt, wrapped vault key |
| GET | `/api/auth/prelogin` | Salt and key-derivation settings for an email |
| POST | `/api/auth/login` | Check auth key, start session, return wrapped vault key |
| POST | `/api/auth/refresh` | Rotate refresh token, issue access token |
| POST | `/api/auth/logout` | End session |
| POST | `/api/auth/verify-email` | Confirm the emailed token |
| POST | `/api/auth/recover` | Check recovery auth key, return the recovery-wrapped vault key |
| GET | `/api/me` | Profile, verification status, plan |
| PUT | `/api/me/password` | New auth hash and re-wrapped vault key |
| PUT | `/api/me/recovery` | New Recovery Kit hash and wrapped copy |
| DELETE | `/api/me` | Delete the account and all data |
| POST | `/api/vault/reset` | Wipe vault data, keep the account |
| POST | `/api/sync/push` | Base version + up to 99 records; `409` if another device pushed first |
| GET | `/api/sync/pull?since=N` | Records newer than version N, a page at a time |
| POST | `/api/webhooks/paddle` | Signed billing events, applied idempotently by event ID |

## Payments and entitlements

Sync is the only paid feature: it's what costs money to run, and a generous free tier helps word of mouth.

| | Free | Sync plan |
| --- | --- | --- |
| Account, all budgeting features | ✓ | ✓ |
| CSV import and export | ✓ | ✓ |
| Data on one device | ✓ | ✓ |
| Encrypted sync across devices | — | ✓ |
| Price | €0 | €30/year (default) or €4/month |

- **No trial:** the free tier serves as the trial. Later candidates for the paid plan: receipt scanning (mobile), shared household budget.
- **Provider:** Paddle, merchant of record (5% + 50¢, handles EU VAT, no international surcharge). It reviews the site before approval, so apply early with a live landing page, pricing, terms and privacy policy.
- **Payouts:** monthly, once the balance passes the threshold (min €100); paid to a separate account kept for the project.
- **When a subscription lapses:** devices keep all their data and stop syncing; server-side data is kept 90 days, with an email before deletion.

**How it plugs in**

1. Checkout opens Paddle's overlay with the user ID attached.
2. Paddle sends webhooks (created, renewed, cancelled) to the API, which verifies the signature and updates the user's plan and renewal date.
3. Sync pushes check the plan; cancellations, refunds and card changes happen in Paddle's customer portal.

Before launch: check registering individual activity (individuali veikla) and declaring the income with an accountant or VMI.

## Infrastructure and delivery

All infrastructure is code (AWS CDK in C#), deployed by GitHub Actions to a dev stage on every merge and to prod after a manual approval.

**Environments**

- Two stacks, `dev` and `prod`, in one AWS account for now. Don't join an AWS Organization while on Free Tier credits: doing so ends them immediately.
- Region: `eu-north-1` (Stockholm), nearest to Vilnius; confirm every service used is offered there before committing.
- Domain certificates from ACM (free); budget alert in AWS Budgets at $10 from day 1.

**Pipeline**

1. Pull request: lint, unit tests (Vitest for TypeScript, xUnit for the API), builds; path filters so only the changed side runs; gitleaks secret scanning.
2. Merge to `main`: `cdk deploy` to dev, then Playwright end-to-end tests against dev.
3. Manual approval: deploy to prod.
4. GitHub reaches AWS through OIDC, so no AWS keys are stored in GitHub.

**Running it**

- CloudWatch logs with 30-day retention; alarms on API errors and Lambda failures, sent by email.
- DynamoDB point-in-time recovery on for backups.

**Local development:** Vite dev server proxying `/api` to the API run with `dotnet run` (or `dotnet watch`), and DynamoDB Local in Docker.

**Estimated cost:** roughly $15–30/month once live (RDS is not used; DynamoDB on-demand, Lambda and S3/CloudFront are near-free at this scale); new-account Free Tier credits likely cover the build period.

## Security and privacy

The JavaScript the browser runs is the root of trust, so most of the hardening protects the client code; the server is kept boring and holds nothing readable.

**Protecting the client**

- Strict Content Security Policy, no third-party scripts and no analytics on the app origin, so nothing else runs beside the crypto code.
- Dependencies pinned and audited in CI.
- Known limit of any web E2E app: a compromised server could ship altered code. Mitigations: CSP, an open-source client so the claims are checkable, and later the mobile app.

**Server and API**

- Headers: HSTS, `X-Content-Type-Options: nosniff`, `frame-ancestors 'none'`, strict `Referrer-Policy`.
- Least privilege: the Lambda's IAM role can touch only its table, sending via SES, and its own SSM parameters.
- Paddle webhooks verified by signature and applied once per event ID.
- Logs never contain request bodies, keys or tokens; emails appear only hashed.

**GDPR**

- EU region; AWS and Paddle provide data processing agreements.
- Users can export everything (from the app) and delete their account (`DELETE /api/me`).
- The privacy policy states plainly what the server can see: email, plan, record count, blob sizes and sync times, never contents.
- Marketing emails only with opt-in consent, collected as a separate checkbox at signup.

## Screens and navigation

Every way in ends at Home; seven sidebar screens cover daily use, three overlays handle entry and import, and sync is switched on in one guided flow from Settings.

```
Getting in:  Welcome → Create account → First setup ─┐
             Sign in (new device) ───────────────────┼─► Home
             Unlock ─────────────────────────────────┘
             Recover with Kit → Unlock
App (sidebar): Home · Transactions · Budgets · Categories · Accounts · Insights · Settings
Overlays:    Home → Quick add (⌘K on Mac, Ctrl+K on Windows and Linux) · Transactions → Transaction editor · Accounts → Import CSV wizard
Enable sync (from Settings): Verify email → Save Recovery Kit → Paddle checkout → Sync on
```

**UI foundation:** shadcn/ui on Tailwind with a cozy, calm theme (warm neutrals, soft amber instead of red for overspending), light and dark modes. English and Ukrainian from day one, with every string in translation files. Sidebar on desktop, bottom tabs at phone width.

**Visual direction: Lavender dusk.** Bedtime calm that fits the pillow: soft lavender on warm off-white by day, deep plum-grey by night. Theme follows the system by default, with a light/dark/system switch in Settings.

| Token | Light | Dark |
| --- | --- | --- |
| Background | `#F5F3F8` | `#1B1924` |
| Surface (cards) | `#FFFFFF` | `#25222F` |
| Text | `#2C2838` | `#E8E4F0` |
| Secondary text | `#6B6680` | `#9E98B0` |
| Accent (fills, bars) | `#7D6BB3` | `#A898D8` |
| Accent as text / links | `#5F4E99` | `#BCAFE6` |
| Border | `#E7E3EF` | `#353041` |
| Progress track | `#E4E0EC` | `#2E2A3A` |
| Chip / active nav background | `#EEEAF7` / `#E9E4F5` | `#332D45` |
| Over budget (bar) | `#D9A35B` | `#E2B677` |
| Over budget (text) | `#8F6224` | `#E2B677` |

- **Type:** Nunito for the UI (rounded, friendly); amounts in tabular figures so columns line up. Monospace (JetBrains Mono) only for the recovery code.
- **Overspending:** soft amber with kind copy ("€20 over, that's okay"); red appears only for form errors and in delete confirmations.
- **Shape:** 12px corners on cards, 8px on controls, fully rounded progress bars, no heavy shadows.
- **Mascot:** a small pillow with a coin peeking out, drawn in the accent color, for empty states and onboarding only.
- **Contrast:** accent used as text gets the darker shade to pass WCAG AA; check every pair before building.

**Getting in**

| Screen | What it does | Leads to |
| --- | --- | --- |
| Welcome | One-line pitch, language switch | Create account, Sign in |
| Create account | Optional name, email, password with strength meter, marketing opt-in; derives the keys | First setup |
| First setup | Optional guided setup, each step skippable or "Skip all": main currency, first account and opening balance, review categories, import up to 6 months of CSV history. Skipping applies sensible defaults | Home |
| Sign in | Email and password on a new device; downloads the vault if sync is on | Home |
| Unlock | Password only, "keep this device unlocked" option, forgot-password link | Home, Recover |
| Recover | Email and recovery code, then a new password; or reset the vault | Unlock |

**App**

| Screen | What it does | Leads to |
| --- | --- | --- |
| Home | Greeting ("Good evening, Bohdan", or "Good evening, friend" without a name), left to spend this month, budget progress, recent transactions, quick-add field; first-time users see an invitation to import CSV history in place of Recent | Transactions, Budgets, Quick add |
| Transactions | Group by day, account or category, with subtotals; a summary bar (in, out, net) for whatever is filtered; search; filter by account, category and month | Transaction editor |
| Budgets | Month switcher, limit per category, spent vs. left | Transactions, filtered to that category |
| Categories | Add, rename, group and archive categories; this month's spending per category | Transactions, filtered |
| Accounts | Balances; add, edit, archive or delete accounts (deleting takes the account's transactions too, with Undo; a transfer's other side stays as a plain transaction) | Transactions, filtered; Import CSV |
| Insights | Spending by category, 6-month trend; a friendly empty state until there's about a month of data | Transactions, filtered |
| Settings | Name, email and password, sync and plan, Recovery Kit, main currency, month start day, import presets, language, theme, export, reset vault, delete account | Enable sync flow |

**Overlays:** Quick add (`⌘K` on Mac, `Ctrl+K` on Windows and Linux, anywhere: it focuses the field on Home and opens a dialog elsewhere; `12.50 coffee` fills amount, payee and a guessed category), the transaction editor (a side drawer with every field, transfers, delete), and the Import CSV wizard (upload, map columns, preview with duplicates flagged, confirm). Quick add, deletes and imports confirm with a toast that offers Undo.

**Enable sync:** verify email, save the Recovery Kit (with the confirm step), Paddle checkout, then the first sync runs.

**Always visible:** a sync status indicator and a lock button.

## Decisions

| Decision | Choice | Why |
| --- | --- | --- |
| Accounts | Every user has an account, free tier included | A way to reach users; free users' budget data still stays local |
| Email verification | Use the app locally at once; verify the email before sync is enabled (Amazon SES) | No signup friction, real emails where it matters; costs cents |
| Encryption | Strict end-to-end | The core promise; lost password + lost recovery key = lost data |
| Recovery | Recovery Kit: grouped code in a downloadable/printable file, shown before sync is enabled with a confirm step, regenerable in settings | Easier to type than word lists; the confirm step prevents lost vaults |
| Local storage | Encrypted at rest; unlock with password each session, optional "keep this device unlocked" | A stolen laptop shows nothing unless the user opts in on a personal device |
| Sync | Per-record encrypted changes, merged per field (last write wins) | Merges edits across devices; scales better than vault snapshots |
| Database | DynamoDB, single-table design with a local "by version" index | Server stores only opaque blobs; no VPC, no connection limits, pennies at this scale |
| Cloud | AWS | Most common in job listings |
| Repo | One monorepo, per-language roots (`web/`, `backend/`) | Atomic API + client changes; tidy tooling per language |
| Site vs app | Astro site at `pillowfund.com`, React SPA at `app.pillowfund.com` | Indexable marketing pages; strict CSP on the key-holding origin |
| Mobile | Expo (React Native) later, sharing `packages/core` and `packages/theme` | React Native experience; native UI |
| Languages | English and Ukrainian | |
| Currencies | EUR and UAH, one per account; one main currency for budgets and totals; conversion at official daily rates after launch | Ukrainian banks are mainly UAH; a currency on the account keeps records consistent, and adding it before any data exists avoids a migration |
| Payments | Paddle; €30/year or €4/month; no trial; 90-day lapse policy | Merchant of record handles EU VAT |

**Open**

- [ ] Marketing emails need opt-in consent under EU rules; account emails (verification, billing) don't.
- [ ] Research before launch: Safari deletes a site's local data, IndexedDB included, after 7 days of Safari use without a visit; Home Screen web apps keep their own counter. A free-tier vault lives only on the device, so it could vanish. Find out whether `navigator.storage.persist()` protects it, and consider detecting Safari to explain the risk kindly, with the ways around it (add to Home Screen, export, or turn on sync).
