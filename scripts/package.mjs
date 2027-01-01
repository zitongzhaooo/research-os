import { packager } from '@electron/packager';
import { copyFile, mkdir, mkdtemp, readFile, writeFile, rm } from 'node:fs/promises';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { name, version, main, productName, license } = JSON.parse(
  await readFile('package.json', 'utf8'),
);
await mkdir('release', { recursive: true });
const dir = await mkdtemp('release/stage-');
await mkdir(dir + '/dist');
const files = [
  'app.css',
  'app.js',
  'app.js.LEGAL.txt',
  'index.html',
  'latency.py',
  'logo.png',
  'main.cjs',
  'preload.cjs',
];
for (const file of files) await copyFile('dist/' + file, dir + '/dist/' + file);
await writeFile(
  dir + '/package.json',
  JSON.stringify({ name, version, main, productName, license }),
);
const [output] = await packager({
  dir,
  out: 'release',
  platform: 'win32',
  arch: 'x64',
  name: productName,
  win32metadata: { CompanyName: 'Research OS Contributors' },
  appVersion: version,
  overwrite: true,
  asar: true,
  prune: false,
  electronVersion: require('electron/package.json').version,
  icon: 'dist/logo.ico',
});
await rm(dir, { recursive: true, force: true });
const deps = ['react', 'react-dom', 'lucide-react', 'scheduler', 'zod'];
const notices = await Promise.all(
  deps.map(
    async (dep) => dep + '\n' + (await readFile('node_modules/' + dep + '/LICENSE', 'utf8')),
  ),
);
await writeFile(output + '/THIRD_PARTY_NOTICES.txt', notices.join('\n\n'));
await copyFile('LICENSE', output + '/RESEARCH_OS_LICENSE.txt');
console.log(output);
