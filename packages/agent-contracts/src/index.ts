// Agent engine contracts. Runtime and adapter code depends on these types only;
// nothing here is coupled to Postgres, a provider SDK, or the model gateway.
export {
  EngineError,
  type AgentSpec,
  type StepDef,
  type Plan,
  type ToolDef,
  type ToolCall,
  type ApprovalGate,
  type ApprovalDecision,
  type ApprovalAction,
  type Budget,
  type RunStatus,
  type TaskState,
  type TaskSnapshot,
  type ActionResult,
  type StepFailure,
  type ErrorCode,
  type ToolAdapter,
  DEFAULT_BUDGET,
} from './types.js';

