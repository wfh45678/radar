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

test('新建场景显示本地化名称，校验后提交所选策略', async ({ page }) => {
  const requests: unknown[] = [];
  await page.route('**/services/v1/scenario', route => {
    if (route.request().method() === 'PUT') requests.push(route.request().postDataJSON());
    const list = [{id:1, label:'交易风控', status:1, entityName:'userId'}];
    return route.fulfill({json:{success:true, data:{page:{list}}}});
  });
  await page.route('**/services/v1/scenario/templates', route => route.fulfill({json:{success:true, data:{templates:[]}}}));
  await page.goto('/#/scenarioList');
  const open = page.getByRole('button', {name:/新建场景/});
  await open.click();
  const dialog = page.getByRole('dialog');
  const name = dialog.getByRole('textbox', {name:'场景名称'});
  const submit = dialog.getByRole('button', {name:'创建场景'});
  await expect(name).toBeFocused();
  await expect(dialog).not.toContainText('add.form.');
  await dialog.getByText('失败放行').click();
  await expect(dialog.getByRole('alert')).toContainText('高风险请求');
  await expect(dialog).not.toContainText('请输入场景名');
  await submit.click();
  await expect(dialog).toContainText('请输入场景名');
  await name.fill('交易风控');
  await submit.click();
  await expect(dialog).toContainText('该名称已被使用');
  expect(requests).toHaveLength(0);
  await name.fill('支付风控');
  await submit.click();
  await expect(dialog).toBeHidden();
  expect(requests).toEqual([expect.objectContaining({label:'支付风控', degradePolicy:'FAIL_OPEN'})]);
  await open.click();
  await expect(name).toHaveValue('');
  await expect(dialog.getByRole('radio', {name:/失败即拒/})).toBeChecked();
  await dialog.getByRole('button', {name:/从模板创建/}).click();
  await expect(page.getByRole('dialog', {name:'官方模板库'})).toBeVisible();
  await page.locator('.ant-modal-close:visible').last().click();
  await page.getByTitle('Switch to English').click();
  await page.getByRole('button', {name:/Create Scenario/}).click();
  await expect(dialog.getByRole('textbox', {name:'Scenario name'})).toBeVisible();
});
