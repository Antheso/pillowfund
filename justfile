# Pillowfund: one entry point for both sides. Run `just` to list recipes.

set shell := ["bash", "-euo", "pipefail", "-c"]

cdk_version := "2.1149.0"
api_client := justfile_directory() / "web/packages/api-client"

default:
    @just --list

# Install dependencies for both sides
setup:
    cd web && pnpm install --frozen-lockfile
    cd backend && dotnet restore

# Vite (proxying /api), dotnet watch for the API, DynamoDB Local in Docker
dev web_script="dev":
    #!/usr/bin/env bash
    set -euo pipefail
    docker info >/dev/null 2>&1 || { echo "Docker isn't running. Start it first (DynamoDB Local runs in Docker)." >&2; exit 1; }
    docker compose up -d dynamodb
    trap 'kill 0' EXIT
    (cd backend && dotnet watch --project Api/Api.csproj run --launch-profile http) &
    (cd web && pnpm --filter @pillowfund/web {{web_script}}) &
    wait

# Like `dev`, but other devices on your network can open the app (trusted networks only)
dev-lan: (dev "dev:lan")

# Build the web app and serve it with the production CSP, on this machine only
preview:
    cd web && pnpm --filter @pillowfund/web build && pnpm --filter @pillowfund/web preview

# Like `preview`, but reachable from other devices on your network (trusted networks only)
preview-lan:
    cd web && pnpm --filter @pillowfund/web build && pnpm --filter @pillowfund/web preview:lan

# Stop DynamoDB Local
dev-down:
    docker compose down

# Vitest across the pnpm workspace, then dotnet test
test:
    cd web && pnpm test
    cd backend && dotnet test

# ESLint, Prettier check, dotnet format check
lint:
    cd web && pnpm lint
    cd web && pnpm format:check
    cd backend && dotnet format --verify-no-changes

# TypeScript (and Astro) type checks across the workspace
typecheck:
    cd web && pnpm typecheck

# Format both sides in place
format:
    cd web && pnpm format
    cd backend && dotnet format

# Everything CI runs
check: lint typecheck test

# Regenerate packages/api-client from the API's OpenAPI document
gen-client:
    # MSBuild skips document generation when the API DLL is older than this stamp file, even if
    # the last run wrote somewhere else. Removing it makes every run write a fresh document here.
    rm -f backend/Api/obj/Api.OpenApiFiles.cache
    cd backend && dotnet build Api/Api.csproj -p:OpenApiGenerateDocuments=true "-p:OpenApiDocumentsDirectory={{api_client}}"
    cd web && pnpm --filter @pillowfund/api-client generate

# Synthesize the CloudFormation templates without deploying
synth:
    cd backend/Infra && pnpm dlx aws-cdk@{{cdk_version}} synth --quiet

# Deploy the dev stack (needs AWS credentials and a bootstrapped account)
deploy-dev:
    cd backend/Infra && pnpm dlx aws-cdk@{{cdk_version}} deploy Pillowfund-dev

# Scan the working tree for secrets
secrets:
    gitleaks dir . --redact
