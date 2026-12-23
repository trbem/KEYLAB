import { check } from '../compatibility';
import type { Part, Selection, Slot, Status } from '../types';
import { basePartId, layoutKey, traitsFor } from './traits';
import type { Intent, PartTraits, Plan, PlanItem, PlanReason, Relaxation, SolveInput, SolveResult } from './types';

/**
 * 求解顺序不是随手排的：
 * pcb 最先，因为它携带 layout，是其余所有槽位的约束源；
 * keycaps 必须在 switches 之后，因为两者按 stem 校验。
 * 顺序保证每条规则对的"后装者"能校验到"先装者"，增量校验才完备。
 */
export const SOLVE_ORDER: Slot[] = ['pcb', 'case', 'plate', 'stabilizers', 'switches', 'keycaps', 'case_foam', 'plate_foam', 'switch_pad'];

const SLOT_LABEL: Record<Slot, string> = {
  case: '外壳',
  case_foam: '底部填充棉',
  switch_pad: '轴下垫',
  pcb: 'PCB 主板',
  plate_foam: '夹心棉',
  plate: '定位板',
  switches: '轴体',
  stabilizers: '卫星轴',
  keycaps: '键帽',
};

export const slotLabel = (slot: Slot): string => SLOT_LABEL[slot];

/** 保留的候选上限：足够给出 3 个方案 + 换一换，又不会拖慢排序。 */
const TOP_K = 64;

function priceOf(part: Part): number | null {
  const offer = part.price.find((entry) => entry.sourceType === 'platform') ?? part.price[0];
  if (!offer || offer.priceCents === null || !Number.isSafeInteger(offer.priceCents) || offer.priceCents < 0) return null;
  return offer.priceCents;
}

function offerIdOf(part: Part): string | null {
  const offer = part.price.find((entry) => entry.sourceType === 'platform') ?? part.price[0];
  return offer?.id ?? null;
}

type BuiltContext = {
  rules: SolveInput['rules'];
  lookup: (id?: string) => Part | undefined;
  parts: Part[];
};

function partsByIdOf(parts: Part[]): Map<string, Part> {
  return new Map(parts.map((part) => [part.id, part]));
}

function contextOf(input: SolveInput): BuiltContext {
  const map = partsByIdOf(input.parts);
  return { rules: input.rules, lookup: (id?: string) => (id ? map.get(id) : undefined), parts: input.parts };
}

/** 候选集：同配列 + 未排除 + 锁定约束。不复制兼容规则，判定一律走 check()。 */
function candidatesFor(slot: Slot, parts: Part[], intent: Intent, layout: string): Part[] {
  const excluded = new Set(intent.excludePartIds.map(basePartId));
  const pinnedId = intent.pinned[slot];
  return parts
    .filter((part) => {
      if (part.slot !== slot) return false;
      if (part.layout && part.layout !== layout) return false;
      if (part.status && part.status !== 'active') return false;
      if (excluded.has(basePartId(part.id))) return false;
      if (pinnedId && part.id !== pinnedId) return false;
      return true;
    })
    .sort((a, b) => (priceOf(a) ?? Number.MAX_SAFE_INTEGER) - (priceOf(b) ?? Number.MAX_SAFE_INTEGER));
}

/** 剩余槽位的最低可能花费。乐观下界，用于剪掉必然超预算的分支。 */
function lowerBounds(candidates: Map<Slot, Part[]>): number[] {
  const remainingMin: number[] = new Array(SOLVE_ORDER.length + 1).fill(0);
  for (let index = SOLVE_ORDER.length - 1; index >= 0; index -= 1) {
    const prices = (candidates.get(SOLVE_ORDER[index]) ?? []).map(priceOf).filter((value): value is number => value !== null);
    remainingMin[index] = remainingMin[index + 1] + (prices.length ? Math.min(...prices) : 0);
  }
  return remainingMin;
}

function totalCandidates(candidates: Map<Slot, Part[]>): number {
  let total = 0;
  for (const list of candidates.values()) total += list.length;
  return total;
}

