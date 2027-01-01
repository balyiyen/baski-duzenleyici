import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildPdf, layoutPages, tilePlacements, computeSize, applyGrid, naturalSize, printHtml } from '../src/core.js';
import {
  packImageData, packImageDataDithered, buildLabelJob, buildCalibrationJob, formatTsplMm, bytesToBase64,
} from '../src/tspl.js';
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

// 9) TSPL: 1-bit bitmap paketleme (0 = siyah, 1 = beyaz, MSB önce)
function rgba(rows) {
  const px = rows.flat();
  const out = new Uint8Array(px.length * 4);
  px.forEach(([r, g, b, a], i) => out.set([r, g, b, a], i * 4));
  return out;
}
// 2 piksel genişlik, 2 satır: satır başına 1 bayt (kalan 6 bit 1 = beyaz)
const packed = packImageData(rgba([
  [[0, 0, 0, 255], [255, 255, 255, 255]], // siyah, beyaz -> 01111111
  [[255, 255, 255, 255], [0, 0, 0, 255]], // beyaz, siyah -> 10111111
]), 2, 2, 150);
assert(packed.stride === 1 && packed.data.length === 2, 'TSPL bitmap boyutu hatalı');
assert(packed.data[0] === 0x7f && packed.data[1] === 0xbf, `TSPL bit polaritesi hatalı: ${packed.data[0].toString(16)},${packed.data[1].toString(16)}`);
// Saydam piksel beyaz zemine karışır; eşik altı siyah sayılır
const semi = packImageData(rgba([
  [[0, 0, 0, 0], [0, 0, 0, 255], [0, 0, 0, 255], [0, 0, 0, 255],
   [0, 0, 0, 255], [0, 0, 0, 255], [0, 0, 0, 255], [0, 0, 0, 255]],
]), 8, 1, 150);
assert(semi.data[0] === 0x80, `TSPL saydam piksel beyaz olmalı: ${semi.data[0].toString(16)}`);
// 60x40 mm etiket: 8 nokta/mm -> 480x320 nokta, satır başına 60 bayt
const p60 = { w: 60, h: 40 };
const blank = packImageData(new Uint8Array(480 * 320 * 4).fill(255), 480, 320);
assert(blank.stride === 60 && blank.height === 320 && blank.data.length === 60 * 320, '60x40 TSPL bitmap boyutu hatalı');
assert(blank.data.every((b) => b === 0xff), 'boş TSPL bitmap tamamı 1 olmalı');

// 9b) Ditherli TSPL: koyu/beyaz uçlar sabit kalır, gri tonlar ortalamayı korur
const dithered = packImageDataDithered(rgba([
  [[0, 0, 0, 255], [255, 255, 255, 255]],
  [[255, 255, 255, 255], [0, 0, 0, 255]],
]), 2, 2);
assert(dithered.stride === 1 && dithered.data[0] === 0x7f && dithered.data[1] === 0xbf, 'ditherli TSPL bit polaritesi hatalı');
const transparentDither = packImageDataDithered(rgba([
  [[0, 0, 0, 0], [0, 0, 0, 255], [0, 0, 0, 255], [0, 0, 0, 255],
   [0, 0, 0, 255], [0, 0, 0, 255], [0, 0, 0, 255], [0, 0, 0, 255]],
]), 8, 1);
assert(transparentDither.data[0] === 0x80, 'ditherli TSPL saydam piksel beyaz olmalı');
// 64x32 orta gri (%50) alan: siyah nokta oranı ~%50, her satırda hem siyah hem beyaz
const grayW = 64, grayH = 32;
const gray = new Uint8Array(grayW * grayH * 4);
for (let i = 0; i < grayW * grayH; i++) gray.set([128, 128, 128, 255], i * 4);
const grayBits = packImageDataDithered(gray, grayW, grayH);
assert(grayBits.stride === 8 && grayBits.data.length === 8 * grayH, 'ditherli bitmap boyutu hatalı');
let blackDots = 0;
for (let y = 0; y < grayH; y++) {
  for (let x = 0; x < grayW; x++) {
    if ((grayBits.data[y * 8 + (x >> 3)] & (0x80 >> (x & 7))) === 0) blackDots++;
  }
}
const grayRatio = blackDots / (grayW * grayH);
assert(grayRatio > 0.4 && grayRatio < 0.6, `ditherli gri oranı beklenmedik: ${grayRatio.toFixed(3)}`);
// Koyu çekirdek (< solid) komşu hatadan bağımsız daima siyah
const coreRow = new Uint8Array(8 * 4);
[[127, 127, 127], [95, 95, 95], [247, 247, 247], [255, 255, 255], [128, 128, 128], [128, 128, 128], [128, 128, 128], [128, 128, 128]]
  .forEach(([v], x) => coreRow.set([v, v, v, 255], x * 4));
