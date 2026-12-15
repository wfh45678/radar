import { test, expect, type Page } from '@playwright/test';

// These UI checks can run directly against Vite, without an account or database.
async function choose(page: Page, name: string) {
  await page.getByRole('button', {name: /^(主题|Theme)$/}).click();
  await page.getByRole('menuitem', {name: new RegExp(name)}).click();
}

test.beforeEach(async ({ context }) => {
  await context.route('**/services/v1/common/getCaptcha*', route => route.fulfill({
    contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="140" height="30"/>',
  }));
});

test('主题保留表单值、跨标签同步并响应系统明暗切换', async ({ page, context }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('/#/login');
  const root = page.locator('html');
  await expect(root).toHaveAttribute('data-theme', 'blue');
  await page.getByLabel('用户名').fill('demo');
  await choose(page, '松石绿');
  await expect(root).toHaveAttribute('data-theme', 'jade');
  await expect(page.getByLabel('用户名')).toHaveValue('demo');
  await page.reload();
  await expect(root).toHaveAttribute('data-theme', 'jade');
  const other = await context.newPage();
  await other.goto('/#/login');
  await choose(other, '鸢尾紫');
  await expect(root).toHaveAttribute('data-theme', 'violet');
  await other.close();
  await choose(page, '跟随系统');
  await expect(root).toHaveAttribute('data-theme', 'blue');
  await page.emulateMedia({ colorScheme: 'dark' });
  await expect(root).toHaveAttribute('data-theme', 'night');
  await page.getByTitle('Switch to English').click();
  await expect(root).toHaveAttribute('lang', 'en');
  await choose(page, 'Midnight');
  await page.emulateMedia({ colorScheme: 'light' });
  await expect(root).toHaveAttribute('data-theme', 'night');
  await expect(root).toHaveAttribute('lang', 'en');
});

test('移动端场景搜索和筛选在切换主题后保留', async ({ page }) => {
  await page.setViewportSize({width:390, height:844});
  const list = [
    {id:1, label:'交易风控', status:1, entityName:'userId'},
    {id:2, label:'交易风控（副本）', status:2, entityName:'userId'},
  ];
  await page.route('**/services/v1/scenario', route => route.fulfill({json:{success:true, data:{page:{list}}}}));
  await page.goto('/#/scenarioList');
  const rows = page.locator('#table .ant-table-row');
  await expect(rows).toHaveCount(2);
  await page.getByRole('button', {name:/已停用/}).click();
  await expect(rows).toHaveCount(1);
  const search = page.getByPlaceholder('搜索场景名称');
  await search.fill('[');
  await expect(page.getByText('没有符合条件的场景')).toBeVisible();
  await search.fill('交易');
  await choose(page, '深空黑');
  await expect(search).toHaveValue('交易');
  await expect(rows).toHaveCount(1);
  await expect(rows).toContainText('副本');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'night');
  await expect(page.evaluate(() => document.documentElement.scrollWidth)).resolves.toBe(390);
  await page.getByRole('button', {name:'查看'}).click();
  await expect(page.getByRole('dialog')).toBeVisible();
});

test('登录页与控制台共用主题，切换后弹窗和图表可用', async ({ page }) => {
  const model = {id:1, label:'交易风控', status:1, entityName:'userId'};
  const data: Record<string, unknown> = {
    scenario: {page:{list:[model]}},
    'scenario/list': {scenarioList:[model]},
    'rule/hitsSort/1': {hits:[{id:1, count:13, ruleLable:'单笔交易金额'}]},
  };
  await page.route('**/services/v1/**', route => {
    const path = new URL(route.request().url()).pathname.split('/v1/')[1];
    if (path === 'common/getCaptcha') return route.fallback();
    return route.fulfill({json:{success:true, data:data[path] || {list:[]}}});
  });
  await page.goto('/#/login');
  await choose(page, '鸢尾紫');
  await page.getByRole('button', {name:'登录'}).click();
  await expect(page.getByRole('alert')).toContainText('请输入用户名');
  await page.goto('/#/scenarioList');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'violet');
  await page.getByRole('button', {name:/新建场景/}).click();
  await expect(page.getByRole('dialog')).toContainText('新建场景');
  await page.locator('.ant-modal-close').click();
  await page.getByRole('link', {name:/统计报表/}).click();
  await page.getByText('规则命中', {exact:true}).click();
  await expect(page.locator('#echartsMain canvas')).toBeVisible();
  await choose(page, '深空黑');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'night');
  await expect(page.locator('#echartsMain canvas')).toBeVisible();
  await expect(page.locator('#table')).toContainText('单笔交易金额');
});
