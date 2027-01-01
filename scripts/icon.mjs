import { Resvg } from '@resvg/resvg-js';
import { readFile, writeFile } from 'node:fs/promises';

export async function icon() {
  const logo = await readFile('src/ui/logo.svg');
  const sizes = [16, 32, 48, 64, 128, 256];
  const header = Buffer.alloc(6 + sizes.length * 16);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(sizes.length, 4);
  let offset = header.length;
  const images = sizes.map((width, i) => {
    const bytes = new Resvg(logo, { fitTo: { mode: 'width', value: width } }).render().asPng();
    const start = 6 + i * 16;
    header[start] = header[start + 1] = width % 256;
    header.writeUInt16LE(1, start + 4);
    header.writeUInt16LE(32, start + 6);
    header.writeUInt32LE(bytes.length, start + 8);
    header.writeUInt32LE(offset, start + 12);
    offset += bytes.length;
    return bytes;
  });
  await writeFile('dist/logo.ico', Buffer.concat([header, ...images]));
  await writeFile('dist/logo.png', images.at(-1));
}
