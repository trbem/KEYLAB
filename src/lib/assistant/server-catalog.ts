import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { Part } from '../types';
import type { CompatibilityRule } from '../compatibility';
import { parseTraits } from './traits';
import type { PartTraits, SolveInput } from './types';

export type ServerCatalog = {
  parts: Part[];
  rules: CompatibilityRule[];
  traits: Record<string, PartTraits>;
};

let cache: { value: ServerCatalog; at: number } | null = null;
const TTL_MS = 30_000;

/**
 * 服务端目录读取。
 * 故意只读本地数据文件：求解必须可复现，不能让一次上游抖动改变推荐结果。
 */
export async function loadServerCatalog(): Promise<ServerCatalog> {
  const now = Date.now();
  if (cache && now - cache.at < TTL_MS) return cache.value;

  const [productsRaw, rulesRaw, traitsRaw] = await Promise.all([
    readFile(join(process.cwd(), 'src', 'data', 'demo-products.json'), 'utf8'),
    readFile(join(process.cwd(), 'src', 'data', 'demo-rules.json'), 'utf8'),
    readFile(join(process.cwd(), 'src', 'data', 'part-traits.json'), 'utf8'),
  ]);

  const parts = JSON.parse(productsRaw) as Part[];
  const rules = JSON.parse(rulesRaw) as CompatibilityRule[];
  const traits = parseTraits(JSON.parse(traitsRaw));

  if (!Array.isArray(parts) || !Array.isArray(rules)) throw new Error('目录数据格式无效');

  const value: ServerCatalog = { parts, rules, traits };
  cache = { value, at: now };
  return value;
}

export function toSolveInput(catalog: ServerCatalog, intent: SolveInput['intent'], limit?: number): SolveInput {
  return { parts: catalog.parts, rules: catalog.rules, traits: catalog.traits, intent, limit };
}
