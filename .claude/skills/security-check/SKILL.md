---
name: security-check
description: "Security review of Pillowfund against its threat model (docs/security.md) plus a generic OWASP baseline. Reviews the branch diff against main by default, or the whole codebase with `full`. Runs one reviewer per area in parallel, verifies the findings, and reports them ranked by severity, each with the attack it enables and why it matters. Report only; it never edits code."
disable-model-invocation: true
---

Review the code for security problems against Pillowfund's own threat model and a generic baseline, then report. Do not edit code, commit or open issues: this skill only reports.

Start every sub-agent with a fresh context window.

## 1. Pin the scope

- **No argument:** diff mode against `main`.
- **A ref** (branch, commit, tag): diff mode against that ref.
- **`full`:** full mode, the whole codebase.

In diff mode the change is `git diff --merge-base <ref>` plus untracked files (`git ls-files --others --exclude-standard`). Confirm the ref resolves (`git rev-parse <ref>`) and the diff is non-empty before going further. If it's empty, say so and stop.

## 2. Load the rules

Read `docs/security.md`. It holds what we protect, the attackers, the invariants per area, the accepted risks and what's out of scope. If it's missing, stop and tell the user: the skill has nothing project-specific to check against.

## 3. Pick the areas

There are four areas. In full mode, run all four. In diff mode, run an area only if the diff touches one of its paths, and list skipped areas in the report.

| Area | Runs when the diff touches |
| --- | --- |
| **Privacy and crypto** | anything under `web/packages/core`, `web/apps/web`, `web/packages/api-client` or `backend/Api` |
| **Web client** | `web/apps/web`, `web/packages/core`, Vite config, `index.html`, anything served to the browser |
| **API** | `backend/Api`, `web/packages/api-client` |
| **Infra and supply chain** | `backend/Infra`, `.github/`, `justfile`, `package.json`, `pnpm-lock.yaml`, `pnpm-workspace.yaml`, `*.csproj`, `Directory.Packages.props`, `Directory.Build.props`, Dockerfiles, compose files |

A diff that only touches docs, tests or styles runs no area: report "nothing security-relevant changed" and stop.

## 4. Spawn the reviewers in parallel

Issue all area sub-agent calls together, in the foreground. Each prompt includes:

- The scope: the diff commands (diff mode) or "the whole repo, focusing on the paths in your area" (full mode).
- The path `docs/security.md`, with the instruction to read it in full, and the name of the area's invariants section.
- The area's baseline, pasted in full from below.
- The brief:

  > Review for ways an attacker from `docs/security.md` could break a "What we protect" item. Check every invariant in your area, then the baseline. In diff mode, read beyond the diff whenever you need to: call sites, the code that consumes a changed function, config the change relies on. Skip anything listed under "Accepted risks" or "Out of scope". Report only real, reachable problems; if you aren't sure, say how sure you are. For each finding give: severity (see the scale), file:line, the attack (who does what and what they get, in one or two sentences), the invariant or baseline item it breaks, an OWASP or CWE reference, and a suggested fix. If you find nothing, say so. Under 500 words.

- The severity scale, pasted in full from below.

### Baselines

These are generic checks every app needs. A rule in `docs/security.md` always wins over a baseline item.

**Privacy and crypto**
- Secrets, keys, tokens or emails in logs, exception messages, analytics or error reports (CWE-532).
- Sensitive data in URLs or query strings, where proxies and logs keep it (CWE-598).
- Weak randomness for anything security-relevant (CWE-338).
- Nonce or IV reuse with AES-GCM; keys reused across purposes; truncated or unchecked authentication tags (CWE-323).
- Comparing secrets or hashes with `==` instead of a constant-time comparison (CWE-208).
- Keys or plaintext left in long-lived memory, global state, or caches beyond what the design allows.

**Web client**
- XSS: user, CSV or server data reaching `innerHTML`, `dangerouslySetInnerHTML`, `href="javascript:…"`, `eval`, `new Function` (CWE-79).
- CSP weakened, or code that only works with a weaker CSP.
- Third-party code or network calls added at runtime.
- Open redirects from query parameters (CWE-601).
- CSV formula injection in exports (CWE-1236).
- Tokens or keys in `localStorage`, `sessionStorage`, URLs or console output.

**API**
- Broken access control: an endpoint missing authorization, or trusting a user ID from the request (OWASP A01, CWE-639).
- Broken authentication: weak token validation, no expiry, refresh tokens not rotated, cookies missing flags (OWASP A07).
- Account enumeration through different responses, error messages or timing (CWE-204).
- Injection into DynamoDB expressions or anything else built from strings (OWASP A03).
- Missing input validation or size limits; unbounded queries (CWE-770).
- Webhooks accepted without verifying the signature, or applied twice (CWE-345).
- Stack traces or internal details in error responses (CWE-209).
- Missing security headers or a permissive CORS policy.

**Infra and supply chain**
- IAM policies with `*` actions or resources, or more services than needed (CWE-250).
- Secrets in code, config, CDK context or workflow files (CWE-798).
- GitHub Actions: missing `permissions`, `pull_request_target` with checkout of PR code, unpinned third-party actions, untrusted input in `run:` (OWASP CI/CD top 10).
- Public S3 buckets, unencrypted storage, logging turned off or retention dropped.
- New dependencies that are unmaintained, typo-squatted, or run install scripts without need (OWASP A06).

### Severity scale

- **Critical:** breaks the privacy promise or gives access to another user's data or account, with no special position needed. Example: an endpoint that returns any vault by ID.
- **High:** the same outcome, but it needs one realistic extra condition. Example: plaintext logged on an error path.
- **Medium:** a missing layer that a real attack would rely on. Example: a weakened CSP, or no rate limit on recover.
- **Low:** hardening that would make an attack harder but doesn't enable one.
- **Info:** worth knowing, no action needed.

## 5. Verify

Send all findings to one more sub-agent, with `docs/security.md` and the scope. Its brief:

> For each finding, re-read the code and decide: **Confirmed** (you can trace how an attacker gets there), **Plausible** (likely real, but it depends on something you can't see, such as deployed config), or **Drop** (wrong, unreachable, already handled elsewhere, or listed under "Accepted risks" or "Out of scope"). Correct the severity if it's off. Give a one-line reason for each decision.

Remove dropped findings, and keep a count of them.

## 6. Report

Write the report in chat, in markdown:

1. One line on the scope: diff against which ref, or full; which areas ran; which were skipped.
2. The findings, ranked from critical to info. For each:
   - **Severity · area · Confirmed or Plausible** and `file:line`
   - **The attack:** who does what, and what they get.
   - **Why it matters:** the invariant or baseline item it breaks, and why that matters for Pillowfund, in a sentence or two, with an OWASP or CWE link.
   - **Suggested fix.**
3. The number of findings dropped in verification.
4. A one-line verdict: the worst problem, or "no security problems found in this change".

If a finding is something the user may reasonably decide to live with, say that it can be added to "Accepted risks" in `docs/security.md`.
