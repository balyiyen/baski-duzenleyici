import './style.css';
import { invoke } from '@tauri-apps/api/core';
import {
  PAPER_PRESETS, computeSize, applyGrid, clampItem, defaultScale,
  layoutPages, tilePlacements, buildPdf, printHtml, normRotation, naturalSize,
} from './core.js';
import { filesToItems, outputDataUrl, thumbnail } from './importer.js';
import { getLang, t, initLang, onLangChange } from './i18n.js';

const $ = (id) => document.getElementById(id);

const state = {
  items: [],
  selectedId: null,
  mode: 'separate',
  basePaper: { w: 210, h: 297 },
  preset: 'a4',
  orient: 'portrait',
  dpi: 300,
  newScale: defaultScale(),
  lockAspect: true,
  rotation: 0,
  grid: { cols: 2, gapX: 5, gapY: 5, startX: 5, startY: 5 },
  cutMarks: false,
  zoomSetting: '2.2',
  zoom: 2.2,
  viewIndex: 0,
  statusInfo: { key: '', vars: {}, err: false },
};

let nextUid = 1;
const newId = () => `u${nextUid++}`;
const round1 = (v) => Math.round(v * 10) / 10;
const inTauri = typeof window !== 'undefined' && !!window.__TAURI_INTERNALS__;

