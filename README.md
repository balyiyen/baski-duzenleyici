<p align="right"><b>🇹🇷 Türkçe</b> · <a href="README.en.md">🇬🇧 English</a></p>

<p align="center">
  <img src="docs/kapak.jpg" alt="Gece sarayı" width="100%">
</p>

<h1 align="center">Baskı Düzenleyici</h1>

<p align="center"><i>Kağıda yerleştir, yazdır.</i></p>

<p align="center">
  <a href="https://github.com/balyiyen/baski-duzenleyici/releases/download/v0.9.2/Baski-Duzenleyici-v0.9.2.exe"><img alt="Windows .EXE indir" src="https://img.shields.io/badge/indir-.EXE-2f66d8?style=for-the-badge"></a>
  <a href="https://github.com/balyiyen/baski-duzenleyici/releases/download/v0.9.2/Baski-Duzenleyici-v0.9.2.apk"><img alt="Android .APK indir" src="https://img.shields.io/badge/indir-.APK-3ddc84?style=for-the-badge"></a>
</p>

<p align="center"><img src="docs/ayrac.svg" alt="" width="360"></p>

PDF, JPG ve PNG dosyalarını ve **metinleri** kağıt üzerinde istediğin yere yerleştiren; sonucu PDF olarak indiren ya da doğrudan yazdıran basit bir araç. Kargo etiketi, davetiye, sticker — ne basacaksan önce yerini görürsün.

<p align="center"><img src="docs/ekran.png" alt="Arayüz" width="92%"></p>

## Ne yapar

- Dosyayı sayfaya **milimetre hassasiyetiyle** yerleştirir; fareyle sürükleyebilir, cetvelden bakabilir veya koordinat yazabilirsin.
- **Kenarlara ve diğer öğelere yapışma**, ok tuşlarıyla 0,5 mm ince kaydırma, geri al/yinele.
- Boş sayfaya bile **metin ekleyebilirsin**: dosya yüklemeden sayfaya dokun/tıkla, yaz; boyut, kalın/italik, renk ve hizalamayı ayarla, taşı, döndür, çoğalt, sil. Metinler PDF'e ve yazdırmaya dahildir.
- Fotoğrafın veya belgenin istemediğin kenarlarını önizlemede **kırparsın**; kırpma geri alınabilir ve baskı ölçeği korunur.
- Bir etiketi istediğin kadar **çoğaltıp sayfaya dizer** (döşeme); sığmayanlar sonraki sayfalara taşar. İstersen **kesim çizgileri** eklenir.
- Baskı öncesi **gerçek kağıt önizlemesi** gösterir; boşa kağıt harcamazsın.
- Sonucu **PDF olarak indirir** veya **kaydetmeden yazıcıya** gönderir.
- **Etiket yazıcısına (TSPL) doğrudan basar:** Xprinter XP-480B gibi 203 dpi etiket yazıcılarına Windows USB (RAW kuyruk) veya ağ (`IP:9100`, OpenWRT/p910nd) üzerinden gönderir; yazdırma ekranı ve sürücü kâğıt ayarı devre dışı kalır. Kalibrasyon gerektiğinde (ilk kullanımda veya yazıcı/etiket ölçüsü değişince) sensör **otomatik kalibre edilir** (2–3 boş etiket beslenir, mürekkep harcanmaz) ve hatırlanır; sonraki baskılarda boş etiket harcanmaz. Kâğıt 108 mm'den genişse uyarır. Görseller ve gri tonlar Floyd-Steinberg noktalama (dither) ile 1-bit bitmap'e aktarılır; dither öncesi hafif keskinleştirme (unsharp mask) ince çizgileri belirginleştirir, gri alanlar korunur.
- Kargo etiketlerindeki karmaşık maske/blend yapılarını bozmadan basar.
- Masaüstü sürümü **kendini otomatik günceller**: açılışta yeni sürüm varsa indirir, doğrular ve açık işin yoksa yeniden başlayarak güncellenir.
- **Android sürümü** aynı arayüzü telefona uyarlar: uygulama sade bir **karşılama menüsüyle** açılır (Belge Yükle, Nasıl kullanılır?, sürüm ve güncelleme). Önizlemede belgeyi **iki parmakla orantılı büyütüp küçültebilirsin**; bu boyut kaydetmeye ve yazdırmaya yansır. Üstteki **← Menü** veya telefonun geri tuşu menüye döner (açık belge varsa onay ister). Dokunmatik kırpma, sistem dosya seçici, sistem kaydetme ve sistem yazdırma ekranları kullanılır. Yeni sürümü de uygulama içinden indirir (SHA-256 + paket + imza doğrulamalı); Android 12 ve üzerinde sistem izin verirse kendini sessizce günceller, olmazsa sistem onay ekranını açar.

