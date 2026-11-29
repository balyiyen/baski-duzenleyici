import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildPdf } from '../src/core.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const png = 'C:\\Users\\yunus\\Documents\\yazdırılacak\\geliver\\31774741-0f4c-46c1-ae0a-68bdb1fe510d_BASKI_600dpi.png';
const dataUrl = 'data:image/png;base64,' + fs.readFileSync(png).toString('base64');

const a4 = { w: 210, h: 297 };

// 1) Ayrı sayfalar: iki kopya, farklı konum
const sep = await buildPdf({
  items: [
    { name: 'etiket1', dataUrl, x: 5, y: 5, w: 80, h: 100 },
    { name: 'etiket2', dataUrl, x: 125, y: 5, w: 80, h: 100 },
  ],
  paper: a4,
  mode: 'separate',
});
fs.writeFileSync(path.join(here, 'out_separate.pdf'), sep);

// 2) Tek sayfada birleştir: iki kopya yan yana
const comb = await buildPdf({
  items: [
    { name: 'etiket1', dataUrl, x: 5, y: 5, w: 80, h: 100 },
    { name: 'etiket2', dataUrl, x: 90, y: 5, w: 80, h: 100 },
  ],
  paper: a4,
  mode: 'combine',
});
fs.writeFileSync(path.join(here, 'out_combine.pdf'), comb);

console.log('ayri_sayfa:', sep.length, 'bayt');
console.log('tek_sayfa :', comb.length, 'bayt');
