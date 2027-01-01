import {
  app,
  BrowserWindow,
  dialog,
  ipcMain,
  Menu,
  session,
  shell,
  type IpcMainInvokeEvent,
} from 'electron';
import { readFileSync } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import { join, extname } from 'node:path';
import { pathToFileURL } from 'node:url';
import { actionSchema, providers } from '../shared/contracts';
import { Storage } from './storage';
import { Service } from './service';

const index = join(__dirname, 'index.html');
let service: Service | undefined;
const testing =
  app.commandLine.hasSwitch('smoke-test') && !!app.commandLine.getSwitchValue('user-data-dir');
if (!app.requestSingleInstanceLock()) app.quit();
else {
  app
    .whenReady()
    .then(start)
    .catch(() => {
      dialog.showErrorBox(
        'Research OS',
        '工作区打开失败，请确认目录可写、数据库版本兼容。原文件将予以保留。',
      );
      app.quit();
    });
}
app.on('window-all-closed', () => app.quit());
app.on('before-quit', () => service?.shutdown());

async function start() {
  Menu.setApplicationMenu(null);
  session.defaultSession.setPermissionRequestHandler((_, __, callback) => callback(false));
  session.defaultSession.setPermissionCheckHandler(() => false);
  const win = new BrowserWindow({
    width: 1370,
    height: 888,
    minWidth: 990,
    minHeight: 680,
    title: 'Research OS',
    show: false,
    icon: join(__dirname, 'logo.png'),
    backgroundColor: '#f6f8fa',
    webPreferences: {
      preload: join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webviewTag: false,
      webSecurity: true,
      backgroundThrottling: !testing,
    },
  });
  app.on('second-instance', () => {
    if (win.isMinimized()) win.restore();
    win.focus();
  });
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (event) => event.preventDefault());
  const store = new Storage(join(app.getPath('userData'), 'research.sqlite'));
  const core = new Service(store, readFileSync(join(__dirname, 'latency.py'), 'utf8'), (s) => {
    if (!win.isDestroyed()) win.webContents.send('workspace:changed', s);
  });
  service = core;
  function trusted(e: IpcMainInvokeEvent) {
    if (
      e.sender !== win.webContents ||
      e.senderFrame !== win.webContents.mainFrame ||
      e.senderFrame.url !== pathToFileURL(index).href
    )
      throw new Error('拒绝来自其他页面的请求。');
  }
  ipcMain.handle('workspace:read', (e) => {
    trusted(e);
    return core.snapshot();
  });
  ipcMain.handle('workspace:act', async (e, input: unknown) => {
    trusted(e);
    const parsed = actionSchema.safeParse(input);
    if (!parsed.success) throw new Error('输入无效，请检查参数范围、模型名称或主机别名。');
    const a = parsed.data;
    if (a.type === 'export') {
      const job = core.job(a.id);
      if (!job.result) throw new Error('没有实验结果。');
      const { filePath } = await dialog.showSaveDialog(win, {
        defaultPath: 'latency-' + job.id.slice(0, 8) + '.json',
        filters: [{ name: 'JSON', extensions: ['json'] }],
      });
      if (filePath && extname(filePath).toLowerCase() === '.json')
        await writeFile(filePath, JSON.stringify(job, null, 2) + '\n', 'utf8');
    } else if (a.type === 'client') {
      const previous = store.launcher(a.provider);
      if (a.choose || !previous) {
        const { filePaths } = await dialog.showOpenDialog(win, {
          title: '选择已安装的 ' + providers[a.provider] + ' 客户端',
          properties: ['openFile'],
          filters: [{ name: '应用程序', extensions: ['exe'] }],
        });
        const path = filePaths[0];
        if (path && extname(path).toLowerCase() === '.exe' && !path.startsWith('\\\\'))
          store.saveLauncher(a.provider, path);
      } else {
        const err = await shell.openPath(previous);
        if (err) throw new Error('启动失败，请在团队设置中重新选择客户端。');
      }
    } else core.apply(a);
    return core.snapshot();
  });
  await win.loadFile(index);
  if (!testing) win.show();
}
