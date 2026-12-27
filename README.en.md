<p align="right"><a href="README.md">🇹🇷 Türkçe</a> · <b>🇬🇧 English</b></p>

<p align="center">
  <img src="docs/kapak.jpg" alt="Night palace" width="100%">
</p>

<h1 align="center">Baskı Düzenleyici</h1>

<p align="center"><i>Place it on paper, print it.</i></p>

<p align="center">
  <img alt="" src="https://img.shields.io/badge/JavaScript-F7DF1E?logo=javascript&logoColor=black&style=flat-square">
  <img alt="" src="https://img.shields.io/badge/no%20install%20needed-c9a24a?style=flat-square">
  <img alt="" src="https://img.shields.io/badge/single%20file-HTML-2b2620?style=flat-square">
</p>

<p align="center"><img src="docs/ayrac.svg" alt="" width="360"></p>

A small tool that places PDF, JPG and PNG files anywhere on a sheet of paper, then exports a print-ready PDF or sends it straight to the printer. Shipping labels, invitations, stickers — you see the position before you commit.

<p align="center"><img src="docs/ekran.png" alt="Interface" width="92%"></p>

## What it does

- Places a file on the page with **millimetre precision** — drag it, read the rulers, or type the coordinates.
- **Snapping to page edges and other items**, 0.5 mm nudging with arrow keys, undo/redo.
- **Tiles copies** of a label across the page as many times as you want; overflow flows to following pages. Optional **cut lines**.
- Shows a **true paper preview** before printing, so you don't waste sheets.
- Exports a **PDF** or prints **without saving** anything.
- Keeps complex mask/blend structures of shipping labels intact.

## Install

> **No install needed.** Download `Baski-Duzenleyici.html` and double-click it; it opens in your browser and works offline. No Node.js, no internet. `start.bat` opens the same file.

Single downloadable file: [`Baski-Duzenleyici.html`](Baski-Duzenleyici.html) (about 2 MB).

## Usage

1. Drag & drop files, or use **Choose file**.
2. Pick a paper size (A4 by default) or enter a custom size in mm.
3. Drag the item on the preview; set scale, rotation, copies and grid.
4. Hit **Download PDF** or **Print (without saving)**.

## Features

| | |
|---|---|
| **File types** | PDF (multi-page), JPG, PNG, WebP |
| **Paper** | A4 · A5 · A6 · Letter · Legal · label · custom mm |
| **Placement** | Drag & drop, mm coordinates, rulers, edge/item snapping, grid, arrow keys |
| **Scale** | Per item: percent, fit width, fit height, manual mm |
| **Rotation** | 0° · 90° · 180° · 270° (kept when DPI changes) |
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
```

Source lives in `src/`; the single file is built with `vite-plugin-singlefile` (the `pdfjs` worker is embedded as a blob).

<p align="center"><img src="docs/ayrac.svg" alt="" width="360"></p>

<p align="center">
  <b>balyiyen</b> · <a href="https://t.me/yeb_dbm">Telegram</a> · <a href="https://github.com/balyiyen?tab=repositories">More tools</a>
</p>

<p align="center"><sub>Built with vibecoding.</sub></p>

<p align="center"><sub>Cover photo: Topkapı Palace Harem — <a href="https://commons.wikimedia.org/wiki/File:Topkapi_Palace_Harem_Interior_Rococo_Room.jpg">Emirrnk1</a>, <a href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</a></sub></p>
