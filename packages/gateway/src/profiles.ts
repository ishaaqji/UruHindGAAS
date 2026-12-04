import type { ModelProfile, TokenUsage } from './types.js';

/** Paise per million tokens. A 1k-token call on `fast` costs about 2 paise. */
export const DEFAULT_PROFILES: Record<string, ModelProfile> = {
  fast: {
    name: 'fast',
    provider: 'scripted',
    model: 'gaas-fast-1',
    inputPaisePerMTok: 2_100,
    outputPaisePerMTok: 8_400,
    maxOutputTokens: 512,
  },
  balanced: {
    name: 'balanced',
    provider: 'scripted',
    model: 'gaas-balanced-1',
    inputPaisePerMTok: 21_000,
    outputPaisePerMTok: 84_000,
    maxOutputTokens: 1_024,
  },
  deep: {
    name: 'deep',
    provider: 'scripted',
    model: 'gaas-deep-1',
    inputPaisePerMTok: 90_000,
    outputPaisePerMTok: 360_000,
    maxOutputTokens: 2_048,
  },
};

/**
 * Cost in paise. Rounded up, because a call that used a token must never be
 * billed as free, and floats must never be billed at all.
 */
export function costPaise(usage: TokenUsage, profile: ModelProfile): number {
  const raw =
    usage.inputTokens * profile.inputPaisePerMTok + usage.outputTokens * profile.outputPaisePerMTok;
  if (raw <= 0) return 0;
  return Math.max(1, Math.ceil(raw / 1_000_000));
}
