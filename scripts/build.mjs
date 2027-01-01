import { build } from 'esbuild';
import { icon } from './icon.mjs';
import { copyFile, mkdir } from 'node:fs/promises';
await mkdir('dist', { recursive: true });
await icon();
const shared = { bundle: true, logLevel: 'info', minify: true, legalComments: 'linked' };
for (const entry of ['main', 'preload']) {
  await build({
    ...shared,
    entryPoints: ['src/main/' + entry + '.ts'],
    platform: 'node',
    format: 'cjs',
    target: 'node24',
    external: ['electron'],
    outfile: 'dist/' + entry + '.cjs',
  });
}
await build({
  ...shared,
  entryPoints: ['src/ui/index.tsx'],
  target: 'chrome135',
  platform: 'browser',
  define: { 'process.env.NODE_ENV': '"production"' },
  outfile: 'dist/app.js',
});
await copyFile('src/ui/index.html', 'dist/index.html');
await copyFile('experiments/latency.py', 'dist/latency.py');
