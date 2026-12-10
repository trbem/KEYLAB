import type { Plan, SolveResult } from './types';
import { slotLabel } from './solver';

/** 证据包：模型看到的全部事实。不在这里出现的东西，模型无权提及。 */
export type EvidencePacket = {
  intent: {
    layout: string;
    budgetCents: number | null;
    priorities: string[];
    purposes: string[];
    allowUnknown: boolean;
    allowWarning: boolean;
  };
  plan: { totalCents: number; unpricedSlots: string[]; warningSlots: string[]; score: number };
  items: { slot: string; slotLabel: string; name: string; priceCents: number | null; traits: Record<string, string>; evidence: string[] }[];
  notes: string[];
  isDemoData: true;
};

export function buildEvidence(result: SolveResult, plan: Plan): EvidencePacket {
  const notes: string[] = [];
  if (plan.unpricedSlots.length) notes.push(`有 ${plan.unpricedSlots.length} 个槽位暂无报价，未计入总价。`);
  if (plan.warningSlots.length) notes.push(`有 ${plan.warningSlots.length} 个槽位为提示级状态。`);
  notes.push('目录为演示数据，价格与规格仅供体验，非真实在售商品。');
  if (!result.intent.allowUnknown) notes.push('本次已排除未验证（unknown）兼容状态的零件。');

  return {
    intent: {
      layout: result.intent.layoutId,
      budgetCents: result.intent.budgetCents,
      priorities: result.intent.priorities,
      purposes: result.intent.purposes,
      allowUnknown: result.intent.allowUnknown,
      allowWarning: result.intent.allowWarning,
    },
    plan: {
      totalCents: plan.totalCents,
      unpricedSlots: plan.unpricedSlots,
      warningSlots: plan.warningSlots,
      score: plan.score,
    },
    items: plan.items.map((item) => ({
      slot: item.slot,
      slotLabel: slotLabel(item.slot),
      name: item.name,
      priceCents: item.priceCents,
      traits: item.traits,
      evidence: item.evidence,
    })),
    notes,
    isDemoData: true,
  };
}

const yuan = (cents: number): string => `¥${(cents / 100).toFixed(2)}`;

const PRIORITY_LABEL: Record<string, string> = {
  silent: '静音',
  quiet: '安静',
  smooth: '顺滑线性',
  tactile: '段落手感',
  crisp: '清脆',
  soft: '柔和',
  flex: '形变',
  light: '轻压力',
  heavy: '重压力',
  premium: '高端用料',
  cheap: '性价比',
};

/**
 * 确定性叙述：完全不依赖模型。
 * 这是"没有 API key 也有输出"的保证，也是模型失败时的兜底。
 */
export function narrateByRules(result: SolveResult): string {
  if (result.status === 'infeasible' || !result.plan) {
    const lines = ['当前约束下找不到可用方案。'];
    for (const relaxation of result.relaxations) lines.push(`· ${relaxation.message}`);
    if (result.priceFloorCents !== null) lines.push(`参考：该配列最低可组方案约 ${yuan(result.priceFloorCents)}。`);
    return lines.join('\n');
  }

  const plan = result.plan;
  const lines: string[] = [];
  const budgetPart = result.intent.budgetCents !== null ? `，预算 ${yuan(result.intent.budgetCents)}` : '';
  const priorityPart = result.intent.priorities.length
    ? `，偏好 ${result.intent.priorities.map((priority) => PRIORITY_LABEL[priority] ?? priority).join('、')}`
    : '';
  lines.push(`按你的要求（${result.intent.layoutId}${budgetPart}${priorityPart}），推荐这一套，合计 ${yuan(plan.totalCents)}。`);
  lines.push('');
  for (const item of plan.items) {
    const price = item.priceCents === null ? '暂无报价' : yuan(item.priceCents);
    lines.push(`· ${slotLabel(item.slot)}：${item.name}（${price}）`);
  }
  if (plan.unpricedSlots.length) {
    lines.push('');
    lines.push(`注意：${plan.unpricedSlots.map(slotLabel).join('、')} 暂无报价，总价不含这部分。`);
  }
  if (plan.warningSlots.length) {
    lines.push(`注意：${plan.warningSlots.map(slotLabel).join('、')} 为提示级状态，请确认内部空间是否足够。`);
  }
  lines.push('');
  lines.push('目录为演示数据，价格与规格仅供体验。');
  return lines.join('\n');
}

/** 解释层的系统提示。约束越窄，模型越不容易编造。 */
export const EXPLAIN_SYSTEM_PROMPT = [
  '你是 KEYLAB 的键盘组装助手。你会收到一个 JSON 证据包，里面已经确定了一套方案。',
  '你的任务只有一件事：用中文向用户解释这套方案为什么合适，以及需要注意什么。',
  '',
  '硬性规则：',
  '1. 只能使用证据包 items 中出现的零件名称、价格、traits、evidence，以及 notes 中的提示。',
  '2. 绝对不要提及任何未出现在证据包里的型号、品牌、价格、链接、库存或规格。',
  '3. 不要重新计算总价，直接引用 plan.totalCents。不要声称任何实测数据。',
  '4. 如果某个槽位在 unpricedSlots 里，必须说明它暂无报价；如果在 warningSlots 里，必须提醒风险。',
  '5. 输出 3 段纯文本：推荐（含总价）、为什么（每条结论后用 [证据: 字段] 标注来源）、注意。',
  '6. 不要输出 Markdown 表格、代码块或 HTML。不超过 300 字。',
].join('\n');

export function buildExplainPrompt(packet: EvidencePacket, userQuery: string): string {
  return [
    `用户原始提问：${userQuery || '（未提供）'}`,
    '',
    '证据包：',
    JSON.stringify(packet, null, 2),
  ].join('\n');
}
