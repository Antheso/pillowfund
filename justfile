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
    # Stop the previous run if it's still going: closing the terminal or quitting VS Code can
    # leave it running (just doesn't pass SIGHUP on), and dotnet watch would keep the API's
    # port. Each run records its process group; KILL, since a detached watcher ignores TERM.
    pidfile=.dev.pid
    if old=$(cat "$pidfile" 2>/dev/null) && ps -A -o pgid=,command= | awk -v g="$old" '$1 == g' | grep -qE 'dotnet watch|vite'; then
        echo "Stopping the previous dev run (process group $old)."
        kill -KILL -- "-$old" 2>/dev/null || true
        for _ in 1 2 3 4 5 6 7 8 9 10; do [ -n "$(lsof -nP -iTCP:5080 -iTCP:5173 -sTCP:LISTEN || true)" ] || break; sleep 0.5; done
    fi
    ps -o pgid= -p $$ | tr -d ' ' >"$pidfile"
    taken=$(lsof -nP -iTCP:5080 -iTCP:5173 -sTCP:LISTEN || true)
    [ -z "$taken" ] || { echo "$taken" >&2; echo "Ports 5080 or 5173 are taken (above) by something else. Stop it first: kill <PID>" >&2; exit 1; }
    docker compose up -d dynamodb
    trap 'kill 0' EXIT
    (cd backend && dotnet watch --project Api/Api.csproj run --launch-profile http) &
    (cd web && pnpm --filter @pillowfund/web {{web_script}}) &
    wait

# Like `dev`, but other devices on your network can open the app over HTTPS (trusted networks only)
dev-lan: lan-cert-check (dev "dev:lan")

# HTTPS certificate for the LAN recipes: crypto.randomUUID and Web Crypto only work in a secure
# context, which plain http://192.168.x.x is not. Needs mkcert and its CA (`mkcert -install`).
# Rerun when your LAN address changes. The key stays in .certs/ (git-ignored).
lan-cert:
    #!/usr/bin/env bash
    set -euo pipefail
    command -v mkcert >/dev/null || { echo "Install mkcert first: brew install mkcert && mkcert -install" >&2; exit 1; }
    ip=$(ipconfig getifaddr en0 || ipconfig getifaddr en1 || true)
    host="$(scutil --get LocalHostName).local"
    mkdir -p .certs
    mkcert -cert-file .certs/lan.pem -key-file .certs/lan-key.pem localhost 127.0.0.1 ::1 "$host" ${ip:+"$ip"}
    echo "Open https://${ip:-$host}:5173 (dev) or :4173 (preview) from the other device."
    echo "That device must trust this CA once: $(mkcert -CAROOT)/rootCA.pem"

[private]
lan-cert-check:
    @test -f .certs/lan.pem || { echo "No LAN certificate yet. Run: just lan-cert" >&2; exit 1; }

# Build the web app and serve it with the production CSP, on this machine only
preview:
    cd web && pnpm --filter @pillowfund/web build && pnpm --filter @pillowfund/web preview

# Like `preview`, but reachable from other devices on your network over HTTPS (trusted networks only)
preview-lan: lan-cert-check
    cd web && pnpm --filter @pillowfund/web build && pnpm --filter @pillowfund/web preview:lan

# Stop DynamoDB Local
dev-down:
    docker compose down

# Vitest across the pnpm workspace, then dotnet test
test:
    cd web && pnpm test
    cd backend && dotnet test

# Build the web app and run Playwright against it, served with the production CSP (args go to Playwright)
e2e *args:
    cd web && pnpm --filter @pillowfund/web exec playwright install chromium
    cd web && pnpm --filter @pillowfund/web build
    cd web && pnpm --filter @pillowfund/web e2e {{args}}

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
