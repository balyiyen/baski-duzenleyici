<p align="right"><a href="README.md">🇹🇷 Türkçe</a> · <b>🇬🇧 English</b></p>

<p align="center">
  <img src="docs/kapak.jpg" alt="Night palace" width="100%">
</p>

<h1 align="center">Baskı Düzenleyici</h1>

<p align="center"><i>Place it on paper, print it.</i></p>

<p align="center">
  <a href="https://github.com/balyiyen/baski-duzenleyici/releases/download/v0.9.2/Baski-Duzenleyici-v0.9.2.exe"><img alt="Download Windows .EXE" src="https://img.shields.io/badge/download-.EXE-2f66d8?style=for-the-badge"></a>
  <a href="https://github.com/balyiyen/baski-duzenleyici/releases/download/v0.9.2/Baski-Duzenleyici-v0.9.2.apk"><img alt="Download Android .APK" src="https://img.shields.io/badge/download-.APK-3ddc84?style=for-the-badge"></a>
</p>

<p align="center"><img src="docs/ayrac.svg" alt="" width="360"></p>

A small tool that places PDF, JPG and PNG files and **text** anywhere on a sheet of paper, then exports a print-ready PDF or sends it straight to the printer. Shipping labels, invitations, stickers — you see the position before you commit.

<p align="center"><img src="docs/ekran.png" alt="Interface" width="92%"></p>

## What it does

- Places a file on the page with **millimetre precision** — drag it, read the rulers, or type the coordinates.
- **Snapping to page edges and other items**, 0.5 mm nudging with arrow keys, undo/redo.
- **Add text even to a blank page** without loading a file: click/tap where you want it, type, then set size, bold/italic, colour and alignment; move, rotate, duplicate or delete it. Text is included in PDF exports and printing.
- **Crops** unwanted edges of a photo or document right in the preview; cropping is undoable and keeps the print scale.
- **Tiles copies** of a label across the page as many times as you want; overflow flows to following pages. Optional **cut lines**.
- Shows a **true paper preview** before printing, so you don't waste sheets.
- Exports a **PDF** or prints **without saving** anything.
- **Prints directly to TSPL label printers:** sends to 203 dpi label printers such as the Xprinter XP-480B over Windows USB (RAW spooler queue) or network (`IP:9100`, OpenWRT/p910nd); the print dialog and driver paper settings are bypassed. When calibration is needed (first use, or when the printer/label size changes) the sensor is **calibrated automatically** (2–3 blank labels are fed, no ink is used) and the result is remembered, so later prints waste no blank labels. Warns if the paper is wider than 108 mm. Images and grey tones are converted to the 1-bit bitmap with Floyd-Steinberg dithering; a light unsharp mask before dithering sharpens fine lines while keeping grey areas intact.
- Keeps complex mask/blend structures of shipping labels intact.
- The desktop app **updates itself automatically**: on launch it checks for a new version, downloads and verifies it, and restarts into the update when no work is open.
- The **Android version** adapts the same interface to phones: the app opens on a simple **welcome menu** (Load Document, How to use?, version and update controls). In the preview you can **pinch with two fingers to resize the document proportionally**; that size is used when saving and printing. **← Menu** at the top or the phone's back button returns to the menu (asking first if a document is open). Touch cropping, system file picker, system save and system print screens are used throughout. It also downloads new versions in-app (with SHA-256, package and signature verification); on Android 12+ it updates itself silently when the system allows it, otherwise it opens the system confirmation screen.

## Install

