# Pillowfund — Threat model

Who might attack Pillowfund, what they want, and the rules that stop them. `docs/design.md` is the source of truth for how things work; this page lists what must stay true. The `security-check` skill reads it on every run.

## What we protect

1. **Contents of user data:** transactions, payees, budgets, notes, account names. Readable only on the user's own unlocked devices.
2. **Keys:** the password, master key, wrap key, vault key, recovery code and recovery wrap key never leave the browser readable.
3. **Accounts:** nobody can sign in as, sync into, or delete someone else's account.
4. **The client code:** the JavaScript on `app.pillowfund.com` is the root of trust. If an attacker can run code there, encryption doesn't help.

## Who attacks, and what stops them

| Attacker | Wants | What stops them |
| --- | --- | --- |
| A curious or compromised server (us, AWS, a breach of the table) | Read user data, or guess passwords offline from what it stores | Only ciphertext, wrapped keys and a hash of the auth key are stored; Argon2id cost makes each password guess slow |
| A thief with a locked device | Read the budget from the browser's storage | Data in IndexedDB is encrypted; the vault key isn't stored unless "keep this device unlocked" is on, and then only as a non-extractable key |
| Another Pillowfund user | Read or overwrite someone else's vault, take over an account | Every endpoint takes the user ID from the session, never from the request |
| Someone on the network or another website | Steal the session, inject script, frame the app | HTTPS with HSTS, strict CSP, `SameSite=Strict` httpOnly refresh cookie, `frame-ancestors 'none'` |
| A malicious npm or NuGet package | Run code beside the crypto or in CI | Few, pinned dependencies audited in CI; no third-party scripts at runtime |
| Someone holding stolen GitHub or AWS credentials | Deploy altered code, read logs or the table | OIDC instead of stored AWS keys, least-privilege IAM, logs that hold nothing sensitive |

## Invariants

Each rule cites where it comes from. A change that breaks one is a finding.

### Privacy and crypto

- The server never receives plaintext user data, the password, the wrap key or the vault key: only ciphertext, the auth key (hashed again server-side) and wrapped keys. (CLAUDE.md; design.md "Encryption and keys")
- Argon2id for password stretching, HKDF for key splitting, AES-256-GCM via Web Crypto. No home-made primitives. (CLAUDE.md)
- A fresh random 96-bit nonce for every encryption; never a counter, a constant or a value derived from the record. (CLAUDE.md)
- Argon2id cost settings never go down for existing or new accounts without a migration plan, and stay around one second on a mid-range phone. (design.md "Encryption and keys")
- Keys are generated with a cryptographically secure source (`crypto.getRandomValues`, `crypto.subtle.generateKey`), never `Math.random`.
- Crypto lives behind one small, tested module in `packages/core`; nothing else calls Web Crypto directly. (CLAUDE.md)
- The vault key lives only in memory unless "keep this device unlocked" is on, and then is stored as a non-extractable `CryptoKey`. Locking the app clears it from memory. (design.md "Auth and sessions")
- The recovery code is never emailed, logged or stored readable on the server. (design.md "Recovery Kit")
- Logs never contain request bodies, keys, tokens or plain emails; emails appear only hashed. Error messages and exceptions sent to logs follow the same rule. (CLAUDE.md; design.md "Security and privacy")

### Web client

- No third-party scripts, analytics, CDN fonts or trackers on `app.pillowfund.com`. (CLAUDE.md)
- The CSP stays strict: no `unsafe-inline`, no `unsafe-eval`, no wildcard or outside sources. Argon2id's WebAssembly may add `'wasm-unsafe-eval'` to `script-src`, nothing more. The policy lives in `web/apps/web/vite.config.ts`; the end-to-end suite (`just e2e`) runs the built app under it and fails on any violation. (design.md "Security and privacy")
- No `dangerouslySetInnerHTML`, `innerHTML` or `eval` on data that came from a user, a CSV file or the server.
- Imported CSV content is treated as hostile: it is shown as text, and exported CSVs guard against formula injection (cells starting with `=`, `+`, `-`, `@`).
- The access token is kept in memory only, never in `localStorage`, `sessionStorage` or IndexedDB. (design.md "Auth and sessions")

### API

- Every endpoint except signup, prelogin, login, refresh, verify-email, recover and the Paddle webhook requires a valid access token.
- The user ID always comes from the session, never from the URL, body or query. A user can only ever reach `USER#`, `VAULT#` and `SESSION#` items of their own.
- Prelogin never reveals whether an email has an account (a stable fake salt for unknown emails). Login and recovery errors don't reveal it either. (design.md "Auth and sessions")
- Refresh tokens are rotated on every use; cookies are `httpOnly`, `Secure`, `SameSite=Strict`. (design.md "Auth and sessions")
- Failed logins pause after 10 attempts per email for 15 minutes; API Gateway throttles every route. (design.md "Auth and sessions")
- Sync pushes check the plan and use the optimistic version check; the server never trusts a client-sent version for anything but that check. (design.md "Storage and API")
- Paddle webhooks are verified by signature before anything is read, and applied once per event ID. (design.md "Payments and entitlements")
- Request sizes are capped (push: at most 99 records); inputs are validated before they reach DynamoDB.
- Security headers on every response: HSTS, `nosniff`, `frame-ancestors 'none'`, strict `Referrer-Policy`. (design.md "Security and privacy")

### Infra and supply chain

- IAM is least privilege: the Lambda role touches only its table, SES sending and its own SSM parameters. No `*` actions or resources unless AWS requires it, with a comment saying so. (design.md "Security and privacy")
- No secrets in the repo; they live in SSM Parameter Store. (CLAUDE.md)
- GitHub Actions reach AWS through OIDC only; workflows declare minimal `permissions`; third-party actions are pinned to a commit SHA; untrusted input (PR titles, branch names) is never interpolated straight into `run:` scripts.
- DynamoDB point-in-time recovery is on; CloudWatch logs keep 30 days. (CLAUDE.md)
- New dependencies are few and justified; lockfiles are committed.

## Accepted risks

Known gaps we've chosen to live with. The `security-check` skill doesn't report these. Add a line here, with the reason, when you decide a finding is fine.

- **Metadata leakage.** The server sees email, plan, record count, blob sizes, sync times and IP addresses. Hiding them needs padding and batching that the MVP doesn't justify. The privacy policy says so plainly.
- **A compromised server could ship altered client code.** This is true of every end-to-end encrypted web app. Mitigations: strict CSP, an open-source client so the claims are checkable, and later the mobile app. (design.md "Security and privacy")

## Out of scope

No client code can defend against these, so the skill doesn't look for them:

- Malware on an **unlocked** device, or a compromised browser or operating system.
- A user who picks a weak password **and** loses their Recovery Kit.
