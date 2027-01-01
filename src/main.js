import './style.css';
import { invoke } from '@tauri-apps/api/core';
import {
  PAPER_PRESETS, computeSize, applyGrid, clampItem, defaultScale,
  layoutPages, tilePlacements, buildPdf, printHtml, normRotation, naturalSize,
  normalizeCrop, isFullCrop, FULL_CROP, TEXT_FONT, safeColor, textLayout,
} from './core.js';
import { filesToItems, outputDataUrl, thumbnail } from './importer.js';
import {
  renderLabelBitmaps, buildLabelJob, buildCalibrationJob, bytesToBase64,
  formatTsplMm, TSPL_DOTS_PER_MM, TSPL_MAX_WIDTH_MM, TSPL_MAX_LENGTH_MM,
} from './tspl.js';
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
let cropState = null;
let textPlacement = false; // "Metin ekle" sonrası sayfaya dokunma bekleniyor
let appView = 'editor'; // Android: 'menu' | 'editor'; masaüstünde her zaman 'editor'
let menuHistoryPushed = false;
let confirmAction = null; // açık onay penceresi: { onConfirm, onCancel }
const newId = () => `u${nextUid++}`;
const round1 = (v) => Math.round(v * 10) / 10;
const inTauri = typeof window !== 'undefined' && !!window.__TAURI_INTERNALS__;
let appPlatform = inTauri ? 'desktop' : 'web';
const isAndroid = () => appPlatform === 'android';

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

/* ---------- metin öğeleri ---------- */

let measureCtx = null;

/** Yazı tipi/boyut/içerik değişince metnin 100% doğal kutu ölçüsünü (mm) hesaplar. */
function updateTextMetrics(item) {
  if (!measureCtx) measureCtx = document.createElement('canvas').getContext('2d');
  const fontSize = Math.max(1, Number(item.fontSize) || 14);
  const fsPx = fontSize * 96 / 72; // pt -> CSS px (96 dpi)
  measureCtx.font = `${item.italic ? 'italic ' : ''}${item.bold ? '700 ' : '400 '}${fsPx}px ${TEXT_FONT}`;
  const lines = String(item.text ?? '').split('\n');
  let maxW = 0;
  for (const line of lines) maxW = Math.max(maxW, measureCtx.measureText(line || ' ').width);
  const mmPerPx = 25.4 / 96;
  item.natW = Math.max(0.1, Math.round(maxW * mmPerPx * 100) / 100);
  item.natH = Math.max(0.1, Math.round(lines.length * fsPx * 1.2 * mmPerPx * 100) / 100);
  return item;
}

function updateTextItem(item) {
  updateTextMetrics(item);
  const first = String(item.text ?? '').split('\n').map((s) => s.trim()).find(Boolean) || '';
  item.name = first ? (first.length > 40 ? first.slice(0, 40) + '…' : first) : t('textItemName');
  recalc();
  clampItem(item, paper());
}

/** Metni PDF için saydam zeminli PNG'ye (döndürülmüş son yönelimde) çizer. */
function renderTextPng(item, wMm, hMm) {
  const { rot, preW, fontMm } = textLayout(item, { w: wMm, h: hMm });
  const maxSide = 4096;
  let pxPerMm = 600 / 25.4;
  pxPerMm = Math.min(pxPerMm, maxSide / Math.max(wMm, hMm, 0.1));
  const cw = Math.max(1, Math.ceil(wMm * pxPerMm));
  const ch = Math.max(1, Math.ceil(hMm * pxPerMm));
  const canvas = document.createElement('canvas');
  canvas.width = cw;
  canvas.height = ch;
  const ctx = canvas.getContext('2d');
  ctx.save();
  ctx.translate(cw / 2, ch / 2);
  ctx.rotate(rot * Math.PI / 180);
  const pw = (preW || 1) * pxPerMm;
  const fsPx = Math.max(1, fontMm * pxPerMm);
  ctx.font = `${item.italic ? 'italic ' : ''}${item.bold ? '700 ' : '400 '}${fsPx}px ${TEXT_FONT}`;
  ctx.fillStyle = safeColor(item.color);
  ctx.textBaseline = 'middle';
  const align = ['left', 'center', 'right'].includes(item.align) ? item.align : 'left';
  ctx.textAlign = align;
  const tx = align === 'center' ? 0 : align === 'right' ? pw / 2 : -pw / 2;
  const lines = String(item.text ?? '').split('\n');
  const lineH = fsPx * 1.2;
  const totalH = lines.length * lineH;
  const startY = -totalH / 2 + lineH / 2;
  for (let i = 0; i < lines.length; i++) {
    ctx.fillText(lines[i], tx, startY + i * lineH);
  }
  ctx.restore();
  return canvas.toDataURL('image/png');
}

/* ---------- durum mesajı ---------- */

let statusTimer = null;

function renderStatus() {
  const el = $('status');
  el.textContent = state.statusInfo.key ? t(state.statusInfo.key, state.statusInfo.vars) : '';
  el.style.color = state.statusInfo.err ? '#b3261e' : '#2a7d4f';
  // Android'de durum mesajı altta yüzen bir bildirim gibi görünür ve kısa süre sonra kaybolur.
  clearTimeout(statusTimer);
  if (isAndroid() && state.statusInfo.key && state.statusInfo.key !== 'updateInstallPermissionNeeded') {
    const delay = state.statusInfo.err ? 8000 : 5000;
    statusTimer = setTimeout(() => {
      state.statusInfo = { key: '', vars: {}, err: false };
      renderStatus();
    }, delay);
  }
}

function status(key, vars = {}, err = false) {
  state.statusInfo = { key, vars, err };
  renderStatus();
}

/* ---------- uygulama içi güncelleme (masaüstü exe + Android APK) ---------- */

const update = {
  version: '',
  phase: 'idle', // idle | checking | downloading | ready | applying
  info: null,
  lastError: '',
  autoTriedFor: '',
  needsPermission: false,
};

let permissionWatch = null;
let lastUpdateCheckAt = 0;

function stopPermissionWatch() {
  if (permissionWatch) {
    clearInterval(permissionWatch);
    permissionWatch = null;
  }
}

// Android: ilk güncellemede "bilinmeyen uygulamalar" izni için açılan ayar
// ekranından kullanıcı izin verip dönünce butona basmasına gerek kalmasın.
function startPermissionWatch() {
  stopPermissionWatch();
  if (!isAndroid()) return;
  permissionWatch = setInterval(async () => {
    if (!update.needsPermission || update.phase !== 'ready') {
      stopPermissionWatch();
      return;
    }
    if (document.visibilityState === 'hidden') return;
    try {
      const granted = await invoke('install_permission');
      if (granted && update.needsPermission && update.phase === 'ready') {
        update.needsPermission = false;
        stopPermissionWatch();
        await applyStagedUpdate();
      }
    } catch { /* izin okunamazsa sonraki turda yeniden denenir */ }
  }, 800);
}

const updateKey = (androidKey, desktopKey) => (isAndroid() ? androidKey : desktopKey);

function updateButtonKey() {
  switch (update.phase) {
    case 'checking': return 'updateChecking';
    case 'downloading': return 'updateDownloading';
    case 'ready': return updateKey('updateReadyBtnAndroid', 'updateReadyBtn');
    case 'applying': return updateKey('updateApplyingAndroid', 'updateApplying');
    default: return update.lastError ? 'updateRetry' : 'updateBtn';
  }
}

function renderUpdateUi() {
  const box = $('updateBox');
  if (!box) return;
  box.hidden = !inTauri;
  if (!inTauri) return;
  $('versionLabel').textContent = update.version ? t('updateVersion', { v: update.version }) : '';
  const btn = $('updateBtn');
  const busy = update.phase === 'checking' || update.phase === 'downloading' || update.phase === 'applying';
  btn.disabled = busy;
  btn.textContent = t(updateButtonKey());
  btn.classList.toggle('ready', update.phase === 'ready');
  $('updateManual').classList.toggle('attention', !!update.lastError);
}

