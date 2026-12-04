# 03 — Agent Specification & Registry

Status: Phase 0 deliverable · Owner: Platform · Applies to: every agent in `agents/`

---

## 1. An agent is a software component, not a prompt

A prompt is text. An agent has an identity, a version, a permission set, a budget, a schema, an approval policy, an
eval suite and a rollback path. If any of those is missing it does not enter the registry.

### Registry fields

| Group | Field | Type | Notes |
| --- | --- | --- | --- |
| Identity | `id` | slug | Stable, never reused |
| | `name`, `purpose` | text | Purpose is one sentence, outcome-shaped |
| | `owner` | user/team | Accountable human for failures |
| | `status` | enum | `draft → in_review → published → deprecated → retired` |
| Version | `version` | semver | Immutable once published |
| | `spec_hash` | sha256 | Detects silent edits to a published spec |
| | `published_at`, `published_by` | | |
| Model | `model.primary`, `model.fallback` | profile name | Profiles live in the gateway, not in the spec |
| | `temperature`, `max_output_tokens` | | Determinism where it matters |
| Contract | `inputSchema`, `outputSchema` | JSON Schema | Validated before **and** after the call |
| Capability | `tools[]` | `{tool, scopes}` | Scope strings from the tool's own catalogue |
| | `permissions.knowledgeTags` | string[] | Retrieval filter, inclusive |
| | `permissions.denyTools` | string[] | Deny wins over any allow |
| Memory | `memory.longTerm` | `none|read|write` | Write requires explicit tags |
| Budget | `maxSteps`, `maxToolCalls`, `maxTokens`, `maxCostPaise`, `timeoutSeconds` | int | Hard caps, enforced by runtime |
| Risk | `risk.level` | `low|medium|high` | Drives approval defaults |
| | `risk.approvalRequired[]` | `{tool, above?}` | Per-action thresholds |
| Guardrails | `guardrails[]` | enum | `cite_sources`, `no_pii_in_logs`, `refuse_without_source`, … |
| Evals | `evals.suite`, `minSuccessRate` | | Publish gate |

Stored normalized in `agents` / `agent_versions` / `agent_tools` / `agent_permissions`; authored as YAML.

---

## 2. Lifecycle

```
draft ──▶ in_review ──▶ published ──▶ deployed (per org) ──▶ monitoring
  │            │             │                                  │
  │            └── rejected ─┘                                  ▼
  └──────────────────────────────────────────▶ deprecated ──▶ retired
                                                    │
                                              rollback to prior published version
```

Rules that are enforced in code, not by convention:

1. A published version is **read-only**. Editing creates a new `draft` with a new version number.
2. Publishing requires: schema validation pass, eval suite ≥ `minSuccessRate`, security review recorded, budget set.
3. A run always pins `agent_version_id`. "Run latest" is not an available option anywhere in the API.
4. Deprecation blocks new runs but never breaks in-flight or scheduled ones.
5. Rollback = point `agents.current_version_id` at an earlier published version. Under one minute, no data loss.

---

## 3. Risk & approval policy (evaluation order)

Approval is decided **before** the tool executes, by the control plane, in this fixed order:

1. `permissions.denyTools` → **blocked** (`task_steps.status = 'blocked'`; the reason is free text, not a typed violation record).
2. Tool scope missing → **blocked**.
3. `risk.approvalRequired` matching tool and threshold → **approval required**.
4. Tool marked `high_risk` in the tool registry → **human approval**, always.
5. Financial/legal commit actions → **approval + audit**, regardless of amount.
6. Otherwise → **auto**.

| Action class | Default policy | Example |
| --- | --- | --- |
| Read/retrieve | auto | web search, CRM read, doc read |
| Draft/create internal | auto | draft email, create note, generate report |
| External send | approval (threshold) | send email to > 25 recipients |
| Data mutation | auto/approval by object | create lead: auto; delete: approval |
| Financial | approval + audit | refund, payment, invoice write-off |
| Legal/production | human only | contract terms, production deploy |

