import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.route('**/rest/v1/**', (route) =>
    route.fulfill({ status: 400, contentType: 'application/json', body: '{}' }),
  );
});

test('首页主视觉为 EV63 建模，可切换拆解演示', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.home-canvas canvas')).toBeVisible({ timeout: 30000 });
  await expect(page.getByText('IQUNIX EV63 · Dark Knight')).toBeVisible();
  await expect(page.getByText('60% ANSI · 64 键')).toBeVisible();
  const demo = page.getByRole('button', { name: /观看演示/ });
  await demo.click();
  await expect(page.getByRole('button', { name: /回到成品/ })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(page.getByRole('link', { name: /EV63 3D 预览/ })).toHaveAttribute(
    'href',
    '/parts/ev63',
  );
});

test('EV63 产品页：真实 Canvas、拆解滑杆、参数与声明', async ({ page }) => {
  await page.goto('/parts/ev63');
  const canvas = page.locator('.ev63-canvas canvas');
  await expect(canvas).toBeVisible({ timeout: 30000 });
  // 画布挂载后由 ResizeObserver 撑满容器，等尺寸稳定再断言
  await expect
    .poll(async () => (await canvas.boundingBox())?.height ?? 0, { timeout: 15000 })
    .toBeGreaterThan(200);
  const box = await canvas.boundingBox();
  expect(box?.width ?? 0).toBeGreaterThan(200);
  expect(box?.height ?? 0).toBeGreaterThan(200);

  await expect(page.getByRole('heading', { name: /IQUNIX EV63/ })).toBeVisible();
  await expect(page.getByText('非官方模型')).toBeVisible();
  await expect(page.getByText('本页不含价格与购买链接')).toBeVisible();
  await expect(page.getByText('300.9 × 126 × 18.6mm')).toBeVisible();
  await expect(page.getByRole('link', { name: /IQUNIX 官方产品页/ })).toHaveAttribute(
    'href',
    'https://iqunix.com/products/iqunix-ev63',
  );

  const slider = page.getByLabel('爆炸程度');
  await expect(slider).toHaveValue('0');
  await page.getByRole('button', { name: '拆解' }).click();
  await expect(slider).toHaveValue('1');
  await page.getByRole('button', { name: '合体' }).click();
  await expect(slider).toHaveValue('0');

  await page.getByRole('button', { name: '重置视角' }).click();
  await expect(canvas).toBeVisible();
});

test('EV63 产品页：WebGL 不可用时给出降级提示', async ({ page }) => {
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    const blocked = function getContext(this: HTMLCanvasElement, contextId: string, options?: unknown) {
      if (contextId.startsWith('webgl')) return null;
      return (original as (id: string, options?: unknown) => unknown).call(this, contextId, options);
    };
    HTMLCanvasElement.prototype.getContext = blocked as typeof HTMLCanvasElement.prototype.getContext;
  });
  await page.goto('/parts/ev63');
  await expect(page.getByText('无法使用 WebGL')).toBeVisible();
  await expect(page.locator('.ev63-canvas canvas')).toHaveCount(0);
});
