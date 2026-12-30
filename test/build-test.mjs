import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildPdf, layoutPages, tilePlacements, computeSize, applyGrid, naturalSize, printHtml } from '../src/core.js';
import { TEST_PNG } from './fixture.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const dataUrl = TEST_PNG;
const a4 = { w: 210, h: 297 };

function assert(cond, msg) {
  if (!cond) { console.error('FAIL:', msg); process.exitCode = 1; }
}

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

// 3) Kopyalama + kesim çizgileri
const tileGrid = { gapX: 5, gapY: 5 };
const tilePdf = await buildPdf({
  items: [{ name: 'kopya', dataUrl, x: 5, y: 5, w: 40, h: 40, copies: 5 }],
  paper: a4,
  mode: 'combine',
  grid: tileGrid,
  cutMarks: true,
});
fs.writeFileSync(path.join(here, 'out_tile.pdf'), tilePdf);

const t = tilePlacements({ x: 5, y: 5, w: 40, h: 40, copies: 30 }, a4, tileGrid);
assert(t.perPage === 24, `perPage 24 olmalı, gelen: ${t.perPage}`);
assert(t.pages === 2, `30 kopya 2 sayfa olmalı, gelen: ${t.pages}`);

// 4) Ayrı sayfa modunda kopyalar
const lp = layoutPages({
  items: [
    { x: 5, y: 5, w: 40, h: 40, copies: 3 },
    { x: 5, y: 5, w: 40, h: 40, copies: 2 },
  ],
  paper: a4,
  mode: 'separate',
  grid: tileGrid,
});
assert(lp.length === 2 && lp[0].length === 3 && lp[1].length === 2, 'ayrı sayfa kopya yerleşimi hatalı');

// 5) Öğe başına ölçek + döndürme
const sz = computeSize({ natW: 100, natH: 50, rotation: 90, scale: { mode: 'percent', percent: 50 } }, a4);
assert(Math.abs(sz.w - 25) < 1e-6 && Math.abs(sz.h - 50) < 1e-6, `döndürülmüş %50 boyut 25x50 olmalı: ${sz.w}x${sz.h}`);
const manual = computeSize({ natW: 100, natH: 50, scale: { mode: 'manual', manualW: 80, manualH: 40 } }, a4);
assert(manual.w === 80 && manual.h === 40, 'elle mm hatalı');

// 6) Izgara
const gridItems = [
  { w: 20, h: 10 }, { w: 20, h: 10 }, { w: 20, h: 10 },
];
applyGrid(gridItems, { cols: 2, gapX: 5, gapY: 3, startX: 4, startY: 6 });
assert(gridItems[2].x === 4 && gridItems[2].y === 19, 'ızgara yerleşimi hatalı');

// 7) Kırpma: doğal boyut, döndürme ve yazdırma HTML'i
const crop = { x: 0.1, y: 0.2, w: 0.5, h: 0.25 };
const ns = naturalSize({ natW: 100, natH: 50, crop });
assert(Math.abs(ns.w - 50) < 1e-6 && Math.abs(ns.h - 12.5) < 1e-6, `kırpılmış boyut 50x12.5 olmalı: ${ns.w}x${ns.h}`);
const nsRot = naturalSize({ natW: 100, natH: 50, crop, rotation: 90 });
assert(Math.abs(nsRot.w - 12.5) < 1e-6 && Math.abs(nsRot.h - 50) < 1e-6, `kırpılıp döndürülmüş boyut 12.5x50 olmalı: ${nsRot.w}x${nsRot.h}`);
const cropSize = computeSize({ natW: 100, natH: 50, crop, scale: { mode: 'percent', percent: 100 } }, a4);
assert(Math.abs(cropSize.w - 50) < 1e-6 && Math.abs(cropSize.h - 12.5) < 1e-6, 'yüzde ölçekte kırpma sonrası boyut hatalı');
const cropHtml = printHtml({
  items: [{ name: 'foto', baseDataUrl: dataUrl, x: 5, y: 5, w: 50, h: 12.5, crop }],
  paper: a4,
  mode: 'separate',
});
assert(cropHtml.includes('width:200%') && cropHtml.includes('left:-20%'), 'yazdırma HTML kırpma konumu hatalı');

// 8) Metin öğesi: yazdırma HTML'i, kaçış, biçim, ölçek, döndürme ve PDF
const textItem = {
  type: 'text', text: 'Merhaba <dünya> & "test"', x: 5, y: 5, w: 50, h: 20,
  natW: 25, natH: 10, fontSize: 24, bold: true, italic: true, color: '#ff0000',
  align: 'center', rotation: 0, copies: 1,
};
const textHtml = printHtml({ items: [textItem], paper: a4, mode: 'separate' });
assert(textHtml.includes('Merhaba &lt;dünya&gt; &amp; &quot;test&quot;'), 'metin HTML kaçışı hatalı');
assert(textHtml.includes('font-weight:700') && textHtml.includes('font-style:italic'), 'metin kalın/italik hatalı');
assert(textHtml.includes('color:#ff0000') && textHtml.includes('text-align:center'), 'metin renk/hizalama hatalı');
assert(textHtml.includes(`font-size:${Number((24 * 25.4 / 72 * 2).toFixed(3))}mm`), 'metin punto ölçeği hatalı');
const textRot = { ...textItem, rotation: 90, x: 0, y: 0, w: 10, h: 20, natW: 20, natH: 10, fontSize: 12 };
const rotHtml = printHtml({ items: [textRot], paper: a4, mode: 'separate' });
assert(rotHtml.includes('rotate(90deg)') && rotHtml.includes('width:20mm;height:10mm'), 'döndürülmüş metin kutusu hatalı');
const badColor = printHtml({ items: [{ ...textItem, color: 'red;background:url(x)' }], paper: a4, mode: 'separate' });
assert(badColor.includes('color:#000000'), 'geçersiz metin rengi engellenmedi');
const textPdf = await buildPdf({
  items: [{ ...textItem, dataUrl }],
  paper: a4,
  mode: 'separate',
});
fs.writeFileSync(path.join(here, 'out_text.pdf'), textPdf);
assert(textPdf.length > 1000 && Buffer.from(textPdf).subarray(0, 5).toString('latin1') === '%PDF-', 'metinli PDF üretilemedi');

console.log('ayri_sayfa:', sep.length, 'bayt');
console.log('tek_sayfa :', comb.length, 'bayt');
console.log('kopyali   :', tilePdf.length, 'bayt');
console.log('metinli   :', textPdf.length, 'bayt');
if (!process.exitCode) console.log('Tüm çekirdek testleri geçti.');
