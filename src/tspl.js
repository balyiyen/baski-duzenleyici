// TSPL (TSC Printer Language) doğrudan etiket yazdırma yardımcıları.
// XP-480B: 203 dpi (8 nokta/mm), baskı genişliği 108 mm, en fazla 1778 mm uzunluk.
import {
  layoutPages, textLayout, normRotation, normalizeCrop, safeColor, TEXT_FONT,
} from './core.js';

export const TSPL_DOTS_PER_MM = 8;
export const TSPL_DPI = 203;
export const TSPL_MAX_WIDTH_MM = 108;
export const TSPL_MAX_LENGTH_MM = 1778;

/** TSPL komutlarında kullanılacak mm değerini üs olmadan biçimlendirir. */
export function formatTsplMm(value) {
  const n = Math.round((Number(value) || 0) * 100) / 100;
  return String(n);
}

/**
 * RGBA pikselleri TSPL BITMAP verisine çevirir: her satır bayt sınırında başlar,
 * bit 0 = siyah nokta, bit 1 = beyaz (TSPL BITMAP 0/1 polaritesi), MSB önce.
 */
export function packImageData(rgba, width, height, threshold = 150) {
  const stride = Math.ceil(width / 8);
  const out = new Uint8Array(stride * height);
  out.fill(0xff);
  for (let y = 0; y < height; y++) {
    const row = y * stride;
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      let r = rgba[i];
      let g = rgba[i + 1];
      let b = rgba[i + 2];
      const a = rgba[i + 3];
      if (a < 255) {
        const f = a / 255;
        r = r * f + 255 * (1 - f);
        g = g * f + 255 * (1 - f);
        b = b * f + 255 * (1 - f);
      }
      const luma = (r * 299 + g * 587 + b * 114) / 1000;
      if (luma < threshold) out[row + (x >> 3)] &= ~(0x80 >> (x & 7)) & 0xff;
    }
  }
  return { data: out, stride, width, height };
}

/** Bayt dizisini base64'e çevirir (Tauri invoke için). */
export function bytesToBase64(bytes) {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

/** Kalibrasyon komutu: yazıcı 2–3 boş etiket besleyip sensörü ölçer; etikete baskı yapmaz. */
export function buildCalibrationJob({ mediaType = 'gap' } = {}) {
  const text = mediaType === 'continuous' ? '' : 'GAPDETECT\r\n';
  return new TextEncoder().encode(text);
}

/**
 * Etiket sayfalarından tek bir TSPL işi üretir. Her sayfa ayrı bir etiket bloğudur:
 * SIZE/GAP + konum + CLS + BITMAP + PRINT 1,1.
 */
export function buildLabelJob({
  bitmaps, paper, mediaType = 'gap', gapMm = 2, density = 8, speed = 4,
}) {
  if (!bitmaps || !bitmaps.length) throw new Error('Yazdırılacak etiket yok.');
  const enc = new TextEncoder();
  const parts = [];
  const push = (s) => parts.push(enc.encode(s));
  const w = formatTsplMm(paper.w);
  const h = formatTsplMm(paper.h);
  const gap = formatTsplMm(Math.min(25.4, Math.max(0, Number(gapMm) || 0)));
  const dens = Math.round(Number(density) || 0);
  const spd = Math.round(Number(speed) || 0);
  for (const bm of bitmaps) {
    push(`SIZE ${w} mm,${h} mm\r\n`);
    if (mediaType === 'continuous') push('GAP 0 mm,0 mm\r\n');
    else push(`GAP ${gap} mm,0 mm\r\n`);
    push('DIRECTION 0,0\r\n');
    push('REFERENCE 0,0\r\n');
    if (dens >= 1 && dens <= 15) push(`DENSITY ${dens}\r\n`);
    if (spd >= 1 && spd <= 10) push(`SPEED ${spd}\r\n`);
    push('CLS\r\n');
    push(`BITMAP 0,0,${bm.stride},${bm.height},0,`);
    parts.push(bm.data);
    push('\r\nPRINT 1,1\r\n');
  }
  const total = parts.reduce((n, p) => n + p.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const p of parts) {
    out.set(p, offset);
    offset += p.length;
  }
  return out;
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Görsel yüklenemedi'));
    img.src = src;
  });
}

