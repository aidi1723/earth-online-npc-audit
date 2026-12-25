import type { z } from 'zod';

export interface LlmClientConfig {
  baseUrl: string;
  apiKey?: string;
  model: string;
  proxyUrl?: string;
  temperature?: number;
  timeoutMs?: number;
  fetcher?: typeof fetch;
}

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface StructuredLlmClient {
  completeJson<T>(
    stage: string,
    messages: ChatMessage[],
    schema: z.ZodType<T, z.ZodTypeDef, unknown>
  ): Promise<T>;
}

/**
 * Extract JSON payload even if an LLM wraps it in ```json fences or extra prose.
 */
export function extractJsonText(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    return trimmed;
  }

  const fenceMatch = /```(?:json)?\s*([\s\S]*?)```/i.exec(trimmed);
  if (fenceMatch && fenceMatch[1]) {
    return fenceMatch[1].trim();
  }

  const firstBrace = trimmed.indexOf('{');
  const lastBrace = trimmed.lastIndexOf('}');
  if (firstBrace >= 0 && lastBrace > firstBrace) {
    return trimmed.slice(firstBrace, lastBrace + 1);
  }

  return trimmed;
}

function normalizeEndpoint(baseUrl: string): string {
  const cleaned = baseUrl.trim().replace(/\/+$/, '');
  if (cleaned.endsWith('/chat/completions')) return cleaned;
  return `${cleaned}/chat/completions`;
}

export class OpenAICompatibleClient implements StructuredLlmClient {
  private readonly baseUrl: string;
  private readonly apiKey: string;
  private readonly model: string;
  private readonly proxyUrl?: string;
  private readonly temperature: number;
  private readonly timeoutMs: number;
  private readonly fetcher: typeof fetch;

  constructor(config: LlmClientConfig) {
    this.baseUrl = config.baseUrl;
    this.apiKey = config.apiKey?.trim() ?? '';
    this.model = config.model.trim();
    this.proxyUrl = config.proxyUrl;
    this.temperature = config.temperature ?? 0.2;
    this.timeoutMs = config.timeoutMs ?? 60_000;
    this.fetcher = config.fetcher ?? fetch;
  }

  private async requestChat(messages: ChatMessage[], useJsonFormat = true): Promise<string> {
    const endpoint = normalizeEndpoint(this.baseUrl);
    const body: Record<string, unknown> = {
      model: this.model,
      messages,
      temperature: this.temperature
    };
    if (useJsonFormat) {
      body.response_format = { type: 'json_object' };
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);

    try {
      let res: Response;
      if (this.proxyUrl) {
        res = await this.fetcher(this.proxyUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            baseUrl: endpoint,
            apiKey: this.apiKey,
            body
          }),
          signal: controller.signal
        });
      } else {
        const headers: Record<string, string> = {
          'Content-Type': 'application/json'
        };
        if (this.apiKey) {
          headers.Authorization = `Bearer ${this.apiKey}`;
        }
        res = await this.fetcher(endpoint, {
          method: 'POST',
          headers,
          body: JSON.stringify(body),
          signal: controller.signal
        });
      }

      if (!res.ok) {
        // Fallback automatically for reasoning / OpenAI-compatible models that reject response_format
        if (res.status === 400 && useJsonFormat) {
          clearTimeout(timer);
          return this.requestChat(messages, false);
        }
        const errText = await res.text().catch(() => '');
        throw new Error(
          `LLM 请求失败（HTTP ${res.status}）: ${errText.slice(0, 240)}`
        );
      }

      const data = (await res.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      const content = data.choices?.[0]?.message?.content;
      if (!content || typeof content !== 'string') {
        throw new Error('LLM 返回内容为空或缺少 choices[0].message.content');
      }
      return content;
    } finally {
      clearTimeout(timer);
    }
  }

  async completeJson<T>(
    stage: string,
    messages: ChatMessage[],
    schema: z.ZodType<T, z.ZodTypeDef, unknown>
  ): Promise<T> {
    const rawFirst = await this.requestChat(messages);
    try {
      const jsonText = extractJsonText(rawFirst);
      const parsed = JSON.parse(jsonText) as unknown;
      return schema.parse(parsed);
    } catch (firstErr) {
      const reason = firstErr instanceof Error ? firstErr.message : String(firstErr);
      const retryMessages: ChatMessage[] = [
        ...messages,
        { role: 'assistant', content: rawFirst.slice(0, 2000) },
        {
          role: 'user',
          content: `上一轮 JSON 输出在阶段 [${stage}] 校验失败：${reason}。请严格仅输出合法 JSON 对象，不要包含解释性文字或 Markdown 代码块。`
        }
      ];
      const rawRetry = await this.requestChat(retryMessages);
      const jsonText = extractJsonText(rawRetry);
      const parsed = JSON.parse(jsonText) as unknown;
      return schema.parse(parsed);
    }
  }
}
