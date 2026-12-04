import { GatewayError, type ModelProfile, type Provider, type ProviderCall, type ProviderResponse } from './types.js';

/**
 * A scripted provider: deterministic, offline, and able to simulate a slow or
 * failing provider. Tests use it to drive a five-step run and to hold a call
 * open long enough to kill the worker mid-step.
 */
export interface ScriptedTurn {
  text?: string;
  inputTokens?: number;
  outputTokens?: number;
  delayMs?: number;
  error?: { message?: string; status?: number; retryable?: boolean };
}

export class ScriptedProvider implements Provider {
  readonly name = 'scripted';
  private next = 0;

  constructor(private readonly turns: readonly ScriptedTurn[]) {}

  /** Number of calls started (including failed ones). */
  get calls(): number {
    return this.next;
  }

  async complete(call: ProviderCall): Promise<ProviderResponse> {
    const turn = this.turns[this.next];
    this.next += 1;
    if (!turn) {
      throw new GatewayError('script_exhausted', 'no scripted response left for this call');
    }

    if (turn.delayMs !== undefined && turn.delayMs > 0) {
      await delay(turn.delayMs, call.signal);
    }

    if (turn.error) {
      throw new GatewayError('provider_error', turn.error.message ?? 'scripted provider error', {
        retryable: turn.error.retryable ?? false,
        status: turn.error.status,
      });
    }

    return {
      text: turn.text ?? `scripted response ${this.next}`,
      usage: {
        inputTokens: turn.inputTokens ?? 12,
        outputTokens: turn.outputTokens ?? 8,
      },
      model: modelFor(call.profile),
    };
  }
}

function modelFor(profile: ModelProfile): string {
  return profile.provider === 'scripted' ? `scripted-${profile.name}` : profile.model;
}

function delay(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(new GatewayError('aborted', 'call aborted before it started'));
      return;
    }
    const onAbort = (): void => {
      clearTimeout(timer);
      reject(new GatewayError('aborted', 'call aborted'));
    };
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    signal.addEventListener('abort', onAbort, { once: true });
  });
}
