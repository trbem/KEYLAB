/**
 * OpenAI 兼容接口配置。
 * 只支持标准的 /v1/chat/completions 形态，便于对接 OpenAI、DeepSeek、Moonshot、
 * 通义、vLLM、Ollama(OpenAI 兼容层) 等任意兼容端点。
 * 密钥仅存在于服务端环境变量，永不下发到浏览器。
 */
export type AssistantModelConfig = {
  baseUrl: string;
  apiKey: string;
  model: string;
  temperature: number;
  maxTokens: number;
};

const DEFAULT_BASE_URL = "https://api.openai.com/v1";
const DEFAULT_MODEL = "gpt-4o-mini";

function env(name: string): string {
  const value = process.env[name];
  return typeof value === "string" ? value.trim() : "";
}

/** 读取配置；缺少 key 时返回 null，调用方必须退回规则解析。 */
export function readAssistantConfig(): AssistantModelConfig | null {
  const apiKey = env("KEYLAB_ASSISTANT_API_KEY");
  if (!apiKey) return null;
  const rawBase = env("KEYLAB_ASSISTANT_BASE_URL") || DEFAULT_BASE_URL;
  // 仅接受 http(s)，且不接受内嵌账号密码，避免把凭据写进 URL。
  let baseUrl: string;
  try {
    const parsed = new URL(rawBase);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null;
    if (parsed.username || parsed.password) return null;
    baseUrl = parsed.href.replace(/\/+$/, "");
  } catch {
    return null;
  }
  const temperature = Number(env("KEYLAB_ASSISTANT_TEMPERATURE") || "0.2");
  const maxTokens = Number(env("KEYLAB_ASSISTANT_MAX_TOKENS") || "700");
  return {
    baseUrl,
    apiKey,
    model: env("KEYLAB_ASSISTANT_MODEL") || DEFAULT_MODEL,
    temperature: Number.isFinite(temperature) ? Math.min(Math.max(temperature, 0), 1) : 0.2,
    maxTokens: Number.isFinite(maxTokens) ? Math.min(Math.max(maxTokens, 128), 2000) : 700,
  };
}

export type ChatMessage = { role: "system" | "user" | "assistant"; content: string };

type ChatResponse = {
  choices?: { message?: { content?: string | null } }[];
  error?: { message?: string };
};

export type ChatOutcome =
  | { ok: true; content: string }
  | { ok: false; code: "unconfigured" | "timeout" | "http" | "shape" | "network"; detail?: string };

/**
 * 单次非流式调用。故意不重试、不流式：
 * 意图解析和解释生成都必须一次性拿到完整 JSON，重试会放大延迟与成本。
 */
export async function chatComplete(config: AssistantModelConfig, messages: ChatMessage[], timeoutMs = 20000): Promise<ChatOutcome> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(`${config.baseUrl}/chat/completions`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${config.apiKey}` },
      body: JSON.stringify({
        model: config.model,
        messages,
        temperature: config.temperature,
        max_tokens: config.maxTokens,
        stream: false,
      }),
      signal: controller.signal,
      cache: "no-store",
    });
    if (!response.ok) {
      return { ok: false, code: "http", detail: `upstream ${response.status}` };
    }
    const data = (await response.json()) as ChatResponse;
    if (data.error?.message) return { ok: false, code: "http", detail: data.error.message.slice(0, 200) };
    const content = data.choices?.[0]?.message?.content;
    if (typeof content !== "string" || !content.trim()) return { ok: false, code: "shape" };
    return { ok: true, content };
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") return { ok: false, code: "timeout" };
    return { ok: false, code: "network", detail: error instanceof Error ? error.message.slice(0, 120) : undefined };
  } finally {
    clearTimeout(timer);
  }
}