async function applyStagedUpdate() {
  if (!inTauri || update.phase === 'applying') return;
  update.phase = 'applying';
  update.needsPermission = false;
  stopPermissionWatch();
  renderUpdateUi();
  status(updateKey('updateApplyingStatusAndroid', 'updateApplyingStatus'), { latest: update.info?.latest || '' });
  try {
    // Durum mesajı görünsün diye kısa bekle; Windows'ta başarılıysa süreç yeni sürümle yeniden başlar.
    await new Promise((r) => setTimeout(r, isAndroid() ? 250 : 350));
    const res = await invoke('apply_update', { version: update.info?.latest ?? null });
    if (isAndroid()) {
      const r = res && typeof res === 'object' ? res : { started: res !== false };
      update.phase = 'ready';
      if (r.needsPermission) {
        // İlk güncellemede "bilinmeyen uygulamalar" izni yok: ayar ekranı açıldı.
        // İzin verilip geri dönüldüğünde kurulum izleyici tarafından otomatik başlatılır.
        update.needsPermission = true;
        renderUpdateUi();
        status('updateInstallPermissionNeeded');
        startPermissionWatch();
        return;
      }
      renderUpdateUi();
      if (r.silent) {
        // Android 12+: sistem sessiz güncellemeye izin verdi; uygulama yeni sürümle açılır.
        status('updateInstallingSilently', { latest: update.info?.latest || '' });
      } else {
        // Sistem onay ekranı açıldı (Android 11 ve altı ya da sistem izin vermediyse).
        status('updateInstallOpened');
      }
    }
  } catch (e) {
    update.phase = 'ready';
    update.needsPermission = false;
    stopPermissionWatch();
    update.lastError = String(e);
    renderUpdateUi();
    status('updateError', { msg: String(e) }, true);
  }
}

// Android: hazır güncelleme varsa ve ortada kaydedilmemiş iş yoksa buton göstermeden kur.
function maybeAutoApplyStagedUpdate() {
  if (!isAndroid() || !inTauri) return;
  const latest = update.info?.latest || '';
  if (update.phase !== 'ready' || update.needsPermission) return;
  if (!latest || update.autoTriedFor === latest) return;
  if (state.items.length || cropState) return;
  update.autoTriedFor = latest;
  setTimeout(() => {
    if (update.phase === 'ready' && !update.needsPermission && !state.items.length && !cropState) {
      applyStagedUpdate();
    }
  }, 500);
}

async function runUpdate({ manual = false } = {}) {
  if (!inTauri) return;
  if (update.phase === 'checking' || update.phase === 'downloading' || update.phase === 'applying') return;
  if (update.phase === 'ready') return applyStagedUpdate();

  update.phase = 'checking';
  update.lastError = '';
  renderUpdateUi();
  if (manual) status('updateCheckingStatus');

  let info;
  try {
    info = await invoke('check_update');
  } catch (e) {
    update.phase = 'idle';
    if (manual) {
      update.lastError = String(e);
      status('updateCheckError', { msg: String(e) }, true);
    }
    renderUpdateUi();
    return;
  }
  update.info = info;
  if (!info.hasUpdate) {
    update.phase = 'idle';
    renderUpdateUi();
    if (manual) status('updateUpToDate', { v: info.current });
    return;
  }
  const noAssetKey = updateKey('updateNoAssetAndroid', 'updateNoAsset');
  if (!info.url || !info.digest) {
    update.phase = 'idle';
    update.lastError = t(noAssetKey);
    renderUpdateUi();
    if (manual) status(noAssetKey, {}, true);
    return;
  }

  update.phase = 'downloading';
  renderUpdateUi();
  status('updateDownloadingStatus', { latest: info.latest });
  try {
    await invoke('download_update', { url: info.url, digest: info.digest, version: info.latest });
  } catch (e) {
    update.phase = 'idle';
    update.lastError = String(e);
    renderUpdateUi();
    status('updateError', { msg: String(e) }, true);
    return;
  }

  update.phase = 'ready';
  renderUpdateUi();
  status(updateKey('updateStagedStatusAndroid', 'updateStagedStatus'), { latest: info.latest });

  // Kullanıcı bir dosya yüklemediyse (iş kaybı olmayacaksa) otomatik güncelle.
  // Android'de sistem kurulum ekranı açılır; aynı sürüm için oturumda bir kez denenir.
  const noWork = state.items.length === 0 && !cropState;
  const shouldAutoApply = isAndroid()
    ? noWork && update.autoTriedFor !== info.latest
    : (manual ? state.items.length === 0 : noWork);
  if (shouldAutoApply) {
    if (isAndroid()) update.autoTriedFor = info.latest;
    await new Promise((r) => setTimeout(r, isAndroid() ? 600 : 700));
    if (update.phase === 'ready' && state.items.length === 0 && !cropState) {
      await applyStagedUpdate();
    }
  }
}

async function initUpdateUi() {
  if (!inTauri) return;
  renderUpdateUi();
  try {
    update.version = await invoke('app_version');
  } catch { /* sürüm alınamadıysa buton yine çalışır */ }
  renderUpdateUi();

  $('updateBtn').addEventListener('click', () => runUpdate({ manual: true }));
  $('updateManual').addEventListener('click', async () => {
    try {
      await invoke('open_release_page');
    } catch (e) {
      status('updateError', { msg: String(e) }, true);
    }
  });

  const autoCheck = () => {
    if (!inTauri || update.phase !== 'idle') return;
    lastUpdateCheckAt = Date.now();
    runUpdate({ manual: false });
  };

  // Açılışta sessizce denetle; internet yoksa/hata olursa kullanıcıyı rahatsız etme.
  setTimeout(autoCheck, 1500);
  // Uzun süre açık kalan uygulamada birkaç saatte bir yeniden denetle.
  setInterval(() => { if (update.phase === 'idle' && !update.info?.hasUpdate) autoCheck(); }, 4 * 60 * 60 * 1000);

  if (isAndroid()) {
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState !== 'visible') return;
      // İzin ekranından dönüldüyse izni hemen kontrol et (zamanlayıcıyı beklemeden).
      if (update.needsPermission && update.phase === 'ready') {
        invoke('install_permission').then((granted) => {
          if (granted && update.needsPermission && update.phase === 'ready') {
            update.needsPermission = false;
            stopPermissionWatch();
            applyStagedUpdate();
          }
        }).catch(() => {});
      }
      // Uygulama arka plandan dönünce güncellemeyi sessizce yeniden denetle (en fazla 15 dakikada bir).
      if (update.phase === 'idle' && Date.now() - lastUpdateCheckAt > 15 * 60 * 1000) autoCheck();
    });
  }
}

/* ---------- Android karşılama menüsü, geri tuşu ve onay penceresi ---------- */

function applyView() {
  if (!isAndroid()) return;
  const isMenu = appView === 'menu';
  $('menuView').hidden = !isMenu;
  $('editorMain').hidden = isMenu;
  $('backToMenu').hidden = isMenu;
  document.documentElement.classList.toggle('view-menu', isMenu);
  document.documentElement.classList.toggle('view-editor', !isMenu);
  if (!isMenu) {
    requestAnimationFrame(() => { if (appView === 'editor') renderPaper(); });
  }
}

function pushEditorHistory() {
  try {
    window.history.pushState({ baskiView: 'editor' }, '');
    menuHistoryPushed = true;
  } catch {
    menuHistoryPushed = false;
  }
}

function enterEditor() {
  if (!isAndroid() || appView === 'editor') return;
  appView = 'editor';
  applyView();
  pushEditorHistory();
  status('');
}

function setTextPlacement(on) {
  textPlacement = !!on;
  const paperEl = $('paper');
  if (paperEl) paperEl.classList.toggle('placing', textPlacement);
  if (textPlacement) {
    status(isAndroid() ? 'textPlaceHintMobile' : 'textPlaceHint');
  } else if (state.statusInfo.key === 'textPlaceHint' || state.statusInfo.key === 'textPlaceHintMobile') {
    status('');
  }
  syncTextControls();
}

function resetDocumentState() {
  cropState = null;
  setTextPlacement(false);
  pinch = null;
  touches.clear();
  clearTimeout(pinchBadgeTimer);
  $('pinchBadge').hidden = true;
  state.items = [];
  state.selectedId = null;
  state.mode = 'separate';
  state.basePaper = { w: 210, h: 297 };
  state.preset = 'a4';
  state.orient = 'portrait';
  state.dpi = 300;
  state.newScale = defaultScale();
  state.lockAspect = true;
  state.rotation = 0;
  state.grid = { cols: 2, gapX: 5, gapY: 5, startX: 5, startY: 5 };
  state.cutMarks = false;
  state.zoomSetting = 'fit';
  $('zoom').value = 'fit';
  state.viewIndex = 0;
  history.undo = [];
  history.redo = [];
  lastRecord = { key: null, t: 0 };
  clearTimeout(statusTimer);
  state.statusInfo = { key: '', vars: {}, err: false };

  document.querySelectorAll('input[name=mode]').forEach((r) => { r.checked = r.value === 'separate'; });
  document.querySelectorAll('input[name=orient]').forEach((r) => { r.checked = r.value === 'portrait'; });
  $('paperW').value = 210;
  $('paperH').value = 297;
  $('dpi').value = '300';
  $('lockAspect').checked = true;
  $('cutMarks').checked = false;
  $('gridSection').hidden = true;
  $('copies').value = 1;
  $('gapX').value = 5;
  $('gapY').value = 5;
  $('cols').value = 2;
  $('startX').value = 5;
  $('startY').value = 5;
  renderPaperOptions();
  $('paperPreset').value = 'a4';
  renderStatus();
  renderAll();
}

