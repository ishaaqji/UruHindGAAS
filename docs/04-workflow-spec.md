# 04 — Workflow Specification

Status: Phase 0 deliverable · Owner: Platform · Complements: [03](03-agent-spec.md)

---

## 1. What a workflow is

A versioned, declarative DAG of nodes. The supervisor agent may *choose* within a node (`mode: agent_choice`), but
it may not invent new nodes, new tools or new budgets at runtime. Structure is the customer's decision; improvisation
inside a bounded node is the model's.

Everything is stored in `workflow_versions.definition` (jsonb), immutable once published, pinned by every run.

---

## 2. Node types

| Type | Purpose | Can call | Side effects |
| --- | --- | --- | --- |
| `agent` | Run one agent version | declared tools only | agent-dependent |
| `tool` | Deterministic tool call, no model | one tool | yes |
| `llm` | Single structured model step (classify/extract) | none | no |
| `condition` | Branch on expression over context | none | no |
| `parallel` / `join` | Fan out / barrier | none | inherits |
| `approval` | Durable human gate | none | no |
| `verify` | Assert real-world outcome | read-only tools | no |
| `map` | Iterate a collection (bounded) | inherits | inherits |
| `delay` | Schedule resume | none | no |
| `end` | Terminal, sets result | none | no |

`map` requires `maxItems` ≤ 50 and every iteration inherits the parent's budget envelope, so a 500-row CRM export
cannot turn into 500 model calls without an explicit budget raise.

---

## 3. DSL

```yaml
apiVersion: gaas/v1
kind: Workflow
metadata:
  id: lead-followup
  name: Daily Lead Follow-up
  status: published
spec:
  version: "1.0.0"
  trigger:
    - type: schedule
      cron: "0 9 * * 1-6"        # 09:00 IST, Mon–Sat
      timezone: Asia/Kolkata
    - type: event
      source: crm
      event: lead.created
  limits:
    maxNodes: 24
    maxDurationSeconds: 900
    maxCostPaise: 1200
  entry: intake
  nodes:
    intake:
      type: tool
      tool: crm.query
      args: { status: new, limit: 25 }
      next: research

    research:
      type: map
      over: "$.intake.output.leads"
      maxItems: 25
      do: research_one
      next: qualify

    research_one:
      type: agent
      agent: research-agent@1.0.0
      input:
        company: "$.item.company"
        domain: "$.item.domain"
      next: qualify

    qualify:
      type: agent
      agent: sales-agent@1.0.0
      mode: structured            # must return outputSchema-shaped JSON
      input:
        leads: "$.intake.output.leads"
        research: "$.research.output"
      next: score_gate

    score_gate:
      type: condition
      when: "$.qualify.output.score >= 0.6"
      next: draft
      else: skip_low_fit

    draft:
      type: agent
      agent: sales-agent@1.0.0
      input: { leadIds: "$.qualify.output.qualifiedIds", action: draft_followup }
      next: review_gate

    review_gate:
      type: approval
      title: "Approve outbound follow-ups"
      assignee: org:ops
      payload: "$.draft.output.emails"
      slaMinutes: 240
      on_approve: send
      on_reject: end_rejected
      on_timeout: end_timeout       # never auto-approve

    send:
      type: tool
      tool: email.send
      args: { batch: "$.draft.output.emails" }
      idempotencyKey: "$.task.id:send"
      next: crm_update

    crm_update:
      type: tool
      tool: crm.write
      args: { updates: "$.qualify.output.crmUpdates" }
      idempotencyKey: "$.task.id:crm"
      next: verify

    verify:
      type: verify
      assert:
        - "$.send.output.sent > 0"
        - "$.crm_update.output.updated == $.qualify.output.qualifiedIds.length"
      on_fail: escalate
      next: report

    report:
      type: agent
      agent: reporting-agent@1.0.0
      input: { period: today, scope: lead-followup }
      next: done

    skip_low_fit: { type: end, status: succeeded, reason: below_threshold }
    escalate:     { type: end, status: needs_human, reason: verification_failed }
    end_rejected: { type: end, status: succeeded, reason: rejected_by_human }
    end_timeout:  { type: end, status: needs_human, reason: approval_timeout }
    done:         { type: end, status: succeeded }
```

Expressions are a whitelisted JSONPath-lite subset (`$.node.output.field`, comparisons, `&&`, `||`, `length`). No
arbitrary code, no eval, no embedded JS.

---

## 4. Approval nodes

- The run **pauses durably** — no worker is held, no timeout clock races the approval SLA.
- The payload shown to the approver is the frozen snapshot, bound by hash. If the underlying action changes after
  approval, the hash mismatch blocks execution (prevents approve-one-thing-execute-another).
- Timeout never auto-approves. Default is `needs_human`.
- Rejections record a reason and become eval material: a rejection is a spec bug.
- Every approval writes an `audit_logs` row with actor, action hash, decision and timestamp.

---

## 5. Failure semantics

| Failure | Behaviour |
| --- | --- |
| Tool 5xx / network | Retry with exponential backoff + jitter, max 3, same idempotency key |
| Tool 4xx (client) | No retry, fail step, escalate |
| Schema validation fail | Retry once with validation error, then terminal fail |
| Budget breach | Pause (`budget_exceeded`), notify owner, resume only on budget raise |
| Approval timeout | `needs_human`, run preserved |
| Verification fail | Do **not** silently retry the send; escalate (double-send risk) |
| Worker death | Lease expiry → step re-claimed → replay from last persisted step |
| Cancel | Signal → current tool call aborted → no further steps → state `cancelled` |

Non-idempotent external writes always carry `idempotencyKey` derived from `task.id` + node id. That single rule is
what prevents the classic agent failure of emailing the same customer three times.

---

## 6. Versioning & rollout

- Publishing creates a new immutable `workflow_versions` row.
- Runs pin `workflow_version_id`; scheduled triggers pin at fire time.
- New orgs get the version the operator pins; existing orgs stay put until they opt in.
- Rollback repoints `workflows.current_version_id`; in-flight runs finish on their pinned version.

---

## 7. Limits (enforced at publish time)

| Limit | Value | Why |
| --- | --- | --- |
| Nodes per workflow | ≤ 40 | Comprehension + blast radius |
| `map.maxItems` | ≤ 50 | Cost explosion guard |
| Parallel width | ≤ 8 | Provider rate limits |
| Nesting depth | ≤ 3 | Debuggability |
| Workflow cost cap | set by plan | Budget as security control |
| Duration | ≤ 15 min synchronous, else async + report | UX honesty |

---

## 8. Visual builder

A builder is Phase 6+ work on the *same* JSON. The DSL is the source of truth; the canvas is a view. Building the
canvas first produces a format nobody can diff, review or test — which is exactly what enterprises refuse to adopt.
