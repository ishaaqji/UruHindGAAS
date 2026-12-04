import type { ChatRole, CompletionRequest, CompletionResult } from '@gaas/gateway';
import { EngineError } from '@gaas/agent-contracts';
import type { Logger } from '@gaas/shared';

/**
 * ModelRouter adapter. It routes model steps through the in-house gateway:
 * provider-agnostic, no SDK in agent code, integer-paise cost, retries,
 * timeout, and cancellation honoured.
 */
export class ModelAdapter {
  private readonly gateway: { complete(request: CompletionRequest): Promise<CompletionResult> };
  private readonly logger: Logger;

  constructor(gateway: { complete(request: CompletionRequest): Promise<CompletionResult> }, logger: Logger) {
    this.gateway = gateway;
    this.logger = logger;
  }

  static create(config: { gateway: { complete(request: CompletionRequest): Promise<CompletionResult> }; logger: Logger }): ModelAdapter {
    return new ModelAdapter(config.gateway, config.logger);
  }

  async call(call: { toolCode: string; args: Record<string, unknown> }): Promise<{ output: unknown; tokensIn: number; tokensOut: number; costPaise: number; latencyMs: number }> {
    if (call.toolCode !== 'model.complete') {
      throw new EngineError('invalid_request', `unknown model adapter tool: ${call.toolCode}`);
    }
    const { profile, messages } = call.args as { profile: string; messages?: Array<{ role: string; content: string }> };
    if (!profile) throw new EngineError('invalid_request', 'model.step requires a profile');

    this.logger.debug('model.adapter.call', { tool: call.toolCode, profile, messages: messages?.length ?? 0 });

    const request: CompletionRequest = {
      profile,
      messages: messages?.map((m) => ({ role: m.role as ChatRole, content: m.content })) ?? [],
    };

    const result: CompletionResult = await this.gateway.complete(request);

    this.logger.info('model.adapter.result', {
      profile,
      tokensIn: result.usage.inputTokens,
      tokensOut: result.usage.outputTokens,
      costPaise: result.costPaise,
      latencyMs: result.latencyMs,
      attempts: result.attempts,
    });

    return {
      output: { text: result.text, usage: result.usage, costPaise: result.costPaise },
      tokensIn: result.usage.inputTokens,
      tokensOut: result.usage.outputTokens,
      costPaise: result.costPaise,
      latencyMs: result.latencyMs,
    };
  }
}
