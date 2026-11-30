const STORAGE_KEY = 'baski-duzenleyici-lang';

const DICT = {
  tr: {
    appTitle: '🖨️ Baskı Düzenleyici',
    headerHint: 'PDF / JPG / PNG → kağıt üzerinde konumla → PDF indir veya yazdır',
    dropTitle: '📂 Dosyaları buraya sürükle',
    dropHint: 'veya seçmek için tıkla (PDF, JPG, PNG — çoklu)',
    layout: 'Düzen',
    modeSeparate: 'Her dosya ayrı sayfa',
    modeCombine: 'Dosyaları tek sayfada birleştir',
    paper: 'Kağıt',
    widthMm: 'Genişlik (mm)',
    heightMm: 'Yükseklik (mm)',
    portrait: 'Dikey',
    landscape: 'Yatay',
    dpiLabel: 'PDF çözünürlüğü',
    scale: 'Ölçek',
    scalePercent: 'Yüzde (%) — oranı koru',
    scaleFitWidth: 'Genişliğe sığdır',
    scaleFitHeight: 'Yüksekliğe sığdır',
    scaleManual: 'Elle mm (genişlik × yükseklik)',
    percent: 'Yüzde',
    lockAspect: 'Oranı koru (elle mm’de)',
    rotate: 'Döndürme',
    grid: 'Izgara (tek sayfa modu)',
    columns: 'Sütun',
    gapX: 'Yatay boşluk (mm)',
    gapY: 'Dikey boşluk (mm)',
    startX: 'Başlangıç X (mm)',
    startY: 'Başlangıç Y (mm)',
    regrid: 'Yeniden diz',
    position: 'Konum (mm) — seçili öğe',
    applyAll: 'Boyut/konum/döndürmeyi tümüne uygula',
    dragHint: 'Önizlemede öğeyi fareyle de sürükleyebilirsin.',
    download: '💾 PDF indir',
    print: '🖨️ Yazdır (kaydetmeden)',
    preview: 'Önizleme',
    zoomSmall: 'Küçük',
    zoomMedium: 'Orta',
    zoomLarge: 'Büyük',
    empty: 'Dosya eklediğinde kağıt önizlemesi burada görünür.',
    pageInfo: 'Sayfa {a} / {b}',
    pageInfoCombine: 'Tek sayfa • {n} öğe',
    pageInfoEmpty: 'Sayfa 1 / 1',
    remove: 'Kaldır',
    customPaper: 'Özel boyut…',
    telegram: 'Telegram’dan takip et',
    fileSuffix: '_baski',
    reading: '📂 Dosyalar okunuyor…',
    added: '✅ {n} öğe eklendi.',
    resolving: '🔄 Çözünürlük değiştiriliyor…',
    resolutionUpdated: '✅ Çözünürlük güncellendi.',
    selectOne: '⚠️ Önce bir öğe seç.',
    appliedAll: '✅ Ayarlar tüm öğelere uygulandı.',
    creating: '💾 PDF oluşturuluyor…',
    downloaded: '✅ PDF indirildi.',
    addFileFirst: '⚠️ Önce dosya ekle.',
    popupBlocked: '⚠️ Açılır pencere engellendi; izin verip tekrar dene.',
    fileError: '⚠️ Dosya okunamadı: {msg}',
    error: '⚠️ Hata: {msg}',
    pdfError: '⚠️ PDF oluşturulamadı: {msg}',
  },
  en: {
    appTitle: '🖨️ Print Layout',
    headerHint: 'PDF / JPG / PNG → place on paper → download PDF or print',
    dropTitle: '📂 Drop files here',
    dropHint: 'or click to select (PDF, JPG, PNG — multiple)',
    layout: 'Layout',
    modeSeparate: 'One file per page',
    modeCombine: 'Combine files on a single page',
    paper: 'Paper',
    widthMm: 'Width (mm)',
    heightMm: 'Height (mm)',
    portrait: 'Portrait',
    landscape: 'Landscape',
    dpiLabel: 'PDF resolution',
    scale: 'Scale',
    scalePercent: 'Percent (%) — keep ratio',
    scaleFitWidth: 'Fit to width',
    scaleFitHeight: 'Fit to height',
    scaleManual: 'Manual mm (width × height)',
    percent: 'Percent',
    lockAspect: 'Keep ratio (manual mm)',
    rotate: 'Rotate',
    grid: 'Grid (single-page mode)',
    columns: 'Columns',
    gapX: 'Horizontal gap (mm)',
    gapY: 'Vertical gap (mm)',
    startX: 'Start X (mm)',
    startY: 'Start Y (mm)',
    regrid: 'Rearrange',
    position: 'Position (mm) — selected item',
    applyAll: 'Apply size/position/rotation to all',
    dragHint: 'You can also drag the item with the mouse in the preview.',
    download: '💾 Download PDF',
    print: '🖨️ Print (without saving)',
    preview: 'Preview',
    zoomSmall: 'Small',
    zoomMedium: 'Medium',
    zoomLarge: 'Large',
    empty: 'Add a file to see the paper preview here.',
    pageInfo: 'Page {a} / {b}',
    pageInfoCombine: 'Single page • {n} items',
    pageInfoEmpty: 'Page 1 / 1',
    remove: 'Remove',
    customPaper: 'Custom size…',
    telegram: 'Follow on Telegram',
    fileSuffix: '_print',
    reading: '📂 Reading files…',
    added: '✅ {n} item(s) added.',
    resolving: '🔄 Changing resolution…',
    resolutionUpdated: '✅ Resolution updated.',
    selectOne: '⚠️ Select an item first.',
    appliedAll: '✅ Settings applied to all items.',
    creating: '💾 Creating PDF…',
    downloaded: '✅ PDF downloaded.',
    addFileFirst: '⚠️ Add a file first.',
    popupBlocked: '⚠️ Pop-up blocked; allow it and try again.',
    fileError: '⚠️ Could not read file: {msg}',
    error: '⚠️ Error: {msg}',
    pdfError: '⚠️ Could not create PDF: {msg}',
  },
};

let current = 'tr';

export function getLang() {
  return current;
}

export function t(key, vars = {}) {
  const template = DICT[current][key] ?? DICT.tr[key] ?? key;
  return template.replace(/\{(\w+)\}/g, (_, k) => (vars[k] ?? ''));
}

export function setLang(lang) {
  current = lang === 'en' ? 'en' : 'tr';
  try { localStorage.setItem(STORAGE_KEY, current); } catch { /* gizli mod */ }
  document.documentElement.lang = current;
  document.title = t('appTitle');
  document.querySelectorAll('[data-i18n]').forEach((el) => {
    el.textContent = t(el.dataset.i18n);
  });
  document.querySelectorAll('[data-i18n-title]').forEach((el) => {
    el.title = t(el.dataset.i18nTitle);
  });
  document.querySelectorAll('[data-lang-btn]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.langBtn === current);
  });
  return current;
}

export function initLang() {
  let saved = null;
  try { saved = localStorage.getItem(STORAGE_KEY); } catch { /* gizli mod */ }
  const initial = saved || (navigator.language.toLowerCase().startsWith('tr') ? 'tr' : 'en');
  return setLang(initial);
}

export function onLangChange(fn) {
  document.querySelectorAll('[data-lang-btn]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (getLang() !== btn.dataset.langBtn) {
        setLang(btn.dataset.langBtn);
        fn();
      }
    });
  });
}
