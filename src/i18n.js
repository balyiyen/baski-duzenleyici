const STORAGE_KEY = 'baski-duzenleyici-lang';

const DICT = {
  tr: {
    appTitle: '🖨️ Baskı Düzenleyici',
    headerHint: 'PDF / JPG / PNG → kağıt üzerinde konumla → PDF indir veya yazdır',
    dropTitle: '📂 Dosyaları buraya sürükle',
    dropHint: 'veya seçmek için tıkla (PDF, JPG, PNG — çoklu)',
    dropTitleMobile: '📂 Dosya ekle (PDF, JPG, PNG)',
    dropHintMobile: 'dokun ve cihazından seç — çoklu seçim',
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
    scaleSelected: 'Ölçek (seçili öğe)',
    scalePercent: 'Yüzde (%) — oranı koru',
    scaleFitWidth: 'Genişliğe sığdır',
    scaleFitHeight: 'Yüksekliğe sığdır',
    scaleManual: 'Elle mm (genişlik × yükseklik)',
    percent: 'Yüzde',
    lockAspect: 'Oranı koru (elle mm’de)',
    rotate: 'Döndürme',
    crop: 'Kırpma',
    cropStart: '✂️ Kırp',
    cropReset: 'Kırpmayı sıfırla',
    cropApply: '✔ Uygula',
    cropCancel: 'İptal',
    cropHint: 'Kırpma modunda tutamaçları sürükle; Enter uygular, Esc iptal eder.',
    cropHintMobile: 'Kırpma modunda tutamaçları parmağınla sürükle; ✔ Uygula ile bitir.',
    cropped: '✅ Kırpma uygulandı.',
    cropResetDone: '✅ Kırpma sıfırlandı.',
    tiling: 'Döşeme (çoğaltma)',
    copies: 'Kopya sayısı (seçili)',
    cutMarks: 'Kesim çizgileri',
    tileInfo: 'Bu sayfaya {perPage} kopya sığar • {copies} kopya → {pages} sayfa',
    grid: 'Izgara (tek sayfa modu)',
    columns: 'Sütun',
    gapX: 'Yatay boşluk (mm)',
    gapY: 'Dikey boşluk (mm)',
    startX: 'Başlangıç X (mm)',
    startY: 'Başlangıç Y (mm)',
    regrid: 'Yeniden diz',
    position: 'Konum (mm) — seçili öğe',
    duplicate: '📄 Seçileni kopyala',
    copyName: '{name} (kopya)',
    applyAll: 'Ölçek/konum/döndürmeyi tümüne uygula',
    dragHint: 'Önizlemede öğeyi fareyle sürükleyebilirsin; ok tuşları 0,5 mm (Shift 5 mm) kaydırır.',
    dragHintMobile: 'Önizlemede öğeyi parmağınla sürükleyebilirsin.',
    printing: '🖨️ Yazdırma ekranı açılıyor…',
    undo: 'Geri al (Ctrl+Z)',
    redo: 'Yinele (Ctrl+Y)',
    download: '💾 PDF indir',
    print: '🖨️ Yazdır (kaydetmeden)',
    manualUpdate: '⬇ Manuel indir',
    manualUpdateTitle: 'GitHub sürümler sayfasını tarayıcıda aç',
    updateBtn: '🔄 Güncelle',
    updateChecking: '⏳ Denetleniyor…',
    updateDownloading: '⬇️ İndiriliyor…',
    updateReadyBtn: '🔄 Yeniden başlat ve güncelle',
    updateApplying: '🚀 Yeniden başlatılıyor…',
    updateRetry: '🔄 Tekrar dene',
    updateVersion: 'v{v}',
    updateCheckingStatus: '⏳ Güncelleme denetleniyor…',
    updateDownloadingStatus: '⬇️ Yeni sürüm v{latest} indiriliyor…',
    updateStagedStatus: '✅ Yeni sürüm v{latest} hazır. Güncellemek için butona bas.',
    updateApplyingStatus: '🚀 v{latest} sürümüne geçiliyor…',
    updateUpToDate: '✅ En son sürümü kullanıyorsun (v{v}).',
    updateError: '⚠️ Güncelleme başarısız: {msg}',
    updateCheckError: '⚠️ Güncelleme denetlenemedi: {msg}',
    updateNoAsset: '⚠️ Yeni sürümde indirilecek exe bulunamadı; Manuel indir ile GitHub’dan indirebilirsin.',
    updateNoAssetAndroid: '⚠️ Yeni sürümde indirilecek APK bulunamadı; Manuel indir ile GitHub’dan indirebilirsin.',
    updateReadyBtnAndroid: '📦 Güncellemeyi kur',
    updateApplyingAndroid: '📦 Kurulum açılıyor…',
    updateApplyingStatusAndroid: '📦 v{latest} kurulum ekranı açılıyor…',
    updateStagedStatusAndroid: '✅ Yeni sürüm v{latest} indirildi. Kurmak için butona bas.',
    updateInstallOpened: '📦 Kurulum ekranı açıldı; onaylarsan yeni sürüm kurulur.',
    updateInstallPermissionNeeded: '📲 Kurulum izni gerekiyor: açılan ekranda izin verip geri dön, sonra “Güncellemeyi kur”a tekrar bas.',
    preview: 'Önizleme',
    zoomSmall: 'Küçük',
    zoomMedium: 'Orta',
    zoomLarge: 'Büyük',
    zoomFit: 'Sığdır',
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
    unsupported: 'Desteklenen dosya yok (PDF, JPG, PNG, WebP).',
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
    dropTitleMobile: '📂 Add a file (PDF, JPG, PNG)',
    dropHintMobile: 'tap to pick from your device — multiple selection',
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
    scaleSelected: 'Scale (selected item)',
    scalePercent: 'Percent (%) — keep ratio',
    scaleFitWidth: 'Fit to width',
    scaleFitHeight: 'Fit to height',
    scaleManual: 'Manual mm (width × height)',
    percent: 'Percent',
    lockAspect: 'Keep ratio (manual mm)',
    rotate: 'Rotate',
    crop: 'Crop',
    cropStart: '✂️ Crop',
    cropReset: 'Reset crop',
    cropApply: '✔ Apply',
    cropCancel: 'Cancel',
    cropHint: 'In crop mode drag the handles; Enter applies, Esc cancels.',
    cropHintMobile: 'In crop mode drag the handles with your finger; press ✔ Apply when done.',
    cropped: '✅ Crop applied.',
    cropResetDone: '✅ Crop reset.',
    tiling: 'Tiling (copies)',
    copies: 'Copies (selected)',
    cutMarks: 'Cut lines',
    tileInfo: '{perPage} copies fit on this page • {copies} copies → {pages} page(s)',
    grid: 'Grid (single-page mode)',
    columns: 'Columns',
    gapX: 'Horizontal gap (mm)',
    gapY: 'Vertical gap (mm)',
    startX: 'Start X (mm)',
    startY: 'Start Y (mm)',
    regrid: 'Rearrange',
    position: 'Position (mm) — selected item',
    duplicate: '📄 Duplicate selected',
    copyName: '{name} (copy)',
    applyAll: 'Apply scale/position/rotation to all',
    dragHint: 'Drag the item in the preview; arrow keys move it 0.5 mm (Shift 5 mm).',
    dragHintMobile: 'Drag items in the preview with your finger.',
    printing: '🖨️ Opening the print screen…',
    undo: 'Undo (Ctrl+Z)',
    redo: 'Redo (Ctrl+Y)',
    download: '💾 Download PDF',
    print: '🖨️ Print (without saving)',
    manualUpdate: '⬇ Manual download',
    manualUpdateTitle: 'Open the GitHub releases page in your browser',
    updateBtn: '🔄 Update',
    updateChecking: '⏳ Checking…',
    updateDownloading: '⬇️ Downloading…',
    updateReadyBtn: '🔄 Restart and update',
    updateApplying: '🚀 Restarting…',
    updateRetry: '🔄 Try again',
    updateVersion: 'v{v}',
    updateCheckingStatus: '⏳ Checking for updates…',
    updateDownloadingStatus: '⬇️ Downloading new version v{latest}…',
    updateStagedStatus: '✅ New version v{latest} is ready. Press the button to update.',
    updateApplyingStatus: '🚀 Switching to v{latest}…',
    updateUpToDate: '✅ You are on the latest version (v{v}).',
    updateError: '⚠️ Update failed: {msg}',
    updateCheckError: '⚠️ Could not check for updates: {msg}',
    updateNoAsset: '⚠️ The new release has no exe asset; use Manual download on GitHub.',
    updateNoAssetAndroid: '⚠️ The new release has no APK asset; use Manual download on GitHub.',
    updateReadyBtnAndroid: '📦 Install update',
    updateApplyingAndroid: '📦 Opening installer…',
    updateApplyingStatusAndroid: '📦 Opening the installer for v{latest}…',
    updateStagedStatusAndroid: '✅ New version v{latest} downloaded. Press the button to install.',
    updateInstallOpened: '📦 Installer opened; confirm to install the new version.',
    updateInstallPermissionNeeded: '📲 Install permission needed: allow it on the screen that opens, come back, then press “Install update” again.',
    preview: 'Preview',
    zoomSmall: 'Small',
    zoomMedium: 'Medium',
    zoomLarge: 'Large',
    zoomFit: 'Fit',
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
    unsupported: 'No supported files (PDF, JPG, PNG, WebP).',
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
  const undoBtn = document.getElementById('undo');
  const redoBtn = document.getElementById('redo');
  if (undoBtn) undoBtn.title = t('undo');
  if (redoBtn) redoBtn.title = t('redo');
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