async function blobToBase64(blob) {
  const buf = new Uint8Array(await blob.arrayBuffer());
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < buf.length; i += chunk) {
    binary += String.fromCharCode.apply(null, buf.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function printHtmlDocument(html) {
  document.querySelectorAll('iframe.print-frame').forEach((f) => f.remove());
  const iframe = document.createElement('iframe');
  iframe.className = 'print-frame';
  iframe.setAttribute('aria-hidden', 'true');
  iframe.style.cssText = 'position:fixed;left:-10000px;top:0;width:800px;height:600px;border:0;';
  document.body.appendChild(iframe);
  const doc = iframe.contentDocument;
  doc.open();
  doc.write(html);
  doc.close();
  const imgs = Array.from(doc.images);
  const wait = imgs.map((img) => (img.complete ? Promise.resolve() : new Promise((r) => { img.onload = img.onerror = r; })));
  Promise.all(wait).then(() => {
    setTimeout(() => {
      try {
        iframe.contentWindow.focus();
        iframe.contentWindow.print();
      } catch {
        status('popupBlocked', {}, true);
      }
      setTimeout(() => iframe.remove(), 60000);
    }, 150);
  });
}

/* ---------- temel yardımcılar ---------- */

function paper() {
  return state.orient === 'landscape'
    ? { w: state.basePaper.h, h: state.basePaper.w }
    : { ...state.basePaper };
}

function selected() {
  return state.items.find((i) => i.id === state.selectedId) || null;
}

function pages() {
  return layoutPages({ items: state.items, paper: paper(), mode: state.mode, grid: state.grid });
}

function recalc() {
  const p = paper();
  for (const it of state.items) {
    const sz = computeSize(it, p);
    it.w = sz.w;
    it.h = sz.h;
    clampItem(it, p);
  }
}

/* ---------- durum mesajı ---------- */

function renderStatus() {
  const el = $('status');
  el.textContent = state.statusInfo.key ? t(state.statusInfo.key, state.statusInfo.vars) : '';
  el.style.color = state.statusInfo.err ? '#b3261e' : '#2a7d4f';
}

function status(key, vars = {}, err = false) {
  state.statusInfo = { key, vars, err };
  renderStatus();
}

/* ---------- geri al / yinele ---------- */

const history = { undo: [], redo: [] };
let lastRecord = { key: null, t: 0 };

function snapshotItems() {
  return state.items.map((it) => ({ ...it, scale: { ...(it.scale || defaultScale()) } }));
}

function updateHistoryButtons() {
  $('undo').disabled = !history.undo.length;
  $('redo').disabled = !history.redo.length;
}

function recordHistory(key = '') {
  const now = Date.now();
  if (key && lastRecord.key === key && now - lastRecord.t < 900) { lastRecord.t = now; return; }
  history.undo.push(snapshotItems());
  if (history.undo.length > 60) history.undo.shift();
  history.redo = [];
  lastRecord = { key, t: now };
  updateHistoryButtons();
}

function restoreItems(snap) {
  state.items = snap.map((it) => ({ ...it, scale: { ...(it.scale || defaultScale()) } }));
  if (!state.items.some((i) => i.id === state.selectedId)) state.selectedId = state.items[0]?.id || null;
  recalc();
  revealSelected();
  renderAll();
}

function undo() {
  if (!history.undo.length) return;
  history.redo.push(snapshotItems());
  restoreItems(history.undo.pop());
  lastRecord = { key: null, t: 0 };
  updateHistoryButtons();
}

function redo() {
  if (!history.redo.length) return;
  history.undo.push(snapshotItems());
  restoreItems(history.redo.pop());
  lastRecord = { key: null, t: 0 };
  updateHistoryButtons();
}

/* ---------- seçim / form senkronizasyonu ---------- */

function syncPos() {
  const it = selected();
  $('posX').value = it ? round1(it.x) : 0;
  $('posY').value = it ? round1(it.y) : 0;
  $('copies').value = it ? Math.max(1, Math.round(it.copies || 1)) : 1;
}

function syncScaleControls() {
  const sc = selected()?.scale || state.newScale;
  const mode = sc.mode || 'percent';
  $('scaleMode').value = mode;
  $('percent').value = sc.percent ?? 100;
  $('manualW').value = sc.manualW ?? 80;
  $('manualH').value = sc.manualH ?? 100;
  $('pctWrap').hidden = mode !== 'percent';
  $('mWWrap').hidden = mode !== 'manual';
  $('mHWrap').hidden = mode !== 'manual';
}

function syncRotateButtons() {
  const it = selected();
  const deg = it ? normRotation(it.rotation || 0) : normRotation(state.rotation || 0);
  document.querySelectorAll('#rotate button').forEach((x) => {
    x.classList.toggle('active', Number(x.dataset.deg) === deg);
  });
}

function updateTileInfo() {
  const el = $('tileInfo');
  const it = selected();
  if (!it) { el.textContent = ''; return; }
  const tile = tilePlacements(it, paper(), state.grid);
  el.textContent = t('tileInfo', {
    perPage: tile.perPage,
    pages: tile.pages,
    copies: Math.max(1, Math.round(it.copies || 1)),
  });
}

function syncControls() {
  syncPos();
  syncScaleControls();
  syncRotateButtons();
  updateTileInfo();
}

function revealItem(id) {
  if (!id) return;
  const pg = pages();
  if (state.mode === 'separate') {
    const idx = pg.findIndex((list) => list.some((p) => p.item.id === id));
    if (idx >= 0) state.viewIndex = idx;
  } else if (state.viewIndex >= pg.length) {
    state.viewIndex = 0;
  }
}

function revealSelected() {
  revealItem(state.selectedId);
}

function goToPage(idx) {
  const pg = pages();
  if (!pg.length) return;
  state.viewIndex = Math.min(Math.max(0, idx), pg.length - 1);
  const list = pg[state.viewIndex] || [];
  if (list.length && (state.mode === 'separate' || !list.some((p) => p.item.id === state.selectedId))) {
    state.selectedId = list[0].item.id;
  }
  renderPaper();
  renderFileList();
  syncControls();
}

/* ---------- dosya listesi ---------- */

function renderFileList() {
  const box = $('fileList');
  box.innerHTML = '';
  if (!state.items.length) return;
  for (const it of state.items) {
    const row = document.createElement('div');
    row.className = 'file-item' + (it.id === state.selectedId ? ' sel' : '');
    const img = document.createElement('img');
    img.alt = '';
    if (it.thumb) img.src = it.thumb;
    const nm = document.createElement('span');
    nm.className = 'nm';
    nm.title = it.name;
    nm.textContent = it.name;
    const badge = document.createElement('span');
    badge.className = 'badge';
    const c = Math.max(1, Math.round(it.copies || 1));
    badge.textContent = c > 1 ? `×${c}` : '';
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.title = t('remove');
    btn.textContent = '×';
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      removeItem(it.id);
    });
    row.addEventListener('click', () => {
      state.selectedId = it.id;
      revealSelected();
      renderPaper();
      renderFileList();
      syncControls();
    });
    row.append(img, nm, badge, btn);
    box.appendChild(row);
  }
}