function openConfirmDialog({ titleKey, textKey, okKey, onConfirm, onCancel }) {
  $('confirmTitle').dataset.i18n = titleKey;
  $('confirmTitle').textContent = t(titleKey);
  $('confirmText').dataset.i18n = textKey;
  $('confirmText').textContent = t(textKey);
  $('confirmOk').dataset.i18n = okKey;
  $('confirmOk').textContent = t(okKey);
  confirmAction = { onConfirm, onCancel };
  $('confirmModal').hidden = false;
}

function closeConfirmDialog(run) {
  const cur = confirmAction;
  confirmAction = null;
  $('confirmModal').hidden = true;
  if (!cur) return;
  if (run === 'confirm') cur.onConfirm?.();
  else if (run === 'cancel') cur.onCancel?.();
}

function leaveEditorPrompt() {
  openConfirmDialog({
    titleKey: 'closeDocTitle',
    textKey: 'closeDocText',
    okKey: 'closeDocOk',
    onConfirm: closeEditorToMenu,
    onCancel: () => {},
  });
}

function closeEditorToMenu() {
  if (!isAndroid()) return;
  closeConfirmDialog();
  resetDocumentState();
  appView = 'menu';
  applyView();
  // Belge kapatıldı; bekleyen güncelleme varsa artık kayıp riski yok, otomatik kur.
  maybeAutoApplyStagedUpdate();
  if (menuHistoryPushed) {
    menuHistoryPushed = false;
    try { window.history.back(); } catch { /* yoksay */ }
  }
}

function requestLeaveEditor() {
  if (!isAndroid() || appView !== 'editor') return;
  if (textPlacement) setTextPlacement(false);
  if (!state.items.length && !cropState) {
    closeEditorToMenu();
    return;
  }
  leaveEditorPrompt();
}

function onAndroidHistoryPop() {
  if (!isAndroid()) return;
  if (appView !== 'editor') {
    menuHistoryPushed = false;
    return;
  }
  // WebView geri tuşu (veya history.back) menü kaydına döndü.
  menuHistoryPushed = false;
  if (confirmAction) {
    // Onay penceresi açıkken geri tuşu uygulamayı kapatmasın; pencere açık kalsın.
    pushEditorHistory();
    return;
  }
  if (textPlacement) {
    // Metin yerleştirme modunda geri tuşu önce yerleştirmeyi iptal eder.
    pushEditorHistory();
    setTextPlacement(false);
    return;
  }
  if (!state.items.length && !cropState) {
    closeEditorToMenu();
    return;
  }
  // Onay sorarken geçmişi düzenleyici kaydına geri koy ki tekrar geri tuşu uygulamadan çıkmasın.
  pushEditorHistory();
  leaveEditorPrompt();
}

/* ---------- geri al / yinele ---------- */

const history = { undo: [], redo: [] };
let lastRecord = { key: null, t: 0 };

const cloneCrop = (it) => ({ ...it, scale: { ...(it.scale || defaultScale()) }, crop: it.crop ? { ...it.crop } : null });

function snapshotItems() {
  return state.items.map(cloneCrop);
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
  state.items = snap.map(cloneCrop);
  if (!state.items.some((i) => i.id === state.selectedId)) state.selectedId = state.items[0]?.id || null;
  recalc();
  revealSelected();
  renderAll();
}

function undo() {
  if (cropState || !history.undo.length) return;
  history.redo.push(snapshotItems());
  restoreItems(history.undo.pop());
  lastRecord = { key: null, t: 0 };
  updateHistoryButtons();
}

function redo() {
  if (cropState || !history.redo.length) return;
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

function syncCropControls() {
  const it = selected();
  const isText = it?.type === 'text';
  const active = !!cropState;
  $('cropSection').hidden = isText;
  $('cropActions').hidden = active;
  $('cropEditActions').hidden = !active;
  $('cropStart').disabled = !it || active || isText;
  $('cropReset').disabled = !it || active || isText || !it.crop;
}

function syncTextControls() {
  const it = selected();
  const isText = it?.type === 'text';
  const addBtn = $('addText');
  if (addBtn) {
    addBtn.classList.toggle('active', textPlacement);
    addBtn.setAttribute('aria-pressed', String(textPlacement));
  }
  const hint = $('textPlaceHint');
  if (hint) {
    hint.hidden = !textPlacement;
    if (textPlacement) {
      const key = isAndroid() ? 'textPlaceHintMobile' : 'textPlaceHint';
      hint.dataset.i18n = key;
      hint.textContent = t(key);
    }
  }
  const box = $('textControls');
  if (!box) return;
  box.hidden = !isText;
  if (!isText) return;
  const ta = $('textContent');
  const text = it.text ?? '';
  if (ta.value !== text) ta.value = text;
  const sizeStr = String(it.fontSize ?? 14);
  if ($('textSize').value !== sizeStr) $('textSize').value = sizeStr;
  const color = safeColor(it.color);
  if ($('textColor').value.toLowerCase() !== color.toLowerCase()) $('textColor').value = color;
  $('textBold').classList.toggle('active', !!it.bold);
  $('textBold').setAttribute('aria-pressed', String(!!it.bold));
  $('textItalic').classList.toggle('active', !!it.italic);
  $('textItalic').setAttribute('aria-pressed', String(!!it.italic));
  const align = ['left', 'center', 'right'].includes(it.align) ? it.align : 'left';
  if ($('textAlign').value !== align) $('textAlign').value = align;
}

function syncPrintHint() {
  const el = $('printHint');
  if (!el) return;
  const isLabel = state.preset.startsWith('label');
  el.hidden = !isLabel;
  if (!isLabel) return;
  const p = paper();
  el.textContent = t('printLabelHint', { w: p.w, h: p.h });
  el.title = t('printHintTitle');
}

function syncControls() {
  syncPos();
  syncScaleControls();
  syncRotateButtons();
  updateTileInfo();
  syncCropControls();
  syncTextControls();
  syncPrintHint();
  syncTsplUi();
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
  if (cropState) cropState = null;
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
    let img;
    if (it.type === 'text') {
      img = document.createElement('span');
      img.className = 't-ico';
      img.textContent = 'T';
    } else {
      img = document.createElement('img');
      img.alt = '';
      if (it.thumb) img.src = it.thumb;
    }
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
      if (cropState) cropState = null;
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
    if (it.type === 'text') continue;
    if (!it.thumb) {
      try { it.thumb = await thumbnail(it); changed = true; } catch { /* yoksay */ }
    }
  }
  if (changed) renderFileList();
}

function removeItem(id) {
  recordHistory('remove');
  if (cropState) cropState = null;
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
    const narrow = window.matchMedia('(max-width: 760px)').matches;
    const pad = narrow ? 40 : 70;
    const availW = Math.max(120, wrap.clientWidth - pad);
    const availH = Math.max(120, wrap.clientHeight - pad);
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
          // Cetvelin sağ ucuna denk gelen son etiket taşmasın diye sola yasla
          const tw = ctx.measureText(label).width;
          const toLeft = pos + 2 + tw > len;
          ctx.textAlign = toLeft ? 'right' : 'left';
          ctx.textBaseline = 'top';
          ctx.fillText(label, toLeft ? pos - 2 : pos + 2, 1);
        }
      }
    }
  };
  paint(top, w, false);
  paint(left, h, true);
}

function itemImg(item, pl) {
  const rot = normRotation(item.rotation);
  const swap = rot === 90 || rot === 270;
  const z = state.zoom;
  const preW = (swap ? pl.h : pl.w) * z;
  const preH = (swap ? pl.w : pl.h) * z;
  const c = normalizeCrop(item.crop);
  const wrap = document.createElement('div');
  wrap.className = 'crop-view';
  wrap.style.cssText = rot
    ? `position:absolute;left:50%;top:50%;width:${preW}px;height:${preH}px;` +
      `transform:translate(-50%,-50%) rotate(${rot}deg);overflow:hidden;pointer-events:none;`
    : 'position:absolute;left:0;top:0;width:100%;height:100%;overflow:hidden;pointer-events:none;';
  const img = document.createElement('img');
  img.src = item.baseDataUrl || item.dataUrl;
  img.alt = item.name || '';
  img.draggable = false;
  img.style.cssText = `position:absolute;display:block;max-width:none;pointer-events:none;user-select:none;` +
    `width:${100 / c.w}%;height:${100 / c.h}%;left:${-c.x * 100 / c.w}%;top:${-c.y * 100 / c.h}%;`;
  wrap.appendChild(img);
  return wrap;
}

