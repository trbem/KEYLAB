import { normalizeModelIntent, parseIntentByRules } from '@/lib/assistant/intent';
import { chatComplete, readAssistantConfig } from '@/lib/assistant/model';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const INTENT_SYSTEM_PROMPT = [
  '你把用户的中文键盘需求转成一个严格的 JSON 对象。只输出 JSON，不要解释、不要 Markdown。',
  '字段与取值：',
  '{',
  '  "layoutId": "layout-60-ansi-61" | "layout-75-ansi-81" | "layout-tkl-ansi-87" | "layout-100-ansi-104",',
  '  "budgetCents": 整数（分）或 null,',
  '  "priorities": ["silent","quiet","smooth","tactile","crisp","soft","flex","light","heavy","premium","cheap"],',
  '  "purposes": ["gaming","typing","office","travel","showcase"],',
  '  "allowUnknown": true | false,',
  '  "allowWarning": true | false',
  '}',
  '规则：',
  '1. 用户没说预算就给 null，不要编造数字。用户说"一千五"就是 150000 分。',
  '2. 用户没说配列就默认 "layout-75-ansi-81"。',
  '3. priorities 只放用户真实表达过的偏好，没有就给空数组。不要因为"游戏"就加 quiet。',
  '4. 不要把配列、预算之外的任何型号、品牌、价格写进 JSON。',
  '5. 只支持四档配列；如果用户要 98/68 等其他配列，返回默认值并在不允许的字段上留空。',
].join('\n');

type Body = { message?: unknown };

export async function POST(request: Request) {
  let message = '';
  try {
    const body = (await request.json()) as Body;
    if (typeof body.message === 'string') message = body.message.slice(0, 500);
  } catch {
    message = '';
  }
  if (!message.trim()) {
    return Response.json({ ok: false, code: 'empty_message' }, { status: 400 });
  }

  const rules = parseIntentByRules(message);
  const config = readAssistantConfig();
  if (!config) {
    // 没配 key 也必须有结果：返回规则解析，并如实标明来源。
    return Response.json({ ok: true, source: 'rules', intent: rules.intent, note: rules.note ?? null });
  }

  const outcome = await chatComplete(config, [
    { role: 'system', content: INTENT_SYSTEM_PROMPT },
    { role: 'user', content: message },
  ]);

  if (!outcome.ok) {
    return Response.json({
      ok: true,
      source: 'rules',
      intent: rules.intent,
      note: rules.note ?? null,
      degraded: outcome.code,
    });
  }

  let parsed: unknown = null;
  try {
    // 模型偶尔会包一层 ```json，这里剥掉再解析；解析失败直接退回规则结果。
    const text = outcome.content.trim().replace(/^```(?:json)?/i, '').replace(/```$/, '').trim();
    parsed = JSON.parse(text);
  } catch {
    parsed = null;
  }

  const intent = normalizeModelIntent(parsed, rules.intent);
  return Response.json({ ok: true, source: intent.source, intent, note: rules.note ?? null });
}