async function makeThumbs() {
  let changed = false;
  for (const it of state.items) {
    if (!it.thumb) {
      try { it.thumb = await thumbnail(it); changed = true; } catch { /* yoksay */ }
    }
  }
  if (changed) renderFileList();
}

function removeItem(id) {
  recordHistory('remove');
  state.items = state.items.filter((x) => x.id !== id);
  if (state.selectedId === id) state.selectedId = state.items[0]?.id || null;
  const pg = pages();
  if (state.viewIndex >= pg.length) state.viewIndex = Math.max(0, pg.length - 1);
  renderAll();
}

/* ---------- çizim ---------- */

function computeZoom() {
  const p = paper();
  if (state.zoomSetting === 'fit') {
    const wrap = $('paperWrap');
    const availW = Math.max(120, wrap.clientWidth - 70);
    const availH = Math.max(120, wrap.clientHeight - 70);
    return Math.max(0.4, Math.min(6, Math.min(availW / p.w, availH / p.h)));
  }
  return Number(state.zoomSetting) || 2.2;
}

function drawRulers() {
  const p = paper();
  const z = state.zoom;
  const dpr = Math.min(3, window.devicePixelRatio || 1);
  const T = 18;
  const top = $('rulerTop');
  const left = $('rulerLeft');
  const w = Math.max(1, Math.round(p.w * z));
  const h = Math.max(1, Math.round(p.h * z));
  top.width = w * dpr; top.height = T * dpr;
  top.style.width = w + 'px'; top.style.height = T + 'px';
  left.width = T * dpr; left.height = h * dpr;
  left.style.width = T + 'px'; left.style.height = h + 'px';

  const minor = z >= 4 ? 1 : z >= 1.5 ? 5 : 10;
  const majorEvery = z * 10 >= 26 ? 10 : z * 20 >= 26 ? 20 : 50;

  const paint = (canvas, len, vertical) => {
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#eef1f6';
    ctx.fillRect(0, 0, vertical ? T : len, vertical ? len : T);
    ctx.strokeStyle = '#9aa3b5';
    ctx.fillStyle = '#4b5468';
    ctx.font = '8px system-ui, sans-serif';
    ctx.lineWidth = 1;
    const steps = Math.round(len / minor);
    for (let i = 0; i <= steps; i++) {
      const mm = i * minor;
      const pos = Math.round(mm * z) + 0.5;
      if (pos > len) break;
      const isMajor = Math.abs(mm % majorEvery) < 1e-6;
      const isMid = !isMajor && i % 5 === 0;
      const tick = isMajor ? 9 : isMid ? 5 : 2;
      ctx.beginPath();
      if (vertical) { ctx.moveTo(T - tick, pos); ctx.lineTo(T, pos); }
      else { ctx.moveTo(pos, T - tick); ctx.lineTo(pos, T); }
      ctx.stroke();
      if (isMajor) {
        const label = String(Math.round(mm));
        if (vertical) {
          ctx.fillStyle = '#eef1f6';
          ctx.fillRect(0, pos - 11, T - 9, 11);
          ctx.fillStyle = '#4b5468';
          ctx.textAlign = 'left';
          ctx.textBaseline = 'bottom';
          ctx.fillText(label, 1, pos - 1);
        } else {
          ctx.textAlign = 'left';
          ctx.textBaseline = 'top';
          ctx.fillText(label, pos + 2, 1);
        }
      }
    }
  };
  paint(top, w, false);
  paint(left, h, true);
}

function itemImg(item, pl) {
  const img = document.createElement('img');
  img.src = item.baseDataUrl || item.dataUrl;
  img.alt = item.name || '';
  img.draggable = false;
  const rot = normRotation(item.rotation);
  const z = state.zoom;
  if (rot) {
    const swap = rot === 90 || rot === 270;
    const uw = (swap ? pl.h : pl.w) * z;
    const uh = (swap ? pl.w : pl.h) * z;
    img.style.cssText = `position:absolute;left:50%;top:50%;width:${uw}px;height:${uh}px;max-width:none;` +
      `transform:translate(-50%,-50%) rotate(${rot}deg);pointer-events:none;user-select:none;display:block;`;
  } else {
    img.style.cssText = 'position:absolute;left:0;top:0;width:100%;height:100%;display:block;pointer-events:none;user-select:none;';
  }
  return img;
}

