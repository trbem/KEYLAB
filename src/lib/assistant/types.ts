import type { Part, Slot } from '../types';

/** 推荐内核的意图结构。所有字段都可缺省，缺省即"不限制"。 */
export type LayoutId = 'layout-60-ansi-61' | 'layout-75-ansi-81' | 'layout-tkl-ansi-87' | 'layout-100-ansi-104';

export type Priority =
  | 'quiet'
  | 'silent'
  | 'smooth'
  | 'tactile'
  | 'crisp'
  | 'soft'
  | 'flex'
  | 'light'
  | 'heavy'
  | 'premium'
  | 'cheap';

export type Purpose = 'gaming' | 'typing' | 'office' | 'travel' | 'showcase';

export type Intent = {
  /** 只做 DIY 组装方案；成品键盘推荐不在本期范围。 */
  target: 'diy';
  layoutId: LayoutId;
  budgetCents: number | null;
  priorities: Priority[];
  purposes: Purpose[];
  /** 显式排除的零件 id（含派生变体 id 时按基础件一起排除）。 */
  excludePartIds: string[];
  /** 是否允许出现 unknown 兼容状态的零件。默认 false。 */
  allowUnknown: boolean;
  /** 是否允许出现 warning（如加厚棉）。默认 true。 */
  allowWarning: boolean;
  /** 用户对某个槽位的硬性要求。 */
  pinned: Partial<Record<Slot, string>>;
  /** 原始提问，便于解释层引用。 */
  rawQuery: string;
  /** 意图来源，UI 需要如实展示。 */
  source: 'rules' | 'model';
};

export type ReasonCode =
  | 'BUDGET_EXCEEDED'
  | 'BUDGET_TOO_LOW'
  | 'UNKNOWN_EXCLUDED'
  | 'WARNING_EXCLUDED'
  | 'PINNED_CONFLICT'
  | 'NO_CANDIDATE'
  | 'NO_PRICED_SOLUTION'
  | 'EXCLUDED_ALL';

export type PlanReason = {
  code: ReasonCode;
  slot?: Slot;
  partId?: string;
  message: string;
};

export type PlanItem = {
  slot: Slot;
  partId: string;
  name: string;
  priceCents: number | null;
  offerId: string | null;
  status: 'compatible' | 'warning';
  traits: Record<string, string>;
  /** 该零件进入方案的可验证依据，解释层只能引用这里。 */
  evidence: string[];
};

export type Plan = {
  id: string;
  selection: Record<Slot, string>;
  items: PlanItem[];
  totalCents: number;
  unpricedSlots: Slot[];
  warningSlots: Slot[];
  /** 与 intent 的匹配度，0-100，整数。 */
  score: number;
  reasons: PlanReason[];
};

export type Relaxation = {
  code: 'RAISE_BUDGET' | 'ALLOW_UNKNOWN' | 'ALLOW_WARNING' | 'UNPIN_SLOT' | 'REMOVE_EXCLUSION';
  toCents?: number;
  slot?: Slot;
  partId?: string;
  message: string;
};

export type SolveResult = {
  status: 'ok' | 'infeasible';
  intent: Intent;
  plan: Plan | null;
  alternatives: Plan[];
  /** infeasible 时给出可执行的放宽路径。 */
  relaxations: Relaxation[];
  /** 求解统计，便于测试和性能断言。 */
  stats: { nodes: number; ms: number; candidates: number };
  /** 目录中该配列下的价格下限（无缺价、全部已验证）。infeasible 时的关键证据。 */
  priceFloorCents: number | null;
};

export type PartTraits = {
  feel?: string;
  forceBand?: string;
  sound?: string;
  flex?: string;
  dampening?: string;
  colorTone?: string;
};

export type SolveInput = {
  parts: Part[];
  rules: import('../compatibility').CompatibilityRule[];
  traits: Record<string, PartTraits>;
  intent: Intent;
  limit?: number;
};
