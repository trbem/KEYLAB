import { describe, it, expect } from 'vitest';
import { byId, defaults, localDemoProducts, parts, replaceCatalog, slots } from '../src/data/catalog';
import { validSelection } from '../src/stores/build';

describe('目录索引', () => {
  it('byId 命中演示商品且未知 id 返回 undefined', () => {
    expect(byId('case-lavender')?.slot).toBe('case');
    expect(byId('missing-id')).toBeUndefined();
    expect(byId(undefined)).toBeUndefined();
  });
  it('replaceCatalog 后索引与数组保持一致', () => {
    const custom = [{ ...localDemoProducts[0], id: 'custom-case', name: '自定义外壳' }];
    try {
      replaceCatalog(custom);
      expect(parts).toHaveLength(1);
      expect(byId('custom-case')?.name).toBe('自定义外壳');
      expect(byId('case-lavender')).toBeUndefined();
    } finally {
      replaceCatalog(localDemoProducts);
    }
    expect(byId('case-lavender')?.slot).toBe('case');
  });
});

describe('本地方案槽位校验', () => {
  it('保留槽位匹配的已安装配件', () => {
    expect(validSelection(defaults)).toEqual(defaults);
  });
  it('丢弃未知 id，不得把失效配件写入配置', () => {
    expect(validSelection({ case: 'ghost-part', pcb: 'pcb-main' })).toEqual({ pcb: 'pcb-main' });
  });
  it('丢弃类别与槽位不匹配的配件', () => {
    expect(validSelection({ case: 'pcb-main', plate: 'plate-pc' })).toEqual({ plate: 'plate-pc' });
  });
  it('忽略非法槽位与非字符串值', () => {
    expect(validSelection({ hacker: 'pcb-main', case: 42, keycaps: 'keycap-ivory' })).toEqual({ keycaps: 'keycap-ivory' });
  });
  it('非对象输入回退到默认配置', () => {
    expect(validSelection(null)).toEqual(defaults);
    expect(validSelection('bad')).toEqual(defaults);
  });
  it('所有槽位都被识别', () => {
    const chosen = Object.fromEntries(slots.map(slot => [slot, localDemoProducts.find(p => p.slot === slot)!.id]));
    expect(validSelection(chosen)).toEqual(chosen);
  });
});