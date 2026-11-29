import * as pdfjsLib from 'pdfjs-dist';
import workerSrc from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

pdfjsLib.GlobalWorkerOptions.workerSrc = workerSrc;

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

/** Dosyaları (PDF sayfaları dahil) mm ölçülü raster öğelere çevirir. */
export async function filesToItems(files, dpi = 300) {
  const items = [];
  let uid = 0;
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
          name: `${file.name} • sayfa ${n}`,
          dataUrl: canvas.toDataURL('image/png'),
          dpi,
          natW: canvas.width / dpi * 25.4,
          natH: canvas.height / dpi * 25.4,
          x: 0, y: 0, w: 0, h: 0,
        });
      }
    } else if (/^image\//.test(file.type)) {
      const dataUrl = await fileDataUrl(file);
      const img = await loadImg(dataUrl);
      items.push({
        id: `i${uid++}`,
        name: file.name,
        dataUrl,
        dpi,
        natW: img.naturalWidth / dpi * 25.4,
        natH: img.naturalHeight / dpi * 25.4,
        x: 0, y: 0, w: 0, h: 0,
      });
    }
  }
  return items;
}

/** Görseli döndürür ve yeni doğal boyutlarını döndürür. */
export async function rotateItem(item, deg) {
  if (!deg) return item;
  const img = await loadImg(item.dataUrl);
  const swap = deg === 90 || deg === 270;
  const canvas = document.createElement('canvas');
  canvas.width = swap ? img.naturalHeight : img.naturalWidth;
  canvas.height = swap ? img.naturalWidth : img.naturalHeight;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.rotate(deg * Math.PI / 180);
  ctx.drawImage(img, -img.naturalWidth / 2, -img.naturalHeight / 2);
  return {
    ...item,
    dataUrl: canvas.toDataURL('image/png'),
    natW: canvas.width / item.dpi * 25.4,
    natH: canvas.height / item.dpi * 25.4,
  };
}

export async function thumbnail(item, maxPx = 90) {
  const img = await loadImg(item.dataUrl);
  const k = Math.min(maxPx / img.naturalWidth, maxPx / img.naturalHeight, 1);
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(img.naturalWidth * k));
  c.height = Math.max(1, Math.round(img.naturalHeight * k));
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL('image/png');
}
