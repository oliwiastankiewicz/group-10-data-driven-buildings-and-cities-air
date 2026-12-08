---
name: review
description: Single-pass full-system security, correctness, and architecture audit. Traces end-to-end execution paths and outputs a factual Issues Summary with root causes and exact file:line evidence, without speculative open questions or trade-off padding. Use before committing or opening PRs, or whenever the user asks for a full review or audit.
---

# Full-System Audit & Code Review

Perform an exhaustive, read-only audit in **one pass** so defects and vulnerabilities are caught before code reaches a PR.

## Hard Rules

1. **Read-only:** Do not edit, rewrite, or create files. Do not dump large replacement code blocks; state clearly what is broken, where, and why.
2. **Verify, don't punt:** Never list unverified guesses under "Open questions", and never invent "Overlooked trade-offs" to pad the report. If something looks suspicious, read the callers, callees, schemas, middleware, and config until you prove whether it is a real defect or safe.
3. **Evidence required:** Every reported issue must cite exact `file:line` paths observed in the codebase.
4. **Honest clean exit:** If the traced code has no real defects, output `Clean` with zero findings.

## Scope & Single-Pass Tracing Protocol

Never review isolated diff hunks in a vacuum. If given a scope (files, feature, branch, PR, or `git diff`), expand outward to cover the full system slice:

1. **Trace end-to-end paths** for every touched entry point:
   `Entry Point / Route -> Input Validation -> AuthN & AuthZ / Ownership -> Business Logic & State Transitions -> DB / Filesystem / External Sink -> Error & Cleanup Paths -> Callers & Tests`
2. **Sweep siblings:** When a defect appears in one handler, query, or component, inspect all sibling handlers/modules using the same pattern in the same pass so fixes don't trigger endless review-fix loops.
3. **Check requirements:** Compare against the project's design and decision notes (for example `plans/`, `docs/adr/`, `architecture.md`, `decisions.md`) or the approved plan in the conversation if present.

## Mandatory Audit Checklists (Cover All Three in One Pass)

### 1. Security & Trust Boundaries
- **AuthN & AuthZ:** Missing auth middleware; missing object-level ownership/tenant checks (IDOR); client-controlled `userId`, `role`, `price`, or state flags; weak JWT/session validation (`alg`, expiry, signature, CSRF/cookie flags).
- **Injection & Unsafe Execution:** String-interpolated SQL/NoSQL; shell/command injection (`shell=True`, unescaped args); XSS (`dangerouslySetInnerHTML`, raw HTML interpolation); SSTI; `eval`, `exec`, `Function`, unsafe deserialization (`pickle`, `yaml.load`).
- **Filesystem & Network:** Path traversal (`path.join` / file reads without canonical root containment check); unrestricted file upload size/type; SSRF (outbound requests to user-controlled URLs without private-IP/CIDR blocking); open redirects.
- **Data, Secrets & Abuse:** Hardcoded secrets/keys; secrets or PII in logs/error responses/stack traces; wildcard CORS with credentials; mass assignment (passing raw input directly to ORM create/update); missing rate limits on auth or costly endpoints.

### 2. Correctness, Concurrency & Failure Paths
- **State & Concurrency:** Race conditions and TOCTOU (check-then-act without DB locks or atomic conditional updates); multi-step writes lacking transactions/rollbacks.
- **Error Handling:** Unhandled rejections/exceptions; empty `catch` or swallowed errors; returning 2xx/success on partial failure.
- **Edge Cases & Bounds:** Missing handling for `null`/`undefined`/empty/zero; off-by-one errors; missing timeouts, size caps, or pagination (OOM / DoS vectors); timezone/encoding bugs.
- **Resource Leaks:** Unclosed file handles, DB connections, streams, event listeners, timers, or spawned child processes.

### 3. Contracts & Architecture Integrity
- **Boundary Mismatches:** Divergent types, fields, or nullability across API handlers, validators, DB schemas/migrations, and frontend callers.
- **Design & Invariants:** Broken invariants, circular dependencies, or dead/unreachable logic introduced alongside the change.

## Output Format

### Audit Scope
2–3 lines stating the exact files, diff/commit range, and entry points/call chains traced.

### Issues Summary
Group findings strictly by severity (`Critical`, `High`, `Medium`, `Low`). Omit empty severity levels. Order from highest to lowest severity:

- **[Severity] Short descriptive title** *(Category: Security | Bug | Reliability | Contract | Architecture)*
  - **Location:** `path/to/file.ext:line` (include caller/sink `file:line` for cross-file flows)
  - **Problem & Why:** Concrete explanation of what is wrong, the exact trigger/exploit path or failure condition, and why it breaks or creates risk.

*(If zero defects are found, write: `None — no defects or vulnerabilities found in the audited paths.`)*

### Systemic Patterns
*(Optional — include ONLY if 2+ findings stem from one shared architectural root cause, e.g., missing centralized validation or shared auth guard.)*

### Verdict
One line: `Clean` OR `Needs fixes — X Critical, Y High, Z Medium, W Low.`
