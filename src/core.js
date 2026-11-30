import { PDFDocument } from 'pdf-lib';

export const PT_PER_MM = 72 / 25.4;

export const PAPER_PRESETS = [
  { id: 'a4', name: 'A4', en: 'A4', w: 210, h: 297 },
  { id: 'a5', name: 'A5', en: 'A5', w: 148, h: 210 },
  { id: 'a6', name: 'A6', en: 'A6', w: 105, h: 148 },
  { id: 'letter', name: 'Letter', en: 'Letter', w: 215.9, h: 279.4 },
  { id: 'legal', name: 'Legal', en: 'Legal', w: 216, h: 356 },
  { id: 'label80100', name: 'Etiket 80 × 100 mm', en: 'Label 80 × 100 mm', w: 80, h: 100 },
  { id: 'label100150', name: 'Etiket 100 × 150 mm', en: 'Label 100 × 150 mm', w: 100, h: 150 },
  { id: 'label100200', name: 'Etiket 100 × 200 mm', en: 'Label 100 × 200 mm', w: 100, h: 200 },
];

export function dataUrlToBytes(dataUrl) {
  const comma = dataUrl.indexOf(',');
  const meta = dataUrl.slice(0, comma);
  const body = dataUrl.slice(comma + 1);
  if (meta.includes(';base64')) {
    const bin = atob(body);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  return new TextEncoder().encode(decodeURIComponent(body));
}

function isJpeg(dataUrl) {
  return /^data:image\/jpe?g/.test(dataUrl);
}

/** items: [{dataUrl, x, y, w, h}] — hepsi mm cinsinden, görsel önce döndürülmüş olmalı. */
export async function buildPdf({ items, paper, mode = 'separate' }) {
  if (!items.length) throw new Error('Yazdırılacak dosya yok.');
  const pdf = await PDFDocument.create();
  const pw = paper.w * PT_PER_MM;
  const ph = paper.h * PT_PER_MM;

  const pages = mode === 'combine'
    ? [{ page: pdf.addPage([pw, ph]), list: items }]
    : items.map((item) => ({ page: pdf.addPage([pw, ph]), list: [item] }));

  for (const { page, list } of pages) {
    for (const item of list) {
      const bytes = dataUrlToBytes(item.dataUrl);
      const img = isJpeg(item.dataUrl)
        ? await pdf.embedJpg(bytes)
        : await pdf.embedPng(bytes);

      const x = (item.x || 0) * PT_PER_MM;
      const yTop = (item.y || 0) * PT_PER_MM;
      const w = (item.w || 0) * PT_PER_MM;
      const h = (item.h || 0) * PT_PER_MM;
      if (w <= 0 || h <= 0) throw new Error(`Geçersiz boyut: ${item.name || 'dosya'}`);

      // pdf-lib koordinatı sayfanın altından başlar
      page.drawImage(img, { x, y: ph - yTop - h, width: w, height: h });
    }
  }
  return await pdf.save();
}

export function computeSize(item, s, paper) {
  const ar = item.natH / item.natW || 1;
  let w, h;
  if (s.scaleMode === 'manual') {
    w = s.manualW;
    h = s.manualH;
  } else if (s.scaleMode === 'fitWidth') {
    w = paper.w;
    h = w * ar;
  } else if (s.scaleMode === 'fitHeight') {
    h = paper.h;
    w = h / ar;
  } else {
    w = item.natW * (s.percent / 100);
    h = item.natH * (s.percent / 100);
  }
  return { w: Math.max(0.1, w), h: Math.max(0.1, h) };
}

export function applyGrid(items, grid) {
  let col = 0, row = 0;
  for (const item of items) {
    item.x = grid.startX + col * (item.w + grid.gapX);
    item.y = grid.startY + row * (item.h + grid.gapY);
    col++;
    if (col >= Math.max(1, grid.cols)) { col = 0; row++; }
  }
}

export function printHtml({ items, paper, mode }) {
  const pages = mode === 'combine'
    ? [items]
    : items.map((item) => [item]);
  const body = pages.map((list) => `
    <div class="page">
      ${list.map((it) => `<img class="item" src="${it.dataUrl}" style="left:${it.x}mm;top:${it.y}mm;width:${it.w}mm;height:${it.h}mm">`).join('')}
    </div>`).join('');

  return `<!doctype html><html lang="tr"><head><meta charset="utf-8">
<style>
@page { size: ${paper.w}mm ${paper.h}mm; margin: 0; }
html, body { margin: 0; padding: 0; background: #fff; }
.page { position: relative; width: ${paper.w}mm; height: ${paper.h}mm; overflow: hidden; break-after: page; page-break-after: always; }
.page:last-child { break-after: auto; page-break-after: auto; }
.item { position: absolute; display: block; max-width: none; }
@media print { .page { box-shadow: none !important; } }
</style></head><body>${body}</body></html>`;
}
