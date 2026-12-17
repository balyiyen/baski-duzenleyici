<p align="right"><b>🇹🇷 Türkçe</b> · <a href="README.en.md">🇬🇧 English</a></p>

<p align="center">
  <img src="docs/kapak.jpg" alt="Gece sarayı" width="100%">
</p>

<h1 align="center">Baskı Düzenleyici</h1>

<p align="center"><i>Kağıda yerleştir, yazdır.</i></p>

<p align="center">
  <img alt="" src="https://img.shields.io/badge/JavaScript-F7DF1E?logo=javascript&logoColor=black&style=flat-square">
  <img alt="" src="https://img.shields.io/badge/kurulum-gerekmez-c9a24a?style=flat-square">
  <img alt="" src="https://img.shields.io/badge/PDF%20·%20JPG%20·%20PNG%20·%20WebP-2b2620?style=flat-square">
</p>

<p align="center"><img src="docs/ayrac.svg" alt="" width="360"></p>

PDF, JPG ve PNG dosyalarını kağıt üzerinde istediğin yere yerleştiren; sonucu PDF olarak indiren ya da doğrudan yazdıran basit bir araç. Kargo etiketi, davetiye, sticker — ne basacaksan önce yerini görürsün.

<p align="center"><img src="docs/ekran.png" alt="Arayüz" width="92%"></p>

## Ne yapar

- Dosyayı sayfaya **milimetre hassasiyetiyle** yerleştirir; fareyle sürükleyebilir veya koordinat yazabilirsin.
- Baskı öncesi **gerçek kağıt önizlemesi** gösterir; boşa kağıt harcamazsın.
- Sonucu **PDF olarak indirir** veya **kaydetmeden yazıcıya** gönderir.
- Kargo etiketlerindeki karmaşık maske/blend yapılarını bozmadan basar.

## Kurulum

> **Kurulum gerekmez.** `start.bat` dosyasına çift tıkla; tarayıcı kendiliğinden açılır. İlk açılışta gerekli paketler otomatik indirilir.

## Kullanım

1. Dosyaları sürükle-bırak veya **Dosya seç** ile ekle.
2. Kağıt boyutunu seç (A4 varsayılan) ya da özel mm gir.
3. Önizlemede dosyayı taşı; ölçek, döndürme ve ızgarayı ayarla.
4. **PDF indir** veya **Yazdır (kaydetmeden)**.

## Özellikler

| | |
|---|---|
| **Dosya türleri** | PDF (çok sayfalı), JPG, PNG, WebP |
| **Kağıt** | A4 · A5 · A6 · Letter · Legal · etiket · özel mm |
| **Yerleştirme** | Sürükle-bırak, mm koordinat, ızgara ve hizalama |
| **Ölçek** | Yüzde, genişliğe sığdır, yüksekliğe sığdır, elle mm |
| **Döndürme** | 0° · 90° · 180° · 270° |
| **Çoklu dosya** | Her dosya ayrı sayfa veya hepsi tek sayfada |
| **Dil** | Türkçe / English |

## Geliştirici

```bash
npm.cmd install
npm.cmd run dev      # geliştirme sunucusu
npm.cmd test         # PDF üretim testi
npm.cmd run test:e2e # tarayıcı testi (sunucu açıkken)
```

<p align="center"><img src="docs/ayrac.svg" alt="" width="360"></p>

<p align="center">
  <b>balyiyen</b> · <a href="https://t.me/yeb_dbm">Telegram</a> · <a href="https://github.com/balyiyen?tab=repositories">Diğer araçlar</a>
</p>

<p align="center"><sub>Vibecoding ile geliştirildi.</sub></p>

<p align="center"><sub>Kapak fotoğrafı: Topkapı Sarayı Harem — <a href="https://commons.wikimedia.org/wiki/File:Topkapi_Palace_Harem_Interior_Rococo_Room.jpg">Emirrnk1</a>, <a href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</a></sub></p>
