<p align="right"><a href="README.md">🇹🇷 Türkçe</a> · <b>🇬🇧 English</b></p>

<p align="center">
  <img src="docs/kapak.jpg" alt="Night palace" width="100%">
</p>

<h1 align="center">Baskı Düzenleyici</h1>

<p align="center"><i>Place it on paper, print it.</i></p>

<p align="center">
  <a href="https://github.com/balyiyen/baski-duzenleyici/releases/latest/download/Baski-Duzenleyici.exe"><img alt="Download Windows .EXE" src="https://img.shields.io/badge/download-.EXE-2f66d8?style=for-the-badge"></a>
  <a href="https://github.com/balyiyen/baski-duzenleyici/releases/latest/download/Baski-Duzenleyici.html"><img alt="Download HTML" src="https://img.shields.io/badge/download-.HTML-e34f26?style=for-the-badge"></a>
</p>

<p align="center"><img src="docs/ayrac.svg" alt="" width="360"></p>

A small tool that places PDF, JPG and PNG files anywhere on a sheet of paper, then exports a print-ready PDF or sends it straight to the printer. Shipping labels, invitations, stickers — you see the position before you commit.

<p align="center"><img src="docs/ekran.png" alt="Interface" width="92%"></p>

## What it does

- Places a file on the page with **millimetre precision** — drag it, read the rulers, or type the coordinates.
- **Snapping to page edges and other items**, 0.5 mm nudging with arrow keys, undo/redo.
- **Crops** unwanted edges of a photo or document right in the preview; cropping is undoable and keeps the print scale.
- **Tiles copies** of a label across the page as many times as you want; overflow flows to following pages. Optional **cut lines**.
- Shows a **true paper preview** before printing, so you don't waste sheets.
- Exports a **PDF** or prints **without saving** anything.
- Keeps complex mask/blend structures of shipping labels intact.

## Install

> **No install needed.** On Windows, download [`Baski-Duzenleyici.exe`](https://github.com/balyiyen/baski-duzenleyici/releases/latest/download/Baski-Duzenleyici.exe) and double-click it; it opens in its own window. If the WebView2 runtime is missing, it is downloaded and installed automatically in the background on first launch — you don't need to do anything else. No Node.js required.

Because the exe is unsigned, Windows SmartScreen may say "Windows protected your PC"; choose **More info → Run anyway**.

The single-file browser version is still available: [`Baski-Duzenleyici.html`](https://github.com/balyiyen/baski-duzenleyici/releases/latest/download/Baski-Duzenleyici.html) — download, double-click and it works offline. `start.bat` launches the exe if present, otherwise the HTML file.

Single downloadable file: [`Baski-Duzenleyici.exe`](https://github.com/balyiyen/baski-duzenleyici/releases/latest/download/Baski-Duzenleyici.exe) (about 3.5 MB) · alternative: [`Baski-Duzenleyici.html`](https://github.com/balyiyen/baski-duzenleyici/releases/latest/download/Baski-Duzenleyici.html) (about 2 MB).

## Usage

1. Drag & drop files, or use **Choose file**.
2. Pick a paper size (A4 by default) or enter a custom size in mm.
3. Drag the item on the preview; set scale, rotation, crop, copies and grid.
4. Hit **Download PDF** or **Print (without saving)**.

## Features

| | |
|---|---|
| **File types** | PDF (multi-page), JPG, PNG, WebP |
| **Paper** | A4 · A5 · A6 · Letter · Legal · label · custom mm |
| **Placement** | Drag & drop, mm coordinates, rulers, edge/item snapping, grid, arrow keys |
| **Scale** | Per item: percent, fit width, fit height, manual mm |
| **Rotation** | 0° · 90° · 180° · 270° (kept when DPI changes) |
| **Crop** | Handles in the preview; undoable, resettable, keeps print scale |
| **Tiling** | Copy count with tiling, automatic page overflow, cut lines, duplicate selected |
| **Editing** | Undo / redo (Ctrl+Z / Ctrl+Y), delete selected (Delete) |
| **Multiple files** | One page per file, or all on a single page |
| **Language** | Turkish / English |

## Development

```bash
npm.cmd install
npm.cmd run dev         # dev server
npm.cmd test            # core / PDF generation tests
npm.cmd run test:e2e    # browser test (with dev server running)
npm.cmd run build       # produces single-file Baski-Duzenleyici.html
npm.cmd run test:single # tests the built single file over file://
npm.cmd run build:exe   # builds the Windows exe (needs Rust + Visual Studio C++ Build Tools)
npm.cmd run test:exe    # end-to-end tests the built exe (load, save, print)
```

Source lives in `src/`; the single file is built with `vite-plugin-singlefile` (the `pdfjs` worker is embedded as a blob). The desktop shell lives in `src-tauri/` and uses Tauri 2: the UI is the same HTML, **Download PDF** opens the native "Save as" dialog and **Print** opens the WebView2 print preview. If WebView2 is missing, the app downloads and silently installs the official bootstrapper on first launch.

<p align="center"><img src="docs/ayrac.svg" alt="" width="360"></p>

<p align="center">
  <b>balyiyen</b> · <a href="https://t.me/yeb_dbm">Telegram</a> · <a href="https://github.com/balyiyen?tab=repositories">More tools</a>
</p>

<p align="center"><sub>Built with vibecoding.</sub></p>

<p align="center"><sub>Cover photo: Topkapı Palace Harem — <a href="https://commons.wikimedia.org/wiki/File:Topkapi_Palace_Harem_Interior_Rococo_Room.jpg">Emirrnk1</a>, <a href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</a></sub></p>