const coreBits = packImageDataDithered(coreRow, 8, 1);
const bitAt = (arr, x) => (arr[0] & (0x80 >> x)) === 0;
assert(bitAt(coreBits.data, 1) === true, 'ditherli TSPL koyu çekirdek siyah kalmalı');
assert(bitAt(coreBits.data, 2) === false && bitAt(coreBits.data, 3) === false, 'ditherli TSPL beyaz alan beyaz kalmalı');
// 480x320 boş (beyaz) alan: tamamı beyaz
const blankDither = packImageDataDithered(new Uint8Array(480 * 320 * 4).fill(255), 480, 320);
assert(blankDither.stride === 60 && blankDither.data.every((b) => b === 0xff), 'boş ditherli bitmap tamamı 1 olmalı');
// 9c) Unsharp mask: yumuşak ince çizgi dither öncesi keskinleşir (daha çok siyah nokta)
const sw = 64, sh = 16;
const soft = new Uint8Array(sw * sh * 4).fill(255);
for (let y = 0; y < sh; y++) {
  for (let x = 0; x < sw; x++) {
    if (Math.abs(x - 32) <= 1) soft.set([150, 150, 150, 255], (y * sw + x) * 4);
  }
}
const countBlack = (bits, w, h) => {
  let c = 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if ((bits.data[y * bits.stride + (x >> 3)] & (0x80 >> (x & 7))) === 0) c++;
    }
  }
  return c;
};
const sharpBits = packImageDataDithered(soft, sw, sh);
const plainBits = packImageDataDithered(soft, sw, sh, { sharpenAmount: 0 });
assert(countBlack(sharpBits, sw, sh) > countBlack(plainBits, sw, sh), 'unsharp mask ince çizgiyi keskinleştirmeli');

// 10) TSPL iş komutları: SIZE/GAP/DIRECTION/REFERENCE/DENSITY/SPEED/CLS/BITMAP/PRINT
const paper100 = { w: 100, h: 150 };
const bm = {
  data: new Uint8Array([0xff, 0x00, 0xaa, 0x55]),
  stride: 100,
  width: 800,
  height: 1200,
};
const job = buildLabelJob({ bitmaps: [bm], paper: paper100, mediaType: 'gap', gapMm: 2, density: 8, speed: 4 });
const latin = Buffer.from(job).toString('latin1');
const header = 'SIZE 100 mm,150 mm\r\nGAP 2 mm,0 mm\r\nDIRECTION 0,0\r\nREFERENCE 0,0\r\nDENSITY 8\r\nSPEED 4\r\nCLS\r\nBITMAP 0,0,100,1200,0,';
assert(latin.startsWith(header), `TSPL başlıkları hatalı: ${JSON.stringify(latin.slice(0, 140))}`);
assert(latin.endsWith('\r\nPRINT 1,1\r\n'), 'TSPL PRINT komutu hatalı');
const payload = job.subarray(header.length, header.length + 4);
assert(payload[0] === 0xff && payload[1] === 0x00 && payload[2] === 0xaa && payload[3] === 0x55, 'TSPL bitmap verisi bozulmuş');
assert(job.length === header.length + 4 + '\r\nPRINT 1,1\r\n'.length, 'TSPL iş boyutu hatalı');
const contJob = Buffer.from(buildLabelJob({
  bitmaps: [bm], paper: paper100, mediaType: 'continuous', gapMm: 2, density: 15, speed: 6,
})).toString('latin1');
assert(contJob.includes('GAP 0 mm,0 mm\r\n') && contJob.includes('DENSITY 15\r\nSPEED 6\r\n'), 'kesintisiz TSPL başlıkları hatalı');
const twoJob = Buffer.from(buildLabelJob({ bitmaps: [bm, bm], paper: paper100 })).toString('latin1');
assert((twoJob.match(/SIZE 100 mm,150 mm\r\n/g) || []).length === 2, 'çok sayfalı TSPL işi yanlış');
assert(formatTsplMm(100.004) === '100' && formatTsplMm(60.5) === '60.5', 'TSPL mm biçimi hatalı');

// 11) TSPL kalibrasyon: yalnız GAPDETECT (2–3 boş etiket), kesintisizde boş
const calGap = Buffer.from(buildCalibrationJob({ mediaType: 'gap' })).toString('latin1');
assert(calGap === 'GAPDETECT\r\n', `kalibrasyon komutu hatalı: ${JSON.stringify(calGap)}`);
assert(buildCalibrationJob({ mediaType: 'continuous' }).length === 0, 'kesintisizde kalibrasyon boş olmalı');
assert(bytesToBase64(new Uint8Array([0, 1, 255])) === 'AAH/', 'TSPL base64 hatalı');

console.log('ayri_sayfa:', sep.length, 'bayt');
console.log('tek_sayfa :', comb.length, 'bayt');
console.log('kopyali   :', tilePdf.length, 'bayt');
console.log('metinli   :', textPdf.length, 'bayt');
if (!process.exitCode) console.log('Tüm çekirdek testleri geçti.');
