<p align="right"><b>🇹🇷 Türkçe</b> · <a href="README.en.md">🇬🇧 English</a></p>

<p align="center">
  <img src="docs/kapak.jpg" alt="Gece sarayı" width="100%">
</p>

<h1 align="center">Baskı Düzenleyici</h1>

<p align="center"><i>Kağıda yerleştir, yazdır.</i></p>

<p align="center">
  <img alt="" src="https://img.shields.io/badge/JavaScript-F7DF1E?logo=javascript&logoColor=black&style=flat-square">
  <img alt="" src="https://img.shields.io/badge/kurulum-gerekmez-c9a24a?style=flat-square">
  <img alt="" src="https://img.shields.io/badge/tek%20dosya-HTML-2b2620?style=flat-square">
</p>

<p align="center"><img src="docs/ayrac.svg" alt="" width="360"></p>

PDF, JPG ve PNG dosyalarını kağıt üzerinde istediğin yere yerleştiren; sonucu PDF olarak indiren ya da doğrudan yazdıran basit bir araç. Kargo etiketi, davetiye, sticker — ne basacaksan önce yerini görürsün.

<p align="center"><img src="docs/ekran.png" alt="Arayüz" width="92%"></p>

## Ne yapar

- Dosyayı sayfaya **milimetre hassasiyetiyle** yerleştirir; fareyle sürükleyebilir, cetvelden bakabilir veya koordinat yazabilirsin.
- **Kenarlara ve diğer öğelere yapışma**, ok tuşlarıyla 0,5 mm ince kaydırma, geri al/yinele.
- Bir etiketi istediğin kadar **çoğaltıp sayfaya dizer** (döşeme); sığmayanlar sonraki sayfalara taşar. İstersen **kesim çizgileri** eklenir.
- Baskı öncesi **gerçek kağıt önizlemesi** gösterir; boşa kağıt harcamazsın.
- Sonucu **PDF olarak indirir** veya **kaydetmeden yazıcıya** gönderir.
- Kargo etiketlerindeki karmaşık maske/blend yapılarını bozmadan basar.

## Kurulum

> **Kurulum gerekmez.** `Baski-Duzenleyici.html` dosyasını indirip çift tıkla; tarayıcıda açılır ve çevrimdışı çalışır. Node.js ya da internet gerekmez. `start.bat` da aynı dosyayı açar.

İndirilecek tek dosya: [`Baski-Duzenleyici.html`](Baski-Duzenleyici.html) (yaklaşık 2 MB).

## Kullanım

1. Dosyaları sürükle-bırak veya **Dosya seç** ile ekle.
2. Kağıt boyutunu seç (A4 varsayılan) ya da özel mm gir.
3. Önizlemede dosyayı taşı; ölçek, döndürme, kopya sayısı ve ızgarayı ayarla.
4. **PDF indir** veya **Yazdır (kaydetmeden)**.

## Özellikler

| | |
|---|---|
| **Dosya türleri** | PDF (çok sayfalı), JPG, PNG, WebP |
| **Kağıt** | A4 · A5 · A6 · Letter · Legal · etiket · özel mm |
| **Yerleştirme** | Sürükle-bırak, mm koordinat, cetvel, kenar/öğe yapışma, ızgara, ok tuşları |
| **Ölçek** | Öğe başına: yüzde, genişliğe sığdır, yüksekliğe sığdır, elle mm |
| **Döndürme** | 0° · 90° · 180° · 270° (DPI değişince korunur) |
| **Çoğaltma** | Kopya sayısı ile döşeme, otomatik sayfalama, kesim çizgileri, seçileni kopyala |
| **Düzenleme** | Geri al / yinele (Ctrl+Z / Ctrl+Y), seçili öğeyi sil (Delete) |
| **Çoklu dosya** | Her dosya ayrı sayfa veya hepsi tek sayfada |
| **Dil** | Türkçe / English |

## Geliştirici

```bash
npm.cmd install
npm.cmd run dev        # geliştirme sunucusu
npm.cmd test           # çekirdek/PDF üretim testleri
npm.cmd run test:e2e   # tarayıcı testi (dev sunucusu açıkken)
npm.cmd run build      # tek dosyalık Baski-Duzenleyici.html üretir
npm.cmd run test:single # üretilen tek dosyayı file:// üzerinde test eder
```

Kaynak kod `src/` altındadır; tek dosya `vite-plugin-singlefile` ile oluşturulur (`pdfjs` worker'ı blob olarak gömülüdür).

<p align="center"><img src="docs/ayrac.svg" alt="" width="360"></p>

<p align="center">
  <b>balyiyen</b> · <a href="https://t.me/yeb_dbm">Telegram</a> · <a href="https://github.com/balyiyen?tab=repositories">Diğer araçlar</a>
</p>

<p align="center"><sub>Vibecoding ile geliştirildi.</sub></p>

<p align="center"><sub>Kapak fotoğrafı: Topkapı Sarayı Harem — <a href="https://commons.wikimedia.org/wiki/File:Topkapi_Palace_Harem_Interior_Rococo_Room.jpg">Emirrnk1</a>, <a href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</a></sub></p>