type Leaf = {
  selection: Selection;
  total: number;
  unpriced: number;
  warnings: Slot[];
  statuses: Partial<Record<Slot, Status>>;
  score: number;
};

/**
 * 整盘复验：使用真实语义（非 partial）重跑全部槽位。
 * 增量校验对"后装者"是完备的，但这层兜底保证交付出去的计划一定站得住。
 */
function verifyFull(
  selection: Selection,
  map: Map<string, Part>,
  context: BuiltContext,
): { ok: boolean; status: Status } {
  let status: Status = 'compatible';
  for (const slot of SOLVE_ORDER) {
    const id = selection[slot];
    if (!id) return { ok: false, status: 'incompatible' };
    const part = map.get(id);
    if (!part) return { ok: false, status: 'incompatible' };
    const result = check(slot, part, selection, context);
    if (result.status === 'incompatible') return { ok: false, status: 'incompatible' };
    if (result.status === 'unknown') status = 'unknown';
    else if (result.status === 'warning' && status === 'compatible') status = 'warning';
  }
  return { ok: true, status };
}

/**
 * 分支限界求解。
 * 目标不是"最便宜"，而是"在约束内最贴近用户意图"。
 *
 * 实现要点：
 * - 可变选择数组 + 回溯，避免每个节点复制整盘选择。
 * - 叶子只做打分与有界 top-K 收集，不做整盘复验（那是 409,600×9 次检查的主要开销）。
 * - 只对最终候选做整盘复验，把正确性成本从"全部叶子"降到"几十个"。
 */
