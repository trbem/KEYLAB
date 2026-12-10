import type { Intent, LayoutId, Priority, Purpose } from './types';
import type { Slot } from '../types';

export const LAYOUTS: { id: LayoutId; label: string; keys: number }[] = [
  { id: 'layout-60-ansi-61', label: '60% ANSI', keys: 61 },
  { id: 'layout-75-ansi-81', label: '75% ANSI', keys: 81 },
  { id: 'layout-tkl-ansi-87', label: 'TKL ANSI', keys: 87 },
  { id: 'layout-100-ansi-104', label: '100% ANSI', keys: 104 },
];

export const DEFAULT_LAYOUT: LayoutId = 'layout-75-ansi-81';

const PRIORITY_ORDER: Priority[] = [
  'silent',
  'quiet',
  'smooth',
  'tactile',
  'crisp',
  'soft',
  'flex',
  'light',
  'heavy',
  'premium',
  'cheap',
];

const PURPOSE_ORDER: Purpose[] = ['gaming', 'typing', 'office', 'travel', 'showcase'];

const DIGITS: Record<string, number> = {
  零: 0, 一: 1, 二: 2, 两: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9,
};

const UNITS: Record<string, number> = { 十: 10, 百: 100, 千: 1000, 万: 10000 };

/**
 * 解析常见中文数字金额："一千五"→1500，"八百"→800，"两千"→2000，"一万二"→12000。
 * 只处理到万位，超出范围返回 null，不猜测。
 */
export function parseChineseAmount(input: string): number | null {
  const text = input.trim();
  if (!text) return null;
  if (!/^[零一二两三四五六七八九十百千万]+$/.test(text)) return null;
  let total = 0;
  let section = 0;
  let number = 0;
  let lastUnit = 0;
  for (const char of text) {
    if (char in DIGITS) {
      number = DIGITS[char];
      continue;
    }
    const unit = UNITS[char];
    if (unit === undefined) return null;
    if (unit === 10000) {
      section = (section + (number || 1)) * unit;
      total += section;
      section = 0;
      number = 0;
      lastUnit = unit;
      continue;
    }
    if (!number) number = 1;
    section += number * unit;
    lastUnit = unit;
    number = 0;
  }
  // "一千五" 这种省略式：末尾数字紧跟在百/千/万后面，表示下一档的一半量级。
  if (number && lastUnit >= 100) {
    section += number * (lastUnit / 10);
    lastUnit = 0;
    number = 0;
  }
  total += section + number;
  return total > 0 ? total : null;
}

function toCents(amount: number): number {
  // 金额以元输入，转整数分；非整数分直接四舍五入到分，避免浮点误差进入价格链路。
  return Math.round(amount * 100);
}

/** 抽取预算（元），转整数分。识别"预算/¥/元/块/以内/以下"等表述。 */
export function parseBudgetCents(text: string): number | null {
  // 带货币符号的独立写法（"¥1299"、"￥1,299"）优先级最高，无需上下文关键词。
  const currency = /[¥￥]\s*(\d{1,3}(?:,\d{3})+(?:\.\d{1,2})?|\d{2,7}(?:\.\d{1,2})?)/.exec(text);
  if (currency) {
    // 交替分支"千分位"必须排在纯数字前，否则 \d{2,7} 会先吞掉 "12"。
    const value = Number(currency[1].replace(/,/g, ''));
    if (Number.isFinite(value) && value >= 50 && value <= 2_000_000) return toCents(value);
  }
  const explicit = /(?:预算|价格|花费|控制在|不超过|最多|≤|<=)\s*[¥￥]?\s*(\d{2,7}(?:\.\d{1,2})?)/i.exec(text)
    ?? /(\d{2,7}(?:\.\d{1,2})?)\s*(?:元|块|rmb|cny)/i.exec(text);
  if (explicit) {
    const value = Number(explicit[1]);
    if (Number.isFinite(value) && value >= 50 && value <= 2_000_000) return toCents(value);
  }
  // 纯数字且上下文含"以内/以下/上下/左右/内"时当作预算。
  const loose = /(\d{3,7})\s*(?:以内|以下|上下|左右|内|封顶)/.exec(text);
  if (loose) {
    const value = Number(loose[1]);
    if (Number.isFinite(value) && value >= 50) return toCents(value);
  }
  const chinese = /(?:预算|价格|花费|不超过|最多)?\s*([零一二两三四五六七八九十百千万]{2,8})\s*(?:元|块|以内|以下)?/.exec(text);
  if (chinese) {
    const amount = parseChineseAmount(chinese[1]);
    if (amount !== null && amount >= 100 && amount <= 2_000_000) return toCents(amount);
  }
  return null;
}