> **No install needed.** On Windows, download [`Baski-Duzenleyici-v0.9.2.exe`](https://github.com/balyiyen/baski-duzenleyici/releases/download/v0.9.2/Baski-Duzenleyici-v0.9.2.exe) and double-click it; it opens in its own window. If the WebView2 runtime is missing, it is downloaded and installed automatically in the background on first launch — you don't need to do anything else. No Node.js required.

Because the exe is unsigned, Windows SmartScreen may say "Windows protected your PC"; choose **More info → Run anyway**.

**Android:** Download [`Baski-Duzenleyici-v0.9.2.apk`](https://github.com/balyiyen/baski-duzenleyici/releases/download/v0.9.2/Baski-Duzenleyici-v0.9.2.apk) to your phone and open it; allow "Install unknown apps" if prompted. Requires Android 7.0 (API 24) or newer; supports arm64, armv7 and x86_64 devices. The app opens on a **welcome menu**; tap **📄 Load Document** to pick a file and enter the editor. Update checks and the version label live on the menu. In the editor the preview is on top, settings below, **Download PDF / Print** buttons in the bottom bar; pinch with two fingers to resize the document, and use **← Menu** at the top or the back button to return to the menu. File picking, PDF saving and printing use Android's own system screens. The APK is signed with a release key, so future versions are downloaded in-app and installed over it: on Android 12+ the app can update itself silently, or a confirmation screen appears if the system requires it (the first update asks for Android's "Install unknown apps" permission; once allowed, installation resumes automatically when you return).

Downloads: [`Baski-Duzenleyici-v0.9.2.exe`](https://github.com/balyiyen/baski-duzenleyici/releases/download/v0.9.2/Baski-Duzenleyici-v0.9.2.exe) (about 5.3 MB, Windows) · [`Baski-Duzenleyici-v0.9.2.apk`](https://github.com/balyiyen/baski-duzenleyici/releases/download/v0.9.2/Baski-Duzenleyici-v0.9.2.apk) (about 14.5 MB, Android).

### Updating

- **Automatic (Windows):** every launch checks GitHub for the latest release. When a new version exists it is downloaded and verified via SHA-256; if you have no work open, the app restarts into the update. If you do have files open, nothing is lost — press the green **🔄 Restart and update** button when ready.
- **Manual (Windows):** the **🔄 Update** button runs a check immediately. If anything goes wrong, **⬇ Manual download** opens the GitHub releases page in your browser; download the new exe and replace the old one (your files are not stored in the app).
- **Automatic (Android):** every launch (on the welcome menu) checks GitHub for the latest release. The new APK is downloaded and verified against the current app via SHA-256, package name and signature. If you have no work open, installation starts on its own: on Android 12+ it **updates silently without any taps** when the system allows it; if the system requires confirmation, the installer opens automatically. The first update asks for Android's "Install unknown apps" permission; allow it and installation continues automatically when you return. If you cancel or have files open, the **📦 Install update** button restarts the installer.
- **Manual (Android):** the **🔄 Update** button on the welcome menu runs a check immediately. **⬇ Manual download** opens the GitHub releases page in your browser.

## Usage

1. On Windows drag & drop files or use **Choose file**; on Android tap **📄 Load Document** on the welcome menu. If you only need text, skip files and press **➕ Add text**.
2. Pick a paper size (A4 by default) or enter a custom size in mm.
3. Drag the item on the preview; on Android pinch with two fingers to resize proportionally; set scale, rotation, crop, copies and grid. For text, use the **Text** section to edit its content and formatting.
4. Hit **Download PDF** or **Print (without saving)**. On Android, saving and printing use the system screens.
5. If you have a label printer, pick the printer (Windows USB) or network address (`IP:9100`) in the **Label printer (TSPL)** section on the left; **🏷️ Print to label** sends the selected paper size straight to the printer. If there is no saved calibration, the first print runs **🎯 Calibrate** automatically (2–3 blank labels) and remembers it for that printer+size; later prints with the same printer and size waste no blank labels. You can turn auto-calibration off and calibrate manually; the status line in the section shows whether calibration is saved.

## Features

| | |
|---|---|
| **File types** | PDF (multi-page), JPG, PNG, WebP |
| **Text** | Add text to a blank page, font size, bold/italic, colour, alignment, move, rotate, duplicate, delete, undo/redo; included in PDF and printing |
| **Paper** | A4 · A5 · A6 · Letter · Legal · label (60×40 · 80×100 · 100×150 · 100×200 mm) · custom mm |
| **Placement** | Drag & drop, mm coordinates, rulers, edge/item snapping, grid, arrow keys |
| **Scale** | Per item: percent, fit width, fit height, manual mm; two-finger proportional resize on Android |
| **Rotation** | 0° · 90° · 180° · 270° (kept when DPI changes) |
| **Crop** | Handles in the preview; undoable, resettable, keeps print scale |
| **Tiling** | Copy count with tiling, automatic page overflow, cut lines, duplicate selected |
| **Editing** | Undo / redo (Ctrl+Z / Ctrl+Y), delete selected (Delete) |
| **Multiple files** | One page per file, or all on a single page |
| **Label printer (TSPL)** | Direct printing for Xprinter XP-480B / 203 dpi (8 dots/mm): Windows USB RAW queue or network `IP:9100`; up to 108 mm wide; automatic/manual sensor calibration (`GAPDETECT`; once per printer+size, then remembered), gap, density and speed settings; high-quality grey output with Floyd-Steinberg dithering + light unsharp mask; settings remembered |
| **Platform** | Windows (exe) · Android (APK) — same interface, simplified mobile layout on phones |
| **Android** | Welcome menu, ← Menu / back button, two-finger pinch scaling, system file picker, system save screen, system print screen, touch crop handles |
| **Updates** | Windows and Android: automatic check + download + verification on launch; automatic update when no work is open (silent on Android 12+ when the system allows it), one-click fallback, manual download option |
| **Language** | Turkish / English |

## Development

```bash
npm.cmd install
npm.cmd run dev         # dev server
npm.cmd test            # core / PDF generation tests
npm.cmd run test:e2e    # browser test (with dev server running)
npm.cmd run build       # builds the frontend (dist/)
npm.cmd run build:exe   # builds the Windows exe (needs Rust + Visual Studio C++ Build Tools)
npm.cmd run build:apk   # builds the Android APK (needs Android SDK + NDK; keystore.properties for signing)
npm.cmd run test:exe    # end-to-end tests the built exe (load, save, print, update UI)
npm.cmd run test:update # tests the update swap in a temp folder (no network)
```

Source lives in `src/`. The desktop shell lives in `src-tauri/` and uses Tauri 2: the UI is the same, **Download PDF** opens the native "Save as" dialog and **Print** opens the WebView2 print preview. Direct label printing runs between `src/tspl.js` (renders the page to a 203 dpi 1-bit bitmap and builds TSPL commands) and `src-tauri/src/lib.rs` (`list_printers`, Windows RAW queue `tspl_raw_print`, TCP 9100 `tspl_net_print`); calibration uses the `GAPDETECT` command and its state is stored in `localStorage` keyed by printer + size + media. If WebView2 is missing, the app downloads and silently installs the official bootstrapper on first launch. The Android build reuses the same Tauri shell (`src-tauri/gen/android`): `NativePlugin.kt` opens the system document save screen for PDF saving and the system print screen for printing; external links open in the system browser. The Android updater reads `releases/latest` from the GitHub Releases API, the version-tagged APK asset (`Baski-Duzenleyici-vX.Y.Z.apk`, falling back to the legacy `Baski-Duzenleyici.apk`) and its SHA-256 digest; it verifies the downloaded APK's package name, version and signature and installs it with PackageInstaller; on Android 12+ it updates silently with `USER_ACTION_NOT_REQUIRED` when the system allows it, otherwise it opens the system confirmation screen. Narrow-screen and touch rules in `src/style.css` provide the simplified mobile layout; the welcome menu, back-button handling and two-finger scaling live in `src/main.js`. Signing the APK requires `src-tauri/gen/android/keystore.properties` (not tracked in git); without it the release build stays unsigned. The updater reads `releases/latest` from the GitHub Releases API and the SHA-256 digest of the version-tagged exe asset (`Baski-Duzenleyici-vX.Y.Z.exe`, falling back to the legacy `Baski-Duzenleyici.exe`); to publish a new version bump the version in `Cargo.toml` / `tauri.conf.json` / `package.json`, update the download links in both READMEs to the new release, and upload `Baski-Duzenleyici-vX.Y.Z.exe` and `Baski-Duzenleyici-vX.Y.Z.apk` under a `vX.Y.Z` tag (also add unversioned copies so older releases can still auto-update).

<p align="center"><img src="docs/ayrac.svg" alt="" width="360"></p>

<p align="center">
  <b>balyiyen</b> · <a href="https://t.me/yeb_dbm">Telegram</a> · <a href="https://github.com/balyiyen?tab=repositories">More tools</a>
</p>

<p align="center"><sub>Built with vibecoding.</sub></p>

<p align="center"><sub>Cover photo: Topkapı Palace Harem — <a href="https://commons.wikimedia.org/wiki/File:Topkapi_Palace_Harem_Interior_Rococo_Room.jpg">Emirrnk1</a>, <a href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</a></sub></p>
