import { DEFAULT_PROFILES, costPaise } from './profiles.js';
import { ScriptedProvider, type ScriptedTurn } from './scripted.js';
import { OpenAiCompatibleProvider } from './http.js';
import {
  GatewayError,
  type CompletionRequest,
  type CompletionResult,
  type ModelProfile,
  type Provider,
} from './types.js';

export * from './types.js';
export { DEFAULT_PROFILES, costPaise } from './profiles.js';
export { ScriptedProvider, type ScriptedTurn } from './scripted.js';
export { OpenAiCompatibleProvider, type OpenAiCompatibleOptions } from './http.js';

export interface GatewayConfig {
  provider: 'scripted' | 'openai';
  script?: readonly ScriptedTurn[];
  openai?: { baseUrl: string; apiKey: string; fetchImpl?: typeof fetch };
  profiles?: Record<string, ModelProfile>;
  /** Total attempts per call, including the first. */
  attempts?: number;
  retryBaseMs?: number;
  timeoutMs?: number;
}

export interface GatewayOptions {
  provider: Provider;
  profiles?: Record<string, ModelProfile>;
  attempts?: number;
  retryBaseMs?: number;
  timeoutMs?: number;
}

export class ModelGateway {
  private readonly profiles: Record<string, ModelProfile>;
  private readonly attempts: number;
  private readonly retryBaseMs: number;
  private readonly timeoutMs: number;

  constructor(private readonly options: GatewayOptions) {
    this.profiles = options.profiles ?? DEFAULT_PROFILES;
    this.attempts = Math.max(1, options.attempts ?? 2);
    this.retryBaseMs = Math.max(0, options.retryBaseMs ?? 25);
    this.timeoutMs = Math.max(1, options.timeoutMs ?? 60_000);
  }

  async complete(request: CompletionRequest): Promise<CompletionResult> {
    const profile = this.profiles[request.profile];
    if (!profile) {
      throw new GatewayError('unknown_profile', `unknown model profile: ${request.profile}`);
    }
    if (request.messages.length === 0) {
      throw new GatewayError('invalid_request', 'at least one message is required');
    }

    const maxOutputTokens = request.maxOutputTokens ?? profile.maxOutputTokens;
    const timeoutMs = request.timeoutMs ?? this.timeoutMs;

    let lastError: GatewayError | null = null;
    for (let attempt = 1; attempt <= this.attempts; attempt += 1) {
      const startedAt = Date.now();
      const controller = new AbortController();
      let timedOut = false;

      const onCallerAbort = (): void => controller.abort();
      if (request.signal) {
        if (request.signal.aborted) throw new GatewayError('aborted', 'call aborted before it started');
        request.signal.addEventListener('abort', onCallerAbort, { once: true });
      }
      const timer = setTimeout(() => {
        timedOut = true;
        controller.abort();
      }, timeoutMs);

      try {
        const response = await this.options.provider.complete({
          profile,
          messages: request.messages,
          maxOutputTokens,
          signal: controller.signal,
        });

        return {
          text: response.text,
          usage: response.usage,
          profile: profile.name,
          provider: profile.provider,
          model: response.model,
          costPaise: costPaise(response.usage, profile),
          latencyMs: Date.now() - startedAt,
          attempts: attempt,
        };
      } catch (error) {
        const failure = this.normalize(error, timedOut, request.signal?.aborted === true);
        lastError = failure;

        // Caller aborts and non-retryable provider errors are final.
        if (!failure.retryable || attempt === this.attempts) throw failure;
        await sleep(this.retryBaseMs * attempt);
      } finally {
        clearTimeout(timer);
        request.signal?.removeEventListener('abort', onCallerAbort);
      }
    }

    throw lastError ?? new GatewayError('provider_error', 'provider call failed');
  }

  private normalize(error: unknown, timedOut: boolean, callerAborted: boolean): GatewayError {
    if (callerAborted) return new GatewayError('aborted', 'call aborted by the caller');
    if (error instanceof GatewayError) {
      return timedOut ? new GatewayError('timeout', `provider call exceeded its deadline`) : error;
    }
    const message = error instanceof Error ? error.message : 'provider call failed';
    return new GatewayError('provider_error', message, { retryable: true });
  }
}

export function createGateway(config: GatewayConfig): ModelGateway {
  let provider: Provider;
  if (config.provider === 'scripted') {
    const script = config.script ?? [];
    if (script.length === 0) {
      throw new Error('the scripted provider needs at least one scripted turn');
    }
    provider = new ScriptedProvider(script);
  } else {
    if (!config.openai) throw new Error('openai provider selected without a base URL and key');
    provider = new OpenAiCompatibleProvider(config.openai);
  }

  return new ModelGateway({
    provider,
    ...(config.profiles === undefined ? {} : { profiles: config.profiles }),
    ...(config.attempts === undefined ? {} : { attempts: config.attempts }),
    ...(config.retryBaseMs === undefined ? {} : { retryBaseMs: config.retryBaseMs }),
    ...(config.timeoutMs === undefined ? {} : { timeoutMs: config.timeoutMs }),
  });
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
