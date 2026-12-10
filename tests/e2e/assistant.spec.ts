import { test, expect } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.route('**/rest/v1/**', route =>
    route.fulfill({ status: 400, contentType: 'application/json', body: JSON.stringify({ code: 'TEST_OFFLINE', message: 'offline' }) }),
  );
});

test('组装助手：生成方案并应用到工作台', async ({ page }) => {
  await page.goto('/builder');
  await expect(page.locator('.canvas-wrap canvas')).toBeVisible({ timeout: 20000 });

  await page.getByRole('button', { name: '组装助手 ✧' }).click();
  await expect(page.getByRole('heading', { name: '说说你想要什么' })).toBeVisible();

  await page.getByLabel('描述你的需求').fill('预算一千五，75 配列，安静一点用来办公');
  await page.getByRole('button', { name: '生成方案 →' }).click();

  // 方案卡片出现并带总价
  const planHead = page.locator('.assistant-plan-head');
  await expect(planHead).toBeVisible({ timeout: 30000 });
  await expect(planHead).toContainText('¥');

  // 9 个槽位都给出建议
  await expect(page.locator('.assistant-slots li')).toHaveCount(9);
  await expect(page.locator('.assistant-badge')).toHaveText('规则解析');

  // 应用后回到当前配置，且实际装上了零件
  await page.getByRole('button', { name: '应用到工作台' }).click();
  await expect(page.getByRole('heading', { name: '当前配置' })).toBeVisible();
  await expect(page.getByRole('status')).toContainText('已安装');
});

test('组装助手：预算过低时给出最低价而不是编方案', async ({ page }) => {
  await page.goto('/builder');
  await expect(page.locator('.canvas-wrap canvas')).toBeVisible({ timeout: 20000 });
  await page.getByRole('button', { name: '组装助手 ✧' }).click();
  await page.getByLabel('描述你的需求').fill('预算 800 块配一把 75%');
  await page.getByRole('button', { name: '生成方案 →' }).click();

  const infeasible = page.locator('.assistant-infeasible');
  await expect(infeasible).toBeVisible({ timeout: 30000 });
  await expect(infeasible).toContainText('没有可行方案');
  await expect(infeasible).toContainText('1443.00');
  await expect(page.getByRole('button', { name: '应用到工作台' })).toHaveCount(0);
});

test('组装助手：预设按钮可直接出方案', async ({ page }) => {
  await page.goto('/builder');
  await expect(page.locator('.canvas-wrap canvas')).toBeVisible({ timeout: 20000 });
  await page.getByRole('button', { name: '组装助手 ✧' }).click();
  await page.locator('.assistant-presets button').first().click();
  await expect(page.locator('.assistant-plan-head')).toBeVisible({ timeout: 30000 });
});

test('组装助手：窄屏下仍可访问', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/builder');
  // 窄屏默认折叠右侧面板；折叠后模式切换行必须仍然可见，否则助手入口会消失。
  await expect(page.getByRole('button', { name: '组装助手 ✧' })).toBeVisible();
  await page.getByRole('button', { name: '组装助手 ✧' }).click();
  await expect(page.getByLabel('描述你的需求')).toBeVisible();
  await page.getByLabel('描述你的需求').fill('预算一千五，75 配列');
  await page.getByRole('button', { name: '生成方案 →' }).click();
  await expect(page.locator('.assistant-plan-head')).toBeVisible({ timeout: 30000 });
});
