import type { PartTraits } from './types';
import type { LayoutId } from './types';

/**
 * 目录中的配列变体 id 形如 `pcb-main-layout-60-ansi-61`，
 * 其属性必须继承基础件 `pcb-main`。这里用固定后缀规则剥离，
 * 而不是正则乱猜，避免把 `case-navy` 这类正常 id 剥坏。
 */
const LAYOUT_SUFFIXES = ['-layout-60-ansi-61', '-layout-tkl-ansi-87', '-layout-100-ansi-104'] as const;

export function basePartId(id: string): string {
  for (const suffix of LAYOUT_SUFFIXES) {
    if (id.endsWith(suffix)) return id.slice(0, -suffix.length);
  }
  return id;
}

/**
 * 75% 模板的零件 layout 字段是简写 `ansi-81`，其余三档直接用 layoutId。
 * 这与 src/lib/project.ts 和 src/data/catalog.ts 里的既有约定保持一致。
 */
export function layoutKey(layoutId: LayoutId): string {
  return layoutId === 'layout-75-ansi-81' ? 'ansi-81' : layoutId;
}

export function parseTraits(raw: unknown): Record<string, PartTraits> {
  if (!raw || typeof raw !== 'object') return {};
  const root = raw as { traits?: unknown };
  if (!root.traits || typeof root.traits !== 'object' || Array.isArray(root.traits)) return {};
  const allowed = new Set(['feel', 'forceBand', 'sound', 'flex', 'dampening', 'colorTone']);
  const result: Record<string, PartTraits> = {};
  for (const [id, value] of Object.entries(root.traits as Record<string, unknown>)) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) continue;
    const traits: PartTraits = {};
    for (const [field, fieldValue] of Object.entries(value as Record<string, unknown>)) {
      if (allowed.has(field) && typeof fieldValue === 'string' && fieldValue) {
        traits[field as keyof PartTraits] = fieldValue;
      }
    }
    result[id] = traits;
  }
  return result;
}

/** 取属性时按基础件回退，保证派生变体与基础件一致。 */
export function traitsFor(partId: string, traits: Record<string, PartTraits>): PartTraits {
  return traits[partId] ?? traits[basePartId(partId)] ?? {};
}

/**
 * 把 traits 编码成稳定、可比较、可解释的字符串。
 * 只在打分与 diff 里用，不参与用户展示原文。
 */
export function traitSignature(traits: PartTraits): string {
  return Object.keys(traits)
    .sort()
    .map((key) => `${key}=${traits[key as keyof PartTraits]}`)
    .join(',');
}
