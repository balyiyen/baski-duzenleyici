import fs from 'node:fs';
import path from 'node:path';
import { buildPdf } from '../src/core.js';

// 8x8 beyaz test görseli — harici dosyaya bağımlı değil
export const TEST_PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAIAAABLbSncAAAAFUlEQVR4nGP8//8/AzbAhFV00EoAAFbUAw037MyjAAAAAElFTkSuQmCC';

export async function writeFixturePdf(target) {
  const bytes = await buildPdf({
    items: [{ name: 'fixture', dataUrl: TEST_PNG, x: 5, y: 5, w: 40, h: 40 }],
    paper: { w: 210, h: 297 },
    mode: 'separate',
  });
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, bytes);
  return target;
}
