/**
 * The model gateway's public contract. Agent and runtime code depends on these
 * types only — never on a provider SDK or a provider-specific response shape.
 */

export type ChatRole = 'system' | 'user' | 'assistant';

export interface ChatMessage {
  role: ChatRole;
  content: string;
}

export interface ModelProfile {
  name: string;
  /** Provider key, e.g. "scripted" or "openai". */
  provider: string;
  model: string;
  /** Integer paise per million input tokens. Money is never a float. */
  inputPaisePerMTok: number;
  outputPaisePerMTok: number;
  maxOutputTokens: number;
}

export interface TokenUsage {
  inputTokens: number;
  outputTokens: number;
}

export interface CompletionRequest {
  /** Profile name (`fast` | `balanced` | `deep` by default). */
  profile: string;
  messages: ChatMessage[];
  maxOutputTokens?: number;
  timeoutMs?: number;
  /** Aborts the in-flight provider call (lost lease, cancellation). */
  signal?: AbortSignal;
}

export interface CompletionResult {
  text: string;
  usage: TokenUsage;
  profile: string;
  provider: string;
  model: string;
  /** Billing cost in integer paise, rounded up to the next paise. */
  costPaise: number;
  latencyMs: number;
  /** 1 when the first attempt succeeded. */
  attempts: number;
}

export interface ProviderCall {
  profile: ModelProfile;
  messages: ChatMessage[];
  maxOutputTokens: number;
  signal: AbortSignal;
}

export interface ProviderResponse {
  text: string;
  usage: TokenUsage;
  model: string;
}

export interface Provider {
  readonly name: string;
  complete(call: ProviderCall): Promise<ProviderResponse>;
}

export type GatewayErrorCode =
  | 'unknown_profile'
  | 'invalid_request'
  | 'provider_error'
  | 'timeout'
  | 'aborted'
  | 'script_exhausted';

export class GatewayError extends Error {
  readonly code: GatewayErrorCode;
  readonly retryable: boolean;
  readonly status: number | undefined;

  constructor(
    code: GatewayErrorCode,
    message: string,
    options: { retryable?: boolean; status?: number } = {},
  ) {
    super(message);
    this.name = 'GatewayError';
    this.code = code;
    this.retryable = options.retryable ?? false;
    this.status = options.status;
  }
}
