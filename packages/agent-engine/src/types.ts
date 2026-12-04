/**
 * Agent Engine — internal types.
 *
 * This module is the execution core. It depends on the platform contracts
 * (`@gaas/agent-contracts`) and the model gateway (`@gaas/gateway`), plus the
 * shared logger. It imports no provider SDK and no database adapter.
 */
export type {
  AgentSpec,
  StepDef,
  Plan,
  ToolDef,
  ToolCall,
  ApprovalGate,
  ApprovalDecision,
  ApprovalAction,
  Budget,
  TaskState,
  TaskSnapshot,
  ActionResult,
  StepFailure,
  ErrorCode,
} from '@gaas/agent-contracts';
export { DEFAULT_BUDGET } from '@gaas/agent-contracts';
export type { CompletionRequest, CompletionResult } from '@gaas/gateway';
