# 01 — Product Requirements Document (MVP)

Status: Phase 0 deliverable · Owner: Product · Scope: Phases 1–8

---

## 1. Problem

An SME owner has recurring operational work that is *procedural but not coding*: qualifying leads, chasing
payments, drafting follow-ups, producing reports, republishing content. Today that work is either done by people
who are too expensive for it, or by chatbots that produce text and then hand the work straight back.

Three concrete failures of the chatbot-as-product model:

1. **No execution.** Output is a paragraph, not a completed task with artifacts in the customer's systems.
2. **No verification.** Nothing checks whether the answer was right, current, or safe to act on.
3. **No governance.** There is no record of what the AI did, what it was allowed to do, or who approved it.

UruHind GAAS closes all three. The unit of value is a **verified completed task**, and every task is bounded by
permissions, budgets and approvals.

---

## 2. What we sell (and what the customer buys)

| Layer | What the customer perceives | What we actually ship |
| --- | --- | --- |
| Outcome | "Leads get followed up every morning" | Workflow + supervisor + 4 agents + approval gate |
| Trust | "I can see what it did and stop it" | Step-level trace, approvals, budgets, audit log |
| Control | "It can't touch payroll" | Tool scopes + permission tags + deny-wins policy |

We do not sell "AI agents". We sell a named, repeatable operational outcome, priced by volume, with a dashboard
that proves it ran.

---

## 3. Personas

| Persona | Cares about | Success looks like |
| --- | --- | --- |
| **Owner / Founder (buyer)** | Did the work get done, what did it cost | Weekly report: tasks completed, cost, approvals waiting |
| **Ops head (operator)** | Approvals, exceptions, failures | Approval queue with context, one-click approve/reject |
| **IT / Admin (gatekeeper)** | Access, secrets, audit | Scoped tool permissions, audit trail, no secrets in prompts |
| **End customer (indirect)** | Speed and correctness of replies | Faster, accurate, consistent follow-up |

The **owner** signs the cheque, the **IT/admin** can veto, the **ops head** decides retention. All three need to be
served by the MVP, which is why approvals and audit are not "Phase 8 polish".

---

## 4. Jobs to be done (MVP wedge)

**J1 — Follow up every lead, every day.** Ingest leads from a form/CSV/CRM, research the company, score fit,
draft a personalised follow-up, hold it for approval above threshold, send, log to CRM, report weekly.

**J2 — Answer the business from its own documents.** Ask a question in natural language, get an answer grounded in
the org's uploaded policies/catalogue/pricing, with citations and an explicit "not in the knowledge base" fallback.

**J3 — Produce a publish-ready content package.** Topic → research → script → SEO metadata → thumbnail brief →
publishing checklist, in the org's language (English/Hindi/Hinglish).

These three are chosen because they exercise *every* runtime capability: multi-agent handoff, tool calls, retrieval,
external side effects, approvals, budgets, reporting. Anything the MVP cannot express through J1–J3 is not in scope.

---

## 5. MVP scope

### In scope (the only thing we build for pilot)

| Area | Included |
| --- | --- |
| Identity | Email+password auth, org create, invite users, 4 built-in roles |
| Agent registry | Registry, immutable versions, publish/deprecate, tool scopes, budgets |
| Runtime | Task engine, step engine, timeouts, retries, cancellation, hard budget stops |
| Orchestration | Supervisor agent, deterministic workflow DAG, approval nodes |
| Tools | Registry + 8 adapters: web search, HTTP fetch (allowlisted), email send, CRM read/write, doc read, DB query (read-only), file read/write, scheduler |
| Memory/Knowledge | Upload → parse → chunk → embed → retrieve with permission tags |
| Governance | Approval queue, audit log, security events, per-org and per-agent budgets |
| Observability | Task trace (plan, steps, tool calls, tokens, cost, latency), run dashboard |
| Billing | Plans, subscription, metered usage, hard caps, invoice draft |
| Dashboard | Overview, Agents, Tasks, Workflows, Knowledge, Tools, Approvals, Usage, Logs, Settings |

### Out of scope (deliberately deferred — see §38 of the blueprint)

Own LLM or GPUs · 100-agent catalogue · marketplace · mobile app · voice/avatar · custom vector DB · Kubernetes
from day one · multi-region · WhatsApp/Instagram channels · autonomous financial transactions · white-label.

### Non-functional targets for MVP

