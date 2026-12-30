<p align="right"><b>🇹🇷 Türkçe</b> · <a href="README.en.md">🇬🇧 English</a></p>

<p align="center">
  <img src="docs/kapak.jpg" alt="Gece sarayı" width="100%">
</p>

<h1 align="center">Baskı Düzenleyici</h1>

<p align="center"><i>Kağıda yerleştir, yazdır.</i></p>

<p align="center">
  <a href="https://github.com/balyiyen/baski-duzenleyici/releases/latest/download/Baski-Duzenleyici.exe"><img alt="Windows .EXE indir" src="https://img.shields.io/badge/indir-.EXE-2f66d8?style=for-the-badge"></a>
  <a href="https://github.com/balyiyen/baski-duzenleyici/releases/latest/download/Baski-Duzenleyici.apk"><img alt="Android .APK indir" src="https://img.shields.io/badge/indir-.APK-3ddc84?style=for-the-badge"></a>
</p>

<p align="center"><img src="docs/ayrac.svg" alt="" width="360"></p>

PDF, JPG ve PNG dosyalarını kağıt üzerinde istediğin yere yerleştiren; sonucu PDF olarak indiren ya da doğrudan yazdıran basit bir araç. Kargo etiketi, davetiye, sticker — ne basacaksan önce yerini görürsün.

<p align="center"><img src="docs/ekran.png" alt="Arayüz" width="92%"></p>

## Ne yapar

- Dosyayı sayfaya **milimetre hassasiyetiyle** yerleştirir; fareyle sürükleyebilir, cetvelden bakabilir veya koordinat yazabilirsin.
- **Kenarlara ve diğer öğelere yapışma**, ok tuşlarıyla 0,5 mm ince kaydırma, geri al/yinele.
- Fotoğrafın veya belgenin istemediğin kenarlarını önizlemede **kırparsın**; kırpma geri alınabilir ve baskı ölçeği korunur.
- Bir etiketi istediğin kadar **çoğaltıp sayfaya dizer** (döşeme); sığmayanlar sonraki sayfalara taşar. İstersen **kesim çizgileri** eklenir.
- Baskı öncesi **gerçek kağıt önizlemesi** gösterir; boşa kağıt harcamazsın.
- Sonucu **PDF olarak indirir** veya **kaydetmeden yazıcıya** gönderir.
- Kargo etiketlerindeki karmaşık maske/blend yapılarını bozmadan basar.
- Masaüstü sürümü **kendini otomatik günceller**: açılışta yeni sürüm varsa indirir, doğrular ve açık işin yoksa yeniden başlayarak güncellenir.
- **Android sürümü** aynı arayüzü telefona uyarlar: dokunmatik kırpma, sistem dosya seçici, sistem kaydetme ve sistem yazdırma ekranları. Yeni sürümü de uygulama içinden indirir (SHA-256 + paket + imza doğrulamalı) ve sistem kurulum ekranıyla kurar.

## Kurulum

> **Kurulum gerekmez.** Windows'ta [`Baski-Duzenleyici.exe`](https://github.com/balyiyen/baski-duzenleyici/releases/latest/download/Baski-Duzenleyici.exe) dosyasını indirip çift tıkla; kendi penceresinde açılır. WebView2 çalışma zamanı yoksa ilk açılışta arka planda otomatik indirilip kurulur, başka bir şey yapman gerekmez. Node.js gerekmez.

İmzasız bir exe olduğu için Windows SmartScreen "Windows kişisel bilgisayarınızı korudu" derse **Daha fazla bilgi → Yine de çalıştır** de.

