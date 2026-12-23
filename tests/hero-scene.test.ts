import { describe, expect, it } from 'vitest';
import {
  HERO_EXPLODE_GAP,
  HERO_PALETTES,
  classifyHeroNode,
  computeExplodeOffsets,
  explodeTravel,
  fitCameraDistance,
  isModifierKeycap,
  keycapLabelFromNodeName,
  layerOfNodeName,
  mixHex,
  normalizeHeroTheme,
  type HeroLayer,
} from '@/lib/hero-scene';

describe('首页 3D 分层规则', () => {
  it('按节点名归层', () => {
    expect(layerOfNodeName('Keycap 30 A')).toBe('keycaps');
    expect(layerOfNodeName('Switch A')).toBe('switches');
    expect(layerOfNodeName('Switch mounting plate')).toBe('plate');
    expect(layerOfNodeName('Printed circuit substrate')).toBe('pcb');
    expect(layerOfNodeName('Closed lower case')).toBe('case');
    expect(layerOfNodeName('Plate support spacer')).toBe('plate');
    expect(layerOfNodeName('Seated plate screw')).toBe('plate');
    expect(layerOfNodeName('USB finite open metal sleeve')).toBe('trim');
    expect(layerOfNodeName('Rubber isolation foot')).toBe('trim');
  });

  it('解析键帽标签', () => {
    expect(keycapLabelFromNodeName('Keycap 29 Caps')).toBe('Caps');
    expect(keycapLabelFromNodeName('Keycap 54 Up')).toBe('Up');
    expect(keycapLabelFromNodeName('Keycap 30 A')).toBe('A');
    expect(keycapLabelFromNodeName('Switch A')).toBe('');
  });

  it('识别修饰键', () => {
    expect(isModifierKeycap('Caps')).toBe(true);
    expect(isModifierKeycap('Shift')).toBe(true);
    expect(isModifierKeycap('Esc')).toBe(true);
    expect(isModifierKeycap('Space')).toBe(true);
    expect(isModifierKeycap('Left')).toBe(true);
    expect(isModifierKeycap('A')).toBe(false);
    expect(isModifierKeycap('1')).toBe(false);
    expect(isModifierKeycap('`')).toBe(false);
  });

  it('分类同时给出层与修饰标记', () => {
    const modifier = classifyHeroNode('Keycap 42 Shift');
    expect(modifier.layer).toBe('keycaps');
    expect(modifier.modifier).toBe(true);
    expect(modifier.label).toBe('Shift');
    expect(classifyHeroNode('Keycap 30 A').modifier).toBe(false);
    expect(classifyHeroNode('Switch mounting plate').layer).toBe('plate');
  });
});

describe('首页 3D 主题配色', () => {
  const fields: (keyof typeof HERO_PALETTES.purple)[] = [
    'case',
    'keycapBase',
    'keycapModifier',
    'switchHousing',
    'switchStem',
    'plate',
    'pcb',
    'rim',
  ];

  it('两套主题字段齐全且主色不同', () => {
    fields.forEach((field) => {
      expect(HERO_PALETTES.purple[field]).toMatch(/^#[0-9a-f]{6}$/);
      expect(HERO_PALETTES.green[field]).toMatch(/^#[0-9a-f]{6}$/);
    });
    expect(HERO_PALETTES.purple.rim).not.toBe(HERO_PALETTES.green.rim);
    expect(HERO_PALETTES.purple.case).not.toBe(HERO_PALETTES.green.case);
  });

  it('主题归一化', () => {
    expect(normalizeHeroTheme('green')).toBe('green');
    expect(normalizeHeroTheme('purple')).toBe('purple');
    expect(normalizeHeroTheme(undefined)).toBe('purple');
    expect(normalizeHeroTheme('')).toBe('purple');
  });
});

describe('首页 3D 拆解偏移', () => {
  const stack: { layer: HeroLayer; centerY: number }[] = [
    { layer: 'keycaps', centerY: 0.0313 },
    { layer: 'switches', centerY: 0.025 },
    { layer: 'plate', centerY: 0.022 },
    { layer: 'pcb', centerY: 0.0098 },
    { layer: 'case', centerY: 0.0196 },
  ];

  it('按层序单调且总位移为 3 倍间距', () => {
    const offsets = computeExplodeOffsets(stack, HERO_EXPLODE_GAP);
    expect(offsets.keycaps).toBeGreaterThan(offsets.switches);
    expect(offsets.switches).toBeGreaterThan(offsets.plate);
    expect(offsets.plate).toBe(0);
    expect(offsets.plate).toBeGreaterThan(offsets.pcb);
    expect(offsets.pcb).toBeGreaterThan(offsets.case);
    expect(explodeTravel(offsets)).toBeCloseTo(HERO_EXPLODE_GAP * 3, 10);
  });

  it('模型层缺失时不产生位移', () => {
    const offsets = computeExplodeOffsets([{ layer: 'keycaps', centerY: 0.031 }], 0.01);
    expect(offsets.keycaps).toBeCloseTo(0.01, 10);
    expect(offsets.case).toBe(0);
    expect(offsets.pcb).toBe(0);
  });

  it('默认间距为 12mm 量级（远小于旧版 100mm）', () => {
    expect(HERO_EXPLODE_GAP).toBeLessThan(0.02);
    expect(HERO_EXPLODE_GAP).toBeGreaterThan(0.005);
  });
});

describe('首页 3D 相机取景', () => {
  it('窄画布需要更远的距离', () => {
    const wide = fitCameraDistance(3, 38, 2.4);
    const narrow = fitCameraDistance(3, 38, 0.6);
    expect(narrow).toBeGreaterThan(wide);
  });

  it('半径翻倍则距离翻倍', () => {
    const near = fitCameraDistance(2, 38, 1.2);
    const far = fitCameraDistance(4, 38, 1.2);
    expect(far / near).toBeCloseTo(2, 6);
  });

  it('视场角越大，所需距离越近', () => {
    expect(fitCameraDistance(3, 50, 1.2)).toBeLessThan(fitCameraDistance(3, 38, 1.2));
  });
});

describe('颜色混合', () => {
  it('按比例混合十六进制颜色', () => {
    expect(mixHex('#000000', '#ffffff', 0.5)).toBe('#808080');
    expect(mixHex('#ffffff', '#ffffff', 1)).toBe('#ffffff');
    expect(mixHex('#000000', '#ffffff', 0)).toBe('#000000');
  });
});
