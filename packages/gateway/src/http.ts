import {
  GatewayError,
  type Provider,
  type ProviderCall,
  type ProviderResponse,
} from './types.js';

/**
 * OpenAI-compatible chat-completions provider. Deliberately built on `fetch`:
 * the runtime never imports a provider SDK, so switching providers is a config
 * change rather than a code change (docs/02 §5, AD-7).
 */
export interface OpenAiCompatibleOptions {
  baseUrl: string;
  apiKey: string;
  fetchImpl?: typeof fetch;
}

interface ChatCompletionBody {
  model?: string;
  choices?: Array<{ message?: { content?: string | null } }>;
  usage?: { prompt_tokens?: number; completion_tokens?: number };
}

export class OpenAiCompatibleProvider implements Provider {
  readonly name = 'openai';
  private readonly fetchImpl: typeof fetch;

  constructor(private readonly options: OpenAiCompatibleOptions) {
    this.fetchImpl = options.fetchImpl ?? fetch;
  }

  async complete(call: ProviderCall): Promise<ProviderResponse> {
    const url = `${this.options.baseUrl.replace(/\/+$/, '')}/chat/completions`;
    const response = await this.fetchImpl(url, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${this.options.apiKey}`,
      },
      body: JSON.stringify({
        model: call.profile.model,
        messages: call.messages,
        max_tokens: call.maxOutputTokens,
      }),
      signal: call.signal,
    });

    if (!response.ok) {
      // The status is safe to keep; the body may echo the prompt, so it is not.
      throw new GatewayError(
        'provider_error',
        `provider responded ${response.status}`,
        { status: response.status, retryable: response.status === 429 || response.status >= 500 },
      );
    }

    const body = (await response.json()) as ChatCompletionBody;
    const text = body.choices?.[0]?.message?.content ?? '';
    return {
      text,
      usage: {
        inputTokens: body.usage?.prompt_tokens ?? 0,
        outputTokens: body.usage?.completion_tokens ?? 0,
      },
      model: body.model ?? call.profile.model,
    };
  }
}
