export type HeroTheme = 'purple' | 'green';

export type HeroLayer = 'keycaps' | 'switches' | 'plate' | 'pcb' | 'case' | 'trim';

export type HeroPalette = {
  case: string;
  keycapBase: string;
  keycapModifier: string;
  switchHousing: string;
  switchStem: string;
  plate: string;
  pcb: string;
  rim: string;
};

export const HERO_THEMES: HeroTheme[] = ['purple', 'green'];

export const HERO_PALETTES: Record<HeroTheme, HeroPalette> = {
  purple: {
    case: '#7a68b8',
    keycapBase: '#efeafc',
    keycapModifier: '#a98ee8',
    switchHousing: '#6f5fa8',
    switchStem: '#e9e2ff',
    plate: '#b9bccb',
    pcb: '#1d2430',
    rim: '#c3a6ff',
  },
  green: {
    case: '#6f8559',
    keycapBase: '#f1f6e8',
    keycapModifier: '#b9e884',
    switchHousing: '#5c6f47',
    switchStem: '#eefadc',
    plate: '#b3b8a9',
    pcb: '#1b2419',
    rim: '#d5ff9b',
  },
};

export const HERO_MODEL_URL = '/models/innerscene-75-case.glb';

/**
 * 首页 3D 主体使用的实测模型参数（单位：米，与 GLB 一致）。
 * 来源：public/models/innerscene-75-case.glb 的节点平移与访问器包围盒。
 */
export const HERO_MODEL_METRICS = {
  plateWidth: 0.3128,
  plateDepth: 0.131,
  plateY: 0.022,
  plateThickness: 0.0015,
  switchY: 0.025,
  switchSize: 0.0135,
  switchHeight: 0.006,
  keycapY: 0.027,
  pcbY: 0.0098,
  caseY: 0.0196,
  holeSize: 0.014,
  keycapSize: 0.01635,
};

export const HERO_LAYER_RULES: { pattern: RegExp; layer: HeroLayer }[] = [
  { pattern: /^Keycap\s/i, layer: 'keycaps' },
  { pattern: /^Switch mounting plate/i, layer: 'plate' },
  { pattern: /^Switch\s/i, layer: 'switches' },
  { pattern: /circuit/i, layer: 'pcb' },
  { pattern: /plate support|seated plate screw/i, layer: 'plate' },
  { pattern: /case/i, layer: 'case' },
  { pattern: /usb|rubber isolation foot/i, layer: 'trim' },
];

export function layerOfNodeName(name: string): HeroLayer {
  const value = (name || '').trim();
  for (const rule of HERO_LAYER_RULES) {
    if (rule.pattern.test(value)) return rule.layer;
  }
  return 'trim';
}

const MODIFIER_PATTERN =
  /^(esc|tab|caps|shift|ctrl|control|alt|win|cmd|fn|menu|enter|return|back|backspace|space|up|down|left|right|del|delete|insert|home|end|pgup|pgdn|prtsc|scroll|pause)/;

export function isModifierKeycap(label: string): boolean {
  const normalized = (label || '')
    .trim()
    .toLowerCase()
    .replace(/^[rl](?=shift|ctrl|alt|win|meta|fn)/, '');
  return MODIFIER_PATTERN.test(normalized);
}

export function keycapLabelFromNodeName(name: string): string {
  const match = /^Keycap\s+\d+\s*(.*)$/i.exec((name || '').trim());
  return match ? match[1].trim() : '';
}

export type HeroNodeKind = {
  layer: HeroLayer;
  modifier: boolean;
  label: string;
};

export function classifyHeroNode(name: string): HeroNodeKind {
  const layer = layerOfNodeName(name);
  const label = layer === 'keycaps' ? keycapLabelFromNodeName(name) : '';
  return { layer, label, modifier: layer === 'keycaps' && isModifierKeycap(label) };
}

export type LayerStack = { layer: HeroLayer; centerY: number };

export const HERO_EXPLODE_GAP = 0.012;

export const HERO_EXPLODE_WEIGHTS: Record<HeroLayer, number> = {
  keycaps: 1,
  switches: 0.5,
  plate: 0,
  pcb: -0.5,
  case: -1,
  trim: -1,
};

export function computeExplodeOffsets(
  stack: LayerStack[],
  gap: number = HERO_EXPLODE_GAP,
): Record<HeroLayer, number> {
  const offsets: Record<HeroLayer, number> = {
    keycaps: 0,
    switches: 0,
    plate: 0,
    pcb: 0,
    case: 0,
    trim: 0,
  };
  const present = new Set(stack.map((item) => item.layer));
  (Object.keys(HERO_EXPLODE_WEIGHTS) as HeroLayer[]).forEach((layer) => {
    if (!present.has(layer)) return;
    offsets[layer] = HERO_EXPLODE_WEIGHTS[layer] * gap;
  });
  return offsets;
}

export function explodeTravel(offsets: Record<HeroLayer, number>): number {
  return (Object.keys(offsets) as HeroLayer[]).reduce(
    (total, layer) => total + Math.abs(offsets[layer]),
    0,
  );
}

export function fitCameraDistance(
  radius: number,
  fovDeg: number,
  aspect: number,
  padding = 1.12,
): number {
  const safeRadius = Math.max(radius, 0.0001);
  const halfFov = ((fovDeg * Math.PI) / 180) / 2;
  const vertical = safeRadius / Math.sin(halfFov);
  const horizontal =
    safeRadius / Math.sin(Math.atan(Math.tan(halfFov) * Math.max(aspect, 0.01)));
  return Math.max(vertical, horizontal) * padding;
}

export function normalizeHeroTheme(value: string | null | undefined): HeroTheme {
  return value === 'green' ? 'green' : 'purple';
}

function parseHex(value: string): number[] {
  const hex = (value || '').trim().replace('#', '');
  const full = hex.length === 3 ? hex.split('').map((char) => char + char).join('') : hex;
  return [0, 2, 4].map((offset) => {
    const parsed = parseInt(full.slice(offset, offset + 2), 16);
    return Number.isFinite(parsed) ? parsed : 0;
  });
}

export function mixHex(base: string, tint: string, amount: number): string {
  const from = parseHex(base);
  const to = parseHex(tint);
  const ratio = Math.min(1, Math.max(0, amount));
  const mixed = from.map((value, index) => Math.round(value + (to[index] - value) * ratio));
  return (
    '#' +
    mixed
      .map((value) => value.toString(16).padStart(2, '0'))
      .join('')
  );
}
