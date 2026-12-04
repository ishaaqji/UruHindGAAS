# 08 — Roadmap & Release Gates

Status: Phase 0 deliverable · Owner: Founder/Eng lead

Every phase ends with a **testable exit gate**. A phase is not done because the feature exists; it is done when the
gate's test passes in CI or is recorded as evidence in the pilot log.

---

## 1. Phases

| Phase | Duration | Deliverables | Exit gate |
| --- | --- | --- | --- |
| **0 — Definition** | 1 week | Vision, PRD, architecture, threat model, agent + workflow specs, pricing hypothesis | This repo reviewed; open questions in [01 §10](01-prd.md) assigned |
| **1 — Foundation** | 2 weeks | Monorepo, CI/CD, Postgres + migrations + RLS, Redis, auth, orgs, RBAC, secrets, audit, API skeleton | Cross-tenant RLS suite green; auth abuse tests green; CI blocks on lint+test+dep-scan |
| **2 — Agent Runtime** | 2–3 weeks | Registry, immutable versions, task/step engine, tool registry + 3 adapters, gateway, budgets, timeout, retries, cancellation | A 5-step agent run completes, resumes after worker kill, and pauses at each budget cap |
| **3 — Workflow Engine** | 2–3 weeks | DSL parser/validator, DAG execution, conditions, parallel/join, approval nodes, retries, versioning | Lead-followup workflow runs end to end; approval pause survives a full restart; idempotency proven by replay |
| **4 — Memory + Knowledge** | 2 weeks | Upload, parse, chunk, embed, pgvector retrieval, permission tags, long-term memory | Permission-filtered retrieval test: agent without tag cannot cite restricted chunk |
| **5 — Five Agents** | 2 weeks | Research, Business Assistant, Sales, Content, Reporting on the shared runtime | All five pass eval suites at ≥ target success; no agent-specific runtime forks in the diff |
| **6 — Dashboard** | 2 weeks | Overview, Agents, Tasks, Workflows, Knowledge, Tools, Approvals, Usage, Logs, Settings | Every trace visible end to end; no screen requires SQL to answer a customer question |
| **7 — Billing** | 1–2 weeks | Plans, subscriptions, metering, caps, overage, invoice draft, payment | Invoice recomputed independently matches to the paise; cap pauses spend (AC-6, AC-9, AC-10) |
| **8 — Security & Red Team** | 2 weeks | Full [05](05-security-threat-model.md) matrix executed, fixes, hardening | 0 critical, 0 high open (AC-3); every matrix row has a passing test |
| **9 — Pilot** | 4 weeks | 5 hand-onboarded customers, real tasks, weekly reviews | AC-1…AC-12 met on pilot data |
| **10 — Commercial beta** | 4 weeks | Self-serve signup, docs, support process, marketing site | First 10 paying customers; margin ≥ 50% |
| **11 — Launch** | — | Public launch, industry packs | 25 paying orgs, churn < 5%/month |

**Phase 1 deviation, recorded rather than hidden:** Redis moves to Phase 2. Login throttling in Phase 1 is
 database-backed (`users.failed_login_count` / `locked_until`), which satisfies the auth abuse gate without shipping
 an unexercised service in the foundation. Everything else in the Phase 1 deliverables ships; evidence in
[09 — Phase 1 status](09-phase1-foundation.md).

**Phase 2 progress, recorded rather than implied:** the runtime slice — lease-based claim, step engine, internal model
gateway, budget pause and crash resume — is in, with evidence in [10 — Phase 2 runtime](10-phase2-runtime.md).
Registry publishing, the three tool adapters, approvals and the task admission API are still open, so the Phase 2 gate
is not signed off as a whole.

Total to pilot-ready: **~3 months**; to commercial beta: **~5–6 months**. These are calendar estimates for a small
team (2–3 engineers + founder) and they assume Phase 0 is genuinely finished — the most common slip is starting
Phase 2 with a fuzzy spec and re-deciding it under load. Letting the supervisor improvise its way through the
workflow engine is the same slip wearing a technical disguise.

---

## 2. Month view

| Month | Focus |
| --- | --- |
| 1 | Phase 0 + foundation + runtime start (security first) |
| 2 | Runtime finish, workflow engine, knowledge base |
| 3 | Five agents, dashboard, billing, security testing |
| 4 | 5 pilot customers, reliability fixes |
| 5 | Commercial beta, first paid customers |
| 6 | Public launch, first industry packs |
| 7–12 | API/SDK, marketplace groundwork, enterprise, partner ecosystem |

---

## 3. Staffing assumption

| Role | FTE | Why |
| --- | --- | --- |
| Backend/platform | 2 | Runtime + workflow + security; this is the product |
| Frontend | 1 (Phase 6+) | Dashboard is a view over data the API already has |
| Design (part-time) | 0.3 | Approval and trace UX carry the value perception |
| Founder | 1 | Product, spec, pilot sales — and the only person allowed to say no to custom builds |

---

## 4. Risk register

| Risk | Likelihood | Impact | Mitigation |
| --- | --- | --- | --- |
| Scope creep into custom agency work | High | High | Custom build only if it yields a reusable registry component |
| Agent reliability stalls at 85% | Medium | High | Deterministic workflow nodes instead of agent freedom; verifier nodes |
| Model cost per task too high for pricing | Medium | High | Fewer steps, cheaper models per step class, aggressive caching |
| Security incident in pilot | Low | Fatal | Phase 8 gate is not skippable; caps + approvals default on |
| Enterprise needs on-prem/soc2 too early | Medium | Medium | Pilot with SMEs; document enterprise path, do not build it |
| Multi-tenant data bug | Low | Fatal | RLS + isolation suite in CI from Phase 1 |
| Dashboard built before runtime is trustworthy | Medium | Medium | Phase order is fixed; dashboard consumes traces, never substitutes for them |

---

## 5. Definition of done (per phase)

A phase ships when: the gate's automated test exists and passes in CI, the threat model delta is updated, the docs
in this repo match reality (no drift), and a second engineer can operate the feature from the docs alone. Anything
short of that is a demo, and demos are not architecture.