function applyPlacementStyle(node, pl) {
  const z = state.zoom;
  node.style.left = pl.x * z + 'px';
  node.style.top = pl.y * z + 'px';
  node.style.width = pl.w * z + 'px';
  node.style.height = pl.h * z + 'px';
}

function renderPaper() {
  const p = paper();
  state.zoom = computeZoom();
  const el = $('paper');
  el.style.width = p.w * state.zoom + 'px';
  el.style.height = p.h * state.zoom + 'px';
  el.innerHTML = '';
  drawRulers();

  if (!state.items.length) {
    const e = document.createElement('div');
    e.className = 'empty';
    e.textContent = t('empty');
    el.appendChild(e);
    updatePageInfo();
    return;
  }

  const pg = pages();
  if (state.viewIndex >= pg.length) state.viewIndex = Math.max(0, pg.length - 1);
  const placements = pg[state.viewIndex] || [];
  for (const pl of placements) {
    const d = document.createElement('div');
    d.className = 'item' + (pl.item.id === state.selectedId ? ' sel' : '');
    d.dataset.id = pl.item.id;
    d.dataset.copy = String(pl.copy ?? 0);
    applyPlacementStyle(d, pl);
    d.appendChild(itemImg(pl.item, pl));
    if (state.cutMarks) {
      const c = document.createElement('div');
      c.className = 'cutline';
      d.appendChild(c);
    }
    d.addEventListener('pointerdown', (e) => startDrag(e, pl.item, d));
    el.appendChild(d);
  }
  updatePageInfo();
}

function updatePageInfo() {
  const pg = pages();
  const total = pg.length;
  if (state.mode === 'combine' && total <= 1) {
    $('pageInfo').textContent = state.items.length
      ? t('pageInfoCombine', { n: state.items.length })
      : t('pageInfoEmpty');
  } else if (total) {
    $('pageInfo').textContent = t('pageInfo', {
      a: Math.min(state.viewIndex, total - 1) + 1,
      b: total,
    });
  } else {
    $('pageInfo').textContent = t('pageInfoEmpty');
  }
  $('prevPage').disabled = state.viewIndex <= 0;
  $('nextPage').disabled = state.viewIndex >= total - 1;
}

function renderAll() {
  const pg = pages();
  if (state.viewIndex >= pg.length) state.viewIndex = Math.max(0, pg.length - 1);
  renderPaper();
  renderFileList();
  syncControls();
  updateHistoryButtons();
}

/* ---------- sürükleme + yapışma ---------- */

let drag = null;

function clearGuides() {
  $('paper').querySelectorAll('.guide').forEach((g) => g.remove());
}

function drawGuides(vx, hy) {
  clearGuides();
  const el = $('paper');
  if (vx != null) {
    const g = document.createElement('div');
    g.className = 'guide v';
    g.style.left = vx * state.zoom + 'px';
    el.appendChild(g);
  }
  if (hy != null) {
    const g = document.createElement('div');
    g.className = 'guide h';
    g.style.top = hy * state.zoom + 'px';
    el.appendChild(g);
  }
}

function axisSnap(pos, size, limit, targets, th = 2) {
  const inRange = targets.filter((v) => v >= -0.001 && v <= limit + 0.001);
  let best = null;
  for (const target of inRange) {
    for (const a of [0, 0.5, 1]) {
      const d = target - (pos + a * size);
      if (Math.abs(d) <= th && (!best || Math.abs(d) < Math.abs(best.d))) best = { d, target, a };
    }
  }
  if (!best) return { pos, guide: null };
  const maxPos = Math.max(0, limit - size);
  const np = Math.min(Math.max(0, pos + best.d), maxPos);
  const guide = Math.abs(np + best.a * size - best.target) < 0.02 ? best.target : null;
  return { pos: np, guide };
}

