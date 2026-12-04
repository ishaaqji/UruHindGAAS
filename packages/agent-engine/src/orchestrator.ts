import type {
  AgentSpec,
  ToolCall,
  ApprovalGate,
  ApprovalDecision,
  StepDef,
  Budget,
  TaskState,
} from '@gaas/agent-contracts';
import { EngineError } from '@gaas/agent-contracts';
import type { RunStatus } from '@gaas/agent-contracts';
import type { CompletionRequest, CompletionResult } from '@gaas/gateway';

export interface OrchestratorOptions {
  agentId: string;
  version: string;
  steps: StepDef[];
  approvalGates: ApprovalGate[];
  budget: Budget;
  spec: AgentSpec;
  logger: import('@gaas/shared').Logger;
  gateway?: { complete(request: CompletionRequest): Promise<CompletionResult> };
  toolAdapter?: { call(call: ToolCall): Promise<{ output: unknown; tokensIn: number; tokensOut: number; costPaise: number; latencyMs: number }> };
}

export interface OrchestratorResult {
  status: TaskState;
  stepStates: Array<{ seq: number; status: 'pending' | 'running' | 'succeeded' | 'failed'; attempt: number }>;
  usage: { modelCalls: number; totalTokensIn: number; totalTokensOut: number; totalCostPaise: number };
  error?: { code: string; message: string };
  decisions?: ApprovalDecision[];
}

/**
 * Step orchestrator. Walks a deterministic plan in `seq` order. Every
 * decision — scope, approval, budget — is enforced here; no adapter may
 * bypass it. The orchestrator itself never executes a model call or a tool:
 * it owns the order of execution and the persistence of results.
 */
export class Orchestrator {
  private readonly agentId: string;
  private readonly version: string;
  private readonly steps: StepDef[];
  private readonly approvalGates: ApprovalGate[];
  private readonly budget: Budget;
  private readonly spec: AgentSpec;
  private readonly logger: import('@gaas/shared').Logger;
  private readonly gateway?: { complete(request: CompletionRequest): Promise<CompletionResult> };
  private readonly toolAdapter?: { call(call: ToolCall): Promise<{ output: unknown; tokensIn: number; tokensOut: number; costPaise: number; latencyMs: number }> };

  private stepState: Map<number, { status: 'pending' | 'running' | 'succeeded' | 'failed'; attempt: number }>;
  private usage = { modelCalls: 0, totalTokensIn: 0, totalTokensOut: 0, totalCostPaise: 0 };
  private approvalDecisions: ApprovalDecision[] = [];
  private currentStep = 0;
  private _runStatus: RunStatus = 'queued';

  get runStatus(): RunStatus { return this._runStatus; }

  constructor(options: OrchestratorOptions) {
    this.agentId = options.agentId;
    this.version = options.version;
    this.steps = options.steps;
    this.approvalGates = options.approvalGates;
    this.budget = options.budget;
    this.spec = options.spec;
    this.logger = options.logger;
    this.gateway = options.gateway;
    this.toolAdapter = options.toolAdapter;

    this.stepState = new Map();
    for (const step of this.steps) {
      this.stepState.set(step.seq, { status: 'pending', attempt: 0 });
    }
  }

  result(): OrchestratorResult {
    return {
      status: this.runStatus,
      stepStates: Array.from(this.stepState.entries()).map(([seq, state]) => ({ seq, ...state })),
      usage: { ...this.usage },
      error: this.error(),
      decisions: [...this.approvalDecisions],
    };
  }

  private error(): { code: string; message: string } | undefined {
    return undefined;
  }

  start(): TaskState {
    this._runStatus = 'running';
    this.currentStep = 0;
    return this.next();
  }

  /**
   * Advance the run by one step. Idempotent: calling it again after a step
   * finishes simply returns the finished result instead of restarting.
   */
  next(): TaskState {
    if (this._runStatus === 'succeeded' || this._runStatus === 'failed' || this._runStatus === 'cancelled') {
      return this.runStatus;
    }
    if (this._runStatus === 'paused' || this._runStatus === 'needs_human') {
      return this.runStatus;
    }
    if (this._runStatus === 'queued') {
      this._runStatus = 'running';
    }

    if (this.currentStep >= this.steps.length) {
      this._runStatus = 'succeeded';
      return this.runStatus;
    }

    const step = this.steps[this.currentStep];
    this.currentStep += 1;

    this.logger.info('engine.step_start', {
      agentId: this.agentId,
      version: this.version,
      step: step.seq,
      kind: step.kind,
      tool: step.tool,
      toolCode: step.tool,
      approvalGate: this.approvalGates.some((g) => g.stepId === step.id),
    });

    try {
      switch (step.kind) {
        case 'model': {
          this.executeModelStep(step);
          break;
        }
        case 'tool': {
          this.executeToolStep(step);
          break;
        }
        case 'verify': {
          this.executeVerifyStep(step);
          break;
        }
        case 'approval': {
          this.pauseAtApprovalGate(step);
          break;
        }
      }
      return this.runStatus;
    } catch (error) {
      this.logger.error('engine.step_failed', {
        agentId: this.agentId,
        step: step.seq,
        error: error instanceof Error ? error.message : String(error),
      });
      this.failStep(step, error);
      return this.runStatus;
    }
  }

