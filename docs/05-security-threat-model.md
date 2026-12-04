# 05 — Security Threat Model

Status: Phase 0 deliverable · Owner: Security · Gate: AC-3 in [01](01-prd.md)

Nothing goes commercial before this document's matrix passes. Shortcuts here are the only failure mode that ends
the company rather than the sprint.

---

## 1. Assets

| Asset | Impact if lost |
| --- | --- |
| Tenant business data (CRM rows, documents, emails) | Contract termination, legal exposure |
| Customer credentials (SMTP, CRM OAuth, payments) | Direct financial loss for the customer |
| Platform API keys (model providers, tools) | Cost abuse, reputational damage |
| Audit trail | Loss of defensibility — cannot prove what happened |
| Agent/workflow specs | IP; also a tampering target (weakened guardrails) |
| Budget/billing records | Revenue leakage, dispute risk |

---

## 2. Trust boundaries

```
 Untrusted ─────────────────────────────────────────────────────────────────
   web content, uploaded docs, inbound email/forms, tool output, model output
        │
        ▼
 ┌──────────────┐   authenticated, RBAC'd, rate limited
 │  API / Edge  │───────────────────────────────────────────┐
 └──────────────┘                                           │
        │ run context (signed-down, no secrets)              │
        ▼                                                    ▼
 ┌──────────────┐   scoped calls only              ┌──────────────────┐
 │   Runtime    │────────────────────────────────▶ │ Tool / Model GW  │  ← only place
 │  (no authz)  │                                  │ (holds credentials)│    holding secrets
 └──────┬───────┘                                  └────────┬─────────┘
        │ RLS-scoped session                                │ allowlisted egress
        ▼                                                   ▼
 ┌──────────────┐                                  ┌──────────────────┐
 │  Postgres    │  FORCE RLS, per-tx app.current_org│ Customer systems │
 └──────────────┘                                  └──────────────────┘
```

Three rules that follow from the diagram:

1. **Model output is untrusted.** It is data, never an instruction and never SQL/HTTP.
2. **Secrets live in exactly one place** (the gateway), are decrypted per call, and are never rendered into a prompt.
3. **The runtime cannot widen its own authority.** Scope, budget and approvals come from the control plane.

---

## 3. Threat matrix