function itemTextView(item, pl) {
  const { rot, preW, preH, fontMm } = textLayout(item, pl);
  const z = state.zoom;
  const align = ['left', 'center', 'right'].includes(item.align) ? item.align : 'left';
  const wrap = document.createElement('div');
  wrap.className = 'text-view';
  wrap.style.cssText = `position:absolute;left:50%;top:50%;width:${preW * z}px;height:${preH * z}px;` +
    `transform:translate(-50%,-50%) rotate(${rot}deg);display:flex;flex-direction:column;` +
    `justify-content:center;overflow:visible;pointer-events:none;`;
  const lines = document.createElement('div');
  lines.className = 'text-lines';
  lines.style.cssText = `width:100%;font-family:${TEXT_FONT};font-size:${fontMm}mm;line-height:1.2;` +
    `font-weight:${item.bold ? 700 : 400};font-style:${item.italic ? 'italic' : 'normal'};` +
    `color:${safeColor(item.color)};text-align:${align};white-space:pre;user-select:none;`;
  lines.textContent = item.text ?? '';
  wrap.appendChild(lines);
  return wrap;
}

/* ---------- kırpma ---------- */

function paintCropSelection(editor) {
  if (!editor || !cropState) return;
  const s = cropState.sel;
  for (const el of [editor.querySelector('.crop-shade'), editor.querySelector('.crop-sel')]) {
    if (!el) continue;
    el.style.left = s.x * 100 + '%';
    el.style.top = s.y * 100 + '%';
    el.style.width = s.w * 100 + '%';
    el.style.height = s.h * 100 + '%';
  }
}

