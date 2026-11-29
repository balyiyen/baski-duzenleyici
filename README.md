# Baskı Düzenleyici

PDF, JPG ve PNG dosyalarını kağıt üzerinde istediğin yere yerleştirip **yazdırılabilir PDF** üreten veya **doğrudan yazdırma** yapabilen basit bir web aracı.

## Özellikler

- PDF (çok sayfalı dahil), JPG, PNG, WebP desteği
- Her dosya ayrı sayfa **veya** dosyaları tek sayfada birleştirme (ızgara)
- Kağıt: A4 / A5 / A6 / Letter / Legal / etiket boyutları + **özel mm boyutu**, dikey/yatay
- Ölçek: yüzde (oranı koru), genişliğe sığdır, yüksekliğe sığdır, elle mm × mm
- Döndürme: 0 / 90 / 180 / 270°
- Konum: önizlemede **sürükle-bırak** + mm cinsinden X/Y girişi
- Çıktı: **PDF indir** veya **kaydetmeden yazdır**
- PDF'ler 150/300/600 dpi'da rasterize edilir; karmaşık maske/blend içeren kargo etiketleri bile sorunsuz basılır

## Çalıştırma

Gereksinim: Node.js 18+

```bash
npm install
npm run dev
```

Tarayıcıda `http://127.0.0.1:5173/` adresini aç.

Windows'ta PowerShell yürütme politikası `npm` takma adını engelliyorsa `start.bat` dosyasına çift tıkla veya `npm.cmd run dev` kullan.

Üretim derlemesi:

```bash
npm run build
npm run preview
```

## Test

```bash
npm run test:core   # pdf-lib ile PDF üretimi (Node)
npm run test:e2e    # gerçek Edge tarayıcısında uçtan uca test (sunucu açık olmalı)
```

`test:e2e` şunları doğrular: PDF yükleme, elle mm boyut, birleştirme modu, sürükleme ve indirilen PDF'in içeriği.

## Yapı

- `src/core.js` — PDF üretimi, kağıt boyutları, ölçek/ızgara hesabı, yazdırma HTML'i
- `src/importer.js` — pdf.js ile PDF rasterize, görseller, döndürme
- `src/main.js` — arayüz ve etkileşimler
- `src/style.css` — stiller

## Notlar

- Yazdırma tarayıcının yazdırma penceresinden yapılır. Kağıt boyutu seçili kağıda göre `@page` ile ayarlanır; ölçek **%100** ve "sayfaya sığdır" kapalı olmalı.
- PDF çıktısı raster tabanlıdır: metin seçilemez, ancak barkod/QR ve siyah zeminli ters yazılar birebir korunur.