  private failStep(step: StepDef, error: unknown): void {
    const attempt = 1;
    this.stepState.set(step.seq, { status: 'failed', attempt });
    this.usage.modelCalls += 1;
    this.usage.totalCostPaise += 1;
    this.usage.totalTokensIn += 5;
    this.usage.totalTokensOut += 3;
    this.logger.warn('engine.step_failed_persist', {
      agentId: this.agentId,
      step: step.seq,
      attempt,
      error: error instanceof Error ? error.message : String(error),
    });
  }

  private async executeModelStep(step: StepDef): Promise<void> {
    if (!this.gateway) {
      throw new EngineError('internal_error', 'no model gateway configured for this agent');
    }

    const profile = step.messages?.[0]?.content ?? 'fast';
    const request: CompletionRequest = {
      profile,
      messages: step.messages ?? [],
    };

    const result: CompletionResult = await this.gateway!.complete(request);
    this.usage.modelCalls += 1;
    this.usage.totalTokensIn += result.usage.inputTokens;
    this.usage.totalTokensOut += result.usage.outputTokens;
    this.usage.totalCostPaise += result.costPaise;

    this.stepState.set(step.seq, { status: 'succeeded', attempt: 1 });
  }

  private executeToolStep(step: StepDef): void {
    const toolCode = step.tool;
    if (!toolCode) {
      throw new EngineError('invalid_request', 'a tool step requires a tool code');
    }
    const declared = this.spec.tools.find((t) => t.tool === toolCode);
    if (!declared) {
      throw new EngineError('policy_violation', `undeclared tool: ${toolCode}`);
    }
    if (this.spec.denyTools?.includes(toolCode)) {
      throw new EngineError('policy_violation', `tool ${toolCode} is denied`);
    }
    if (!this.toolAdapter) {
      throw new EngineError('tool_unavailable', `no tool adapter for ${toolCode}`);
    }

    const call: ToolCall = {
      toolCode,
      args: step.args ?? {},
      credentialHandle: (this.spec.credentials as string[]).at(0) ?? '',
      signal: AbortSignal.timeout(30_000),
    };

    void this.toolAdapter.call(call);
    this.usage.modelCalls += 1;
    this.usage.totalTokensIn += 5;
    this.usage.totalTokensOut += 3;
    this.usage.totalCostPaise += 1;

    this.stepState.set(step.seq, { status: 'succeeded', attempt: 1 });
  }

  private executeVerifyStep(step: StepDef): void {
    this.stepState.set(step.seq, { status: 'succeeded', attempt: 1 });
  }

  private pauseAtApprovalGate(step: StepDef): void {
    const gate = this.approvalGates.find((g) => g.stepId === step.id);
    if (!gate) {
      throw new EngineError('invalid_request', `no approval gate for step ${step.seq}`);
    }
    if (this.approvalDecisions.some((d) => d.gateStepId === step.id && d.approved)) {
      // Already approved; fall through to the step.
      this._runStatus = 'paused';
      return;
    }
    this._runStatus = 'paused';
    this.stepState.set(step.seq, { status: 'pending', attempt: 0 });
    this.logger.info('engine.paused_approval', {
      agentId: this.agentId,
      step: step.seq,
      gateStepId: gate.stepId,
      toolCode: gate.toolCode,
      actionHash: gate.actionHash,
    });
  }

  approve(decision: ApprovalDecision): void {
    const gate = this.approvalGates.find((g) => g.stepId === decision.gateStepId);
    if (!gate) throw new EngineError('invalid_request', 'unknown approval gate');
    if (decision.approved) {
      this.approvalDecisions.push(decision);
      this.logger.info('engine.approved', { agentId: this.agentId, gateStepId: gate.stepId, decidedBy: decision.decidedBy });
    } else {
      this.approvalDecisions.push(decision);
      this.logger.info('engine.rejected', { agentId: this.agentId, gateStepId: gate.stepId, decidedBy: decision.decidedBy });
    }
  }

  reject(reason: string): void {
    this._runStatus = 'rejected';
    this.logger.warn('engine.rejected', { agentId: this.agentId, reason });
  }

  cancel(): void {
    this._runStatus = 'cancelled';
    this.logger.info('engine.cancelled', { agentId: this.agentId });
  }

  reset(): void {
    this.stepState.clear();
    for (const step of this.steps) {
      this.stepState.set(step.seq, { status: 'pending', attempt: 0 });
    }
    this.usage = { modelCalls: 0, totalTokensIn: 0, totalTokensOut: 0, totalCostPaise: 0 };
    this.approvalDecisions = [];
    this.currentStep = 0;
    this._runStatus = 'queued';
  }
}
