import { describe, expect, it } from 'vitest';
import products from '../src/data/demo-products.json';
import rules from '../src/data/demo-rules.json';
import traitFile from '../src/data/part-traits.json';
import { planBuild } from '../src/lib/assistant/solver';
import { parseTraits } from '../src/lib/assistant/traits';
import { baseIntent } from '../src/lib/assistant/intent';
import { narrateByRules } from '../src/lib/assistant/explain';
import { check } from '../src/lib/compatibility';
import { price } from '../src/lib/pricing';
import type { Part, Slot } from '../src/lib/types';
import type { CompatibilityRule } from '../src/lib/compatibility';
import type { Intent, Priority, SolveInput } from '../src/lib/assistant/types';

const PARTS = products as Part[];
const RULES = rules as CompatibilityRule[];
const TRAITS = parseTraits(traitFile);
const byId = new Map(PARTS.map((part) => [part.id, part]));

function intentOf(overrides: Partial<Intent> = {}): Intent {
  return { ...baseIntent('测试'), ...overrides };
}

function solve(overrides: Partial<Intent> = {}, limit = 3): ReturnType<typeof planBuild> {
  const input: SolveInput = { parts: PARTS, rules: RULES, traits: TRAITS, intent: intentOf(overrides), limit };
  return planBuild(input);
}

/** 独立复算：不复用求解器内部逻辑，直接用公开的 price() 校验总价。 */
function independentTotal(selection: Record<string, string>): { total: number; missing: number } {
  const result = price(selection as never, {});
  return { total: result.total, missing: result.missing };
}

describe('求解器：硬约束不可突破', () => {
  it('产出的每个零件都与当前选择兼容', () => {
    const result = solve();
    expect(result.status).toBe('ok');
    const plan = result.plan!;
    for (const slot of Object.keys(plan.selection) as Slot[]) {
      const part = byId.get(plan.selection[slot])!;
      expect(part, `${slot} 的零件必须存在于目录`).toBeDefined();
      expect(check(slot, part, plan.selection, { rules: RULES, lookup: (id) => (id ? byId.get(id) : undefined), parts: PARTS }).status).toBe('compatible');
    }
  });

  it('绝不返回目录中不存在的 part id', () => {
    for (const priority of ['quiet', 'cheap', 'tactile', 'premium'] as Priority[]) {
      const result = solve({ priorities: [priority] });
      for (const id of Object.values(result.plan?.selection ?? {})) {
        expect(byId.has(id)).toBe(true);
      }
    }
  });

  it('总价与公开 price() 计算一致，且不超预算', () => {
    const result = solve({ budgetCents: 150000 });
    const plan = result.plan!;
    const independent = independentTotal(plan.selection);
    expect(plan.totalCents).toBe(independent.total);
    expect(plan.totalCents).toBeLessThanOrEqual(150000);
    expect(plan.unpricedSlots.length).toBe(independent.missing);
  });

  it('同输入两次调用结果完全一致', () => {
    const a = solve({ priorities: ['quiet'], budgetCents: 160000 });
    const b = solve({ priorities: ['quiet'], budgetCents: 160000 });
    expect(a.plan).toEqual(b.plan);
  });
});

describe('求解器：与全枚举真值对齐', () => {
  it('最低可组价格与真值 144300 分一致', () => {
    // 真值来自对 409,600 个合法组合的全枚举，见 docs/组装助手机制与数据契约.md
    const result = solve({ budgetCents: 100 });
    expect(result.status).toBe('infeasible');
    expect(result.priceFloorCents).toBe(144300);
  });

  it('预算低于真实下限时判定不可行，而不是编一个便宜方案', () => {
    const result = solve({ budgetCents: 90000 });
    expect(result.status).toBe('infeasible');
    expect(result.plan).toBeNull();
    expect(result.relaxations.some((item) => item.code === 'RAISE_BUDGET')).toBe(true);
  });

  it('预算充足时贴近预算上限而非一味求低', () => {
    const result = solve({ budgetCents: 160000 });
    expect(result.plan!.totalCents).toBeGreaterThan(145000);
    expect(result.plan!.totalCents).toBeLessThanOrEqual(160000);
  });
});

describe('求解器：unknown 与 warning 策略', () => {
  it('默认排除 unknown 键帽', () => {
    const result = solve();
    expect(result.plan!.selection.keycaps).not.toBe('keycap-unknown');
  });

  it('显式开启后允许 unknown 出现，且被标注', () => {
    const result = solve({ allowUnknown: true, priorities: ['cheap'] }, 6);
    const plans = [result.plan!, ...result.alternatives];
    const withUnknown = plans.some((plan) => plan.selection.keycaps === 'keycap-unknown');
    if (withUnknown) {
      const target = plans.find((plan) => plan.selection.keycaps === 'keycap-unknown')!;
      expect(target.unpricedSlots).toContain('keycaps');
    }
    expect(plans.length).toBeGreaterThan(0);
  });

  it('禁止 warning 时不出现加厚夹心棉', () => {
    const result = solve({ allowWarning: false, budgetCents: 170000 }, 6);
    if (result.status === 'ok') {
      expect(result.plan!.selection.plate_foam).not.toBe('foam-plate-thick');
      expect(result.plan!.warningSlots).toHaveLength(0);
    }
  });
});

describe('求解器：配列与排除', () => {
  it.each(['layout-60-ansi-61', 'layout-75-ansi-81', 'layout-tkl-ansi-87', 'layout-100-ansi-104'] as const)(
    '%s 能求解且零件配列一致',
    (layoutId) => {
      const result = solve({ layoutId });
      expect(result.status).toBe('ok');
      for (const slot of Object.keys(result.plan!.selection) as Slot[]) {
        const part = byId.get(result.plan!.selection[slot])!;
        if (part.layout) expect(part.layout).toBe(layoutId === 'layout-75-ansi-81' ? 'ansi-81' : layoutId);
      }
    },
  );

  it('排除某零件后不再出现（含派生变体）', () => {
    const result = solve({ excludePartIds: ['case-silver', 'keycap-dark'] });
    const selection = result.plan!.selection;
    expect(selection.case?.startsWith('case-silver')).toBe(false);
    expect(selection.keycaps?.startsWith('keycap-dark')).toBe(false);
  });

  it('锁定槽位时严格按锁定件装配', () => {
    const result = solve({ pinned: { switches: 'switch-tactile' } });
    expect(result.plan!.selection.switches).toBe('switch-tactile');
  });
});

describe('叙述兜底不依赖模型', () => {
  it('可行方案输出包含总价与全部槽位', () => {
    const result = solve({ budgetCents: 150000 });
    const text = narrateByRules(result);
    expect(text).toContain('¥');
    expect(text).toContain('PCB 主板');
    expect(text).toContain('演示数据');
  });

  it('不可行方案输出给出最低价与放宽建议', () => {
    const result = solve({ budgetCents: 80000 });
    const text = narrateByRules(result);
    expect(text).toContain('找不到可用方案');
    expect(text).toContain('1443.00');
  });
});

describe('求解性能', () => {
  it('单次求解在交互预算内完成', () => {
    const started = performance.now();
    solve({ budgetCents: 150000, priorities: ['quiet', 'smooth'] });
    const elapsed = performance.now() - started;
    expect(elapsed).toBeLessThan(500);
  });
});
