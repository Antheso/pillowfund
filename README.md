# Pillowfund

A privacy-first personal budgeting app. Data is encrypted in the browser before it goes anywhere; the server only ever stores ciphertext. The free tier is fully local; the paid plan adds end-to-end encrypted sync across devices.

- Architecture, data model, encryption, sync, API and screens: [`docs/design.md`](docs/design.md)
- Visual references: [`docs/mockups/`](docs/mockups/README.md)
- Working rules for contributors and agents: [`CLAUDE.md`](CLAUDE.md)

## Layout

```
web/                  pnpm workspace
  apps/web            React app (Vite)
  apps/site           Astro site (pillowfund.com)
  packages/core       domain logic, no browser APIs
  packages/theme      Lavender dusk design tokens
  packages/api-client TypeScript client generated from the API's OpenAPI document
backend/              .NET solution (Pillowfund.slnx)
  Api/                ASP.NET Core minimal APIs, hosted on AWS Lambda
  Api.Tests/          xUnit
  Infra/              AWS CDK in C#
docs/
justfile              one entry point for both sides
```

## Prerequisites

| Tool | Version | Install (macOS) |
| --- | --- | --- |
| Node | 26 LTS (see `.nvmrc`) | `nvm install && nvm use` |
| pnpm | 12 (see `web/package.json`) | `npm i -g pnpm@12` |
| .NET SDK | 10 LTS (see `backend/global.json`) | `brew install dotnet@10`, then add it to your `PATH` and set `DOTNET_ROOT` as brew prints |
| just | any recent | `brew install just` |
| Docker | any recent | for DynamoDB Local |
| gitleaks | 8.x | `brew install gitleaks` (optional locally; CI runs it) |

AWS credentials are only needed for `just deploy-dev`.

## Commands

```sh
just setup        # install dependencies on both sides
just dev          # Vite on :5173 (proxies /api), API on :5080 with dotnet watch, DynamoDB Local on :8000
just test         # Vitest across the workspace, then dotnet test
just e2e          # build the web app, then Playwright against it under the production CSP
just lint         # ESLint, Prettier check, dotnet format check
just typecheck    # tsc and astro check
just check        # lint + typecheck + test, as CI runs them
just gen-client   # regenerate web/packages/api-client from the API's OpenAPI document
just synth        # synthesize the CDK stacks
just deploy-dev   # cdk deploy the dev stack
```

Run `just` to see every recipe.

## API client

The API publishes its OpenAPI document. After changing endpoints, run `just gen-client` and commit both `web/packages/api-client/openapi.json` and `src/schema.d.ts`. CI fails if the committed document no longer matches the API.

## CI

`.github/workflows/ci.yml` runs on every pull request and on pushes to `main`:

- **web**: install, `pnpm audit`, lint, format check, typecheck, test, build, then the Playwright end-to-end tests against that build (Chromium only, cached; traces kept for 7 days when one fails). Only runs when `web/` changes.
- **backend**: restore (with NuGet vulnerability audit), format check, build, test, and the API client drift check. Only runs when `backend/` changes.
- **secrets**: gitleaks over the full history, always.
- **CI ok**: one summary check to require in branch protection.
