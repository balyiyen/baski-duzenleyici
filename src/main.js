import './style.css';
import { PAPER_PRESETS, computeSize, applyGrid, buildPdf, printHtml } from './core.js';
import { filesToItems, rotateItem, thumbnail } from './importer.js';
import { getLang, t, initLang, onLangChange } from './i18n.js';

const $ = (id) => document.getElementById(id);

const state = {
  files: [],
  items: [],
  selectedId: null,
  mode: 'separate',
  basePaper: { w: 210, h: 297 },
  preset: 'a4',
  orient: 'portrait',
  dpi: 300,
  scaleMode: 'percent',
  percent: 100,
  manualW: 80,
  manualH: 100,
  lockAspect: true,
  rotation: 0,
  grid: { cols: 2, gapX: 5, gapY: 5, startX: 5, startY: 5 },
  zoom: 2.2,
  viewIndex: 0,
  statusInfo: { key: '', vars: {}, err: false },
};

function paper() {
  return state.orient === 'landscape'
    ? { w: state.basePaper.h, h: state.basePaper.w }
    : { ...state.basePaper };
}

function renderStatus() {
  const el = $('status');
  el.textContent = state.statusInfo.key ? t(state.statusInfo.key, state.statusInfo.vars) : '';
  el.style.color = state.statusInfo.err ? '#b3261e' : '#2a7d4f';
}

function status(key, vars = {}, err = false) {
  state.statusInfo = { key, vars, err };
  renderStatus();
}

function selected() {
  return state.items.find((i) => i.id === state.selectedId) || null;
}

function shownItems() {
  if (state.mode === 'combine') return state.items;
  return state.items[state.viewIndex] ? [state.items[state.viewIndex]] : [];
}

function recalc() {
  const p = paper();
  for (const it of state.items) {
    const sz = computeSize(it, state, p);
    it.w = sz.w;
    it.h = sz.h;
  }
}

function renderFileList() {
  const box = $('fileList');
  box.innerHTML = '';
  if (!state.items.length) return;
  for (const it of state.items) {
    const row = document.createElement('div');
    row.className = 'file-item' + (it.id === state.selectedId ? ' sel' : '');
    if (!it.thumb) it.thumb = '';
    row.innerHTML = `<img src="${it.thumb}" alt=""><span class="nm" title="${it.name}">${it.name}</span><button title="${t('remove')}">×</button>`;
    row.addEventListener('click', () => {
      state.selectedId = it.id;
      if (state.mode === 'separate') state.viewIndex = state.items.indexOf(it);
      renderPaper();
      renderFileList();
    });
    row.querySelector('button').addEventListener('click', (e) => {
      e.stopPropagation();
      state.items = state.items.filter((x) => x.id !== it.id);
      if (state.selectedId === it.id) state.selectedId = state.items[0]?.id || null;
      state.viewIndex = Math.min(state.viewIndex, Math.max(0, state.items.length - 1));
      renderPaper();
      renderFileList();
    });
    box.appendChild(row);
  }
}

async function makeThumbs() {
  for (const it of state.items) {
    if (!it.thumb) it.thumb = await thumbnail(it);
  }
  renderFileList();
}

function syncPos() {
  const it = selected() || shownItems()[0];
  $('posX').value = it ? Math.round(it.x * 10) / 10 : 0;
  $('posY').value = it ? Math.round(it.y * 10) / 10 : 0;
}

function updatePageInfo() {
  const n = state.items.length;
  if (state.mode === 'combine') $('pageInfo').textContent = t('pageInfoCombine', { n });
  else $('pageInfo').textContent = n
    ? t('pageInfo', { a: state.viewIndex + 1, b: n })
    : t('pageInfoEmpty');
}

let drag = null;
function onMove(e) {
  if (!drag) return;
  const dx = (e.clientX - drag.sx) / state.zoom;
  const dy = (e.clientY - drag.sy) / state.zoom;
  drag.it.x = Math.round((drag.ox + dx) * 10) / 10;
  drag.it.y = Math.round((drag.oy + dy) * 10) / 10;
  drag.el.style.left = drag.it.x * state.zoom + 'px';
  drag.el.style.top = drag.it.y * state.zoom + 'px';
  syncPos();
}
function onUp(e) {
  if (!drag) return;
  drag.el.removeEventListener('pointermove', onMove);
  drag.el.removeEventListener('pointerup', onUp);
  try { drag.el.releasePointerCapture(e.pointerId); } catch { /* yoksay */ }
  drag = null;
}