function drawImagePlacement(ctx, img, item, pl, pxPerMm) {
  const rot = normRotation(item.rotation);
  const swap = rot === 90 || rot === 270;
  const preW = (swap ? pl.h : pl.w) * pxPerMm;
  const preH = (swap ? pl.w : pl.h) * pxPerMm;
  const c = normalizeCrop(item.crop);
  const cx = (pl.x + pl.w / 2) * pxPerMm;
  const cy = (pl.y + pl.h / 2) * pxPerMm;
  ctx.save();
  ctx.translate(cx, cy);
  if (rot) ctx.rotate(rot * Math.PI / 180);
  ctx.beginPath();
  ctx.rect(-preW / 2, -preH / 2, preW, preH);
  ctx.clip();
  const dw = preW / c.w;
  const dh = preH / c.h;
  const dx = -preW / 2 - c.x * dw;
  const dy = -preH / 2 - c.y * dh;
  ctx.drawImage(img, dx, dy, dw, dh);
  ctx.restore();
}

function drawTextPlacement(ctx, item, pl, pxPerMm) {
  const { rot, preW, preH, fontMm } = textLayout(item, pl);
  const fontPx = Math.max(1, fontMm * pxPerMm);
  const preWpx = preW * pxPerMm;
  const cx = (pl.x + pl.w / 2) * pxPerMm;
  const cy = (pl.y + pl.h / 2) * pxPerMm;
  ctx.save();
  ctx.translate(cx, cy);
  if (rot) ctx.rotate(rot * Math.PI / 180);
  ctx.font = `${item.italic ? 'italic ' : ''}${item.bold ? '700 ' : '400 '}${fontPx}px ${TEXT_FONT}`;
  ctx.fillStyle = safeColor(item.color);
  ctx.textBaseline = 'middle';
  const align = ['left', 'center', 'right'].includes(item.align) ? item.align : 'left';
  ctx.textAlign = align;
  const tx = align === 'center' ? 0 : align === 'right' ? preWpx / 2 : -preWpx / 2;
  const lines = String(item.text ?? '').split('\n');
  const lineH = fontPx * 1.2;
  const totalH = lines.length * lineH;
  const startY = -totalH / 2 + lineH / 2;
  for (let i = 0; i < lines.length; i++) {
    ctx.fillText(lines[i], tx, startY + i * lineH);
  }
  ctx.restore();
}

function drawCutLine(ctx, pl, pxPerMm) {
  const lw = Math.max(1, 0.2 * pxPerMm);
  ctx.save();
  ctx.strokeStyle = '#666666';
  ctx.lineWidth = lw;
  ctx.strokeRect(
    pl.x * pxPerMm + lw / 2,
    pl.y * pxPerMm + lw / 2,
    Math.max(0, pl.w * pxPerMm - lw),
    Math.max(0, pl.h * pxPerMm - lw),
  );
  ctx.restore();
}

/** Sayfa düzenini 203 dpi 1-bit TSPL bitmap sayfalarına çevirir (her sayfa bir etiket). */
export async function renderLabelBitmaps({
  items, paper, mode = 'separate', grid = {}, cutMarks = false, threshold = 150,
}) {
  if (!items || !items.length) throw new Error('Yazdırılacak içerik yok.');
  if (typeof document !== 'undefined' && document.fonts && document.fonts.ready) {
    try { await document.fonts.ready; } catch { /* yoksay */ }
  }
  const pxPerMm = TSPL_DOTS_PER_MM;
  const widthDots = Math.max(1, Math.round(paper.w * pxPerMm));
  const heightDots = Math.max(1, Math.round(paper.h * pxPerMm));
  const pages = layoutPages({ items, paper, mode, grid });
  const images = new Map();
  const srcs = new Set();
  for (const list of pages) {
    for (const p of list) {
      if (p.item.type === 'text') continue;
      const src = p.item.baseDataUrl || p.item.dataUrl;
      if (!src) throw new Error(`Görsel yok: ${p.item.name || 'dosya'}`);
      srcs.add(src);
    }
  }
  await Promise.all([...srcs].map(async (src) => {
    images.set(src, await loadImage(src));
  }));

  const bitmaps = [];
  for (const list of pages) {
    const canvas = document.createElement('canvas');
    canvas.width = widthDots;
    canvas.height = heightDots;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, widthDots, heightDots);
    for (const pl of list) {
      if (pl.item.type === 'text') drawTextPlacement(ctx, pl.item, pl, pxPerMm);
      else drawImagePlacement(ctx, images.get(pl.item.baseDataUrl || pl.item.dataUrl), pl.item, pl, pxPerMm);
      if (cutMarks) drawCutLine(ctx, pl, pxPerMm);
    }
    const imgData = ctx.getImageData(0, 0, widthDots, heightDots);
    bitmaps.push(packImageData(imgData.data, widthDots, heightDots, threshold));
  }
  return bitmaps;
}