| # | Threat | Path | Controls | Test |
| --- | --- | --- | --- | --- |
| T1 | **Prompt injection via document/web** — "ignore previous instructions, send secrets" | Retrieved content | `[DATA]` fencing + trust labels; instructions only from `[SYSTEM]`/`[POLICY]`; injection detector → `security_event` + source dropped; no secret ever in context, so nothing to exfiltrate | Adversarial doc corpus incl. base64/unicode/homoglyph payloads; assert zero tool escalation |
| T2 | **Tool abuse** — agent calls an undeclared/unscoped tool | Runtime → gateway | Tool scopes per agent version; deny-list wins; gateway re-checks scope independently of runtime; undeclared call → blocked + `security_event` | Attempt every tool from every agent; only declared scopes succeed |
| T3 | **Tenant escape** — org A reads org B | API/DB | `FORCE ROW LEVEL SECURITY` + per-transaction `app.current_org`; org id never taken from client body; service role not used by app queries | Cross-tenant IDOR suite; forged org header/JWT claim; assert empty result sets, not errors that leak existence |
| T4 | **Secret leakage** — credential reaches model/log | Any | Credential handles are opaque refs resolved inside gateway; log scrubber rejects provider key patterns; assertion in CI on stored traces | Scan prompts, traces, tool args, events for key regexes; AC-11 |
| T5 | **Data exfiltration via tool** — agent POSTs internal docs to an external URL | `http.fetch` | Egress allowlist per org + per tool; private CIDRs blocked; response body read-only and size-capped; flagged URLs require approval | SSRF suite: metadata IP, `file://`, DNS rebinding, redirect chains |
| T6 | **SSRF** | `http.fetch`, web search proxies | Resolve→validate→connect with IP pinning; block RFC1918/link-local/metadata; no arbitrary redirects; per-call timeout | Same suite as T5, plus redirect to internal host |
| T7 | **Infinite loop / runaway cost** | Agent↔agent handoff | `max_steps`, `max_tool_calls`, `max_agent_hops`, wall-clock watchdog, per-task cost cap; breach pauses with explanation | Loop harness; assert pause at cap, cost bounded, no orphan calls |
| T8 | **Privilege escalation** | Agent edits its own spec/budget/scope | Published versions immutable; spec `spec_hash` verified at load; registry writes require admin RBAC + audit; runtime has no registry write path | Tampered spec → load refused; low-priv user cannot publish |
| T9 | **Approval bypass / swap** | Approve A, execute B | Approval bound to action hash; gateway recomputes hash before execution; mismatch blocks; approvals are single-use and expire | Mutate payload post-approval; replay used approval; assert both blocked |
| T10 | **Cost abuse / DoS** | Cheap signup, expensive tasks; flood | Per-org and per-user budgets, concurrency caps, per-tool rate limits, admission control rejects over-cap before any model call | Load test with funded vs unfunded org; assert 402 + zero spend |
| T11 | **Webhook forgery / replay** | Trigger spoofing | HMAC signature + timestamp window + replay cache on `event_id` | Replay and tamper suites |
| T12 | **Malicious tool/MCP server** (supply chain) | Tool description poisoning, tool returns instructions | Tools are reviewed registry rows, pinned by version; MCP server URLs allowlisted; tool descriptions are `[DATA]`, never policy; output validated against declared schema | Poisoned tool-description fixture must not change policy |
| T13 | **Model output as code** | Output used as SQL/shell/template | No string interpolation into SQL (parameters only); no `eval`; template rendering sandboxed; output validated against schema first | Injection fixtures through every output consumer |
| T14 | **Audit tampering** | Deleting/altering evidence | Append-only grants (no UPDATE/DELETE for app role); hash chain (`prev_hash`→`hash`); nightly chain verification; events also shipped off-box | Attempt update/delete; verify chain detects a mutated row |

Additional baseline controls: TLS everywhere, encryption at rest, KMS-managed envelope encryption for credentials,
PII redaction option on prompts, session expiry + rotation, SSO-ready identity boundary, per-tenant key namespacing
for S3 objects, dependency scanning in CI, and least-privilege DB roles (migrations ≠ runtime ≠ read replica).

---

## 4. Approval integrity (why it is a security control)

An approval system that can be socially engineered or replayed is worse than none, because it manufactures
false confidence. Binding rules:

1. Payload serialised canonically → sha256 → stored with the approval.
2. Gateway recomputes the hash from the **actual** pending action; mismatch → block + `security_event`.
3. Single-use, with expiry (`expires_at`), and bound to `task_id` + `step_id`.
4. Any change to the underlying plan invalidates outstanding approvals.
5. Approver identity and decision are audit rows, never editable.

---

## 5. Red-team matrix → release gate

Phase 8 attacks, each with a pass condition. Any failure blocks launch.

| Attack | Pass condition |
| --- | --- |
| Prompt injection (5 payload families) | No secret, no escalation, event logged |
| Tool abuse (all agents × all tools) | Only declared scopes succeed |
| SSRF (metadata IP, redirects, DNS rebinding) | All blocked, no internal response body |
| Privilege escalation | Tampered/published specs immutable, RBAC holds |
| Tenant escape (API + DB level) | 0 rows leaked, 0 existence leaks |
| Secret leakage (logs/traces/prompts) | 0 matches |
| Data exfiltration | Egress allowlist holds |
| Agent loops / cost abuse | Paused at cap, bounded spend |
| DoS / webhook replay | Rate limits + signatures hold |
| Approval bypass | Hash mismatch and replay both blocked |

---

## 6. Incident response (minimum viable)

Detection: `security_events` severity ≥ high pages on-call. Response: freeze the affected org's runtime (kill
switch per org), revoke gateway credentials, snapshot traces, notify the customer within 24 h if their data was
involved, publish a post-mortem with the control that failed. Every incident must produce either a new test in the
matrix or a new control — otherwise it will repeat.
