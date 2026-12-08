# Pillowfund

A privacy-first personal budgeting app. Data is encrypted in the browser before it goes anywhere; the server only ever stores ciphertext. Free tier is fully local; the paid plan adds end-to-end encrypted sync across devices.

**Read `docs/design.md` before any substantial work.** It is the source of truth for architecture, data model, encryption, sync, API, and screens. If a task conflicts with it, stop and ask rather than improvising. Visual references for key screens are in `docs/mockups/` (see its README).

## About the developer

Bohdan is a senior frontend engineer (React, Angular, Vue, TypeScript). He is newer to backend, .NET and AWS, and this project is partly for learning them. When you make backend, DynamoDB, IAM or CDK decisions, explain the why in a sentence or two (in the PR description or your reply), not just the what.

## Repo layout

```
pillowfund/
  web/                  pnpm workspace (Node LTS, TypeScript strict)
    apps/web            React app: Vite, React Router, TanStack Query, shadcn/ui, Tailwind, Dexie
    apps/site           Astro site (landing, pricing, privacy, bank export guides)
    apps/mobile         Expo (React Native) app, NOT yet; don't create it until asked
    packages/core       domain logic: models, money, crypto, sync, CSV import, payee names, i18n strings
    packages/theme      Lavender dusk design tokens (colors, type, spacing, radii)
    packages/api-client TypeScript client generated from the API's OpenAPI spec
  backend/              one .NET solution (current LTS .NET)
    Api/                ASP.NET Core minimal APIs, hosted on AWS Lambda
    Api.Tests/          xUnit
    Infra/              AWS CDK in C#
  docs/
  justfile              one entry point for both sides
```

Each side keeps its own native tooling. No Nx. Add Turborepo only if builds get slow.

## Non-negotiable rules

**Privacy and security**
- The server must never receive plaintext user data, the password, the wrap key or the vault key. Only ciphertext, the auth key (which the server hashes again), and wrapped keys.
- Never log request bodies, keys, tokens or emails in plain text.
- No third-party scripts, analytics, fonts from CDNs, or trackers in `apps/web`. It runs under a strict Content Security Policy. Self-host fonts. (The Astro site may have privacy-friendly analytics; the app may not.)
- Crypto: Argon2id (WASM) for password stretching, HKDF for key splitting, AES-256-GCM via Web Crypto with a fresh random 96-bit nonce per encryption. Never roll your own primitives. Keep crypto behind a small, well-tested module in `packages/core`.
- No secrets in the repo. Secrets live in SSM Parameter Store. gitleaks runs in CI.

**`packages/core` purity**
- No `window`, `document`, `localStorage`, `indexedDB`, DOM types, or React in `packages/core`. It must run unchanged in a Web Worker, in Node tests, and later in React Native.
- Storage goes through an interface; `apps/web` provides the Dexie/IndexedDB implementation.
- Core modules don't run code when imported (no top-level calls, registrations or polyfills). Core is marked `"sideEffects": false`, so the production build drops modules whose exports go unused; dev and tests don't, so such code would vanish only in the build. ESLint enforces this. If core ever needs one, list that file in `sideEffects` in its `package.json`.

**Money and dates**
- Money is always integer cents (`type Cents = number`). Never floats for amounts; format only at the edge.
- Currencies are EUR and UAH. A transaction's currency is its account's; budgets and totals use the main currency from Settings, and there's no conversion in the MVP (see "Currencies" in `docs/design.md`). Never format or add up money without knowing its currency.
- Dates are local calendar dates as `'YYYY-MM-DD'` strings; months as `'YYYY-MM'`.
- Balances are always computed from transactions, never stored.

**Sync**
- Records that two offline devices could both create get deterministic IDs: budgets (`${month}:${categoryId}`), default categories (fixed IDs), settings (`'settings'`).
- Conflict rule: last write wins per field, using hybrid logical clock stamps. Deletes are tombstones.

