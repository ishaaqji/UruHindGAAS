import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import {
  DEFAULT_PROFILES,
  GatewayError,
  ModelGateway,
  ScriptedProvider,
  costPaise,
} from '@gaas/gateway';

const fast = DEFAULT_PROFILES.fast!;

function gatewayWith(
  turns: ConstructorParameters<typeof ScriptedProvider>[0],
  options: { attempts?: number; timeoutMs?: number } = {},
): { gateway: ModelGateway; provider: ScriptedProvider } {
  const provider = new ScriptedProvider(turns);
  const gateway = new ModelGateway({
    provider,
    attempts: options.attempts ?? 1,
    retryBaseMs: 1,
    ...(options.timeoutMs === undefined ? {} : { timeoutMs: options.timeoutMs }),
  });
  return { gateway, provider };
}

const ask = { profile: 'fast', messages: [{ role: 'user' as const, content: 'hello' }] };

describe('model gateway', () => {
  test('cost is integer paise, rounded up, never free for a real call', () => {
    assert.equal(costPaise({ inputTokens: 0, outputTokens: 0 }, fast), 0);
    assert.equal(costPaise({ inputTokens: 1, outputTokens: 0 }, fast), 1);
    // 1000 input tokens at 2,100 paise / 1M = 2.1 paise -> 3
    assert.equal(costPaise({ inputTokens: 1000, outputTokens: 0 }, fast), 3);
    assert.equal(
      costPaise({ inputTokens: 100, outputTokens: 50 }, fast),
      Math.ceil((100 * fast.inputPaisePerMTok + 50 * fast.outputPaisePerMTok) / 1_000_000),
    );
    assert.ok(Number.isInteger(costPaise({ inputTokens: 12_345, outputTokens: 6_789 }, fast)));
  });

  test('returns text, usage, cost and the attempt count', async () => {
    const { gateway } = gatewayWith([{ text: 'answer', inputTokens: 100, outputTokens: 50 }]);
    const result = await gateway.complete(ask);

    assert.equal(result.text, 'answer');
    assert.deepEqual(result.usage, { inputTokens: 100, outputTokens: 50 });
    assert.equal(result.profile, 'fast');
    assert.equal(result.provider, 'scripted');
    assert.equal(result.costPaise, costPaise(result.usage, fast));
    assert.equal(result.attempts, 1);
  });

  test('retries a retryable provider error and reports the attempts used', async () => {
    const { gateway, provider } = gatewayWith(
      [{ error: { retryable: true, status: 503 } }, { text: 'recovered' }],
      { attempts: 3 },
    );

    const result = await gateway.complete(ask);
    assert.equal(result.text, 'recovered');
    assert.equal(result.attempts, 2);
    assert.equal(provider.calls, 2);
  });

  test('does not retry a non-retryable error', async () => {
    const { gateway, provider } = gatewayWith([{ error: { retryable: false, status: 400 } }], {
      attempts: 3,
    });

    await assert.rejects(
      () => gateway.complete(ask),
      (error: unknown) => {
        assert.ok(error instanceof GatewayError);
        assert.equal(error.code, 'provider_error');
        assert.equal(error.retryable, false);
        return true;
      },
    );
    assert.equal(provider.calls, 1);
  });

  test('an exhausted script is an error, not an empty answer', async () => {
    const { gateway } = gatewayWith([]);
    await assert.rejects(
      () => gateway.complete(ask),
      (error: unknown) => {
        assert.ok(error instanceof GatewayError);
        assert.equal(error.code, 'script_exhausted');
        return true;
      },
    );
  });

  test('enforces the per-call timeout', async () => {
    const { gateway } = gatewayWith([{ delayMs: 250 }], { timeoutMs: 40 });
    await assert.rejects(
      () => gateway.complete(ask),
      (error: unknown) => {
        assert.ok(error instanceof GatewayError);
        assert.equal(error.code, 'timeout');
        assert.equal(error.retryable, false);
        return true;
      },
    );
  });

  test('honours caller cancellation before the provider is called', async () => {
    const { gateway, provider } = gatewayWith([{ text: 'never' }]);
    const controller = new AbortController();
    controller.abort();

    await assert.rejects(
      () => gateway.complete({ ...ask, signal: controller.signal }),
      (error: unknown) => {
        assert.ok(error instanceof GatewayError);
        assert.equal(error.code, 'aborted');
        return true;
      },
    );
    assert.equal(provider.calls, 0);
  });

  test('rejects an unknown profile before calling a provider', async () => {
    const { gateway, provider } = gatewayWith([{ text: 'never' }]);
    await assert.rejects(
      () => gateway.complete({ ...ask, profile: 'nonexistent' }),
      (error: unknown) => {
        assert.ok(error instanceof GatewayError);
        assert.equal(error.code, 'unknown_profile');
        return true;
      },
    );
    assert.equal(provider.calls, 0);
  });
});