| Property | Target |
| --- | --- |
| Task success rate (definition below) | ≥ 95% on the pilot suite |
| p95 task latency (3–6 step workflow) | ≤ 45 s |
| Runtime availability (single region) | 99.5% monthly |
| Tenant isolation | 100% of cross-tenant attack tests blocked |
| Cost attribution accuracy | ≤ 2% deviation vs provider invoices |
| Recovery | Task resumable after worker crash, no duplicate side effects |

**Task success** = the run reached a terminal state, every step's output validated against its JSON schema, all
high-risk actions had a recorded approval, and the final verification step passed. A 200 response from the model is
never counted as success.

---

## 6. Onboarding flow

Each step has a gate; the customer cannot reach "deploy" with an incomplete config.

```
Create organization          → slug + vertical + data region
        ↓
Business profile             → what the business does, tone, language, working hours
        ↓
Connect apps                 → credentials stored encrypted, never shown again
        ↓
Upload documents             → parse + permission tags + indexing status per document
        ↓
Select agents                → from published catalogue, or the vertical starter pack
        ↓
Set permissions              → per-agent tool scopes, knowledge tags, deny list
        ↓
Set budget                   → monthly org cap + per-task cap + approval thresholds
        ↓
Dry run (no side effects)    → 1 sample task per workflow, tools stubbed, trace shown
        ↓
Deploy                       → enable triggers, move budget from sandbox to live
```

The dry run is a hard gate. It costs us one call per workflow and prevents the single worst pilot outcome: an agent
doing unbounded damage in week one.

---

## 7. Acceptance criteria (pilot exit)

Written before coding, as required. "Working" never means "the demo ran".

| # | Criterion | Measurement |
| --- | --- | --- |
| AC-1 | Workflow execution reliability ≥ 95% | 200 consecutive pilot runs, definition above |
| AC-2 | Tenant isolation holds | Automated attack suite: forged org id, cross-tenant IDOR, RLS bypass attempt — 0 leaks |
| AC-3 | 0 critical, 0 high open security findings | Red-team report from [docs/05](05-security-threat-model.md) matrix |
| AC-4 | 100% of high-risk actions required approval | Attempted unauthorised refund/delete/send cannot execute; all appear in approvals |
| AC-5 | Complete audit trail | Every mutating action reconstructable from `audit_logs` + `task_events` |
| AC-6 | Budget enforcement | Task halts at step/token/cost/time cap; halt is explained and resumable post-approval |
| AC-7 | Timeout and cancellation work | Orphaned tool call killed within 5 s; no side effect after cancel |
| AC-8 | Rollback works | Agent/workflow version pin rollback in < 1 min, no data loss |
| AC-9 | Usage metering accurate | Metered cost within 2% of provider invoice for a billing period |
| AC-10 | Billing maths verified | Invoice recomputed independently = system invoice, to the paise |
| AC-11 | No secret in any prompt/log | Automated scan of stored prompts and traces for credential patterns |
| AC-12 | Retrieval grounding | Answerable questions cite a chunk; unanswerable ones refuse instead of inventing |

Pilot data will tune the thresholds in AC-1 and AC-12; the criteria themselves do not move.

---

## 8. Metrics

**North star:** verified completed tasks per active org per week.

| Guardrail metric | Why |
| --- | --- |
| Human intervention rate | If it rises, we are selling a to-do list, not automation |
| Cost per completed task | Must fall below the price of the human hour it replaces |
| Approval turnaround | Long queues mean the workflow design is wrong, not the model |
| Failure recovery rate | Distinguishes "brittle" from "reliable with retries" |
| Blocked-action count (`task_steps.status = 'blocked'`) | Must be zero; any non-zero is a release blocker |

---

## 9. Pilot cohort

Five customers, hand-onboarded, one per segment: construction, e-commerce, services, content/media, professional
services. Hand-onboarding is the research method — the first ten onboarding steps taken manually become the product.

Questions the pilot must answer: which tasks do they actually assign twice? Which agent fails first and why? Which
integration is load-bearing? What is the real willingness to pay? How much human intervention is acceptable?

---

## 10. Open questions

| Question | Decide by | Blocks |
| --- | --- | --- |
| Email sending: customer's own SMTP/Workspace, or platform sending domain? | Phase 5 | J1 send step |
| Approval thresholds: fixed defaults or customer-configured per tool? | Phase 3 | Governance UX |
| Content vertical: which publishing target first (YouTube, blog, LinkedIn)? | Phase 5 | J3 |
| Billing: prepaid credits or postpaid invoice with cap? | Phase 7 | AC-10 |
| Data residency: single India region acceptable to enterprise pilots? | Phase 2 | Hosting choice |
