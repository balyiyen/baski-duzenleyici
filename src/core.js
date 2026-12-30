import { PDFDocument, rgb } from 'pdf-lib';

export const PT_PER_MM = 72 / 25.4;

/** Metin öğeleri için yazı tipi yığını (önizleme, yazdırma ve PDF aynı olsun). */
export const TEXT_FONT = "system-ui, -apple-system, 'Segoe UI', sans-serif";

export function safeColor(color) {
  const c = String(color ?? '').trim();
  return /^#[0-9a-f]{3}(?:[0-9a-f]{3})?$/i.test(c) ? c : '#000000';
}

function escapeHtml(s) {
  return String(s ?? '').replace(/[&<>"']/g, (ch) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[ch]));
}

/**
 * Metin öğesinin yerleşim hesabı: dış kutu p.w × p.h (döndürülmüş son ölçü),
 * iç metin kutusu döndürmeden önce preW × preH. natW/natH metnin 100% doğal kutusu.
 */
export function textLayout(item, p) {
  const rot = normRotation(item.rotation);
  const swap = rot === 90 || rot === 270;
  const preW = swap ? p.h : p.w;
  const preH = swap ? p.w : p.h;
  const baseW = Math.max(0.1, Number(item.natW) || 10);
  const baseH = Math.max(0.1, Number(item.natH) || 5);
  const factor = Math.min(preW / baseW, preH / baseH);
  const fontSize = Math.max(0.1, Number(item.fontSize) || 14);
  const fontMm = fontSize * 25.4 / 72 * factor;
  return { rot, swap, preW, preH, baseW, baseH, factor, fontMm };
}

export const PAPER_PRESETS = [
  { id: 'a4', name: 'A4', en: 'A4', w: 210, h: 297 },
  { id: 'a5', name: 'A5', en: 'A5', w: 148, h: 210 },
  { id: 'a6', name: 'A6', en: 'A6', w: 105, h: 148 },
  { id: 'letter', name: 'Letter', en: 'Letter', w: 215.9, h: 279.4 },
  { id: 'legal', name: 'Legal', en: 'Legal', w: 216, h: 356 },
  { id: 'label6040', name: 'Etiket 60 × 40 mm', en: 'Label 60 × 40 mm', w: 60, h: 40 },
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

export function normRotation(deg) {
  return ((Math.round(Number(deg) || 0) % 360) + 360) % 360;
}

export function defaultScale() {
  return { mode: 'percent', percent: 100, manualW: 80, manualH: 100 };
}

export const FULL_CROP = { x: 0, y: 0, w: 1, h: 1 };

/** Kırpma dikdörtgenini görselin orijinal boyutuna göre 0..1 aralığına sıkıştırır. */
export function normalizeCrop(crop) {
  if (!crop) return { ...FULL_CROP };
  const n = (v, d) => (Number.isFinite(Number(v)) ? Number(v) : d);
  const x = Math.min(Math.max(0, n(crop.x, 0)), 1);
  const y = Math.min(Math.max(0, n(crop.y, 0)), 1);
  const w = Math.min(Math.max(0.001, n(crop.w, 1)), 1 - x);
  const h = Math.min(Math.max(0.001, n(crop.h, 1)), 1 - y);
  return { x, y, w, h };
}

export function isFullCrop(crop) {
  const c = normalizeCrop(crop);
  return c.x < 1e-6 && c.y < 1e-6 && c.w > 1 - 1e-6 && c.h > 1 - 1e-6;
}

/** Döndürme ve kırpma uygulanmış doğal boyut (mm). natW/natH döndürmeden önceki tam görsel ölçüsüdür. */
export function naturalSize(item) {
  const c = normalizeCrop(item.crop);
  const cropW = (Number(item.natW) || 0.1) * c.w;
  const cropH = (Number(item.natH) || 0.1) * c.h;
  const rot = normRotation(item.rotation);
  return rot === 90 || rot === 270
    ? { w: cropH, h: cropW }
    : { w: cropW, h: cropH };
}

/** Öğenin kendi ölçek ayarlarına göre mm cinsinden boyutu. */
export function computeSize(item, paper) {
  const { w: natW, h: natH } = naturalSize(item);
  const s = item.scale || defaultScale();
  const ar = natH / natW || 1;
  let w, h;
  if (s.mode === 'manual') {
    w = Number(s.manualW) || 1;
    h = Number(s.manualH) || 1;
  } else if (s.mode === 'fitWidth') {
    w = paper.w;
    h = w * ar;
  } else if (s.mode === 'fitHeight') {
    h = paper.h;
    w = h / ar;
  } else {
    const pct = Number(s.percent) || 100;
    w = natW * (pct / 100);
    h = natH * (pct / 100);
  }
  return { w: Math.max(0.1, w), h: Math.max(0.1, h) };
}

/** Öğeyi sayfa sınırları içinde tutar. */
export function clampItem(item, paper) {
  const w = Number(item.w) || 0;
  const h = Number(item.h) || 0;
  item.x = Math.min(Math.max(0, Number(item.x) || 0), Math.max(0, paper.w - w));
  item.y = Math.min(Math.max(0, Number(item.y) || 0), Math.max(0, paper.h - h));
  return item;
}

export function applyGrid(items, grid) {
  let col = 0, row = 0;
  const gapX = Math.max(0, Number(grid.gapX) || 0);
  const gapY = Math.max(0, Number(grid.gapY) || 0);
  for (const item of items) {
    item.x = (Number(grid.startX) || 0) + col * (item.w + gapX);
    item.y = (Number(grid.startY) || 0) + row * (item.h + gapY);
    col++;
    if (col >= Math.max(1, Math.round(Number(grid.cols) || 1))) { col = 0; row++; }
  }
}

/**
 * Bir öğenin kopyalarını (item.copies) kendi x/y noktasından başlayarak
 * satır satır dizer; sayfaya sığmayanlar sonraki sayfalara taşar.
 */
export function tilePlacements(item, paper, grid = {}) {
  const gapX = Math.max(0, Number(grid.gapX) || 0);
  const gapY = Math.max(0, Number(grid.gapY) || 0);
  const w = Math.max(0.1, Number(item.w) || 0);
  const h = Math.max(0.1, Number(item.h) || 0);
  const x0 = Math.min(Math.max(0, Number(item.x) || 0), Math.max(0, paper.w - w));
  const y0 = Math.min(Math.max(0, Number(item.y) || 0), Math.max(0, paper.h - h));
  const copies = Math.min(999, Math.max(1, Math.round(Number(item.copies) || 1)));
  const cols = Math.max(1, Math.floor((paper.w - x0 + gapX + 1e-6) / (w + gapX)));
  const rows = Math.max(1, Math.floor((paper.h - y0 + gapY + 1e-6) / (h + gapY)));
  const perPage = cols * rows;
  const pages = Math.max(1, Math.ceil(copies / perPage));
  const list = [];
  for (let k = 0; k < copies; k++) {
    const pageOffset = Math.floor(k / perPage);
    const idx = k % perPage;
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    list.push({
      copy: k,
      pageOffset,
      x: x0 + col * (w + gapX),
      y: y0 + row * (h + gapY),
      w,
      h,
    });
  }
  return { cols, rows, perPage, pages, copies, list };
}

/** Tüm öğeleri sayfalara böler: pages[pageIndex] = [{ item, x, y, w, h, copy }] */
export function layoutPages({ items, paper, mode = 'separate', grid = {} }) {
  if (!items.length) return [];
  if (mode === 'combine' && items.length === 1) {
    const t = tilePlacements(items[0], paper, grid);
    const out = [];
    for (let p = 0; p < t.pages; p++) {
      out.push(t.list.filter((c) => c.pageOffset === p).map((c) => ({ item: items[0], ...c })));
    }
    return out;
  }
  if (mode === 'combine') {
    const tiles = items.map((it) => ({ it, t: tilePlacements(it, paper, grid) }));
    const base = [];
    for (const { it, t } of tiles) {
      for (const c of t.list) if (c.pageOffset === 0) base.push({ item: it, ...c });
    }
    const out = [base];
    for (const { it, t } of tiles) {
      for (let p = 1; p < t.pages; p++) {
        out.push(t.list.filter((c) => c.pageOffset === p).map((c) => ({ item: it, ...c })));
      }
    }
    return out;
  }
  const out = [];
  for (const it of items) {
    const t = tilePlacements(it, paper, grid);
    for (let p = 0; p < t.pages; p++) {
      out.push(t.list.filter((c) => c.pageOffset === p).map((c) => ({ item: it, ...c })));
    }
  }
  return out;
}

/**
 * items: [{ dataUrl, x, y, w, h, copies?, rotation? }]
 * PDF için dataUrl zaten döndürülmüş görsel olmalı (main.js hazırlar).
 */
export async function buildPdf({ items, paper, mode = 'separate', grid = {}, cutMarks = false }) {
  if (!items.length) throw new Error('Yazdırılacak dosya yok.');
  const pdf = await PDFDocument.create();
  const pw = paper.w * PT_PER_MM;
  const ph = paper.h * PT_PER_MM;
  const pages = layoutPages({ items, paper, mode, grid });
  const embedded = new Map();

  for (const placements of pages) {
    const page = pdf.addPage([pw, ph]);
    for (const p of placements) {
      const item = p.item;
      const dataUrl = item.dataUrl || item.baseDataUrl;
      if (!dataUrl) throw new Error(`Görsel yok: ${item.name || 'dosya'}`);
      let img = embedded.get(dataUrl);
      if (!img) {
        const bytes = dataUrlToBytes(dataUrl);
        img = isJpeg(dataUrl) ? await pdf.embedJpg(bytes) : await pdf.embedPng(bytes);
        embedded.set(dataUrl, img);
      }
      const w = p.w * PT_PER_MM;
      const h = p.h * PT_PER_MM;
      if (w <= 0 || h <= 0) throw new Error(`Geçersiz boyut: ${item.name || 'dosya'}`);
      // pdf-lib koordinatı sayfanın altından başlar
      const x = p.x * PT_PER_MM;
      const y = ph - p.y * PT_PER_MM - h;
      page.drawImage(img, { x, y, width: w, height: h });
      if (cutMarks) {
        page.drawRectangle({ x, y, width: w, height: h, borderColor: rgb(0.35, 0.35, 0.35), borderWidth: 0.5 });
      }
    }
  }
  return await pdf.save();
}

function printTextHtml(p, cutMarks) {
  const item = p.item;
  const { rot, preW, preH, fontMm } = textLayout(item, p);
  const align = ['left', 'center', 'right'].includes(item.align) ? item.align : 'left';
  const viewStyle = `position:absolute;left:50%;top:50%;width:${preW}mm;height:${preH}mm;` +
    `transform:translate(-50%,-50%) rotate(${rot}deg);display:flex;flex-direction:column;justify-content:center;overflow:visible;`;
  const textStyle = `width:100%;font-family:${TEXT_FONT};font-size:${Number(fontMm.toFixed(3))}mm;line-height:1.2;` +
    `font-weight:${item.bold ? 700 : 400};font-style:${item.italic ? 'italic' : 'normal'};` +
    `color:${safeColor(item.color)};text-align:${align};white-space:pre;`;
  return `<div class="item" style="left:${p.x}mm;top:${p.y}mm;width:${p.w}mm;height:${p.h}mm">` +
    `<div style="${viewStyle}"><div style="${textStyle}">${escapeHtml(item.text)}</div></div>` +
    (cutMarks ? '<span class="cutline"></span>' : '') +
    '</div>';
}

function printItemHtml(p, cutMarks) {
  if (p.item.type === 'text') return printTextHtml(p, cutMarks);
  const rot = normRotation(p.item.rotation);
  const src = p.item.baseDataUrl || p.item.dataUrl;
  const swap = rot === 90 || rot === 270;
  const preW = swap ? p.h : p.w;
  const preH = swap ? p.w : p.h;
  const c = normalizeCrop(p.item.crop);
  const viewStyle = `position:absolute;left:50%;top:50%;width:${preW}mm;height:${preH}mm;` +
    `transform:translate(-50%,-50%) rotate(${rot}deg);overflow:hidden`;
  const imgStyle = `position:absolute;display:block;max-width:none;` +
    `width:${100 / c.w}%;height:${100 / c.h}%;left:${-c.x * 100 / c.w}%;top:${-c.y * 100 / c.h}%`;
  return `<div class="item" style="left:${p.x}mm;top:${p.y}mm;width:${p.w}mm;height:${p.h}mm">` +
    `<div style="${viewStyle}"><img src="${src}" style="${imgStyle}" alt=""></div>` +
    (cutMarks ? '<span class="cutline"></span>' : '') +
    '</div>';
}

export function printHtml({ items, paper, mode, grid = {}, cutMarks = false }) {
  const pages = layoutPages({ items, paper, mode, grid });
  const body = pages.map((list) =>
    `<div class="page">${list.map((p) => printItemHtml(p, cutMarks)).join('')}</div>`).join('');

  return `<!doctype html><html lang="tr"><head><meta charset="utf-8">
<style>
@page { size: ${paper.w}mm ${paper.h}mm; margin: 0; }
html, body { margin: 0; padding: 0; background: #fff; }
.page { position: relative; width: ${paper.w}mm; height: ${paper.h}mm; overflow: hidden; break-after: page; page-break-after: always; }
.page:last-child { break-after: auto; page-break-after: auto; }
.item { position: absolute; }
.item img { position: absolute; display: block; max-width: none; }
.cutline { position: absolute; inset: 0; border: 0.2mm solid #666; pointer-events: none; }
@media print { .page { box-shadow: none !important; } }
</style></head><body>${body}</body></html>`;
}
