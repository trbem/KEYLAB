import {
  EV63_KEY_COUNT,
  EV63_LAYOUT_WIDTH,
  EV63_ROW_COUNT,
  ev63Keys,
  type Ev63Key,
} from '@/data/ev63-layout';

/** 1U = 19.05mm；模型内所有尺寸单位为米。 */
export const EV63_UNIT = 0.01905;

export type Ev63Layer = 'keycaps' | 'switches' | 'plate' | 'foam' | 'pcb' | 'case';

export const EV63_LAYERS: Ev63Layer[] = [
  'keycaps',
  'switches',
  'plate',
  'foam',
  'pcb',
  'case',
];

/**
 * EV63 建模尺寸：外形与配列来自官方标称（300.9 × 126 × 18.6mm、6° 打字角），
 * 内部层位、键帽与轴体尺寸为按比例推导的示意值，不代表任何真实配件的适配结论。
 *
 * 键区局部坐标（stack）以“上盖顶面”为 0，向上为正；键区与上盖顶面共用同一 6° 斜面。
 */
export const EV63_METRICS = {
  caseWidth: 0.3009,
  caseDepth: 0.126,
  caseRadius: 0.004,
  bottomThickness: 0.0055,
  frontHeight: 0.0186,
  typingAngle: (6 * Math.PI) / 180,
  keyFieldOffsetZ: -0.005,
  bezelClearance: 0.001,
  keycapSize: 0.0165,
  keycapHeight: 0.0095,
  keycapBevel: 0.0011,
  keycapRadius: 0.0018,
  keycapTaperX: 0.0024,
  keycapTaperZ: 0.002,
  keycapBottomOffset: 0.0015,
  switchSize: 0.0135,
  switchHeight: 0.0065,
  plateThickness: 0.0015,
  plateTopOffset: -0.003,
  foamThickness: 0.0025,
  foamTopOffset: -0.0045,
  pcbThickness: 0.0016,
  pcbTopOffset: -0.008,
  holeSize: 0.014,
  ledStripHeight: 0.0016,
  ledStripWidth: 0.24,
  footHeight: 0.0022,
} as const;

/** Dark Knight 配色：黑色阳极外壳 + 深色 PBT 键帽 + 紫色轴心。 */
export const EV63_PALETTE = {
  caseTop: '#3a3e46',
  caseBottom: '#25282e',
  caseAccent: '#14161a',
  keycapAlpha: '#444852',
  keycapModifier: '#30333a',
  keycapAccent: '#5a5f6c',
  keycapLegend: '#e9ecf2',
  switchHousing: '#cfd4dd',
  switchStem: '#9a6ef0',
  plate: '#b7bbc3',
  foam: '#2c3039',
  pcb: '#10141b',
  led: '#6fd8ff',
  rim: '#c3a6ff',
} as const;

/** 阶梯键帽的相对行高（米）。 */
export const EV63_ROW_RISE = [0.0008, 0, -0.0006, 0.0002, 0.001] as const;

/** 拆解间距（米）。 */
export const EV63_EXPLODE_GAP = 0.018;

/** 各层拆解位移权重：外壳固定，其余层自下而上依次抬升。 */
export const EV63_EXPLODE_WEIGHTS: Record<Ev63Layer, number> = {
  keycaps: 3,
  switches: 2.2,
  plate: 1.4,
  foam: 0.8,
  pcb: 0.3,
  case: 0,
};

export type Ev63Placement = { id: string; x: number; z: number };

/** 键帽中心点（米，键盘中心为原点，Z 轴正方向为靠前）。 */
export function ev63KeyCenter(key: Ev63Key): { x: number; z: number } {
  return {
    x: (key.x + key.width / 2 - EV63_LAYOUT_WIDTH / 2) * EV63_UNIT,
    z:
      (key.row - (EV63_ROW_COUNT - 1) / 2) * EV63_UNIT +
      EV63_METRICS.keyFieldOffsetZ,
  };
}

