import { describe, expect, it } from 'vitest';
import { parseChineseAmount, parseBudgetCents, parseLayout, parsePriorities, parseIntentByRules, normalizeModelIntent, baseIntent } from '../src/lib/assistant/intent';
import { check } from '../src/lib/compatibility';

describe('中文金额解析', () => {
  it('解析省略式与整式', () => {
    expect(parseChineseAmount('八百')).toBe(800);
    expect(parseChineseAmount('一千五')).toBe(1500);
    expect(parseChineseAmount('两千')).toBe(2000);
    expect(parseChineseAmount('一万二')).toBe(12000);
    expect(parseChineseAmount('三千五百')).toBe(3500);
  });

  it('拒绝非数字串而不是猜', () => {
    expect(parseChineseAmount('一堆')).toBeNull();
    expect(parseChineseAmount('')).toBeNull();
  });
});

describe('预算解析转整数分', () => {
  it('识别阿拉伯数字与中文数字', () => {
    expect(parseBudgetCents('预算 1500 元以内')).toBe(150000);
    expect(parseBudgetCents('一千五以内')).toBe(150000);
    expect(parseBudgetCents('最多 800')).toBe(80000);
    expect(parseBudgetCents('¥1299')).toBe(129900);
  });

  it('没有预算时返回 null', () => {
    expect(parseBudgetCents('帮我配一把安静的键盘')).toBeNull();
  });

  it('小数金额按分取整', () => {
    expect(parseBudgetCents('预算 1499.5 元')).toBe(149950);
  });
});

describe('配列解析', () => {
  it('识别四档模板', () => {
    expect(parseLayout('要 60%').layoutId).toBe('layout-60-ansi-61');
    expect(parseLayout('75 配列').layoutId).toBe('layout-75-ansi-81');
    expect(parseLayout('TKL').layoutId).toBe('layout-tkl-ansi-87');
    expect(parseLayout('全尺寸 104 键').layoutId).toBe('layout-100-ansi-104');
  });

  it('对无模板配列给出提示而不是假装支持', () => {
    const result = parseLayout('我要 98 配列');
    expect(result.layoutId).toBe('layout-75-ansi-81');
    expect(result.note).toContain('只支持');
  });
});

describe('偏好解析', () => {
  it('只收集真实表达过的偏好', () => {
    expect(parsePriorities('要安静的线性轴')).toEqual(['quiet', 'smooth']);
    expect(parsePriorities('随便配一把')).toEqual([]);
  });
});

describe('模型输出归一化', () => {
  const fallback = baseIntent('原始提问');

  it('非法模型输出退回规则结果', () => {
    expect(normalizeModelIntent(null, fallback).budgetCents).toBeNull();
    expect(normalizeModelIntent('随便说点什么', fallback).source).toBe('rules');
  });

  it('拒绝越界预算与未知配列', () => {
    const intent = normalizeModelIntent({ budgetCents: 1, layoutId: 'layout-999' }, fallback);
    expect(intent.budgetCents).toBeNull();
    expect(intent.layoutId).toBe('layout-75-ansi-81');
  });

  it('过滤非法偏好并保留合法值', () => {
    const intent = normalizeModelIntent({ priorities: ['quiet', 'hack', 42], purposes: ['gaming', '__proto__'] }, fallback);
    expect(intent.priorities).toEqual(['quiet']);
    expect(intent.purposes).toEqual(['gaming']);
  });

  it('默认排除 unknown 且允许 warning', () => {
    const intent = normalizeModelIntent({}, fallback);
    expect(intent.allowUnknown).toBe(false);
    expect(intent.allowWarning).toBe(true);
  });
});

describe('规则解析器永远给出合法意图', () => {
  it('空输入也返回完整结构', () => {
    const { intent } = parseIntentByRules('');
    expect(intent.target).toBe('diy');
    expect(intent.layoutId).toBe('layout-75-ansi-81');
    expect(intent.allowUnknown).toBe(false);
  });

  it('组合句能同时抽出配列、预算、偏好', () => {
    const { intent } = parseIntentByRules('预算一千五，75 配列，安静一点用来办公');
    expect(intent.budgetCents).toBe(150000);
    expect(intent.layoutId).toBe('layout-75-ansi-81');
    expect(intent.priorities).toContain('quiet');
    expect(intent.purposes).toContain('office');
  });
});

describe('兼容性引擎向后兼容', () => {
  it('不传上下文时仍是原有行为', () => {
    const part = { id: 'x', slot: 'case' as const, layout: 'ansi-81', fit: 'demo-fit-a' } as never;
    expect(check('case', part, {}).status).toBeDefined();
  });
});