**Android:** [`Baski-Duzenleyici.apk`](https://github.com/balyiyen/baski-duzenleyici/releases/latest/download/Baski-Duzenleyici.apk) dosyasını telefona indirip aç; "Bilinmeyen kaynaklardan yüklemeye izin ver" dersen kurulur. Android 7.0 (API 24) ve üzeri; arm64, armv7 ve x86_64 cihazları destekler. Telefonda arayüz sadeleşir: önizleme üstte, ayarlar altta, **PDF indir / Yazdır** düğmeleri alttaki çubukta. Dosya seçme, PDF kaydetme ve yazdırma Android'in kendi sistem ekranlarını kullanır. APK release anahtarıyla imzalanmıştır; sonraki sürümler uygulama içinden indirilip sistem kurulum ekranıyla üzerine kurulur (ilk güncellemede Android "Bilinmeyen uygulamalardan yükleme" iznini ister).

İndirilecek dosyalar: [`Baski-Duzenleyici.exe`](https://github.com/balyiyen/baski-duzenleyici/releases/latest/download/Baski-Duzenleyici.exe) (yaklaşık 5,2 MB, Windows) · [`Baski-Duzenleyici.apk`](https://github.com/balyiyen/baski-duzenleyici/releases/latest/download/Baski-Duzenleyici.apk) (yaklaşık 14,3 MB, Android).

### Güncelleme

- **Otomatik (Windows):** Uygulama her açılışta GitHub'daki son sürümü kendisi denetler. Yeni sürüm varsa indirir, SHA-256 ile doğrular; iş yapmıyorsan yeniden başlayıp güncellenir. O sırada üzerinde çalıştığın dosyalar varsa silinmez; üstteki yeşil **🔄 Yeniden başlat ve güncelle** butonuna basınca geçer.
- **Elle (Windows):** Üstteki **🔄 Güncelle** butonu denetimi hemen başlatır. Bir sorun olursa **⬇ Manuel indir** GitHub sürümler sayfasını tarayıcıda açar; yeni exe'yi indirip eskisinin üzerine koyman yeterli (dosyaların kaybolmaz).
- **Otomatik (Android):** Uygulama her açılışta GitHub'daki son sürümü denetler. Yeni APK indirilir; SHA-256, paket adı ve imza mevcut uygulamayla karşılaştırılarak doğrulanır. İş yapmıyorsan sistem kurulum ekranı otomatik açılır; onaylarsan yeni sürüm kurulur. İlk güncellemede Android "Bilinmeyen uygulamalardan yükleme" iznini ister; izni verip geri dönünce **📦 Güncellemeyi kur** butonuna basman yeterli. Kurulumu iptal edersen veya açık işin varsa **📦 Güncellemeyi kur** butonuyla kurulum ekranını yeniden açabilirsin.
- **Elle (Android):** Üstteki **🔄 Güncelle** butonu denetimi hemen başlatır. **⬇ Manuel indir** GitHub sürümler sayfasını tarayıcıda açar.

## Kullanım

1. Dosyaları sürükle-bırak veya **Dosya seç** (Android'de **Dosya ekle**) ile ekle.
2. Kağıt boyutunu seç (A4 varsayılan) ya da özel mm gir.
3. Önizlemede dosyayı taşı; ölçek, döndürme, kırpma, kopya sayısı ve ızgarayı ayarla.
4. **PDF indir** veya **Yazdır (kaydetmeden)**. Android'de kaydetme ve yazdırma sistem ekranlarıyla yapılır.

## Özellikler

| | |
|---|---|
| **Dosya türleri** | PDF (çok sayfalı), JPG, PNG, WebP |
| **Kağıt** | A4 · A5 · A6 · Letter · Legal · etiket · özel mm |
| **Yerleştirme** | Sürükle-bırak, mm koordinat, cetvel, kenar/öğe yapışma, ızgara, ok tuşları |
| **Ölçek** | Öğe başına: yüzde, genişliğe sığdır, yüksekliğe sığdır, elle mm |
| **Döndürme** | 0° · 90° · 180° · 270° (DPI değişince korunur) |
| **Kırpma** | Önizlemede tutamaçlı çerçeve; geri alınabilir, sıfırlanabilir, baskı ölçeği korunur |
| **Çoğaltma** | Kopya sayısı ile döşeme, otomatik sayfalama, kesim çizgileri, seçileni kopyala |
| **Düzenleme** | Geri al / yinele (Ctrl+Z / Ctrl+Y), seçili öğeyi sil (Delete) |
| **Çoklu dosya** | Her dosya ayrı sayfa veya hepsi tek sayfada |
| **Platform** | Windows (exe) · Android (APK) — aynı arayüz, telefonda sade mobil yerleşim |
| **Android** | Sistem dosya seçici, sistem kaydetme ekranı, sistem yazdırma ekranı, dokunmatik kırpma tutamaçları |
| **Güncelleme** | Windows ve Android: açılışta otomatik denetim + indirme + doğrulama; tek tuşla güncelle, manuel indirme seçeneği (Android'de sistem kurulum ekranı) |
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

Kaynak kod `src/` altındadır. Masaüstü kabuğu `src-tauri/` altında Tauri 2 ile yazılmıştır: arayüz aynıdır, **PDF indir** yerel "Farklı Kaydet" penceresini açar, **Yazdır** WebView2 yazdırma önizlemesini açar. WebView2 eksikse uygulama ilk açılışta resmi bootstrapper'ı indirip sessizce kurar. Android sürümü aynı Tauri kabuğunu kullanır (`src-tauri/gen/android`): `NativePlugin.kt` PDF kaydetme için sistemin belge kaydetme ekranını, yazdırma için sistem yazdırma ekranını açar; dış bağlantılar sistem tarayıcısında açılır. Android güncelleyicisi GitHub Releases API'sinden `releases/latest` yanıtını, `Baski-Duzenleyici.apk` asset'ini ve SHA-256 özetini okur; indirdiği APK'yı paket adı, sürüm ve imza bakımından doğrulayıp FileProvider ile sistem kurulum ekranına verir. Telefonlarda `src/style.css` içindeki dar ekran ve dokunmatik kuralları sade mobil yerleşimi uygular. APK'yı imzalamak için `src-tauri/gen/android/keystore.properties` (git dışı) gerekir; yoksa release derlemesi imzasız çıkar. Güncelleyici GitHub Releases API'sinden `releases/latest` yanıtını ve `Baski-Duzenleyici.exe` asset'inin SHA-256 özetini okur; yeni sürüm yayınlarken `Cargo.toml` / `tauri.conf.json` / `package.json` sürümünü artırıp `vX.Y.Z` etiketiyle exe ve APK asset'lerini yükle (önce eski exe'yi indirmiş bir kullanıcı, yeni sürümü yüklediğinden bir sonraki sürümde otomatik güncellenir).

<p align="center"><img src="docs/ayrac.svg" alt="" width="360"></p>

<p align="center">
  <b>balyiyen</b> · <a href="https://t.me/yeb_dbm">Telegram</a> · <a href="https://github.com/balyiyen?tab=repositories">Diğer araçlar</a>
</p>

<p align="center"><sub>Vibecoding ile geliştirildi.</sub></p>

<p align="center"><sub>Kapak fotoğrafı: Topkapı Sarayı Harem — <a href="https://commons.wikimedia.org/wiki/File:Topkapi_Palace_Harem_Interior_Rococo_Room.jpg">Emirrnk1</a>, <a href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</a></sub></p>