function renderPaper() {
  const p = paper();
  const el = $('paper');
  el.style.width = p.w * state.zoom + 'px';
  el.style.height = p.h * state.zoom + 'px';
  el.innerHTML = '';

  if (!state.items.length) {
    const e = document.createElement('div');
    e.className = 'empty';
    e.textContent = t('empty');
    el.appendChild(e);
    updatePageInfo();
    return;
  }

  for (const it of shownItems()) {
    const d = document.createElement('div');
    d.className = 'item' + (it.id === state.selectedId ? ' sel' : '');
    d.style.left = it.x * state.zoom + 'px';
    d.style.top = it.y * state.zoom + 'px';
    d.style.width = it.w * state.zoom + 'px';
    d.style.height = it.h * state.zoom + 'px';
    d.innerHTML = `<img src="${it.dataUrl}" alt="${it.name}">`;
    d.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      state.selectedId = it.id;
      for (const n of el.querySelectorAll('.item')) n.classList.remove('sel');
      d.classList.add('sel');
      renderFileList();
      syncPos();
      drag = { it, el: d, sx: e.clientX, sy: e.clientY, ox: it.x, oy: it.y };
      d.setPointerCapture(e.pointerId);
      d.addEventListener('pointermove', onMove);
      d.addEventListener('pointerup', onUp);
    });
    el.appendChild(d);
  }
  updatePageInfo();
  syncPos();
}

function renderAll() {
  renderPaper();
  makeThumbs();
}

async function addFiles(fileList) {
  const files = Array.from(fileList);
  if (!files.length) return;
  status('reading');
  try {
    const newItems = await filesToItems(files, state.dpi);
    state.files.push(...files);
    state.items.push(...newItems);
    if (!state.selectedId && state.items.length) state.selectedId = state.items[0].id;
    recalc();
    if (state.mode === 'combine') applyGrid(state.items, state.grid);
    renderAll();
    status('added', { n: newItems.length });
  } catch (e) {
    status('fileError', { msg: e.message }, true);
  }
}

async function reloadItems() {
  if (!state.files.length) return;
  status('resolving');
  const old = state.items;
  try {
    state.items = await filesToItems(state.files, state.dpi);
    state.items.forEach((it, i) => {
      if (old[i]) {
        it.x = old[i].x; it.y = old[i].y;
      }
      it.thumb = old[i]?.thumb || '';
    });
    if (!state.items.find((i) => i.id === state.selectedId)) state.selectedId = state.items[0]?.id || null;
    recalc();
    if (state.mode === 'combine') applyGrid(state.items, state.grid);
    renderAll();
    status('resolutionUpdated');
  } catch (e) {
    status('error', { msg: e.message }, true);
  }
}

