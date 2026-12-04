/**
 * Agent Engine — core contracts.
 *
 * This module is the platform's execution contract. It deliberately imports
 * nothing from the runtime, the gateway, or the database adapters. Adapters
 * (tool/MCP and model router) plug in through these shapes, and the engine
 * never imports a provider SDK or a provider-specific response shape.
 */

import type { ChatMessage } from '@gaas/gateway';

/** Agent identity resolved by the registry, never passed in from callers. */
export interface AgentSpec {
  /** Immutable version pin: a run always pins agent_version_id. */
  id: string;
  version: string;
  purpose: string;
  model: { profile: string; temperature?: number; maxOutputTokens?: number };
  instructions: string;
  /** JSON Schema the step output must validate against before it is accepted. */
  inputSchema?: Record<string, unknown>;
  outputSchema?: Record<string, unknown>;
  /** Declared capabilities; the engine refuses steps whose tool is not declared. */
  tools: Array<{ tool: string; scopes: string[] }>;
  /** Permitted knowledge tags; retrieval filters on these. */
  knowledgeTags?: string[];
  /** Never-execute tools: deny wins over every allow. */
  denyTools?: string[];
  /** Opaque handles only; never plaintext secrets in a prompt or a log. */
  credentials: string[];
  budget: { maxSteps?: number; maxCostPaise?: number; maxDurationMs?: number };
  risk: { level: 'low' | 'medium' | 'high'; approvalRequired?: string[] };
  guardrails: Array<'cite_sources' | 'no_pii_in_logs' | 'refuse_without_source' | 'never_execute_unapproved'>;
}

/** One unit of work the engine is asked to run. */
export interface StepDef {
  seq: number;
  kind: 'model' | 'tool' | 'verify' | 'approval';
  /** Tool step: resolved to a ToolDef by the engine before invocation. */
  tool?: string;
  /** Explicit prompt/messages override; falls back to the agent spec. */
  messages?: ChatMessage[];
  /** Tool/MCP args; resolved by the tool adapter. */
  args?: Record<string, unknown>;
  /** For verify steps: the assertion expression (whitelisted JSONPath-lite). */
  assertion?: string;
  id: string;
  outputSchema?: Record<string, unknown>;
}

/** A fully resolved, typed plan the orchestrator walks step by step. */
export interface Plan {
  agent: string;
  version: string;
  spec: AgentSpec;
  steps: StepDef[];
  /** Approval gates the platform requires before any sensitive step may run. */
  approvalGates: ApprovalGate[];
  /** Budget envelope for this run; may differ from the org plan. */
  budget: Budget;
}

/** A declared tool in the agent's tool catalogue. */
export interface ToolDef {
  code: string;
  name: string;
  kind: 'native' | 'mcp' | 'http';
  /** Scope strings the tool checks against the agent's declared tool scopes. */
  scopes: string[];
  description: string;
  /** Structured error shape the adapter promises on failure. */
  errorSchema?: Record<string, unknown>;
}

/**
 * Not-yet-approved work the engine must not execute. The task is paused and
 * resumed deterministically from this gate once a decision lands.
 */
export interface ApprovalGate {
  stepId: string;
  toolCode: string;
  actionHash: string;
  riskLevel: 'low' | 'medium' | 'high';
  /** The frozen payload the approver saw. */
  action: Record<string, unknown>;
}

/** A decision on a pending approval. */
export interface ApprovalDecision {
  gateStepId: string;
  approved: boolean;
  decidedBy: string;
  note?: string;
}

/** Exact action mutation performed on behalf of the user. */
export interface ApprovalAction {
  actionHash: string;
  approved: boolean;
  decidedBy: string;
  note?: string;
  decidedAt: Date;
}

/**
 * Budget envelope. Money is integer paise; time is wall clock in ms.
 * Caps are enforced BEFORE each step, never silently after the fact.
 */
export interface Budget {
  maxSteps?: number;
  maxCostPaise?: number;
  maxDurationMs?: number;
}

export const DEFAULT_BUDGET: Budget = {
  maxSteps: 12,
  maxCostPaise: 5000,
  maxDurationMs: 60_000,
};

/** Every state the engine may stop at; persisted as the single source of truth. */
export type RunStatus = 'queued' | 'running' | 'succeeded' | 'failed' | 'paused' | 'needs_human' | 'rejected' | 'cancelled';

export type TaskState =
  | 'queued'
  | 'running'
  | 'paused'
  | 'succeeded'
  | 'failed'
  | 'cancelled'
  | 'needs_human'
  | 'rejected';

export interface TaskSnapshot {
  status: TaskState;
  attempt: number;
  startedAt: Date | null;
  /** Wall-clock the run has already spent in working steps. */
  activeMs: number;
  steps: Array<{
    seq: number;
    status: 'pending' | 'running' | 'succeeded' | 'failed';
    attempt: number;
    costPaise: number;
  }>;
  usage: { modelCalls: number; totalCostPaise: number };
}

/** Result of attempting an action: always carry a code the caller can branch on. */
export interface ActionResult<T> {
  ok: boolean;
  value?: T;
  error?: StepFailure;
}

export interface StepFailure {
  code: ErrorCode;
  message: string;
  /** True when the caller may retry the same step once. */
  retryable: boolean;
  /** Provider/status the step is mapped to for metering. */
  callStatus?: 'succeeded' | 'failed' | 'timeout' | 'blocked';
}

export const ErrorCode = ['invalid_request', 'not_found', 'unauthorized', 'insufficient_permission', 'policy_violation', 'budget_exceeded', 'timeout', 'aborted', 'step_failed', 'provider_error', 'tool_unavailable', 'internal_error'] as const;

export type ErrorCode = (typeof ErrorCode)[number];

export class EngineError extends Error {
  readonly code: ErrorCode;
  readonly status: number;
  readonly details?: unknown;

  constructor(code: ErrorCode, message: string, options: { status?: number; details?: unknown } = {}) {
    super(message);
    this.name = 'EngineError';
    this.code = code;
    this.status = options.status ?? 500;
    this.details = options.details;
  }
}

/** One call into a tool adapter; the engine never decodes a provider body here. */
export interface ToolCall {
  toolCode: string;
  args: Record<string, unknown>;
  /** Opaque handle, never a plaintext secret. */
  credentialHandle: string;
  signal: AbortSignal;
}

/** The adapter contract. Two implementations this phase: ModelRouter, Tool/MCP. */
export interface ToolAdapter {
  name: string;
  call(call: ToolCall): Promise<{
    output: unknown;
    tokensIn: number;
    tokensOut: number;
    costPaise: number;
    latencyMs: number;
  }>;
}