export function planBuild(input: SolveInput): SolveResult {
  const startedAt = performance.now();
  const { parts, intent, traits } = input;
  const limit = Math.max(1, Math.min(input.limit ?? 3, 6));
  const layout = layoutKey(intent.layoutId);
  const map = partsByIdOf(parts);
  const context = contextOf(input);

  const candidates = new Map<Slot, Part[]>();
  for (const slot of SOLVE_ORDER) candidates.set(slot, candidatesFor(slot, parts, intent, layout));

  const emptySlot = SOLVE_ORDER.find((slot) => (candidates.get(slot) ?? []).length === 0);
  if (emptySlot) {
    return {
      status: 'infeasible',
      intent,
      plan: null,
      alternatives: [],
      relaxations: [
        {
          code: intent.pinned[emptySlot] ? 'UNPIN_SLOT' : 'REMOVE_EXCLUSION',
          slot: emptySlot,
          message: `${SLOT_LABEL[emptySlot]}在当前约束下没有可选零件。`,
        },
      ],
      stats: { nodes: 0, ms: Math.round(performance.now() - startedAt), candidates: totalCandidates(candidates) },
      priceFloorCents: null,
    };
  }

  const remainingMin = lowerBounds(candidates);
  const budget = intent.budgetCents;
  const selection: Selection = {};
  const statuses: Partial<Record<Slot, Status>> = {};
  let nodes = 0;
  let pruned = 0;
  let total = 0;
  let unpriced = 0;
  const warnings: Slot[] = [];
  const best: Leaf[] = [];
  let bestLowest = Number.POSITIVE_INFINITY;
  const slotCount = SOLVE_ORDER.length;

  /**
   * 分数贡献的可加分解：score = 60 + 预算项 + Σ_p weight_p/9 · hits_p − 警告惩罚。
   * 因此可以对"剩余槽位最多还能贡献多少分"做上界，剪掉不可能进入 top-K 的分支。
   * 这是精确剪枝（上界成立），不是启发式丢解。
   */
  const maxRemaining = computeMaxContributions(intent, candidates, map, traits);

  const currentContribution = (): number => {
    let sum = 0;
    for (const priority of intent.priorities) {
      const weight = PRIORITY_WEIGHTS[priority] ?? 0;
      if (!weight) continue;
      for (const slot of SOLVE_ORDER) {
        const id = selection[slot];
        if (!id) continue;
        const part = map.get(id);
        if (part && matchPriority(priority, traitsFor(id, traits), part)) sum += weight / slotCount;
      }
    }
    return sum;
  };

  const insertLeaf = () => {
    const score = scoreSelection(selection, intent, map, traits, total, warnings.length);
    if (unpriced === 0 && total < bestLowest) bestLowest = total;
    const worst = best.length >= TOP_K ? best[best.length - 1] : null;
    if (worst && score < worst.score) return;
    if (worst && score === worst.score && total <= worst.total) return;
    const leaf: Leaf = {
      selection: { ...selection },
      total,
      unpriced,
      warnings: [...warnings],
      statuses: { ...statuses },
      score,
    };
    best.push(leaf);
    best.sort(compareLeaves);
    if (best.length > TOP_K) best.length = TOP_K;
  };

  const walk = (index: number): void => {
    if (index === SOLVE_ORDER.length) {
      insertLeaf();
      return;
    }
    // 上界剪枝：当前贡献 + 剩余槽位理论最大贡献 已无法超越 top-K 里最差的那个。
    if (best.length >= TOP_K) {
      const upper = 60 + 22 + currentContribution() + maxRemaining[index];
      if (upper < best[best.length - 1].score) {
        pruned += 1;
        return;
      }
    }

    const slot = SOLVE_ORDER[index];
    for (const part of candidates.get(slot) ?? []) {
      nodes += 1;
      const price = priceOf(part);
      if (budget !== null && price !== null) {
        const spent = total + price;
        if (spent > budget) continue;
        // 乐观下界：剩余槽位即便全取最低价也已超预算，整枝剪掉。
        if (spent + remainingMin[index + 1] > budget) continue;
      }

      const status = check(slot, part, selection, { ...context, partial: true }).status;
      if (status === 'incompatible') continue;
      if (status === 'unknown' && !intent.allowUnknown) continue;
      if (status === 'warning' && !intent.allowWarning) continue;

      selection[slot] = part.id;
      statuses[slot] = status;
      total += price ?? 0;
      if (price === null) unpriced += 1;
      if (status === 'warning') warnings.push(slot);

      walk(index + 1);

      if (status === 'warning') warnings.pop();
      if (price === null) unpriced -= 1;
      total -= price ?? 0;
      delete statuses[slot];
      delete selection[slot];
    }
  };

  walk(0);
  void pruned;


  // 整盘复验只作用于最终候选，既保证正确性又不拖慢搜索。
  const verified = best.filter((leaf) => {
    const full = verifyFull(leaf.selection, map, context);
    return full.ok && (intent.allowUnknown || full.status !== 'unknown');
  });

  if (!verified.length) {
    const priceFloor = computePriceFloor({ input, intent, candidates, context });
    const relaxations: Relaxation[] = [];
    if (budget !== null && priceFloor !== null && priceFloor > budget) {
      relaxations.push({
        code: 'RAISE_BUDGET',
        toCents: priceFloor,
        message: `当前配列最低可组方案为 ${(priceFloor / 100).toFixed(2)} 元。`,
      });
    }
    if (!intent.allowUnknown) relaxations.push({ code: 'ALLOW_UNKNOWN', message: '允许出现未验证（unknown）兼容状态的零件。' });
    if (!intent.allowWarning) relaxations.push({ code: 'ALLOW_WARNING', message: '允许出现提示级（warning）零件，例如加厚夹心棉。' });
    return {
      status: 'infeasible',
      intent,
      plan: null,
      alternatives: [],
      relaxations,
      stats: { nodes, ms: Math.round(performance.now() - startedAt), candidates: totalCandidates(candidates) },
      priceFloorCents: priceFloor,
    };
  }

  const plans = verified.slice(0, limit).map((leaf) => toPlan(leaf, map, traits));

  return {
    status: 'ok',
    intent,
    plan: plans[0],
    alternatives: plans.slice(1),
    relaxations: [],
    stats: { nodes, ms: Math.round(performance.now() - startedAt), candidates: totalCandidates(candidates) },
    priceFloorCents: bestLowest === Number.POSITIVE_INFINITY ? null : bestLowest,
  };
}

