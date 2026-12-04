# 07 — Pricing & Business Model

Status: Phase 0 hypothesis (not validated) · Owner: Founder · Validate in pilot (Phase 4)

Prices below are **hypotheses to test**, not commitments. The structure is the durable part; the numbers are the
experiment.

---

## 1. Cost first, price second

An agent business dies when price is set before unit economics are known. Model cost per completed task (order of
magnitude, to be replaced with measured pilot data):

| Task shape | Steps | Model calls | Est. cost/task |
| --- | --- | --- | --- |
| Single agent, doc-grounded answer | 2–3 | 1–2 | ₹0.3 – ₹1.5 |
| Lead research + qualify (1 lead) | 4–6 | 3–5 | ₹1.5 – ₹6 |
| Content package (script + SEO) | 5–8 | 4–7 | ₹4 – ₹15 |
| Daily batch (25 leads) | 25×(4–6) | 80–140 | ₹40 – ₹150 |

Every plan must survive the **worst** realistic task mix, not the demo mix. If a plan cannot absorb 2× its expected
volume at target gross margin, the plan is wrong — not the customer.

---

## 2. Pricing structure

Hybrid, as in the blueprint: **platform fee + included usage + metered overage**, with a hard budget cap so no
customer ever receives a surprise invoice and no org can burn the platform's margin.

| Plan | Price / month | Included | Overage | Agents | Workflows | Support |
| --- | --- | --- | --- | --- | --- | --- |
| **Starter** | ₹4,999 | 1,000 tasks, ₹1,500 model budget, 2 seats | ₹6 / task | 3 | 2 | Email |
| **Business** | ₹14,999 | 5,000 tasks, ₹5,000 model budget, 8 seats | ₹4 / task | 8 | 10 | Priority |
| **Pro** | ₹39,999 | 20,000 tasks, ₹18,000 model budget, 25 seats | ₹3 / task | Unlimited | Unlimited | Named contact |
| **Enterprise** | Custom | Custom | Custom | Custom | Custom | SLA |

Add-ons: implementation (₹50,000–₹2,00,000 one-time), custom agent build, private cloud, extra integration.

Two mechanics that matter more than the numbers:

1. **Budget cap is a product feature.** Customer sets a monthly ₹ ceiling; the platform pauses rather than overspends.
   This converts the buyer's single biggest fear ("AI will run up a bill") into a checkbox, and it is enforced by the
   same circuit that stops runaway loops ([02 §4](02-architecture.md)).
2. **Overage, not throttling.** Soft cap → notify at 80%, pause at 100%, resume on approval. Never silently degrade
   quality, because a quietly worse agent destroys trust faster than an honest stop.

---

## 3. Margin sketch (Business plan, deliberate pessimism)

| Line | Monthly |
| --- | --- |
| Revenue | ₹14,999 |
| Model + tool cost at 60% of included budget used | ₹3,000 |
| Infra share (DB, queue, storage, observability) | ₹700 |
| Support cost (0.3 FTE / 25 accounts) | ₹1,800 |
| **Gross margin** | **≈ ₹9,500 (63%)** |

Target: ≥ 60% blended gross margin from month 9. Below that, the answer is better agents (fewer steps per task), not
a price rise — step count is the real cost driver and it is an engineering variable.

---

## 4. What the pilot must validate

| Question | Method | Decision it unlocks |
| --- | --- | --- |
| Is the wedge outcome worth ₹15k/month? | Ask price after value is demonstrated, not before | Plan baseline |
| Do they accept metered overage? | Show a real 30-day usage curve | Overage vs flat-tier |
| Which cap do they set? | Watch actual ₹ chosen | Default cap; plan sizing |
| Who approves, and how fast? | Approval turnaround data | SLA design, seat pricing |
| Implementation: fee or free for first 5? | Convert one at stated fee | Services revenue model |
| Churn trigger: accuracy or cost? | Exit interviews | Where to spend engineering |

Pricing experiment rule: change **one** variable per cohort. "Everything is negotiable" produces zero learning, which
is the most expensive outcome of a pilot.

---

## 5. Revenue streams (staged, not all at once)

| Phase | Stream |
| --- | --- |
| Now | Subscription + overage + implementation |
| +6 months | Custom agents, managed AI operations retainer |
| +12 months | Marketplace commission, partner/agency licences |
| Later | Enterprise/private cloud licensing, API usage |

The blueprint lists ten streams; a startup can only operate one per phase. Sequential, each proven before the next.

---

## 6. Positioning rules (non-negotiable)

- **Sell outcomes, never agents.** A price list of "agents" invites comparison with a ₹500 prompt library.
- **Never become an agency.** Agency revenue funds a product roadmap that never ships. Every custom build must
  produce a reusable registry component or it is declined.
- **Never become a chatbot company.** The differentiator is plan → execute → verify → approve → report, and the
  dashboard that proves it.
- **Charge for governance, not tokens.** Tokens are a commodity with a known floor price; verifiable, auditable task
  completion is not.

---

## 7. Moat (what gets hard to copy)

Runtime + workflow engine + tool ecosystem + memory + governance + security + evaluation + billing + industry
packs. Each alone is copyable; the combination, plus the operational data it accumulates (which tasks succeed, which
approvals get rejected, which steps cost what), is not. Model access is not a moat — it is a supplier relationship.