## Kurulum

> **Kurulum gerekmez.** Windows'ta [`Baski-Duzenleyici-v0.9.2.exe`](https://github.com/balyiyen/baski-duzenleyici/releases/download/v0.9.2/Baski-Duzenleyici-v0.9.2.exe) dosyasını indirip çift tıkla; kendi penceresinde açılır. WebView2 çalışma zamanı yoksa ilk açılışta arka planda otomatik indirilip kurulur, başka bir şey yapman gerekmez. Node.js gerekmez.

İmzasız bir exe olduğu için Windows SmartScreen "Windows kişisel bilgisayarınızı korudu" derse **Daha fazla bilgi → Yine de çalıştır** de.

**Android:** [`Baski-Duzenleyici-v0.9.2.apk`](https://github.com/balyiyen/baski-duzenleyici/releases/download/v0.9.2/Baski-Duzenleyici-v0.9.2.apk) dosyasını telefona indirip aç; "Bilinmeyen kaynaklardan yüklemeye izin ver" dersen kurulur. Android 7.0 (API 24) ve üzeri; arm64, armv7 ve x86_64 cihazları destekler. Uygulama bir **karşılama menüsüyle** açılır; **📄 Belge Yükle** ile dosyanı seçince düzenleyiciye geçersin. Güncelleme denetimi ve sürüm bilgisi menüdedir. Düzenleyicide önizleme üstte, ayarlar altta, **PDF indir / Yazdır** düğmeleri alttaki çubukta; belgeyi iki parmakla büyütüp küçültebilir, üstteki **← Menü** veya geri tuşuyla menüye dönebilirsin. Dosya seçme, PDF kaydetme ve yazdırma Android'in kendi sistem ekranlarını kullanır. APK release anahtarıyla imzalanmıştır; sonraki sürümler uygulama içinden indirilip üzerine kurulur: Android 12 ve üzerinde uygulama kendini sessizce güncelleyebilir, sistem uygun görmezse onay ekranı açılır (ilk güncellemede Android "Bilinmeyen uygulamalardan yükleme" iznini ister; izni verip geri dönünce kurulum kendiliğinden başlar).

İndirilecek dosyalar: [`Baski-Duzenleyici-v0.9.2.exe`](https://github.com/balyiyen/baski-duzenleyici/releases/download/v0.9.2/Baski-Duzenleyici-v0.9.2.exe) (yaklaşık 5,3 MB, Windows) · [`Baski-Duzenleyici-v0.9.2.apk`](https://github.com/balyiyen/baski-duzenleyici/releases/download/v0.9.2/Baski-Duzenleyici-v0.9.2.apk) (yaklaşık 14,5 MB, Android).

### Güncelleme

- **Otomatik (Windows):** Uygulama her açılışta GitHub'daki son sürümü kendisi denetler. Yeni sürüm varsa indirir, SHA-256 ile doğrular; iş yapmıyorsan yeniden başlayıp güncellenir. O sırada üzerinde çalıştığın dosyalar varsa silinmez; üstteki yeşil **🔄 Yeniden başlat ve güncelle** butonuna basınca geçer.
- **Elle (Windows):** Üstteki **🔄 Güncelle** butonu denetimi hemen başlatır. Bir sorun olursa **⬇ Manuel indir** GitHub sürümler sayfasını tarayıcıda açar; yeni exe'yi indirip eskisinin üzerine koyman yeterli (dosyaların kaybolmaz).
- **Otomatik (Android):** Uygulama her açılışta (karşılama menüsündeyken) GitHub'daki son sürümü denetler. Yeni APK indirilir; SHA-256, paket adı ve imza mevcut uygulamayla karşılaştırılarak doğrulanır. İş yapmıyorsan kurulum kendiliğinden başlar: Android 12 ve üzerinde sistem izin verirse **hiçbir ekrana basmadan sessizce güncellenir**; sistem onay isterse kurulum ekranı otomatik açılır. İlk güncellemede Android "Bilinmeyen uygulamalardan yükleme" iznini ister; izni verip geri dönünce kurulum otomatik devam eder. Kurulumu iptal edersen veya açık işin varsa **📦 Güncellemeyi kur** butonuyla kurulumu yeniden başlatabilirsin.
- **Elle (Android):** Karşılama menüsündeki **🔄 Güncelle** butonu denetimi hemen başlatır. **⬇ Manuel indir** GitHub sürümler sayfasını tarayıcıda açar.

## Kullanım

1. Windows'ta dosyaları sürükle-bırak veya **Dosya seç**; Android'de karşılama menüsünden **📄 Belge Yükle** ile ekle. Yalnızca metin basacaksan dosya eklemeden **➕ Metin ekle** de diyebilirsin.
2. Kağıt boyutunu seç (A4 varsayılan) ya da özel mm gir.
3. Önizlemede dosyayı taşı; Android'de iki parmakla orantılı büyüt/küçült; ölçek, döndürme, kırpma, kopya sayısı ve ızgarayı ayarla. Metin eklediysen **Metin** bölümünden içeriğini ve biçimini düzenle.
4. **PDF indir** veya **Yazdır (kaydetmeden)**. Android'de kaydetme ve yazdırma sistem ekranlarıyla yapılır.
5. Etiket yazıcın varsa soldaki **Etiket yazıcısı (TSPL)** bölümünden yazıcıyı (Windows USB) veya ağ adresini (`IP:9100`) seç; **🏷️ Etikete yazdır** seçili kâğıt ölçüsünü doğrudan yazıcıya gönderir. Kalibrasyon yoksa ilk baskıda **🎯 Kalibre et** otomatik çalışır (2–3 boş etiket) ve yazıcı+ölçü için hatırlanır; aynı yazıcı ve ölçüyle sonraki baskılar boş etiket harcamaz. İstersen otomatik kalibrasyonu kapatıp elle kalibre edebilirsin; bölümdeki durum satırı kalibrasyonun kayıtlı olup olmadığını gösterir.

## Özellikler

| | |
|---|---|
| **Dosya türleri** | PDF (çok sayfalı), JPG, PNG, WebP |
| **Metin** | Boş sayfaya metin ekleme, yazı boyutu, kalın/italik, renk, hizalama, taşıma, döndürme, çoğaltma, silme, geri al/yinele; PDF ve yazdırmaya dahil |
| **Kağıt** | A4 · A5 · A6 · Letter · Legal · etiket (60×40 · 80×100 · 100×150 · 100×200 mm) · özel mm |
| **Yerleştirme** | Sürükle-bırak, mm koordinat, cetvel, kenar/öğe yapışma, ızgara, ok tuşları |
| **Ölçek** | Öğe başına: yüzde, genişliğe sığdır, yüksekliğe sığdır, elle mm; Android'de iki parmakla orantılı büyütme/küçültme |
| **Döndürme** | 0° · 90° · 180° · 270° (DPI değişince korunur) |
| **Kırpma** | Önizlemede tutamaçlı çerçeve; geri alınabilir, sıfırlanabilir, baskı ölçeği korunur |
| **Çoğaltma** | Kopya sayısı ile döşeme, otomatik sayfalama, kesim çizgileri, seçileni kopyala |
| **Düzenleme** | Geri al / yinele (Ctrl+Z / Ctrl+Y), seçili öğeyi sil (Delete) |
| **Çoklu dosya** | Her dosya ayrı sayfa veya hepsi tek sayfada |
| **Etiket yazıcısı (TSPL)** | Xprinter XP-480B / 203 dpi (8 nokta/mm) doğrudan baskı: Windows USB RAW kuyruk veya ağ `IP:9100`; 108 mm'ye kadar genişlik; otomatik/elle sensör kalibrasyonu (`GAPDETECT`; yazıcı+ölçü başına bir kez, hatırlanır), boşluk, koyuluk ve hız ayarı; Floyd-Steinberg dither + hafif unsharp mask ile gri tonlu kaliteli çıktı; ayarlar hatırlanır |
| **Platform** | Windows (exe) · Android (APK) — aynı arayüz, telefonda sade mobil yerleşim |
| **Android** | Karşılama menüsü, ← Menü / geri tuşu, iki parmakla ölçekleme, sistem dosya seçici, sistem kaydetme ekranı, sistem yazdırma ekranı, dokunmatik kırpma tutamaçları |
| **Güncelleme** | Windows ve Android: açılışta otomatik denetim + indirme + doğrulama; açık iş yoksa otomatik güncelleme (Android 12+ sistem izin verirse sessiz), gerekirse tek tuş, manuel indirme seçeneği |
| **Dil** | Türkçe / English |

## Geliştirici

```bash
npm.cmd install
npm.cmd run dev        # geliştirme sunucusu
npm.cmd test           # çekirdek/PDF üretim testleri
npm.cmd run test:e2e   # tarayıcı testi (dev sunucusu açıkken)
npm.cmd run build      # arayüzü derler (dist/)
npm.cmd run build:exe  # Windows exe'sini üretir (Rust + Visual Studio C++ Build Tools gerekir)
npm.cmd run build:apk  # Android APK'sını üretir (Android SDK + NDK gerekir; imza için keystore.properties)
npm.cmd run test:exe   # derlenmiş exe'yi uçtan uca test eder (yükleme, kaydetme, yazdırma, güncelleme arayüzü)
npm.cmd run test:update # güncelleme değiştirmeyi geçici klasörde test eder (ağa çıkmaz)
```

Kaynak kod `src/` altındadır. Masaüstü kabuğu `src-tauri/` altında Tauri 2 ile yazılmıştır: arayüz aynıdır, **PDF indir** yerel "Farklı Kaydet" penceresini açar, **Yazdır** WebView2 yazdırma önizlemesini açar. Doğrudan etiket baskısı `src/tspl.js` (sayfayı 203 dpi 1-bit bitmap'e ve TSPL komutlarına çevirir) ile `src-tauri/src/lib.rs` (`list_printers`, Windows RAW kuyruk `tspl_raw_print`, TCP 9100 `tspl_net_print`) arasında çalışır; kalibrasyon `GAPDETECT` komutuyla yapılır ve durum `localStorage`'da yazıcı+ölçü+medya anahtarıyla saklanır. WebView2 eksikse uygulama ilk açılışta resmi bootstrapper'ı indirip sessizce kurar. Android sürümü aynı Tauri kabuğunu kullanır (`src-tauri/gen/android`): `NativePlugin.kt` PDF kaydetme için sistemin belge kaydetme ekranını, yazdırma için sistem yazdırma ekranını açar; dış bağlantılar sistem tarayıcısında açılır. Android güncelleyicisi GitHub Releases API'sinden `releases/latest` yanıtını, sürüm etiketli APK asset'ini (`Baski-Duzenleyici-vX.Y.Z.apk`, yedek olarak eski adsız `Baski-Duzenleyici.apk`) ve SHA-256 özetini okur; indirdiği APK'yı paket adı, sürüm ve imza bakımından doğrulayıp PackageInstaller ile kurar; Android 12+ sistem izin verirse `USER_ACTION_NOT_REQUIRED` ile sessizce günceller, aksi halde sistem onay ekranını açar. Telefonlarda `src/style.css` içindeki dar ekran ve dokunmatik kuralları sade mobil yerleşimi uygular; karşılama menüsü, geri tuşu ve iki parmakla ölçekleme `src/main.js` içindedir. APK'yı imzalamak için `src-tauri/gen/android/keystore.properties` (git dışı) gerekir; yoksa release derlemesi imzasız çıkar. Güncelleyici GitHub Releases API'sinden `releases/latest` yanıtını ve sürüm etiketli exe asset'inin (`Baski-Duzenleyici-vX.Y.Z.exe`, yedek olarak eski adsız `Baski-Duzenleyici.exe`) SHA-256 özetini okur; yeni sürüm yayınlarken `Cargo.toml` / `tauri.conf.json` / `package.json` sürümünü artırıp README'lerdeki indirme bağlantılarını yeni sürüme güncelle, `vX.Y.Z` etiketiyle `Baski-Duzenleyici-vX.Y.Z.exe` ve `Baski-Duzenleyici-vX.Y.Z.apk` asset'lerini yükle (eski sürümlerin otomatik güncellemesi için adsız kopyalarını da ekle).

<p align="center"><img src="docs/ayrac.svg" alt="" width="360"></p>

<p align="center">
  <b>balyiyen</b> · <a href="https://t.me/yeb_dbm">Telegram</a> · <a href="https://github.com/balyiyen?tab=repositories">Diğer araçlar</a>
</p>

<p align="center"><sub>Vibecoding ile geliştirildi.</sub></p>

<p align="center"><sub>Kapak fotoğrafı: Topkapı Sarayı Harem — <a href="https://commons.wikimedia.org/wiki/File:Topkapi_Palace_Harem_Interior_Rococo_Room.jpg">Emirrnk1</a>, <a href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</a></sub></p>
