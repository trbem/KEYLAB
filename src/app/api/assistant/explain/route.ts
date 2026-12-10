import { buildEvidence, buildExplainPrompt, narrateByRules, EXPLAIN_SYSTEM_PROMPT } from '@/lib/assistant/explain';
import { chatComplete, readAssistantConfig } from '@/lib/assistant/model';
import { loadServerCatalog, toSolveInput } from '@/lib/assistant/server-catalog';
import { planBuild } from '@/lib/assistant/solver';
import { normalizeModelIntent, parseIntentByRules } from '@/lib/assistant/intent';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type Body = { message?: unknown; clientIntent?: unknown };

export async function POST(request: Request) {
  let message = '';
  let clientIntent: unknown = null;
  try {
    const body = (await request.json()) as Body;
    if (typeof body.message === 'string') message = body.message.slice(0, 500);
    clientIntent = body.clientIntent ?? null;
  } catch {
    message = '';
  }
  if (!message.trim() && !clientIntent) {
    return Response.json({ ok: false, code: 'empty_message' }, { status: 400 });
  }

  const catalog = await loadServerCatalog();
  const rules = parseIntentByRules(message);
  // 允许前端传入已在浏览器里归一化过的意图，避免二次 LLM 调用。
  const intent = clientIntent ? normalizeModelIntent(clientIntent, rules.intent) : rules.intent;

  const result = planBuild(toSolveInput(catalog, intent, 3));
  const fallbackText = narrateByRules(result);

  const config = readAssistantConfig();
  if (!config || !result.plan) {
    return Response.json({ ok: true, source: 'rules', result, text: fallbackText });
  }

  const packet = buildEvidence(result, result.plan);
  const outcome = await chatComplete(config, [
    { role: 'system', content: EXPLAIN_SYSTEM_PROMPT },
    { role: 'user', content: buildExplainPrompt(packet, message) },
  ]);

  if (!outcome.ok) {
    return Response.json({ ok: true, source: 'rules', result, text: fallbackText, degraded: outcome.code });
  }

  return Response.json({ ok: true, source: 'model', result, text: outcome.content.trim().slice(0, 1200) });
}