/** 每个键位对应的轴体 / 开孔坐标。 */
export function ev63Placements(): Ev63Placement[] {
  return ev63Keys.map((key) => {
    const center = ev63KeyCenter(key);
    return { id: key.id, x: center.x, z: center.z };
  });
}

/** 键帽外形尺寸（米），宽键沿 X 方向拉伸。 */
export function ev63KeycapSize(key: Ev63Key): { width: number; depth: number } {
  return {
    width: key.width * EV63_UNIT - 0.0009,
    depth: EV63_METRICS.keycapSize,
  };
}

/** 键帽顶面高度（键区局部坐标，0 为上盖顶面）。 */
export function ev63KeycapTop(key: Ev63Key): number {
  return ev63KeycapBottom(key) + EV63_METRICS.keycapHeight;
}

/** 键帽底面高度（键区局部坐标）。 */
export function ev63KeycapBottom(key: Ev63Key): number {
  return (
    EV63_METRICS.plateTopOffset +
    EV63_METRICS.keycapBottomOffset +
    EV63_ROW_RISE[key.row]
  );
}

export function computeEv63ExplodeOffsets(
  gap: number = EV63_EXPLODE_GAP,
): Record<Ev63Layer, number> {
  const offsets = {} as Record<Ev63Layer, number>;
  EV63_LAYERS.forEach((layer) => {
    offsets[layer] = EV63_EXPLODE_WEIGHTS[layer] * gap;
  });
  return offsets;
}

export function ev63ExplodeTravel(offsets: Record<Ev63Layer, number>): number {
  return EV63_LAYERS.reduce((total, layer) => total + Math.abs(offsets[layer]), 0);
}

/** 键区外框尺寸（米）。 */
export function ev63KeyField(): { width: number; depth: number } {
  return {
    width: EV63_LAYOUT_WIDTH * EV63_UNIT,
    depth: EV63_ROW_COUNT * EV63_UNIT,
  };
}

/** 上盖开孔尺寸（米）。 */
export function ev63BezelOpening(): { width: number; depth: number } {
  const field = ev63KeyField();
  return {
    width: field.width + EV63_METRICS.bezelClearance * 2,
    depth: field.depth + EV63_METRICS.bezelClearance * 2,
  };
}

const EV63_LAYER_RULES: { pattern: RegExp; layer: Ev63Layer }[] = [
  { pattern: /keycap/i, layer: 'keycaps' },
  { pattern: /switch|stem/i, layer: 'switches' },
  { pattern: /plate/i, layer: 'plate' },
  { pattern: /foam|pad|gasket/i, layer: 'foam' },
  { pattern: /pcb|circuit/i, layer: 'pcb' },
];

/** GLB 节点名归层规则（未来加载授权模型时使用）；未识别的节点归入外壳层。 */
export function ev63LayerOfNodeName(name: string): Ev63Layer {
  const value = (name || '').trim();
  for (const rule of EV63_LAYER_RULES) {
    if (rule.pattern.test(value)) return rule.layer;
  }
  return 'case';
}

export const EV63_PRODUCT = {
  name: 'EV63',
  brand: 'IQUNIX',
  variant: 'Dark Knight',
  summary: '60% 配列 · 64 键 · 霍尔磁轴铝合金键盘',
  specs: [
    { label: '配列', value: '60% ANSI · 64 键' },
    { label: '尺寸', value: '300.9 × 126 × 18.6mm' },
    { label: '打字角', value: '6°' },
    { label: '外壳', value: 'CNC 铝合金 · 阳极氧化' },
    { label: '定位板', value: '铝定位板 · tray mount' },
    { label: '轴体', value: '霍尔磁轴 · 可调触发行程' },
    { label: '键帽', value: 'PBT 二色成型' },
    { label: '轮询率', value: '8000Hz' },
  ],
  source: {
    label: 'IQUNIX 官方产品页',
    url: 'https://iqunix.com/products/iqunix-ev63',
    capturedAt: '2026-12-17',
  },
} as const;

export { EV63_KEY_COUNT, EV63_LAYOUT_WIDTH, EV63_ROW_COUNT, ev63Keys };