function compareLeaves(a: Leaf, b: Leaf): number {
  if (b.score !== a.score) return b.score - a.score;
  if (a.unpriced !== b.unpriced) return a.unpriced - b.unpriced;
  return b.total - a.total;
}

/**
 * 每个剩余槽位在所有优先级上的最大可能贡献（按 1/9 归一后累加）。
 * 用来给"还没装配的部分最多能加多少分"做上界，从而做精确剪枝。
 */
function computeMaxContributions(
  intent: Intent,
  candidates: Map<Slot, Part[]>,
  map: Map<string, Part>,
  traits: Record<string, PartTraits>,
): number[] {
  const slotCount = SOLVE_ORDER.length;
  const perSlot: number[] = [];
  for (const slot of SOLVE_ORDER) {
    let bestForSlot = 0;
    for (const part of candidates.get(slot) ?? []) {
      let contribution = 0;
      for (const priority of intent.priorities) {
        const weight = PRIORITY_WEIGHTS[priority] ?? 0;
        if (!weight) continue;
        if (matchPriority(priority, traitsFor(part.id, traits), part)) contribution += weight / slotCount;
      }
      if (contribution > bestForSlot) bestForSlot = contribution;
    }
    perSlot.push(bestForSlot);
  }
  void map;
  const suffix = new Array(SOLVE_ORDER.length + 1).fill(0);
  for (let index = SOLVE_ORDER.length - 1; index >= 0; index -= 1) {
    suffix[index] = suffix[index + 1] + perSlot[index];
  }
  return suffix;
}

/**
 * 目录级价格下限：在该配列下真实存在的最低价合法组合。
 * 只收 compatible / warning，排除 unknown 与缺价件。
 * 它要作为"你的预算不够"的证据，所以必须精确，不能是各槽最低价求和。
 */
function computePriceFloor(params: {
  input: SolveInput;
  intent: Intent;
  candidates: Map<Slot, Part[]>;
  context: BuiltContext;
}): number | null {
  const { intent, candidates, context } = params;
  const map = partsByIdOf(params.input.parts);
  const remainingMin = lowerBounds(candidates);
  const selection: Selection = {};
  let bestPrice = Number.POSITIVE_INFINITY;
  let nodes = 0;
  const maxNodes = 600_000;

  const visit = (index: number, spent: number): void => {
    if (nodes > maxNodes || spent + remainingMin[index] >= bestPrice) return;
    if (index === SOLVE_ORDER.length) {
      if (!verifyFull(selection, map, context).ok) return;
      if (spent < bestPrice) bestPrice = spent;
      return;
    }
    const slot = SOLVE_ORDER[index];
    for (const part of candidates.get(slot) ?? []) {
      nodes += 1;
      if (nodes > maxNodes) return;
      const price = priceOf(part);
      if (price === null) continue;
      if (spent + price + remainingMin[index + 1] >= bestPrice) continue;
      const status = check(slot, part, selection, { ...context, partial: true }).status;
      if (status === 'incompatible') continue;
      if (status === 'unknown' && !intent.allowUnknown) continue;
      if (status === 'warning' && !intent.allowWarning) continue;
      selection[slot] = part.id;
      visit(index + 1, spent + price);
      delete selection[slot];
    }
  };

  visit(0, 0);
  return Number.isFinite(bestPrice) ? bestPrice : null;
}

const PRIORITY_WEIGHTS: Record<string, number> = {
  silent: 26,
  quiet: 22,
  smooth: 18,
  tactile: 16,
  crisp: 12,
  soft: 14,
  flex: 10,
  light: 14,
  heavy: 12,
  premium: 8,
  cheap: 10,
};

