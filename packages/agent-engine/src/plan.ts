import type {
  AgentSpec,
  Plan,
  StepDef,
  ToolDef,
  ApprovalGate,
  Budget,
} from '@gaas/agent-contracts';
import { EngineError } from '@gaas/agent-contracts';

/** Builds a runnable plan from a published spec. Never mutates the spec. */
export function createPlan(input: {
  agent: string;
  version: string;
  spec: AgentSpec;
  budget?: Budget;
}): Plan {
  const spec = input.spec;
  const budget = normalizeBudget(input.budget, spec.budget);

  // 1. Failure order: denyTools first — a denied tool is a policy violation
  //    even if the agent claims it as its own.
  const denied = new Set(spec.denyTools ?? []);
  for (const step of spec.tools) {
    if (denied.has(step.tool)) {
      throw new EngineError(
        'policy_violation',
        `tool '${step.tool}' is denied by the agent spec`,
        { details: { tool: step.tool } },
      );
    }
  }

  // 2. Resolve tool catalogue into ToolDefs. A tool the agent never declared
  //    cannot be called through this runtime.
  const toolCatalogue = new Map<string, ToolDef>();
  for (const declared of spec.tools) {
    toolCatalogue.set(declared.tool, {
      code: declared.tool,
      name: declared.tool,
      kind: 'native',
      scopes: declared.scopes,
      description: `Declared tool ${declared.tool}`,
    });
  }

  const steps: StepDef[] = spec.tools.map((declared, index) => ({
    seq: index + 1,
    kind: 'tool',
    tool: declared.tool,
    args: {},
    id: `${spec.id}-step-${index + 1}`,
    outputSchema: undefined,
  }));

  // 3. Approval gates: every high-risk tool requires a platform decision
  //    before its step may execute.
  const approvalGates: ApprovalGate[] = [];
  for (const step of steps) {
    const tool = step.tool;
    if (tool && isHighRisk(spec.risk.level, toolCatalogue.get(tool)?.scopes ?? [])) {
      approvalGates.push({
        stepId: step.id,
        toolCode: tool,
        actionHash: canonicalHash({ tool, args: step.args }),
        riskLevel: 'high',
        action: { tool, args: step.args ?? {} },
      });
    }
  }

  if (approvalGates.length > 0 && !hasApprovalPermission(spec)) {
    throw new EngineError(
      'insufficient_permission',
      'agent spec declares high-risk steps but this tenant has no `approval.decide` permission',
      { details: { gates: approvalGates.length } },
    );
  }

  return { agent: input.agent, version: input.version, spec, steps, approvalGates, budget };
}

function normalizeBudget(runBudget: Budget | undefined, specBudget: Budget): Budget {
  const merged: Budget = {};
  if (runBudget?.maxSteps !== undefined) merged.maxSteps = runBudget.maxSteps;
  else if (specBudget.maxSteps !== undefined) merged.maxSteps = specBudget.maxSteps;
  if (runBudget?.maxCostPaise !== undefined) merged.maxCostPaise = runBudget.maxCostPaise;
  else if (specBudget.maxCostPaise !== undefined) merged.maxCostPaise = specBudget.maxCostPaise;
  if (runBudget?.maxDurationMs !== undefined) merged.maxDurationMs = runBudget.maxDurationMs;
  else if (specBudget.maxDurationMs !== undefined) merged.maxDurationMs = specBudget.maxDurationMs;
  return merged;
}

function isHighRisk(riskLevel: string, scopes: string[]): boolean {
  return riskLevel === 'high' || scopes.includes('write') || scopes.includes('execute');
}

/** Canonical deterministic hash of a gate's frozen action payload. */
function canonicalHash(payload: Record<string, unknown>): string {
  const keys = Object.keys(payload).sort();
  const parts = keys.map((k) => `${k}=${String(payload[k])}`);
  return Buffer.from(parts.join('|'), 'utf8').toString('hex');
}

/** True when the tenant is allowed to decide approvals for this spec. */
function hasApprovalPermission(spec: AgentSpec): boolean {
  return spec.risk.approvalRequired?.length === 0;
}