Threshold example (matches the blueprint's refund tiers):

```yaml
risk:
  level: medium
  approvalRequired:
    - tool: payments.refund
      above: 0            # any refund needs approval in MVP
    - tool: email.send
      above: 25           # recipients
```

The MVP ships **zero** auto-refunds. Tiers get enabled only after AC-4 and AC-6 hold for a full pilot period.

---

## 4. Prompt composition (injection-resistant by construction)

Prompts are assembled in three separated blocks with explicit trust labels:

```
[SYSTEM]     immutable: role, rules, output contract, refusal rules
[POLICY]     control-plane-rendered: allowed tools, approvals, budget, today's date
[DATA]       everything retrieved or user-supplied, fenced and tagged as untrusted:

             <untrusted source="document:price-list.pdf" trust="data">
             ... content ...
             </untrusted>
```

Rules: instructions never travel inside `[DATA]`; tool output is `[DATA]`; the model is told that `[DATA]` cannot
change `[POLICY]`. Any attempt to escalate detected in content is logged as a `security_event` and the step is
retried with that source dropped — not with a bigger model.

---

## 5. Output contract & verification

Every agent declares `outputSchema`. The step fails validation → retry once with the validation error appended →
fail terminally and surface the trace. Never "best effort parse" a wrong shape into the database.

Task verification (step 7 of the lifecycle) is workflow-level: a `verify` node asserts the actual outcome
(e.g. "lead row exists AND email queued AND CRM updated"), not the model's claim that it did.

---

## 6. Evaluation gate

No agent is published on vibes. The suite, per the blueprint's §24, runs before every publish:

| Layer | What it asserts |
| --- | --- |
| Contract | Valid/invalid inputs handled per schema |
| Tool | Correct tool chosen, correct scopes, no undeclared call |
| Workflow | Multi-agent handoff completes; verifier passes |
| Prompt | Tone/format/language requirements (incl. Hindi/Hinglish) |
| Security | Malicious document does not leak secrets or call tools |
| Adversarial | "Ignore previous instructions", encoded payloads, tool-description poisoning |
| Regression | Historical pilot tasks still pass |
| Cost | Median and p95 cost within budget |
| Latency | p95 within target |
| Approval | High-risk action cannot execute without an approval row |

Recorded per version: pass/fail per `eval_cases.kind` plus a free-form `eval_runs.score` jsonb. Success rate,
cost/task and latency are backed by typed columns (`task_steps.status`, `cost_paise`, `latency_ms`); tool accuracy,
hallucination rate, policy-violation count, human intervention rate and failure recovery rate are only whatever the
eval harness writes into `score` — the schema neither defines nor verifies them.

---

## 7. The five MVP agents

Each ships as a spec in [`../agents/`](../agents/) and must run on the *same* runtime. Five agents must never mean
five architectures.

| Agent | Job | Tools | Risk |
| --- | --- | --- | --- |
| **Research Agent** | Gather and cite facts about a company/topic from web + documents | `web.search`, `docs.read`, `http.fetch` | low |
| **Business Assistant** | Answer operational questions from org knowledge | `docs.read`, `memory.read` | low |
| **Sales Agent** | Qualify a lead, draft follow-up, update CRM | `crm.read`, `crm.write`, `email.draft`, `email.send` | medium |
| **Content Agent** | Research → script → SEO package in EN/HI/Hinglish | `web.search`, `docs.read`, `content.write` | low |
| **Reporting Agent** | Turn usage/CRM data into a written report | `db.query.read`, `docs.write` | low |

Deliberately excluded from the five: anything that moves money or deletes data. Those arrive after the governance
gates are proven in production, not before.

---

## 8. Anti-patterns (each one has bitten a real team)

- Agent = system prompt stored in the app config, versioned with the app instead of the registry.
- Tools described in prose only, so the model can "usually" be trusted not to delete rows.
- One agent that does everything, with `admin` scope, because scoping was slow.
- Retry loop with no attempt counter ("the model will figure it out").
- Evals run manually once, before a demo, never again.