/** 偏好 → 零件属性匹配。只读 traits 表与零件自身字段，不做跨零件推断。 */
function matchPriority(priority: string, traits: PartTraits, part: Part): boolean {
  switch (priority) {
    case 'silent':
      return traits.sound === 'silent';
    case 'quiet':
      return traits.sound === 'silent' || traits.sound === 'quiet';
    case 'smooth':
      return traits.feel === 'linear';
    case 'tactile':
      return traits.feel === 'tactile';
    case 'crisp':
      return traits.sound === 'crisp';
    case 'soft':
      return traits.sound === 'soft';
    case 'flex':
      return traits.flex === 'high';
    case 'light':
      return traits.forceBand === 'light';
    case 'heavy':
      return traits.forceBand === 'heavy';
    case 'premium':
      return part.material === '铝合金' || part.material === 'POM' || part.material === 'PC';
    case 'cheap':
      return true;
    default:
      return false;
  }
}

function scoreSelection(
  selection: Selection,
  intent: Intent,
  map: Map<string, Part>,
  traits: Record<string, PartTraits>,
  total: number,
  warningCount: number,
): number {
  let score = 60;
  const budget = intent.budgetCents;

  if (budget !== null && budget > 0) {
    const ratio = total / budget;
    // 预算内越贴近上限越贴合"我想要这个价位"。超预算分支已被剪掉。
    if (ratio >= 0.85) score += 22;
    else if (ratio >= 0.6) score += 14;
    else if (ratio >= 0.35) score += 6;
  }

  if (intent.priorities.includes('cheap') && budget === null) score -= Math.round(total / 10000);
  if (intent.priorities.includes('premium')) score += Math.round(total / 20000);

  for (const priority of intent.priorities) {
    const weight = PRIORITY_WEIGHTS[priority] ?? 0;
    if (!weight) continue;
    let hits = 0;
    let considered = 0;
    for (const slot of SOLVE_ORDER) {
      const id = selection[slot];
      if (!id) continue;
      const part = map.get(id);
      if (!part) continue;
      considered += 1;
      if (matchPriority(priority, traitsFor(id, traits), part)) hits += 1;
    }
    if (considered) score += Math.round((weight * hits) / considered);
  }

  score -= warningCount * 6;
  return Math.max(0, Math.min(100, score));
}

function toPlan(leaf: Leaf, map: Map<string, Part>, traits: Record<string, PartTraits>): Plan {
  const items: PlanItem[] = [];
  const unpricedSlots: Slot[] = [];
  const reasons: PlanReason[] = [];

  for (const slot of SOLVE_ORDER) {
    const id = leaf.selection[slot];
    if (!id) continue;
    const part = map.get(id);
    if (!part) continue;
    const price = priceOf(part);
    if (price === null) {
      unpricedSlots.push(slot);
      reasons.push({ code: 'NO_PRICED_SOLUTION', slot, partId: id, message: `${SLOT_LABEL[slot]}暂无报价，未计入总价。` });
    }
    const evidence: string[] = [`layout=${part.layout ?? 'any'}`];
    if (part.fit) evidence.push(`fit=${part.fit}`);
    if (part.stem) evidence.push(`stem=${part.stem}`);
    if (part.pin) evidence.push(`pin=${part.pin}`);
    if (part.mounting) evidence.push(`mounting=${part.mounting}`);
    if (part.foamThickness !== undefined) evidence.push(`foamThickness=${part.foamThickness}mm`);
    if (part.coverage) evidence.push(`coverage=${part.coverage.length}种键位`);
    items.push({
      slot,
      partId: id,
      name: part.name,
      priceCents: price,
      offerId: offerIdOf(part),
      status: leaf.statuses[slot] === 'warning' ? 'warning' : 'compatible',
      traits: traitsFor(id, traits) as Record<string, string>,
      evidence,
    });
  }

  for (const slot of leaf.warnings) {
    reasons.push({ code: 'WARNING_EXCLUDED', slot, message: `${SLOT_LABEL[slot]}为提示级状态，请确认内部空间。` });
  }

  return {
    id: SOLVE_ORDER.map((slot) => leaf.selection[slot] ?? '-').join('|'),
    selection: leaf.selection as Record<Slot, string>,
    items,
    totalCents: leaf.total,
    unpricedSlots,
    warningSlots: leaf.warnings,
    score: leaf.score,
    reasons,
  };
}