/** 抽取配列。返回 null 表示用户没有指定，同时给出不支持配列的提示。 */
export function parseLayout(text: string): { layoutId: LayoutId; note?: string } {
  const lower = text.toLowerCase();
  const has = (pattern: RegExp) => pattern.test(lower);

  if (has(/100%|104|全尺寸|104\s*键|100\s*%/) || has(/full[\s-]*size/)) {
    return { layoutId: 'layout-100-ansi-104' };
  }
  if (has(/tkl|87|八七|tenkeyless/)) return { layoutId: 'layout-tkl-ansi-87' };
  if (has(/75%|75\s*%|81|八一|七五|75配列/) || has(/75\s*keys?/)) return { layoutId: 'layout-75-ansi-81' };
  if (has(/60%|61|六零|六十|60配列/) || has(/60\s*keys?/)) return { layoutId: 'layout-60-ansi-61' };

  // 目录里真实存在但本项目没有 DIY 模板的配列，绝不能假装能装配。
  if (/98\s*配列|98\s*键|65\s*配列|68\s*配列|67\s*配列|84\s*配列/.test(lower)) {
    return { layoutId: DEFAULT_LAYOUT, note: '当前 DIY 模板只支持 60/75/TKL/100 四档，已按 75% 展示。' };
  }
  return { layoutId: DEFAULT_LAYOUT };
}

/** 抽取偏好标签。只识别有对应属性的偏好，识别不到就为空，不硬塞。 */
export function parsePriorities(text: string): Priority[] {
  const lower = text.toLowerCase();
  const found = new Set<Priority>();
  const rules: [RegExp, Priority][] = [
    [/静音|无声|不要吵|最安静|silent/, 'silent'],
    [/安静|噪声小|低噪|不吵|quiet/, 'quiet'],
    [/顺滑|线性|丝滑|linear|smooth/, 'smooth'],
    [/段落|触感|tactile/, 'tactile'],
    [/清脆|咔哒|clicky|crisp/, 'crisp'],
    [/软弹|软|柔和|soft/, 'soft'],
    [/形变|弹床|flex/, 'flex'],
    [/轻压力|轻手|省力|轻触发|light/, 'light'],
    [/重压力|重手|段落感强|heavy/, 'heavy'],
    [/高端|旗舰|精品|premium/, 'premium'],
    [/便宜|性价比|预算有限|省钱|实惠|cheap/, 'cheap'],
  ];
  for (const [pattern, priority] of rules) {
    if (pattern.test(lower)) found.add(priority);
  }
  return PRIORITY_ORDER.filter((priority) => found.has(priority));
}

export function parsePurposes(text: string): Purpose[] {
  const lower = text.toLowerCase();
  const found = new Set<Purpose>();
  const rules: [RegExp, Purpose][] = [
    [/游戏|电竞|fps|cs2|瓦|valorant|lol|吃鸡|gaming/, 'gaming'],
    [/打字|码字|写作|编程|typing/, 'typing'],
    [/办公|办公室|工位|office|图书馆|宿舍/, 'office'],
    [/外出|便携|携带|travel|portable/, 'travel'],
    [/好看|外观|颜值|展示|showcase/, 'showcase'],
  ];
  for (const [pattern, purpose] of rules) {
    if (pattern.test(lower)) found.add(purpose);
  }
  return PURPOSE_ORDER.filter((purpose) => found.has(purpose));
}

const SLOT_WORDS: [RegExp, Slot][] = [
  [/外壳|case/, 'case'],
  [/底棉|底部填充|case\s*foam/, 'case_foam'],
  [/轴下垫|switch\s*pad/, 'switch_pad'],
  [/pcb|主板/, 'pcb'],
  [/夹心棉|夹心垫|plate\s*foam/, 'plate_foam'],
  [/定位板|plate/, 'plate'],
  [/轴体|轴$|switch/, 'switches'],
  [/卫星轴|stabilizer/, 'stabilizers'],
  [/键帽|keycap/, 'keycaps'],
];

/** 识别"不要X/排除X"这类显式排除，仅支持槽位级表达。 */
export function parseExcludedSlots(text: string): Slot[] {
  const found = new Set<Slot>();
  for (const [pattern, slot] of SLOT_WORDS) {
    const re = new RegExp(`(?:不要|不用|排除|别要|去掉)\\s*${pattern.source}`, 'i');
    if (re.test(text)) found.add(slot);
  }
  return [...found];
}