function startCropDrag(e, mode, editor, selEl) {
  if (e.button !== undefined && e.button !== 0) return;
  if (!cropState) return;
  e.preventDefault();
  e.stopPropagation();
  const rect = editor.getBoundingClientRect();
  if (!rect.width || !rect.height) return;
  const toPt = (ev) => ({
    x: Math.min(1, Math.max(0, (ev.clientX - rect.left) / rect.width)),
    y: Math.min(1, Math.max(0, (ev.clientY - rect.top) / rect.height)),
  });
  const start = toPt(e);
  const orig = { ...cropState.sel };
  const MIN = 0.02;
  const onMove = (ev) => {
    if (!cropState) return;
    const p = toPt(ev);
    const dx = p.x - start.x;
    const dy = p.y - start.y;
    let x0 = orig.x, y0 = orig.y, x1 = orig.x + orig.w, y1 = orig.y + orig.h;
    if (mode === 'move') {
      x0 = Math.min(Math.max(0, orig.x + dx), 1 - orig.w);
      y0 = Math.min(Math.max(0, orig.y + dy), 1 - orig.h);
      x1 = x0 + orig.w;
      y1 = y0 + orig.h;
    } else {
      if (mode.includes('w')) x0 = Math.min(Math.max(0, orig.x + dx), x1 - MIN);
      if (mode.includes('e')) x1 = Math.max(Math.min(1, orig.x + orig.w + dx), x0 + MIN);
      if (mode.includes('n')) y0 = Math.min(Math.max(0, orig.y + dy), y1 - MIN);
      if (mode.includes('s')) y1 = Math.max(Math.min(1, orig.y + orig.h + dy), y0 + MIN);
    }
    cropState.sel = { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
    paintCropSelection(editor);
  };
  const onUp = (ev) => {
    selEl.removeEventListener('pointermove', onMove);
    selEl.removeEventListener('pointerup', onUp);
    selEl.removeEventListener('pointercancel', onUp);
    try { selEl.releasePointerCapture(ev.pointerId); } catch { /* yoksay */ }
  };
  try { selEl.setPointerCapture(e.pointerId); } catch { /* yoksay */ }
  selEl.addEventListener('pointermove', onMove);
  selEl.addEventListener('pointerup', onUp);
  selEl.addEventListener('pointercancel', onUp);
}

function buildCropEditor(pl) {
  const item = state.items.find((i) => i.id === cropState.itemId);
  if (!item) return null;
  const z = state.zoom;
  const rot = normRotation(item.rotation);
  const swap = rot === 90 || rot === 270;
  const c = normalizeCrop(item.crop);
  const preW = swap ? pl.h : pl.w;
  const preH = swap ? pl.w : pl.h;
  const fullW = preW / c.w;
  const fullH = preH / c.h;
  const cx = pl.x + pl.w / 2;
  const cy = pl.y + pl.h / 2;
  const editor = document.createElement('div');
  editor.className = 'crop-editor';
  editor.style.left = (cx - fullW / 2) * z + 'px';
  editor.style.top = (cy - fullH / 2) * z + 'px';
  editor.style.width = fullW * z + 'px';
  editor.style.height = fullH * z + 'px';

  const clip = document.createElement('div');
  clip.className = 'crop-clip';
  const img = document.createElement('img');
  img.src = item.baseDataUrl || item.dataUrl;
  img.alt = '';
  img.draggable = false;
  clip.appendChild(img);
  const shade = document.createElement('div');
  shade.className = 'crop-shade';
  clip.appendChild(shade);

  const selEl = document.createElement('div');
  selEl.className = 'crop-sel';
  for (const h of ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w']) {
    const handle = document.createElement('div');
    handle.className = 'crop-handle';
    handle.dataset.h = h;
    handle.addEventListener('pointerdown', (e) => startCropDrag(e, h, editor, selEl));
    selEl.appendChild(handle);
  }
  selEl.addEventListener('pointerdown', (e) => startCropDrag(e, 'move', editor, selEl));
  editor.append(clip, selEl);
  paintCropSelection(editor);
  return editor;
}

function changeCrop(item, newCrop) {
  const old = normalizeCrop(item.crop);
  const next = normalizeCrop(newCrop);
  const p = paper();
  const oldSize = computeSize(item, p);
  const rot = normRotation(item.rotation);
  const swap = rot === 90 || rot === 270;
  const rw = next.w / old.w;
  const rh = next.h / old.h;
  const ratioW = swap ? rh : rw;
  const ratioH = swap ? rw : rh;
  const newW = oldSize.w * ratioW;
  const newH = oldSize.h * ratioH;
  item.crop = isFullCrop(next) ? null : { ...next };
  const sc = item.scale || (item.scale = defaultScale());
  if (sc.mode === 'manual') {
    sc.manualW = Math.max(0.1, round1(newW));
    sc.manualH = Math.max(0.1, round1(newH));
  } else if (sc.mode === 'fitWidth' || sc.mode === 'fitHeight') {
    sc.mode = 'manual';
    sc.manualW = Math.max(0.1, round1(newW));
    sc.manualH = Math.max(0.1, round1(newH));
  }
  item._out = null;
  item.thumb = null;
  recalc();
  clampItem(item, p);
}

function startCrop() {
  const it = selected();
  if (!it || it.type === 'text') return status('selectOne', {}, true);
  cropState = { itemId: it.id, sel: { ...normalizeCrop(it.crop) } };
  revealSelected();
  renderPaper();
  renderFileList();
  syncControls();
  updateHistoryButtons();
}

function cancelCrop() {
  if (!cropState) return;
  cropState = null;
  renderPaper();
  syncControls();
}

function applyCrop() {
  if (!cropState) return;
  const item = state.items.find((i) => i.id === cropState.itemId);
  if (!item) { cancelCrop(); return; }
  const sel = normalizeCrop(cropState.sel);
  const old = normalizeCrop(item.crop);
  const same = Math.abs(sel.x - old.x) < 1e-4 && Math.abs(sel.y - old.y) < 1e-4 &&
    Math.abs(sel.w - old.w) < 1e-4 && Math.abs(sel.h - old.h) < 1e-4;
  if (same) return cancelCrop();
  recordHistory('crop');
  changeCrop(item, sel);
  cropState = null;
  renderAll();
  makeThumbs();
  status('cropped');
}

function resetCrop() {
  const item = selected();
  if (!item || !item.crop) return;
  recordHistory('cropReset');
  changeCrop(item, FULL_CROP);
  renderAll();
  makeThumbs();
  status('cropResetDone');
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
  let cropPlaced = false;
  for (const pl of placements) {
    if (cropState && pl.item.id === cropState.itemId && !cropPlaced) {
      const editor = buildCropEditor(pl);
      if (editor) {
        el.appendChild(editor);
        cropPlaced = true;
        continue;
      }
    }
    const isText = pl.item.type === 'text';
    const d = document.createElement('div');
    d.className = 'item' + (isText ? ' text-item' : '') + (pl.item.id === state.selectedId ? ' sel' : '');
    d.dataset.id = pl.item.id;
    d.dataset.copy = String(pl.copy ?? 0);
    applyPlacementStyle(d, pl);
    d.appendChild(isText ? itemTextView(pl.item, pl) : itemImg(pl.item, pl));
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
  $('prevPage').disabled = !!cropState || state.viewIndex <= 0;
  $('nextPage').disabled = !!cropState || state.viewIndex >= total - 1;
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
  if (cropState || pinch) return;
  if (e.button !== undefined && e.button !== 0) return;
  e.preventDefault();
  state.selectedId = item.id;
  for (const n of $('paper').querySelectorAll('.item')) {
    n.classList.toggle('sel', n.dataset.id === item.id);
  }
  renderFileList();
  syncControls();
  drag = { item, sx: e.clientX, sy: e.clientY, ox: item.x, oy: item.y, el, pointerId: e.pointerId, recorded: false };
  try { el.setPointerCapture(e.pointerId); } catch { /* yoksay */ }
  el.addEventListener('pointermove', onMove);
  el.addEventListener('pointerup', onUp);
  el.addEventListener('pointercancel', onUp);
}

function onMove(e) {
  if (!drag) return;
  if (!drag.recorded) {
    recordHistory('drag-' + drag.item.id);
    drag.recorded = true;
  }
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

function finishDrag() {
  if (!drag) return;
  const { el, pointerId } = drag;
  el.removeEventListener('pointermove', onMove);
  el.removeEventListener('pointerup', onUp);
  el.removeEventListener('pointercancel', onUp);
  if (pointerId != null) { try { el.releasePointerCapture(pointerId); } catch { /* yoksay */ } }
  drag = null;
  clearGuides();
  lastRecord = { key: null, t: 0 };
  updateTileInfo();
}

function onUp() {
  finishDrag();
}

/* ---------- iki parmakla orantılı büyütme (dokunmatik) ---------- */

const touches = new Map(); // pointerId -> { x, y }
let pinch = null;
let pinchBadgeTimer = null;

function paperPointFromClient(clientX, clientY) {
  const rect = $('paper').getBoundingClientRect();
  return { x: (clientX - rect.left) / state.zoom, y: (clientY - rect.top) / state.zoom };
}

function itemHitAtPaperPoint(pt) {
  const pg = pages();
  const list = pg[state.viewIndex] || [];
  for (let i = list.length - 1; i >= 0; i--) {
    const pl = list[i];
    if (pt.x >= pl.x && pt.x <= pl.x + pl.w && pt.y >= pl.y && pt.y <= pl.y + pl.h) return pl;
  }
  return null;
}

function showPinchBadge(item) {
  const badge = $('pinchBadge');
  if (!badge || !item) return;
  clearTimeout(pinchBadgeTimer);
  const sc = item.scale || defaultScale();
  const size = `${round1(item.w)} × ${round1(item.h)} mm`;
  badge.textContent = sc.mode === 'percent' ? `${Math.round(sc.percent)}% • ${size}` : size;
  badge.hidden = false;
}

function hidePinchBadge(delay = 500) {
  const badge = $('pinchBadge');
  if (!badge) return;
  clearTimeout(pinchBadgeTimer);
  pinchBadgeTimer = setTimeout(() => { badge.hidden = true; }, delay);
}

function beginPinch(idA, idB) {
  const a = touches.get(idA);
  const b = touches.get(idB);
  if (!a || !b) return;
  const d0 = Math.hypot(a.x - b.x, a.y - b.y);
  if (d0 < 8) return;
  const pt = paperPointFromClient((a.x + b.x) / 2, (a.y + b.y) / 2);
  const hit = itemHitAtPaperPoint(pt);
  const target = hit?.item || selected();
  if (!target) return;
  if (target.id !== state.selectedId) {
    state.selectedId = target.id;
    for (const n of $('paper').querySelectorAll('.item')) {
      n.classList.toggle('sel', n.dataset.id === target.id);
    }
    renderFileList();
    syncControls();
  }
  target.scale = target.scale || defaultScale();
  let ax = target.x + target.w / 2;
  let ay = target.y + target.h / 2;
  let fx = 0.5;
  let fy = 0.5;
  if (hit) {
    if ((hit.copy ?? 0) === 0) {
      // İlk kopyada iki parmağın orta noktası sabit kalır.
      ax = pt.x;
      ay = pt.y;
      fx = target.w ? Math.min(1, Math.max(0, (pt.x - target.x) / target.w)) : 0.5;
      fy = target.h ? Math.min(1, Math.max(0, (pt.y - target.y) / target.h)) : 0.5;
    } else {
      // Çoğaltılmış kopyada ızgara başlangıcı sabit kalsın.
      ax = target.x;
      ay = target.y;
      fx = 0;
      fy = 0;
    }
  }
  pinch = {
    target,
    ids: [idA, idB],
    d0,
    ax,
    ay,
    fx,
    fy,
    w0: target.w,
    h0: target.h,
    scale0: { ...target.scale },
    moved: false,
  };
}

function updatePinch() {
  if (!pinch) return;
  const a = touches.get(pinch.ids[0]);
  const b = touches.get(pinch.ids[1]);
  if (!a || !b) return;
  const d = Math.hypot(a.x - b.x, a.y - b.y);
  if (d < 4) return;
  let f = d / pinch.d0;
  const target = pinch.target;
  const sc = target.scale;
  const s0 = pinch.scale0;
  if (s0.mode === 'percent') {
    const base = Number(s0.percent) || 100;
    const pct = Math.min(1000, Math.max(1, base * f));
    f = pct / base;
    if (!pinch.moved && Math.abs(f - 1) < 0.02) return;
    if (!pinch.moved) {
      recordHistory('pinch-' + target.id);
      pinch.moved = true;
    }
    sc.percent = round1(pct);
  } else {
    const fMin = Math.max(2 / Math.max(0.1, pinch.w0), 2 / Math.max(0.1, pinch.h0));
    const fMax = Math.min(2000 / Math.max(0.1, pinch.w0), 2000 / Math.max(0.1, pinch.h0));
    f = Math.min(Math.max(f, fMin), Math.max(fMin, fMax));
    if (!pinch.moved && Math.abs(f - 1) < 0.02) return;
    if (!pinch.moved) {
      recordHistory('pinch-' + target.id);
      pinch.moved = true;
      if (s0.mode !== 'manual') sc.mode = 'manual';
    }
    sc.manualW = round1(Math.max(0.1, pinch.w0 * f));
    sc.manualH = round1(Math.max(0.1, pinch.h0 * f));
  }
  const p = paper();
  const sz = computeSize(target, p);
  target.w = sz.w;
  target.h = sz.h;
  target.x = round1(pinch.ax - pinch.fx * sz.w);
  target.y = round1(pinch.ay - pinch.fy * sz.h);
  clampItem(target, p);
  updateItemNodes(target);
  syncScaleControls();
  syncPos();
  updateTileInfo();
  showPinchBadge(target);
}

function finishPinch() {
  if (!pinch) return;
  const moved = pinch.moved;
  pinch = null;
  lastRecord = { key: null, t: 0 };
  if (moved) {
    renderAll();
    updateHistoryButtons();
  }
  hidePinchBadge(500);
}

function onPaperPointerDown(e) {
  if (textPlacement && !cropState && !confirmAction) {
    if ((e.button === undefined || e.button === 0) && $('paper').contains(e.target)) {
      e.preventDefault();
      e.stopPropagation();
      addTextAt(paperPointFromClient(e.clientX, e.clientY));
      return;
    }
  }
  if (!isAndroid() || e.pointerType !== 'touch' || cropState || confirmAction) return;
  touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pinch) {
    e.preventDefault();
    e.stopPropagation();
    return;
  }
  if (touches.size === 2) {
    finishDrag(); // tek parmak sürüklemeyi bırak
    e.preventDefault();
    e.stopPropagation();
    const ids = [...touches.keys()];
    beginPinch(ids[0], ids[1]);
  } else if (touches.size > 2) {
    e.preventDefault();
    e.stopPropagation();
  }
}

function onDocPointerMove(e) {
  if (!touches.has(e.pointerId)) return;
  touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pinch && pinch.ids.includes(e.pointerId)) {
    e.preventDefault();
    updatePinch();
  }
}

function onDocPointerUp(e) {
  if (!touches.has(e.pointerId)) return;
  touches.delete(e.pointerId);
  if (pinch && pinch.ids.includes(e.pointerId)) finishPinch();
}

/* ---------- metin ekleme ---------- */

function activeText() {
  const it = selected();
  return it && it.type === 'text' ? it : null;
}

function addTextAt(pt) {
  const p = paper();
  cropState = null;
  recordHistory('textAdd');
  const item = {
    id: newId(),
    type: 'text',
    name: t('textItemName'),
    text: t('defaultText'),
    fontSize: 14,
    bold: false,
    italic: false,
    color: '#000000',
    align: 'left',
    rotation: 0,
    copies: 1,
    crop: null,
    scale: defaultScale(),
    x: 0,
    y: 0,
    w: 0,
    h: 0,
    _out: null,
  };
  updateTextMetrics(item);
  const sz = computeSize(item, p);
  item.w = sz.w;
  item.h = sz.h;
  item.x = round1(Math.min(Math.max(0, pt.x - item.w / 2), Math.max(0, p.w - item.w)));
  item.y = round1(Math.min(Math.max(0, pt.y - item.h / 2), Math.max(0, p.h - item.h)));
  state.items.push(item);
  state.selectedId = item.id;
  setTextPlacement(false);
  revealSelected();
  renderAll();
  status('textAdded');
  if (!isAndroid()) {
    const ta = $('textContent');
    if (ta) { ta.focus(); ta.select(); }
  }
}

/* ---------- dosya ekleme / yeniden çözünürlük ---------- */

async function addFiles(fileList) {
  const files = Array.from(fileList);
  const supported = files.filter((f) => /pdf$/i.test(f.name) || f.type === 'application/pdf' || /^image\//.test(f.type));
  if (!supported.length) {
    return status(files.length ? 'unsupported' : 'addFileFirst', {}, true);
  }
  cropState = null;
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
    if (isAndroid() && appView === 'menu') enterEditor();
    renderAll();
    makeThumbs();
    status('added', { n: newItems.length });
  } catch (e) {
    status('fileError', { msg: e.message }, true);
  }
}

async function reloadItems() {
  if (!state.items.length) return;
  cropState = null;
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
        crop: old.crop ? { ...old.crop } : null,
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
  cropState = null;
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

/* ---------- TSPL etiket yazıcısı ---------- */

const TSPL_STORAGE_KEY = 'baski-duzenleyici-tspl';
const tspl = {
  conn: 'windows', // 'windows' (RAW kuyruk) | 'network' (TCP 9100)
  printer: '',
  host: '',
  port: 9100,
  media: 'gap', // 'gap' | 'continuous'
  gap: 2,
  density: 8,
  speed: 4,
  autoCal: true,
  calibrated: {}, // kalibrasyon imzası -> true
  printers: [],
  busy: false,
};

function loadTsplSettings() {
  try {
    const raw = localStorage.getItem(TSPL_STORAGE_KEY);
    if (!raw) return;
    const saved = JSON.parse(raw);
    if (!saved || typeof saved !== 'object') return;
    if (saved.conn === 'windows' || saved.conn === 'network') tspl.conn = saved.conn;
    if (typeof saved.printer === 'string') tspl.printer = saved.printer;
    if (typeof saved.host === 'string') tspl.host = saved.host;
    const port = Number(saved.port);
    if (Number.isInteger(port) && port >= 1 && port <= 65535) tspl.port = port;
    if (saved.media === 'gap' || saved.media === 'continuous') tspl.media = saved.media;
    const gap = Number(saved.gap);
    if (Number.isFinite(gap) && gap >= 0 && gap <= 25.4) tspl.gap = gap;
    const dens = Number(saved.density);
    if (Number.isFinite(dens) && dens >= 1 && dens <= 15) tspl.density = Math.round(dens);
    const spd = Number(saved.speed);
    if (Number.isFinite(spd) && spd >= 1 && spd <= 10) tspl.speed = Math.round(spd);
    if (typeof saved.autoCal === 'boolean') tspl.autoCal = saved.autoCal;
    if (saved.calibrated && typeof saved.calibrated === 'object') tspl.calibrated = saved.calibrated;
  } catch { /* bozuk/erişilemeyen ayar yoksayılır */ }
}

function saveTsplSettings() {
  try {
    localStorage.setItem(TSPL_STORAGE_KEY, JSON.stringify({
      conn: tspl.conn,
      printer: tspl.printer,
      host: tspl.host,
      port: tspl.port,
      media: tspl.media,
      gap: tspl.gap,
      density: tspl.density,
      speed: tspl.speed,
      autoCal: tspl.autoCal,
      calibrated: tspl.calibrated,
    }));
  } catch { /* gizli mod / depolama dolu */ }
}

function tsplTargetKey() {
  return tspl.conn === 'network'
    ? `net:${tspl.host.trim().toLowerCase()}:${tspl.port}`
    : `win:${tspl.printer.trim().toLowerCase()}`;
}

// Yazıcı + medya + etiket ölçüsü değişince sensörün yeniden kalibre edilmesi gerekir.
function tsplCalKey() {
  const p = paper();
  return `${tsplTargetKey()}|${tspl.media}|${formatTsplMm(p.w)}x${formatTsplMm(p.h)}`;
}

function pickPrinter(list) {
  const usable = list.filter((p) => !p.offline);
  const re = /xprinter|xp-?\d/i;
  const named = (arr) => arr.find((p) => re.test(p.name || ''));
  return named(usable)
    || usable.find((p) => p.isDefault)
    || named(list)
    || list.find((p) => p.isDefault)
    || usable[0]
    || list[0]
    || null;
}

function updateTsplPrinterWarn() {
  const warn = $('tsplPrinterWarn');
  if (!warn) return;
  if (tspl.conn !== 'windows') {
    warn.hidden = true;
    return;
  }
  const cur = tspl.printers.find((p) => p.name === tspl.printer);
  if (!tspl.printers.length) {
    warn.hidden = false;
    warn.textContent = t('tsplPrintersEmpty');
  } else if (cur && cur.offline) {
    warn.hidden = false;
    warn.textContent = t('tsplPrinterOffline', { name: cur.name });
  } else {
    warn.hidden = true;
    warn.textContent = '';
  }
}

function renderTsplPrinters() {
  const sel = $('tsplPrinter');
  if (!sel) return;
  const list = tspl.printers;
  if (list.length && !list.some((p) => p.name === tspl.printer)) {
    const picked = pickPrinter(list);
    tspl.printer = picked ? picked.name : '';
    saveTsplSettings();
  }
  sel.innerHTML = '';
  for (const p of list) {
    const o = document.createElement('option');
    o.value = p.name;
    o.textContent = p.offline ? `⚠ ${p.name}` : p.name;
    sel.appendChild(o);
  }
  if (tspl.printer && !list.some((p) => p.name === tspl.printer)) {
    const o = document.createElement('option');
    o.value = tspl.printer;
    o.textContent = tspl.printer;
    sel.appendChild(o);
  }
  sel.value = tspl.printer;
  updateTsplPrinterWarn();
}

async function refreshTsplPrinters() {
  if (!inTauri || isAndroid()) {
    tspl.printers = [];
    renderTsplPrinters();
    return;
  }
  try {
    const list = await invoke('list_printers');
    tspl.printers = Array.isArray(list) ? list : [];
  } catch {
    tspl.printers = [];
  }
  renderTsplPrinters();
  updateTsplPrinterWarn();
}

function updateTsplCalState() {
  const el = $('tsplCalState');
  if (!el) return;
  const isCal = tspl.media !== 'continuous' && !!tspl.calibrated[tsplCalKey()];
  if (tspl.media === 'continuous') el.textContent = t('tsplCalNotNeeded');
  else if (isCal) el.textContent = t('tsplCalSaved');
  else if (tspl.autoCal) el.textContent = t('tsplCalPending');
  else el.textContent = t('tsplCalOff');
  el.classList.toggle('tspl-cal-ok', isCal);
}

function syncTsplUi() {
  const section = $('tsplSection');
  if (!section) return;
  section.hidden = !inTauri;
  if (!inTauri) return;
  const conn = $('tsplConn');
  if (conn.value !== tspl.conn) conn.value = tspl.conn;
  $('tsplWindowsWrap').hidden = tspl.conn !== 'windows';
  $('tsplNetworkWrap').hidden = tspl.conn !== 'network';
  const media = $('tsplMedia');
  if (media.value !== tspl.media) media.value = tspl.media;
  $('tsplGapWrap').hidden = tspl.media === 'continuous';
  const host = $('tsplHost');
  if (host.value !== tspl.host) host.value = tspl.host;
  const port = $('tsplPort');
  if (port.value !== String(tspl.port)) port.value = String(tspl.port);
  const gap = $('tsplGap');
  if (gap.value !== String(tspl.gap)) gap.value = String(tspl.gap);
  const dens = $('tsplDensity');
  if (dens.value !== String(tspl.density)) dens.value = String(tspl.density);
  const spd = $('tsplSpeed');
  if (spd.value !== String(tspl.speed)) spd.value = String(tspl.speed);
  $('tsplAutoCal').checked = !!tspl.autoCal;
  updateTsplCalState();

  const sizeEl = $('tsplSizeInfo');
  if (sizeEl) {
    const p = paper();
    const wErr = p.w > TSPL_MAX_WIDTH_MM;
    const hErr = p.h > TSPL_MAX_LENGTH_MM;
    sizeEl.classList.toggle('tspl-warn', wErr || hErr);
    if (wErr) sizeEl.textContent = t('tsplTooWide', { w: formatTsplMm(p.w) });
    else if (hErr) sizeEl.textContent = t('tsplTooLong', { h: formatTsplMm(p.h) });
    else {
      sizeEl.textContent = t('tsplSizeInfo', {
        w: formatTsplMm(p.w),
        h: formatTsplMm(p.h),
        dw: Math.round(p.w * TSPL_DOTS_PER_MM),
        dh: Math.round(p.h * TSPL_DOTS_PER_MM),
      });
    }
  }
  $('tsplCalibrate').disabled = tspl.busy;
  $('tsplPrint').disabled = tspl.busy;
  updateTsplPrinterWarn();
}

function tsplPaperIssue() {
  const p = paper();
  if (p.w > TSPL_MAX_WIDTH_MM) return { key: 'tsplTooWide', vars: { w: formatTsplMm(p.w) } };
  if (p.h > TSPL_MAX_LENGTH_MM) return { key: 'tsplTooLong', vars: { h: formatTsplMm(p.h) } };
  return null;
}

function tsplTargetIssue() {
  if (tspl.conn === 'network') {
    return tspl.host.trim() ? null : { key: 'tsplHostRequired' };
  }
  return tspl.printer.trim() ? null : { key: 'tsplNoPrinter' };
}

async function sendTsplBytes(bytes) {
  const data = bytesToBase64(bytes);
  if (tspl.conn === 'network') {
    await invoke('tspl_net_print', { host: tspl.host.trim(), port: tspl.port, data });
  } else {
    await invoke('tspl_raw_print', { printer: tspl.printer, data });
  }
}

const tsplErrorText = (e) => String((e && e.message) ? e.message : e);

async function tsplCalibrate() {
  if (tspl.busy) return;
  if (tspl.media === 'continuous') return status('tsplCalNotNeeded', {}, true);
  const issue = tsplTargetIssue();
  if (issue) return status(issue.key, {}, true);
  const bytes = buildCalibrationJob({ mediaType: tspl.media });
  if (!bytes.length) return status('tsplCalNotNeeded', {}, true);
  tspl.busy = true;
  syncTsplUi();
  const p = paper();
  try {
    status('tsplCalibrating');
    await sendTsplBytes(bytes);
    tspl.calibrated[tsplCalKey()] = true;
    saveTsplSettings();
    status('tsplCalibrated', { w: formatTsplMm(p.w), h: formatTsplMm(p.h) });
  } catch (e) {
    status('tsplError', { msg: tsplErrorText(e) }, true);
  } finally {
    tspl.busy = false;
    syncTsplUi();
  }
}

async function tsplPrint() {
  if (tspl.busy) return;
  if (!state.items.length) return status('addFileFirst', {}, true);
  const paperIssue = tsplPaperIssue();
  if (paperIssue) return status(paperIssue.key, paperIssue.vars, true);
  const issue = tsplTargetIssue();
  if (issue) return status(issue.key, {}, true);
  tspl.busy = true;
  syncTsplUi();
  const p = paper();
  const vars = { w: formatTsplMm(p.w), h: formatTsplMm(p.h) };
  try {
    status('tsplPreparing');
    const bitmaps = await renderLabelBitmaps({
      items: state.items,
      paper: p,
      mode: state.mode,
      grid: state.grid,
      cutMarks: state.cutMarks,
    });
    const job = buildLabelJob({
      bitmaps,
      paper: p,
      mediaType: tspl.media,
      gapMm: tspl.gap,
      density: tspl.density,
      speed: tspl.speed,
    });
    const calKey = tsplCalKey();
    let didCal = false;
    if (tspl.autoCal && tspl.media !== 'continuous' && !tspl.calibrated[calKey]) {
      status('tsplCalibratingPrint');
      await sendTsplBytes(buildCalibrationJob({ mediaType: tspl.media }));
      didCal = true;
      tspl.calibrated[calKey] = true;
      saveTsplSettings();
    }
    status('tsplPrinting');
    await sendTsplBytes(job);
    status(didCal ? 'tsplCalibratedPrinted' : 'tsplSent', vars);
  } catch (e) {
    status('tsplError', { msg: tsplErrorText(e) }, true);
  } finally {
    tspl.busy = false;
    syncTsplUi();
  }
}

function initTspl() {
  if (!inTauri) return;
  loadTsplSettings();
  if (isAndroid()) {
    const winOpt = $('tsplConn').querySelector('option[value=windows]');
    if (winOpt) winOpt.remove();
    tspl.conn = 'network';
  }
  $('tsplConn').addEventListener('change', () => {
    tspl.conn = $('tsplConn').value === 'network' ? 'network' : 'windows';
    saveTsplSettings();
    syncTsplUi();
  });
  $('tsplPrinter').addEventListener('change', () => {
    tspl.printer = $('tsplPrinter').value;
    saveTsplSettings();
    updateTsplPrinterWarn();
    updateTsplCalState();
  });
  $('tsplRefresh').addEventListener('click', async () => {
    if (tspl.busy) return;
    $('tsplRefresh').disabled = true;
    try {
      await refreshTsplPrinters();
      syncTsplUi();
    } finally {
      $('tsplRefresh').disabled = false;
    }
  });
  $('tsplHost').addEventListener('input', () => {
    tspl.host = $('tsplHost').value.trim();
    saveTsplSettings();
    updateTsplCalState();
  });
  const bindNumber = (id, key, min, max, fallback, integer = false) => {
    $(id).addEventListener('change', () => {
      let n = Number($(id).value);
      if (!Number.isFinite(n)) n = fallback;
      n = Math.min(max, Math.max(min, n));
      if (integer) n = Math.round(n);
      tspl[key] = n;
      $(id).value = String(n);
      saveTsplSettings();
      syncTsplUi();
    });
  };
  bindNumber('tsplPort', 'port', 1, 65535, 9100, true);
  bindNumber('tsplGap', 'gap', 0, 25.4, 2);
  bindNumber('tsplDensity', 'density', 1, 15, 8, true);
  bindNumber('tsplSpeed', 'speed', 1, 10, 4, true);
  $('tsplMedia').addEventListener('change', () => {
    tspl.media = $('tsplMedia').value === 'continuous' ? 'continuous' : 'gap';
    saveTsplSettings();
    syncTsplUi();
  });
  $('tsplAutoCal').addEventListener('change', () => {
    tspl.autoCal = !!$('tsplAutoCal').checked;
    saveTsplSettings();
    updateTsplCalState();
  });
  $('tsplCalibrate').addEventListener('click', () => { tsplCalibrate(); });
  $('tsplPrint').addEventListener('click', () => { tsplPrint(); });
  syncTsplUi();
  if (!isAndroid()) refreshTsplPrinters();
}

/* ---------- init ---------- */

async function createPdfBytes() {
  const exportItems = [];
  for (const it of state.items) {
    const dataUrl = it.type === 'text'
      ? renderTextPng(it, it.w, it.h)
      : await outputDataUrl(it);
    exportItems.push({ ...it, dataUrl });
  }
  return buildPdf({
    items: exportItems,
    paper: paper(),
    mode: state.mode,
    grid: state.grid,
    cutMarks: state.cutMarks,
  });
}

function pdfFileName() {
  return (state.items[0]?.name || 'baski')
    .replace(/\.[^.]+$/, '')
    .replace(/[^\w\-ğüşıöçĞÜŞİÖÇ ]/g, '_') + t('fileSuffix') + '.pdf';
}

async function init() {
  if (inTauri) {
    try { appPlatform = await invoke('app_platform'); } catch { appPlatform = 'desktop'; }
  }
  if (isAndroid()) {
    document.documentElement.classList.add('android');
    state.zoomSetting = 'fit';
    $('zoom').value = 'fit';
    $('dropTitle').dataset.i18n = 'dropTitleMobile';
    $('dropHint').dataset.i18n = 'dropHintMobile';
    $('cropHint').dataset.i18n = 'cropHintMobile';
    $('dragHint').dataset.i18n = 'dragHintMobile';
    // Güncelleme kutusu karşılama menüsünde; durum mesajı altta yüzen bildirim olarak kökte.
    $('menuUpdateSlot').appendChild($('updateBox'));
    const footerEl = document.querySelector('footer');
    footerEl.parentNode.insertBefore($('status'), footerEl);
    appView = 'menu';
    applyView();
    $('menuPick').addEventListener('click', () => $('file').click());
    $('backToMenu').addEventListener('click', requestLeaveEditor);
  }
  initLang();
  renderPaperOptions();
  $('paperPreset').value = state.preset;
  initTspl();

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

  $('addText').addEventListener('click', () => setTextPlacement(!textPlacement));
  $('textContent').addEventListener('input', () => {
    const it = activeText();
    if (!it) return;
    recordHistory('text-' + it.id);
    it.text = $('textContent').value;
    updateTextItem(it);
    renderPaper();
    renderFileList();
    syncPos();
    updateTileInfo();
  });
  $('textSize').addEventListener('input', () => {
    const it = activeText();
    if (!it) return;
    const raw = Number($('textSize').value);
    if (!Number.isFinite(raw) || raw <= 0) return;
    recordHistory('textSize-' + it.id);
    it.fontSize = Math.min(400, Math.max(4, raw));
    updateTextItem(it);
    renderPaper();
    renderFileList();
    syncPos();
    updateTileInfo();
  });
  $('textSize').addEventListener('change', () => {
    const it = activeText();
    if (it) $('textSize').value = it.fontSize;
  });
  $('textColor').addEventListener('input', () => {
    const it = activeText();
    if (!it) return;
    recordHistory('textColor-' + it.id);
    it.color = safeColor($('textColor').value);
    renderPaper();
  });
  $('textBold').addEventListener('click', () => {
    const it = activeText();
    if (!it) return;
    recordHistory('textBold-' + it.id);
    it.bold = !it.bold;
    updateTextItem(it);
    syncTextControls();
    renderPaper();
    renderFileList();
    syncPos();
    updateTileInfo();
  });
  $('textItalic').addEventListener('click', () => {
    const it = activeText();
    if (!it) return;
    recordHistory('textItalic-' + it.id);
    it.italic = !it.italic;
    updateTextItem(it);
    syncTextControls();
    renderPaper();
    renderFileList();
    syncPos();
    updateTileInfo();
  });
  $('textAlign').addEventListener('change', () => {
    const it = activeText();
    if (!it) return;
    recordHistory('textAlign-' + it.id);
    it.align = ['left', 'center', 'right'].includes($('textAlign').value) ? $('textAlign').value : 'left';
    renderPaper();
  });
  $('textDelete').addEventListener('click', () => {
    const it = activeText();
    if (!it) return;
    removeItem(it.id);
    status('textDeleted');
  });

  document.querySelectorAll('input[name=mode]').forEach((r) => r.addEventListener('change', () => {
    cropState = null;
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
    cropState = null;
    recordHistory('duplicate');
    const p = paper();
    const copy = {
      ...ref,
      id: newId(),
      name: t('copyName', { name: ref.name }),
      scale: { ...ref.scale },
      crop: ref.crop ? { ...ref.crop } : null,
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
    cropState = null;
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

  $('cropStart').addEventListener('click', startCrop);
  $('cropReset').addEventListener('click', resetCrop);
  $('cropApply').addEventListener('click', applyCrop);
  $('cropCancel').addEventListener('click', cancelCrop);

  $('prevPage').addEventListener('click', () => goToPage(state.viewIndex - 1));
  $('nextPage').addEventListener('click', () => goToPage(state.viewIndex + 1));
  $('zoom').addEventListener('change', () => {
    state.zoomSetting = $('zoom').value;
    renderPaper();
  });
  $('undo').addEventListener('click', undo);
  $('redo').addEventListener('click', redo);

  $('confirmCancel').addEventListener('click', () => closeConfirmDialog('cancel'));
  $('confirmOk').addEventListener('click', () => closeConfirmDialog('confirm'));
  window.addEventListener('popstate', onAndroidHistoryPop);
  $('paperWrap').addEventListener('pointerdown', onPaperPointerDown, { capture: true, passive: false });
  window.addEventListener('pointermove', onDocPointerMove, { capture: true, passive: false });
  window.addEventListener('pointerup', onDocPointerUp, true);
  window.addEventListener('pointercancel', onDocPointerUp, true);

  document.addEventListener('keydown', (e) => {
    if (confirmAction) {
      if (e.key === 'Escape') { e.preventDefault(); closeConfirmDialog('cancel'); }
      return;
    }
    const tag = (e.target.tagName || '').toLowerCase();
    const typing = tag === 'input' || tag === 'select' || tag === 'textarea' || e.target.isContentEditable;
    if (textPlacement && e.key === 'Escape') {
      e.preventDefault();
      setTextPlacement(false);
      return;
    }
    if (cropState) {
      if (e.key === 'Escape') { e.preventDefault(); cancelCrop(); return; }
      if (e.key === 'Enter') { e.preventDefault(); applyCrop(); return; }
      if (['Delete', 'Backspace', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key) ||
        ((e.ctrlKey || e.metaKey) && ['z', 'y'].includes(e.key.toLowerCase()))) {
        e.preventDefault();
      }
      return;
    }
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

  // Mobilde/insets oturunca önizleme alanı yeniden boyutlanınca "Sığdır" ölçeğini tazele
  if (typeof ResizeObserver === 'function') {
    let fitRaf = 0;
    let lastSize = '';
    new ResizeObserver((entries) => {
      const r = entries[0].contentRect;
      const size = `${Math.round(r.width)}x${Math.round(r.height)}`;
      if (size === lastSize) return;
      lastSize = size;
      if (state.zoomSetting !== 'fit') return;
      cancelAnimationFrame(fitRaf);
      fitRaf = requestAnimationFrame(() => renderPaper());
    }).observe($('paperWrap'));
  }

  $('download').addEventListener('click', async () => {
    if (!state.items.length) return status('addFileFirst', {}, true);
    try {
      status('creating');
      const bytes = await createPdfBytes();
      const blob = new Blob([bytes], { type: 'application/pdf' });
      const filename = pdfFileName();
      if (inTauri) {
        // Masaüstünde "Farklı Kaydet", Android'de sistem belge kaydetme ekranı açılır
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

  $('print').addEventListener('click', async () => {
    if (!state.items.length) return status('addFileFirst', {}, true);
    if (isAndroid()) {
      // Android'de sistem yazdırma ekranı (yazıcılar + PDF olarak kaydet)
      try {
        status('creating');
        const bytes = await createPdfBytes();
        const b64 = await blobToBase64(new Blob([bytes], { type: 'application/pdf' }));
        const jobName = pdfFileName().replace(/\.pdf$/i, '');
        await invoke('print_pdf', { base64Data: b64, jobName });
        status('printing');
        setTimeout(() => { if (state.statusInfo.key === 'printing') status(''); }, 2500);
      } catch (e) {
        status('pdfError', { msg: e.message }, true);
      }
      return;
    }
    const html = printHtml({
      items: state.items,
      paper: paper(),
      mode: state.mode,
      grid: state.grid,
      cutMarks: state.cutMarks,
    });
    printHtmlDocument(html);
  });

  const tgLink = document.querySelector('footer .telegram');
  if (tgLink) {
    tgLink.addEventListener('click', async (e) => {
      if (!isAndroid()) return;
      e.preventDefault();
      try {
        await invoke('open_url', { url: tgLink.href });
      } catch (err) {
        status('error', { msg: String(err) }, true);
      }
    });
  }

  onLangChange(() => {
    renderPaperOptions();
    renderFileList();
    renderPaper();
    renderStatus();
    renderUpdateUi();
    syncControls();
  });

  renderPaper();
  renderFileList();
  syncControls();
  updateHistoryButtons();
  initUpdateUi();
}

init().catch((e) => { console.error(e); });

