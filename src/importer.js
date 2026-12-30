// legacy build: eski Android System WebView sürümlerinde (ör. Chrome 113) çalışsın
// diye gerekli polyfill'leri içerir (Promise.withResolvers, URL.parse vb.).
import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';
import workerCode from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?raw';
import { normalizeCrop, isFullCrop } from './core.js';

// Worker'ı blob URL olarak veriyoruz: tek dosyalık HTML (file://) dağıtımında da çalışır.
const workerUrl = URL.createObjectURL(new Blob([workerCode], { type: 'text/javascript' }));
pdfjsLib.GlobalWorkerOptions.workerSrc = workerUrl;

let uid = 0;

function loadImg(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

function fileDataUrl(file) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result);
    r.onerror = reject;
    r.readAsDataURL(file);
  });
}

export function isPdf(file) {
  return /pdf$/i.test(file.name) || file.type === 'application/pdf';
}

/** Dosyaları (PDF sayfaları dahil) mm ölçülü öğelere çevirir. */
export async function filesToItems(files, dpi = 300) {
  const items = [];
  for (const file of files) {
    if (isPdf(file)) {
      const buf = await file.arrayBuffer();
      const pdf = await pdfjsLib.getDocument({ data: buf }).promise;
      for (let n = 1; n <= pdf.numPages; n++) {
        const page = await pdf.getPage(n);
        const vp = page.getViewport({ scale: dpi / 72 });
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.ceil(vp.width));
        canvas.height = Math.max(1, Math.ceil(vp.height));
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        await page.render({ canvasContext: ctx, viewport: vp }).promise;
        items.push({
          id: `i${uid++}`,
          name: `${file.name} • ${n}`,
          baseDataUrl: canvas.toDataURL('image/png'),
          dpi,
          pxW: canvas.width,
          pxH: canvas.height,
          natW: canvas.width / dpi * 25.4,
          natH: canvas.height / dpi * 25.4,
          file,
          page: n,
          rotation: 0,
          copies: 1,
          x: 0, y: 0, w: 0, h: 0,
        });
      }
    } else if (/^image\//.test(file.type)) {
      const dataUrl = await fileDataUrl(file);
      const img = await loadImg(dataUrl);
      items.push({
        id: `i${uid++}`,
        name: file.name,
        baseDataUrl: dataUrl,
        dpi,
        pxW: img.naturalWidth,
        pxH: img.naturalHeight,
        natW: img.naturalWidth / dpi * 25.4,
        natH: img.naturalHeight / dpi * 25.4,
        file,
        page: 1,
        rotation: 0,
        copies: 1,
        x: 0, y: 0, w: 0, h: 0,
      });
    }
  }
  return items;
}

function cropPixels(img, crop) {
  const c = normalizeCrop(crop);
  const W = img.naturalWidth;
  const H = img.naturalHeight;
  const sx = Math.min(Math.max(0, Math.round(c.x * W)), Math.max(0, W - 1));
  const sy = Math.min(Math.max(0, Math.round(c.y * H)), Math.max(0, H - 1));
  const sw = Math.max(1, Math.min(W - sx, Math.round(c.w * W)));
  const sh = Math.max(1, Math.min(H - sy, Math.round(c.h * H)));
  return { c, sx, sy, sw, sh };
}

/**
 * PDF dışa aktarımı için kırpılmış + döndürülmüş görseli üretir
 * (pdf-lib kırpma/döndürmeyi desteklemez). Sonuç öğe üzerinde önbelleğe alınır.
 */
export async function outputDataUrl(item) {
  const rot = ((Math.round(Number(item.rotation) || 0) % 360) + 360) % 360;
  const c = normalizeCrop(item.crop);
  if (!rot && isFullCrop(c)) return item.baseDataUrl;
  const key = `${rot}|${c.x.toFixed(6)}|${c.y.toFixed(6)}|${c.w.toFixed(6)}|${c.h.toFixed(6)}`;
  if (item._out && item._out.key === key && item._out.src === item.baseDataUrl) return item._out.url;
  const img = await loadImg(item.baseDataUrl);
  const { sx, sy, sw, sh } = cropPixels(img, c);
  const swap = rot === 90 || rot === 270;
  const canvas = document.createElement('canvas');
  canvas.width = swap ? sh : sw;
  canvas.height = swap ? sw : sh;
  const ctx = canvas.getContext('2d');
  if (/^data:image\/jpe?g/.test(item.baseDataUrl)) {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }
  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.rotate(rot * Math.PI / 180);
  ctx.drawImage(img, sx, sy, sw, sh, -sw / 2, -sh / 2, sw, sh);
  const url = canvas.toDataURL('image/png');
  item._out = { key, src: item.baseDataUrl, url };
  return url;
}

export async function thumbnail(item, maxPx = 90) {
  const img = await loadImg(item.baseDataUrl || item.dataUrl);
  const { sx, sy, sw, sh } = cropPixels(img, item.crop);
  const k = Math.min(maxPx / sw, maxPx / sh, 1);
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(sw * k));
  c.height = Math.max(1, Math.round(sh * k));
  c.getContext('2d').drawImage(img, sx, sy, sw, sh, 0, 0, c.width, c.height);
  return c.toDataURL('image/png');
}
