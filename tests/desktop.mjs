import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { _electron as electron } from 'playwright-core';

const profile = await mkdtemp(join(tmpdir(), 'research-os-smoke-'));
const env = { ...process.env };
const packaged = process.argv.includes('--packaged');
delete env.ELECTRON_RUN_AS_NODE;
let app;
async function open() {
  const args = ['--user-data-dir=' + profile, '--smoke-test'];
  if (!packaged) args.push('.');
  app = await electron.launch({
    args,
    env,
    timeout: 20000,
    ...(packaged
      ? {
          executablePath: join(
            process.cwd(),
            'release',
            'Research OS-win32-x64',
            'Research OS.exe',
          ),
        }
      : {}),
  });
  assert.equal(await app.evaluate(({ app }) => app.getPath('userData')), profile);
  app.process().stderr.on('data', (data) => process.stderr.write(data));
  const page = await app.firstWindow({ timeout: 12000 });
  page.on('pageerror', console.error);
  page.setDefaultTimeout(8000);
  await page.locator('.workspace').waitFor();
  return page;
}
try {
  await mkdir('.artifacts', { recursive: true });
  const page = await open();
  console.log('Desktop started');
  const button = (name) => page.getByRole('button', { name, exact: true });
  const approve = async () => {
    await button('审阅并运行').click();
    await button('批准运行').click();
    await page.locator('.badge.done,.badge.failed').waitFor({ timeout: 35000 });
    assert.equal(
      await page.locator('.badge').textContent(),
      '已完成',
      await page.locator('.task-scroll').innerText(),
    );
    return (await page.evaluate(() => window.research.snapshot())).state.projects[0].jobs[0].result;
  };
  const capture = async (name) => {
    // The hidden Electron window may pause CSS transitions between frames.
    await page.mouse.move(1, 1);
    await page.evaluate(async () => {
      await document.fonts.ready;
      for (const animation of document.getAnimations()) animation.finish();
    });
    const png = await app.evaluate(async ({ BrowserWindow }) => {
      const contents = BrowserWindow.getAllWindows()[0].webContents;
      // Flush the pre-transition frame cached by the hidden compositor.
      await contents.capturePage();
      const shot = await contents.capturePage();
      return shot.toPNG().toString('base64');
    });
    if (png) await writeFile('.artifacts/' + name + '.png', Buffer.from(png, 'base64'));
  };
  await capture('overview');
  const win = await approve();
  console.log('Windows', win.maximum, win.p95, win.missed);
  await page.locator('.results').waitFor();
  await capture('workspace');
  if (process.env.ROS_TEST_WSL === '1') {
    await button('复用参数').click();
    await page.getByLabel('执行环境').selectOption('wsl');
    await button('创建待审批任务').click();
    const linux = await approve();
    assert.deepEqual(win.histogram, linux.histogram);
    console.log('WSL histogram matches Windows');
  }
  await button('新建实验').click();
  await page.getByLabel('执行环境').selectOption('ssh');
  await page.getByLabel('已授权的 SSH 主机别名').fill('-oProxyCommand=foo');
  assert.ok(await button('创建待审批任务').isDisabled());
  await button('取消').click();
  await button('深色模式').click();
  await page.locator('html[data-theme="dark"]').waitFor();
  await capture('dark');
  await button('切换实验面板').click();
  await page.locator('.tasks').waitFor({ state: 'hidden' });
  await button('切换实验面板').click();
  await button('浅色模式').click();
  await button('新建项目').click();
  await page.getByLabel('项目名称').fill('离线测试');
  await page.locator('dialog').getByText('新建项目', { exact: true }).last().click();
  await button('创建会议').click();
  await page.getByLabel('会议主题').fill('独立讨论');
  await page.locator('dialog .choice').last().click();
  await page.locator('dialog button.primary').click();
  await page.getByRole('heading', { name: '独立讨论' }).waitFor();
  await page.locator('.peer').nth(1).click();
  await page.getByLabel('消息', { exact: true }).fill('local note');
  await button('仅记录').click();
  await page.getByText('local note').waitFor();
  await page.getByLabel('消息', { exact: true }).fill('draft for test');
  await button('咨询程砚').click();
  assert.ok(await button('确认发送').isDisabled());
  await button('取消').click();
  await page.locator('.channel').first().click();
  assert.equal(await page.getByText('local note').count(), 0);
  await button('团队与客户端').click();
  await capture('team');
  const name = page.getByLabel('理论与工程的显示名称');
  await name.fill(' ');
  assert.ok(await button('保存设置').isDisabled());
  await name.fill('林序');
  assert.ok(await button('保存设置').isDisabled());
  await name.fill('  蓝舟  ');
  await page.getByLabel('科研统筹的显示名称').fill('Nova');
  await page.getByLabel('探索与评议的显示名称').fill('Casey');
  await page.getByLabel('程砚 的模型').fill('demo-model');
  await button('保存设置').click();
  await page.locator('dialog').waitFor({ state: 'detached' });
  await page.getByText('蓝舟', { exact: true }).waitFor();
  await page.keyboard.press('Control+k');
  await page.getByLabel('搜索内容').waitFor();
  await page.keyboard.insertText('蓝舟');
  await page.keyboard.press('Enter');
  await page.getByRole('heading', { name: '蓝舟', exact: true }).waitFor();
  await page.getByText('local note').waitFor();
  await button('咨询蓝舟').click();
  const sharing = page.getByRole('checkbox', { name: /使用各自的显示名称/ });
  assert.equal(await sharing.isChecked(), false);
  await sharing.check();
  await button('取消').click();
  await button('咨询蓝舟').click();
  assert.equal(await sharing.isChecked(), false);
  await button('取消').click();
  await button('修改名称').click();
  assert.ok(await name.evaluate((input) => input === document.activeElement));
  await button('恢复为程砚').click();
  assert.equal(await name.inputValue(), '程砚');
  await button('取消').click();
  await page.locator('.project select').selectOption({ index: 1 });
  await page.locator('article .author').getByText('蓝舟', { exact: true }).waitFor();
  await page.locator('.lead').getByText('蓝舟', { exact: true }).waitFor();
  await page.keyboard.press('Control+k');
  await page.getByLabel('搜索内容').fill('最坏时延');
  await page.keyboard.press('Enter');
  await page.locator('article.matched').getByText('Nova', { exact: true }).waitFor();
  await button('深色模式').click();
  await app.close();
  app = undefined;
  const next = await open();
  const { state } = await next.evaluate(() => window.research.snapshot());
  assert.equal(state.bindings.engineer.model, 'demo-model');
  assert.deepEqual(state.names, { coordinator: 'Nova', engineer: '蓝舟', explorer: 'Casey' });
  assert.equal(await next.locator('html').getAttribute('data-theme'), 'dark');
  assert.equal(state.projects[0].rooms[0].members.length, 2);
  assert.equal(state.projects[0].rooms.flatMap((r) => r.messages).length, 1);
  console.log(
    'PASS: approval, project, membership, local privacy, renaming, search, theme, restart',
  );
} finally {
  if (app) await app.close().catch(() => {});
  await rm(profile, { recursive: true, force: true, maxRetries: 4 });
}