function updateItemNodes(item) {
  const p = paper();
  const z = state.zoom;
  const tile = tilePlacements(item, p, state.grid);
  for (const node of $('paper').querySelectorAll('.item')) {
    if (node.dataset.id !== item.id) continue;
    const copy = Number(node.dataset.copy);
    const pl = tile.list.find((x) => x.copy === copy);
    if (!pl) continue;
    node.style.left = pl.x * z + 'px';
    node.style.top = pl.y * z + 'px';
    node.style.width = pl.w * z + 'px';
    node.style.height = pl.h * z + 'px';
  }
}

function startDrag(e, item, el) {
  if (e.button !== undefined && e.button !== 0) return;
  e.preventDefault();
  state.selectedId = item.id;
  for (const n of $('paper').querySelectorAll('.item')) {
    n.classList.toggle('sel', n.dataset.id === item.id);
  }
  renderFileList();
  syncControls();
  recordHistory('drag-' + item.id);
  drag = { item, sx: e.clientX, sy: e.clientY, ox: item.x, oy: item.y, el };
  try { el.setPointerCapture(e.pointerId); } catch { /* yoksay */ }
  el.addEventListener('pointermove', onMove);
  el.addEventListener('pointerup', onUp);
  el.addEventListener('pointercancel', onUp);
}

function onMove(e) {
  if (!drag) return;
  const p = paper();
  const rawX = drag.ox + (e.clientX - drag.sx) / state.zoom;
  const rawY = drag.oy + (e.clientY - drag.sy) / state.zoom;
  const x0 = Math.min(Math.max(0, rawX), Math.max(0, p.w - drag.item.w));
  const y0 = Math.min(Math.max(0, rawY), Math.max(0, p.h - drag.item.h));
  const others = state.items.filter((it) => it.id !== drag.item.id);
  const xTargets = [0, p.w / 2, p.w, ...others.flatMap((it) => [it.x, it.x + it.w / 2, it.x + it.w])];
  const yTargets = [0, p.h / 2, p.h, ...others.flatMap((it) => [it.y, it.y + it.h / 2, it.y + it.h])];
  const sx = axisSnap(x0, drag.item.w, p.w, xTargets);
  const sy = axisSnap(y0, drag.item.h, p.h, yTargets, 2);
  drag.item.x = round1(sx.pos);
  drag.item.y = round1(sy.pos);
  updateItemNodes(drag.item);
  drawGuides(sx.guide, sy.guide);
  syncPos();
  updateTileInfo();
}

function onUp(e) {
  if (!drag) return;
  drag.el.removeEventListener('pointermove', onMove);
  drag.el.removeEventListener('pointerup', onUp);
  drag.el.removeEventListener('pointercancel', onUp);
  try { drag.el.releasePointerCapture(e.pointerId); } catch { /* yoksay */ }
  drag = null;
  clearGuides();
  lastRecord = { key: null, t: 0 };
  updateTileInfo();
}

/* ---------- dosya ekleme / yeniden çözünürlük ---------- */

