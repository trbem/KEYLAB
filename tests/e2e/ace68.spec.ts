import { expect, test } from '@playwright/test';

test('银羽 68 键预览支持拆解和视角重置', async ({ page }) => {
  await page.goto('/parts/ace68');
  await expect(page.getByRole('heading', { name: 'Ace 68 GT 银羽' })).toBeVisible();
  await expect(page.getByText('非官方模型', { exact: false })).toBeVisible();
  await expect(page.locator('.ace-stage canvas')).toBeVisible();
  // 等待首帧渲染完成，否则早期点击会被射线拾取忽略
  await page.waitForTimeout(1500);
  const bounds = await page.locator('.ace-stage canvas').boundingBox();
  if (!bounds) throw new Error('3D 画布没有可点击区域');
  const canvas = page.locator('.ace-stage canvas');
  const footer = page.getByText('已选择：', { exact: false });
  let picked = false;
  for (const y of [.35, .45, .55, .65]) {
    for (const x of [.25, .35, .45, .55, .65, .75]) {
      await canvas.click({ position: { x: bounds.width * x, y: bounds.height * y } });
      try { await expect(footer).toBeVisible({ timeout: 500 }); picked = true; break; } catch { /* 该点未命中键帽，继续尝试 */ }
    }
    if (picked) break;
  }
  expect(picked, '点击画布应能选中至少一个键帽').toBeTruthy();
  await page.getByRole('button', { name: '拆解' }).click();
  await expect(page.getByLabel('爆炸程度')).toHaveValue('1');
  await page.getByRole('button', { name: '合体' }).click();
  await expect(page.getByLabel('爆炸程度')).toHaveValue('0');
  await page.getByRole('button', { name: '重置视角' }).click();
  await expect(page.locator('.ace-stage canvas')).toBeVisible();
});

test('窄屏及 WebGL 不可用时显示说明', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, ...args: Parameters<typeof original>) {
      if (args[0] === 'webgl' || args[0] === 'webgl2') return null;
      return original.apply(this, args);
    } as typeof original;
  });
  await page.goto('/parts/ace68');
  await expect(page.getByText('此浏览器无法使用 WebGL', { exact: false })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