**UI and copy**
- Every user-facing string goes through i18n (English and Ukrainian from day one). No hardcoded copy in components.
- Colors, type and spacing come only from `packages/theme` tokens; no raw hex values in components. Light and dark themes, following the system by default.
- Tone is cozy and calm: overspending shows in soft amber with kind copy ("€20 over, that's okay"), never red. Red (the `danger` token) only for form errors and delete confirmations.
- Accessible by default: real buttons, links and labels; keyboard-first quick add (`⌘K` on Mac, `Ctrl+K` elsewhere); WCAG AA contrast (use the darker accent shade for accent-colored text).
- Sentence case everywhere, no "please", no "successfully", no exclamation marks in system copy.

## Backend conventions

- ASP.NET Core minimal APIs; one DynamoDB table (single-table design, see the Storage section of `docs/design.md`).
- The API publishes an OpenAPI document; regenerate `packages/api-client` from it whenever endpoints change (`just gen-client`).
- Infra in CDK (C#) under `backend/Infra`: stacks for `dev` and `prod`, region `eu-north-1`, least-privilege IAM, a $10 AWS Budgets alert, DynamoDB point-in-time recovery, CloudWatch logs with 30-day retention.
- GitHub Actions deploys via OIDC (no long-lived AWS keys). Path filters so `web/` and `backend/` changes only build their own side.

## Commands (create these in the justfile during scaffolding)

- `just dev`: Vite dev server (proxying `/api`), `dotnet watch` for the API, DynamoDB Local in Docker
- `just test`: Vitest across the pnpm workspace and `dotnet test`
- `just e2e`: build the web app and run Playwright against it under the production CSP
- `just lint`: ESLint, knip (unused files, dependencies and exports), Prettier check, `dotnet format --verify-no-changes`
- `just gen-client`: regenerate `packages/api-client` from the API's OpenAPI spec
- `just deploy-dev`: `cdk deploy` the dev stack

## Build order

Work in small, reviewable steps; get each one running and tested before the next.

1. **Scaffold** the monorepo exactly as laid out above: pnpm workspace, TypeScript strict, ESLint and Prettier, Vitest; .NET solution with Api, Api.Tests and Infra; justfile; GitHub Actions for lint and test with path filters and gitleaks; `.gitignore`, `README.md`.
2. **`packages/theme`**: Lavender dusk tokens from `docs/design.md`, exported for Tailwind (CSS variables) and as plain TS for later NativeWind use.
3. **`packages/core` foundations**: domain types, money helpers (parse and format, EUR and UAH, en and uk locales), i18n setup, storage interface. Unit tests.
4. **`apps/web` shell**: shadcn/ui themed with the tokens, sidebar layout (bottom tabs at phone width), light/dark switch, routing for the seven sidebar screens, Home built from `docs/mockups/Main.dc.html` with sample data.
5. **Local data**: Dexie storage implementation, accounts, categories (fixed-ID defaults), transactions, quick add, Transactions screen with grouping and summary bar.
6. **CSV import**: upload, map columns, review; bundled bank presets; payee cleanup, with names learned from the bank text on imported transactions.
7. **Budgets, Categories, Accounts, Insights, Settings.**
   Then **review the codebase** before step 8, while changes are still cheap (no encryption, nothing synced): data model and deterministic IDs, performance with ~20,000 transactions, oversized components and repeated patterns, accessibility, i18n completeness, bundle size, and Playwright for the critical flows so far.
8. **Local encryption**: key derivation, vault key, encrypted IndexedDB, unlock screen, "keep this device unlocked".
9. **API and infra**: signup, prelogin, login, sessions, email verification (SES), deploy to dev.
   Then revisit adding Semgrep or CodeQL to CI now that there's an API to scan.
10. **Sync**: push and pull with optimistic locking, per-field merge, tombstones; Recovery Kit flow.
    Then extend the `security-check` skill with a dynamic phase: attack the running dev stack (auth, access control between users, sync tampering).
11. **Payments**: Paddle checkout and webhooks; entitlement checks.
12. **`apps/site`** (Astro): landing, pricing, privacy policy.

## Testing expectations

- `packages/core`: thorough unit tests, especially money, CSV parsing, merge, and crypto round-trips (encrypt then decrypt, wrong key fails).
- API: xUnit tests for handlers; DynamoDB Local for integration tests.
- Web: component tests where logic lives; Playwright for the critical flows (signup, unlock, quick add, import, sync) once they exist.