export function baseIntent(rawQuery = ''): Intent {
  return {
    target: 'diy',
    layoutId: DEFAULT_LAYOUT,
    budgetCents: null,
    priorities: [],
    purposes: [],
    excludePartIds: [],
    allowUnknown: false,
    allowWarning: true,
    pinned: {},
    rawQuery,
    source: 'rules',
  };
}

/**
 * 纯规则解析器。无 LLM、无网络、可离线、可单测。
 * 命中少没关系，它必须永远给出一个合法 Intent，绝不返回 null。
 */
export function parseIntentByRules(message: string): { intent: Intent; note?: string } {
  const text = message ?? '';
  const layout = parseLayout(text);
  const intent: Intent = {
    ...baseIntent(text),
    layoutId: layout.layoutId,
    budgetCents: parseBudgetCents(text),
    priorities: parsePriorities(text),
    purposes: parsePurposes(text),
    source: 'rules',
  };
  // 槽位级排除在规则层只能做到整槽，转成"排除该槽当前全部候选"没有意义，
  // 因此这里只记录意图，由上层 UI 提示用户改用模板锁定。
  void parseExcludedSlots(text);
  return { intent, note: layout.note };
}

const PRIORITY_SET = new Set(PRIORITY_ORDER);
const PURPOSE_SET = new Set(PURPOSE_ORDER);
const LAYOUT_SET = new Set(LAYOUTS.map((layout) => layout.id));

type UnknownRecord = Record<string, unknown>;

function asRecord(value: unknown): UnknownRecord | null {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as UnknownRecord) : null;
}

/**
 * 归一化模型输出。模型可以乱说，但这个函数的产出一定满足 Intent 的类型与取值范围。
 * 任何无法验证的字段退回规则解析结果，而不是接受。
 */
export function normalizeModelIntent(raw: unknown, fallback: Intent): Intent {
  const record = asRecord(raw);
  if (!record) return { ...fallback, source: 'rules' };

  const budgetRaw = record.budgetCents ?? record.budget;
  let budgetCents: number | null = fallback.budgetCents;
  if (budgetRaw === null) budgetCents = null;
  else if (typeof budgetRaw === 'number' && Number.isSafeInteger(budgetRaw) && budgetRaw >= 5000 && budgetRaw <= 200_000_00) {
    budgetCents = budgetRaw;
  } else if (typeof budgetRaw === 'string') {
    const parsed = parseBudgetCents(budgetRaw);
    if (parsed !== null) budgetCents = parsed;
  }

  const layoutRaw = typeof record.layoutId === 'string' ? record.layoutId : typeof record.layout === 'string' ? record.layout : '';
  const layoutId: LayoutId = LAYOUT_SET.has(layoutRaw as LayoutId)
    ? (layoutRaw as LayoutId)
    : parseLayout(layoutRaw).layoutId;
  const usingModelLayout = LAYOUT_SET.has(layoutRaw as LayoutId);

  const priorities = Array.isArray(record.priorities)
    ? PRIORITY_ORDER.filter((priority) => (record.priorities as unknown[]).some((value) => value === priority))
    : fallback.priorities;

  const purposes = Array.isArray(record.purposes)
    ? PURPOSE_ORDER.filter((purpose) => (record.purposes as unknown[]).some((value) => value === purpose))
    : fallback.purposes;

  const allowUnknown = record.allowUnknown === true;
  const allowWarning = record.allowWarning !== false;

  const excludePartIds = Array.isArray(record.excludePartIds)
    ? (record.excludePartIds as unknown[])
        .filter((value): value is string => typeof value === 'string' && value.length > 0 && value.length <= 160)
        .slice(0, 40)
    : fallback.excludePartIds;

  const pinned: Intent['pinned'] = {};
  const pinnedRaw = asRecord(record.pinned);
  if (pinnedRaw) {
    const slots: Slot[] = ['case', 'case_foam', 'switch_pad', 'pcb', 'plate_foam', 'plate', 'switches', 'stabilizers', 'keycaps'];
    for (const slot of slots) {
      const value = pinnedRaw[slot];
      if (typeof value === 'string' && value) pinned[slot] = value;
    }
  }

  return {
    target: 'diy',
    layoutId: usingModelLayout ? layoutId : fallback.layoutId,
    budgetCents,
    priorities: priorities.length ? [...new Set(priorities)] : fallback.priorities,
    purposes,
    excludePartIds: [...new Set(excludePartIds)],
    allowUnknown,
    allowWarning,
    pinned,
    rawQuery: typeof record.rawQuery === 'string' ? record.rawQuery.slice(0, 500) : fallback.rawQuery,
    source: 'model',
  };
}

void PRIORITY_SET;
void PURPOSE_SET;
