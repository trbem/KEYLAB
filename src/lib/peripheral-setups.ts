export type SetupItem = { name: string; imageUrl: string | null };
export type PeripheralSetup = { id: string; title: string; keyboard: SetupItem; mouse: SetupItem; headset: SetupItem; createdAt: string };
export const SETUP_STORAGE_KEY = 'keylab-peripheral-setups-v1';

export function safeImageUrl(value: string): string | null {
  if (!value.trim()) return null;
  try { const url = new URL(value.trim()); return url.protocol === 'https:' && !url.username && !url.password ? url.href : null; } catch { return null; }
}

export function parseSetups(value: string | null): PeripheralSetup[] {
  if (value === null) return [];
  const data: unknown = JSON.parse(value);
  if (!Array.isArray(data)) throw new Error('搭配数据格式无效');
  const ids = new Set<string>();
  return data.map((entry: unknown) => {
    if (!entry || typeof entry !== 'object') throw new Error('搭配数据格式无效');
    const item = entry as Record<string, unknown>;
    if (typeof item.id !== 'string' || !item.id || ids.has(item.id) || typeof item.title !== 'string' || !item.title || typeof item.createdAt !== 'string' || Number.isNaN(Date.parse(item.createdAt))) throw new Error('搭配数据格式无效');
    const readItem = (value: unknown): SetupItem => {
      if (!value || typeof value !== 'object') throw new Error('设备资料格式无效');
      const part = value as Record<string, unknown>;
      if (typeof part.name !== 'string' || !part.name || (part.imageUrl !== null && (typeof part.imageUrl !== 'string' || !safeImageUrl(part.imageUrl)))) throw new Error('设备资料格式无效');
      return { name: part.name, imageUrl: part.imageUrl as string | null };
    };
    ids.add(item.id);
    return { id: item.id, title: item.title, keyboard: readItem(item.keyboard), mouse: readItem(item.mouse), headset: readItem(item.headset), createdAt: item.createdAt };
  });
}