function renderPaperOptions() {
  const sel = $('paperPreset');
  const keep = sel.value;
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

function init() {
  initLang();
  const sel = $('paperPreset');
  renderPaperOptions();

  const drop = $('drop');
  drop.addEventListener('click', () => $('file').click());
  drop.addEventListener('dragover', (e) => { e.preventDefault(); drop.classList.add('over'); });
  drop.addEventListener('dragleave', () => drop.classList.remove('over'));
  drop.addEventListener('drop', (e) => {
    e.preventDefault(); drop.classList.remove('over');
    addFiles(e.dataTransfer.files);
  });
  $('file').addEventListener('change', (e) => { addFiles(e.target.files); e.target.value = ''; });

  document.querySelectorAll('input[name=mode]').forEach((r) => r.addEventListener('change', () => {
    state.mode = r.value;
    $('gridSection').hidden = state.mode !== 'combine';
    state.viewIndex = 0;
    recalc();
    if (state.mode === 'combine') applyGrid(state.items, state.grid);
    renderPaper();
  }));

  sel.addEventListener('change', () => {
    state.preset = sel.value;
    const p = PAPER_PRESETS.find((x) => x.id === sel.value);
    if (p) {
      state.basePaper = { w: p.w, h: p.h };
      $('paperW').value = p.w; $('paperH').value = p.h;
    }
    recalc(); renderPaper();
  });
  $('paperW').addEventListener('input', () => {
    state.basePaper.w = Number($('paperW').value) || 210;
    state.preset = 'custom'; sel.value = 'custom';
    recalc(); renderPaper();
  });
  $('paperH').addEventListener('input', () => {
    state.basePaper.h = Number($('paperH').value) || 297;
    state.preset = 'custom'; sel.value = 'custom';
    recalc(); renderPaper();
  });
  document.querySelectorAll('input[name=orient]').forEach((r) => r.addEventListener('change', () => {
    state.orient = r.value;
    recalc(); renderPaper();
  }));
  $('dpi').addEventListener('change', () => {
    state.dpi = Number($('dpi').value);
    reloadItems();
  });

  $('scaleMode').addEventListener('change', () => {
    state.scaleMode = $('scaleMode').value;
    const man = state.scaleMode === 'manual';
    $('pctWrap').hidden = state.scaleMode !== 'percent';
    $('mWWrap').hidden = !man;
    $('mHWrap').hidden = !man;
    recalc();
    if (state.mode === 'combine') applyGrid(state.items, state.grid);
    renderPaper();
  });
  $('percent').addEventListener('input', () => {
    state.percent = Number($('percent').value) || 100;
    recalc();
    if (state.mode === 'combine') applyGrid(state.items, state.grid);
    renderPaper();
  });
  $('manualW').addEventListener('input', () => {
    const ref = selected() || state.items[0];
    state.manualW = Number($('manualW').value) || 1;
    if (state.lockAspect && ref) {
      state.manualH = Math.round(state.manualW * (ref.natH / ref.natW) * 10) / 10;
      $('manualH').value = state.manualH;
    }
    recalc();
    if (state.mode === 'combine') applyGrid(state.items, state.grid);
    renderPaper();
  });
  $('manualH').addEventListener('input', () => {
    const ref = selected() || state.items[0];
    state.manualH = Number($('manualH').value) || 1;
    if (state.lockAspect && ref) {
      state.manualW = Math.round(state.manualH * (ref.natW / ref.natH) * 10) / 10;
      $('manualW').value = state.manualW;
    }
    recalc();
    if (state.mode === 'combine') applyGrid(state.items, state.grid);
    renderPaper();
  });
  $('lockAspect').addEventListener('change', () => { state.lockAspect = $('lockAspect').checked; });

  document.querySelectorAll('#rotate button').forEach((b) => b.addEventListener('click', async () => {
    const deg = Number(b.dataset.deg);
    document.querySelectorAll('#rotate button').forEach((x) => x.classList.toggle('active', x === b));
    const targets = selected() ? [selected()] : state.items;
    for (const it of targets) {
      const idx = state.items.indexOf(it);
      state.items[idx] = await rotateItem(it, deg);
    }
    if (!state.items.find((i) => i.id === state.selectedId)) state.selectedId = state.items[0]?.id || null;
    recalc(); renderAll();
  }));

  for (const key of ['cols', 'gapX', 'gapY', 'startX', 'startY']) {
    $(key).addEventListener('input', () => {
      state.grid[key] = Number($(key).value) || 0;
      applyGrid(state.items, state.grid);
      renderPaper();
    });
  }
  $('regrid').addEventListener('click', () => { applyGrid(state.items, state.grid); renderPaper(); });

  $('posX').addEventListener('input', () => {
    const it = selected(); if (!it) return;
    it.x = Number($('posX').value) || 0;
    renderPaper();
  });
  $('posY').addEventListener('input', () => {
    const it = selected(); if (!it) return;
    it.y = Number($('posY').value) || 0;
    renderPaper();
  });
  $('applyAll').addEventListener('click', () => {
    const ref = selected(); if (!ref) return status('selectOne', {}, true);
    for (const it of state.items) {
      it.dataUrl = ref.dataUrl;
      it.natW = ref.natW; it.natH = ref.natH;
      it.w = ref.w; it.h = ref.h;
      it.x = ref.x; it.y = ref.y;
      it.thumb = ref.thumb;
    }
    renderAll();
    status('appliedAll');
  });

  $('prevPage').addEventListener('click', () => {
    state.viewIndex = Math.max(0, state.viewIndex - 1);
    state.selectedId = state.items[state.viewIndex]?.id || null;
    renderPaper(); renderFileList();
  });
  $('nextPage').addEventListener('click', () => {
    state.viewIndex = Math.min(Math.max(0, state.items.length - 1), state.viewIndex + 1);
    state.selectedId = state.items[state.viewIndex]?.id || null;
    renderPaper(); renderFileList();
  });
  $('zoom').addEventListener('change', () => { state.zoom = Number($('zoom').value); renderPaper(); });

  $('download').addEventListener('click', async () => {
    try {
      status('creating');
      const bytes = await buildPdf({ items: state.items, paper: paper(), mode: state.mode });
      const blob = new Blob([bytes], { type: 'application/pdf' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = (state.items[0]?.name || 'baski').replace(/\.[^.]+$/, '').replace(/[^\w\-ğüşıöçĞÜŞİÖÇ ]/g, '_') + t('fileSuffix') + '.pdf';
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
      status('downloaded');
    } catch (e) {
      status('pdfError', { msg: e.message }, true);
    }
  });

  $('print').addEventListener('click', () => {
    if (!state.items.length) return status('addFileFirst', {}, true);
    const html = printHtml({ items: state.items, paper: paper(), mode: state.mode });
    const w = window.open('', '_blank');
    if (!w) return status('popupBlocked', {}, true);
    w.document.open(); w.document.write(html); w.document.close();
    const wait = Array.from(w.document.images).map((i) =>
      i.complete ? Promise.resolve() : new Promise((r) => { i.onload = i.onerror = r; }));
    Promise.all(wait).then(() => { w.focus(); w.print(); });
  });

  onLangChange(() => {
    renderPaperOptions();
    renderFileList();
    renderPaper();
    renderStatus();
  });

  renderPaper();
}

init();
