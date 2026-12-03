import { expect, test } from '@playwright/test';
import { login, gotoWithAuth } from './helpers';

/**
 * v6.0/v6.1 AI 助手（未配置默认态）e2e：
 * AI 设置页渲染（BYOK 表单/未启用）→ 异因分析 Tab 零 Token UI 可用且 AI 解读按钮不渲染 →
 * 规则编辑器 AI 起草按钮不渲染（降级约定：未配置 AI 时按钮不渲染）。
 * 流式链路由 L3 AiAssistantIntegrationTest 覆盖（Testcontainers + SSE 桩）。
 */

const UNIQUE = Date.now();
const SCENARIO_NAME = `e2e_ai_${UNIQUE}`;
let authToken = '';
let modelId = 0;

async function api(request: any, method: string, url: string, opts: any = {}) {
  const res = await request.fetch(url, {
    method,
    headers: { 'x-auth-token': authToken },
    ...opts,
  });
  expect(res.ok(), `${method} ${url} HTTP ${res.status()}`).toBeTruthy();
  const json = await res.json();
  expect(json.success, `${method} ${url} 应成功: ${JSON.stringify(json).slice(0, 300)}`).toBeTruthy();
  return json;
}

test.describe.serial('AI 助手未配置默认态', () => {
  test('step0 登录并导入 transaction-risk 模板', async ({ page, request }) => {
    authToken = await login(page);
    const imported = await api(request, 'POST',
      `/services/v1/scenario/templates/transaction-risk/import?scenarioName=${SCENARIO_NAME}`);
    modelId = imported.data.id;
    expect(modelId).toBeTruthy();
    await api(request, 'POST', `/services/v1/scenario/build/${modelId}`);
    await api(request, 'POST', `/services/v1/scenario/enable/${modelId}`);
  });

  test('step1 AI 设置页渲染（BYOK 表单 + 未启用 + 隐私说明）', async ({ page }) => {
    await gotoWithAuth(page, '#/aiSetting', authToken);
    await expect(page.getByText('LLM 接入（OpenAI 兼容协议，BYOK）')).toBeVisible({ timeout: 20_000 });
    await expect(page.getByPlaceholder(/api\.deepseek\.com/)).toBeVisible();
    await expect(page.getByText('未启用')).toBeVisible();
    await expect(page.getByText('隐私说明：开启 AI 后')).toBeVisible();
    await expect(page.getByRole('button', { name: '连接测试' })).toBeVisible();
  });

  test('step2 异因分析 Tab：运行分析可用且 AI 归因解读按钮不渲染（未配置降级）', async ({ page }) => {
    await gotoWithAuth(page, '#/report', authToken);
    // 报表页选择场景（antd Select，取第一个选项——导入的场景已在列表）
    await page.locator('.ant-select').first().click();
    await page.locator('.ant-select-item-option').first().click();
    await page.getByText('异因分析').click();
    await expect(page.getByText('双时间窗对比全部引擎侧现算')).toBeVisible({ timeout: 20_000 });
    await page.getByRole('button', { name: '运行分析' }).click();
    await expect(page.getByText('逐策略决策分布对比').first()).toBeVisible({ timeout: 20_000 });
    // 未配置 AI：AI 归因解读按钮不渲染（降级约定）；结果表正常
    await expect(page.getByRole('button', { name: 'AI 归因解读' })).toHaveCount(0);
  });

  test('step2b 特征分布监控 Tab：零 Token UI 可用且 AI 解读按钮不渲染（未配置降级）', async ({ page }) => {
    await gotoWithAuth(page, '#/report', authToken);
    await page.locator('.ant-select').first().click();
    await page.locator('.ant-select-item-option').first().click();
    await page.getByText('特征分布监控').click();
    await expect(page.getByText('四类信号零 Token 引擎侧现算')).toBeVisible({ timeout: 20_000 });
    // 未配置 AI：AI 解读按钮不渲染（降级约定）
    await expect(page.getByRole('button', { name: 'AI 解读' })).toHaveCount(0);
  });

  test('step3 规则编辑器：AI 起草按钮不渲染（未配置降级）', async ({ page }) => {
    await gotoWithAuth(page, `#/strategy/${modelId}`, authToken);
    await page.getByText('异常交易').waitFor({ state: 'visible', timeout: 20_000 });
    const row = page.locator('tr', { hasText: '异常交易' });
    await row.getByRole('link', { name: '配置' }).click();
    // 规则编辑器渲染（保存按钮存在）
    await expect(page.getByRole('button', { name: '保存' }).first()).toBeVisible({ timeout: 20_000 });
    // 未配置 AI：AI 起草按钮不渲染
    await expect(page.getByRole('button', { name: 'AI 起草' })).toHaveCount(0);
  });
});