async function addFiles(fileList) {
  const files = Array.from(fileList);
  const supported = files.filter((f) => /pdf$/i.test(f.name) || f.type === 'application/pdf' || /^image\//.test(f.type));
  if (!supported.length) {
    return status(files.length ? 'unsupported' : 'addFileFirst', {}, true);
  }
  status('reading');
  try {
    const newItems = await filesToItems(supported, state.dpi);
    if (!newItems.length) throw new Error(t('unsupported'));
    recordHistory('add');
    for (const it of newItems) {
      it.scale = { ...state.newScale };
      it.rotation = 0;
      it.copies = 1;
    }
    state.items.push(...newItems);
    if (!state.selectedId) state.selectedId = newItems[0].id;
    recalc();
    if (state.mode === 'combine') applyGrid(state.items, state.grid);
    renderAll();
    makeThumbs();
    status('added', { n: newItems.length });
  } catch (e) {
    status('fileError', { msg: e.message }, true);
  }
}

async function reloadItems() {
  if (!state.items.length) return;
  status('resolving');
  const prev = state.items.map((it) => ({ ...it, scale: { ...it.scale } }));
  try {
    const cache = new Map();
    const out = [];
    for (const old of prev) {
      if (!old.file) { out.push(old); continue; }
      let list = cache.get(old.file);
      if (!list) {
        list = await filesToItems([old.file], state.dpi);
        cache.set(old.file, list);
      }
      const fresh = list[Math.min(list.length - 1, (old.page || 1) - 1)];
      if (!fresh) { out.push(old); continue; }
      out.push({
        ...fresh,
        id: old.id,
        name: old.name,
        x: old.x,
        y: old.y,
        rotation: old.rotation,
        copies: old.copies,
        scale: { ...old.scale },
        thumb: old.thumb,
        _out: null,
      });
    }
    state.items = out;
    recalc();
    revealSelected();
    renderAll();
    status('resolutionUpdated');
  } catch (e) {
    status('error', { msg: e.message }, true);
  }
}

/* ---------- kağıt seçenekleri ---------- */

function renderPaperOptions() {
  const sel = $('paperPreset');
  const keep = sel.value || state.preset || 'a4';
  sel.innerHTML = '';
  for (const p of PAPER_PRESETS) {
    const o = document.createElement('option');
    const name = getLang() === 'en' && p.en ? p.en : p.name;
    o.value = p.id;
    o.textContent = `${name} (${p.w} × ${p.h} mm)`;
    sel.appendChild(o);
  }
  const custom = document.createElement('option');
  custom.value = 'custom';
  custom.textContent = t('customPaper');
  sel.appendChild(custom);
  sel.value = [...sel.options].some((o) => o.value === keep) ? keep : 'a4';
}

function onPaperChanged() {
  recalc();
  if (state.mode === 'combine' && state.items.length) {
    applyGrid(state.items, state.grid);
    state.items.forEach((it) => clampItem(it, paper()));
  }
  const pg = pages();
  if (state.viewIndex >= pg.length) state.viewIndex = Math.max(0, pg.length - 1);
  renderAll();
}

/* ---------- ölçek ---------- */

function activeScale() {
  const it = selected();
  return it ? (it.scale || (it.scale = defaultScale())) : state.newScale;
}

function applyScaleChange() {
  const it = selected();
  if (it) {
    const p = paper();
    const sz = computeSize(it, p);
    it.w = sz.w;
    it.h = sz.h;
    clampItem(it, p);
    renderPaper();
  }
  updateTileInfo();
}

/* ---------- init ---------- */

function init() {
  initLang();
  renderPaperOptions();
  $('paperPreset').value = state.preset;

  const drop = $('drop');
  drop.addEventListener('click', () => $('file').click());
  drop.addEventListener('dragover', (e) => { e.preventDefault(); drop.classList.add('over'); });
  drop.addEventListener('dragleave', () => drop.classList.remove('over'));
  drop.addEventListener('drop', (e) => {
    e.preventDefault();
    drop.classList.remove('over');
    addFiles(e.dataTransfer.files);
  });
  $('file').addEventListener('change', (e) => {
    addFiles(e.target.files);
    e.target.value = '';
  });

  document.querySelectorAll('input[name=mode]').forEach((r) => r.addEventListener('change', () => {
    recordHistory('mode');
    state.mode = r.value;
    $('gridSection').hidden = state.mode !== 'combine';
    state.viewIndex = 0;
    recalc();
    if (state.mode === 'combine') applyGrid(state.items, state.grid);
    state.items.forEach((it) => clampItem(it, paper()));
    renderAll();
  }));

  $('paperPreset').addEventListener('change', () => {
    recordHistory('paperPreset');
    state.preset = $('paperPreset').value;
    const p = PAPER_PRESETS.find((x) => x.id === state.preset);
    if (p) {
      state.basePaper = { w: p.w, h: p.h };
      $('paperW').value = p.w;
      $('paperH').value = p.h;
    }
    onPaperChanged();
  });
  $('paperW').addEventListener('input', () => {
    recordHistory('paperW');
    state.basePaper.w = Number($('paperW').value) || 210;
    state.preset = 'custom';
    $('paperPreset').value = 'custom';
    onPaperChanged();
  });
  $('paperH').addEventListener('input', () => {
    recordHistory('paperH');
    state.basePaper.h = Number($('paperH').value) || 297;
    state.preset = 'custom';
    $('paperPreset').value = 'custom';
    onPaperChanged();
  });
  document.querySelectorAll('input[name=orient]').forEach((r) => r.addEventListener('change', () => {
    recordHistory('orient');
    state.orient = r.value;
    onPaperChanged();
  }));
  $('dpi').addEventListener('change', () => {
    state.dpi = Number($('dpi').value);
    reloadItems();
  });

  $('scaleMode').addEventListener('change', () => {
    recordHistory('scaleMode');
    activeScale().mode = $('scaleMode').value;
    syncScaleControls();
    applyScaleChange();
  });
  $('percent').addEventListener('input', () => {
    recordHistory('percent');
    activeScale().percent = Number($('percent').value) || 100;
    applyScaleChange();
  });
  $('manualW').addEventListener('input', () => {
    const it = selected();
    recordHistory('manualW');
    const sc = activeScale();
    sc.manualW = Number($('manualW').value) || 1;
    if (state.lockAspect && it) {
      const nat = naturalSize(it);
      sc.manualH = round1(sc.manualW * nat.h / nat.w);
      $('manualH').value = sc.manualH;
    }
    applyScaleChange();
  });
  $('manualH').addEventListener('input', () => {
    const it = selected();
    recordHistory('manualH');
    const sc = activeScale();
    sc.manualH = Number($('manualH').value) || 1;
    if (state.lockAspect && it) {
      const nat = naturalSize(it);
      sc.manualW = round1(sc.manualH * nat.w / nat.h);
      $('manualW').value = sc.manualW;
    }
    applyScaleChange();
  });
  $('lockAspect').addEventListener('change', () => { state.lockAspect = $('lockAspect').checked; });

  document.querySelectorAll('#rotate button').forEach((b) => b.addEventListener('click', () => {
    recordHistory('rotate-' + b.dataset.deg);
    const deg = Number(b.dataset.deg);
    const sel = selected();
    const targets = sel ? [sel] : state.items;
    for (const it of targets) it.rotation = deg;
    if (!sel) state.rotation = deg;
    recalc();
    renderAll();
  }));

  $('copies').addEventListener('input', () => {
    const it = selected();
    if (!it) return;
    recordHistory('copies');
    const n = Math.round(Number($('copies').value) || 1);
    it.copies = Math.min(999, Math.max(1, n));
    if (it.copies !== n) $('copies').value = it.copies;
    renderPaper();
    renderFileList();
    updateTileInfo();
  });

  for (const key of ['cols', 'gapX', 'gapY', 'startX', 'startY']) {
    $(key).addEventListener('input', () => {
      recordHistory('grid-' + key);
      const val = Number($(key).value) || 0;
      state.grid[key] = key === 'cols' ? Math.max(1, Math.round(val) || 1) : Math.max(0, val);
      if (state.mode === 'combine' && state.items.length) {
        applyGrid(state.items, state.grid);
        state.items.forEach((it) => clampItem(it, paper()));
      }
      renderPaper();
      updateTileInfo();
    });
  }
  $('regrid').addEventListener('click', () => {
    recordHistory('regrid');
    applyGrid(state.items, state.grid);
    state.items.forEach((it) => clampItem(it, paper()));
    renderPaper();
    updateTileInfo();
  });
  $('cutMarks').addEventListener('change', () => {
    state.cutMarks = $('cutMarks').checked;
    renderPaper();
  });

  $('posX').addEventListener('input', () => {
    const it = selected();
    if (!it) return;
    recordHistory('posX');
    const raw = Number($('posX').value) || 0;
    it.x = raw;
    clampItem(it, paper());
    if (Math.abs(it.x - raw) > 0.001) $('posX').value = round1(it.x);
    updateItemNodes(it);
    updateTileInfo();
  });
  $('posY').addEventListener('input', () => {
    const it = selected();
    if (!it) return;
    recordHistory('posY');
    const raw = Number($('posY').value) || 0;
    it.y = raw;
    clampItem(it, paper());
    if (Math.abs(it.y - raw) > 0.001) $('posY').value = round1(it.y);
    updateItemNodes(it);
    updateTileInfo();
  });

  $('duplicate').addEventListener('click', () => {
    const ref = selected();
    if (!ref) return status('selectOne', {}, true);
    recordHistory('duplicate');
    const p = paper();
    const copy = {
      ...ref,
      id: newId(),
      name: t('copyName', { name: ref.name }),
      scale: { ...ref.scale },
      x: ref.x + 5,
      y: ref.y + 5,
      copies: 1,
      _out: null,
    };
    clampItem(copy, p);
    state.items.push(copy);
    state.selectedId = copy.id;
    revealSelected();
    renderAll();
  });

  $('applyAll').addEventListener('click', () => {
    const ref = selected();
    if (!ref) return status('selectOne', {}, true);
    recordHistory('applyAll');
    for (const it of state.items) {
      it.scale = { ...ref.scale };
      it.rotation = ref.rotation;
      it.x = ref.x;
      it.y = ref.y;
    }
    recalc();
    renderAll();
    status('appliedAll');
  });

  $('prevPage').addEventListener('click', () => goToPage(state.viewIndex - 1));
  $('nextPage').addEventListener('click', () => goToPage(state.viewIndex + 1));
  $('zoom').addEventListener('change', () => {
    state.zoomSetting = $('zoom').value;
    renderPaper();
  });
  $('undo').addEventListener('click', undo);
  $('redo').addEventListener('click', redo);

  document.addEventListener('keydown', (e) => {
    const tag = (e.target.tagName || '').toLowerCase();
    const typing = tag === 'input' || tag === 'select' || tag === 'textarea' || e.target.isContentEditable;
    if ((e.ctrlKey || e.metaKey) && !e.altKey) {
      const k = e.key.toLowerCase();
      if (k === 'z') {
        e.preventDefault();
        if (e.shiftKey) redo(); else undo();
        return;
      }
      if (k === 'y') {
        e.preventDefault();
        redo();
        return;
      }
    }
    if (typing) return;
    const it = selected();
    if (e.key === 'Escape') {
      state.selectedId = null;
      renderPaper();
      renderFileList();
      syncControls();
      return;
    }
    if ((e.key === 'Delete' || e.key === 'Backspace') && it) {
      e.preventDefault();
      removeItem(it.id);
      return;
    }
    const arrow = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (arrow && it) {
      e.preventDefault();
      recordHistory('nudge-' + it.id);
      const step = e.shiftKey ? 5 : 0.5;
      it.x = round1(it.x + arrow[0] * step);
      it.y = round1(it.y + arrow[1] * step);
      clampItem(it, paper());
      updateItemNodes(it);
      syncPos();
      updateTileInfo();
    }
  });

  window.addEventListener('resize', () => {
    if (state.zoomSetting === 'fit') renderPaper();
  });

  $('download').addEventListener('click', async () => {
    if (!state.items.length) return status('addFileFirst', {}, true);
    try {
      status('creating');
      const exportItems = [];
      for (const it of state.items) {
        exportItems.push({ ...it, dataUrl: await outputDataUrl(it) });
      }
      const bytes = await buildPdf({
        items: exportItems,
        paper: paper(),
        mode: state.mode,
        grid: state.grid,
        cutMarks: state.cutMarks,
      });
      const blob = new Blob([bytes], { type: 'application/pdf' });
      const filename = (state.items[0]?.name || 'baski')
        .replace(/\.[^.]+$/, '')
        .replace(/[^\w\-ğüşıöçĞÜŞİÖÇ ]/g, '_') + t('fileSuffix') + '.pdf';
      if (inTauri) {
        // Masaüstü uygulamasında yerel "Farklı Kaydet" penceresi aç
        const b64 = await blobToBase64(blob);
        const saved = await invoke('save_pdf', { base64Data: b64, defaultName: filename });
        status(saved ? 'downloaded' : '');
      } else {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 10000);
        status('downloaded');
      }
    } catch (e) {
      status('pdfError', { msg: e.message }, true);
    }
  });

  $('print').addEventListener('click', () => {
    if (!state.items.length) return status('addFileFirst', {}, true);
    const html = printHtml({
      items: state.items,
      paper: paper(),
      mode: state.mode,
      grid: state.grid,
      cutMarks: state.cutMarks,
    });
    printHtmlDocument(html);
  });

  onLangChange(() => {
    renderPaperOptions();
    renderFileList();
    renderPaper();
    renderStatus();
    syncControls();
  });

  renderPaper();
  renderFileList();
  syncControls();
  updateHistoryButtons();
}

init();
