import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync, execFileSync } from 'node:child_process';
import puppeteer from 'puppeteer-core';
import { writeFixturePdf } from './fixture.mjs';

const pkg = JSON.parse(fs.readFileSync(path.resolve('package.json'), 'utf8'));
const exe = path.resolve('Baski-Duzenleyici.exe');
if (!fs.existsSync(exe)) { console.error('Önce npm.cmd run build:exe'); process.exit(1); }
const pdf = await writeFixturePdf(path.resolve('test/fixture.pdf'));
// Türkçe karakterli dosya adı: arayüz, dosya listesi ve kaydetme penceresi bunu korumalı
const trPdf = path.resolve('test/Baskı Düzenleyici ğüşiöç.pdf');
fs.copyFileSync(pdf, trPdf);
const downloads = path.resolve('test/downloads');
fs.mkdirSync(downloads, { recursive: true });

const port = 9333;
const profile = process.env.WEBVIEW2_USER_DATA_FOLDER || path.join(os.tmpdir(), 'opencode', 'baski-webview-test');
const child = spawn(exe, [], {
  env: {
    ...process.env,
    WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: `--remote-debugging-port=${port}`,
    WEBVIEW2_USER_DATA_FOLDER: profile,
  },
  stdio: 'ignore',
});

async function waitFor(fn, timeout = 45000, step = 300) {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    try { const v = await fn(); if (v) return v; } catch { /* devam */ }
    await new Promise((r) => setTimeout(r, step));
  }
  throw new Error('zaman aşımı');
}

let browser;
let failed = false;
try {
  await waitFor(async () => (await fetch(`http://127.0.0.1:${port}/json/version`)).ok);
  browser = await puppeteer.connect({ browserURL: `http://127.0.0.1:${port}` });
  const pages = await browser.pages();
  const page = pages.find((p) => !p.url().startsWith('devtools://')) || pages[0];
  await page.waitForSelector('#file');
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));

  // 0) Boş sayfaya metin ekle (Türkçe karakterler), biçimlendir, sil
  await page.click('#addText');
  const pBox = await (await page.$('#paper')).boundingBox();
  await page.mouse.click(pBox.x + pBox.width / 2, pBox.y + pBox.height / 2);
  await page.waitForSelector('.paper .item.text-item', { timeout: 5000 });
  await page.$eval('#textContent', (el) => {
    el.value = 'Şğüöç İı';
    el.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await page.click('#textBold');
  const tState = await page.evaluate(() => {
    const lines = document.querySelector('.paper .item.text-item .text-lines');
    return {
      text: lines?.textContent,
      weight: lines ? getComputedStyle(lines).fontWeight : '',
      controls: !document.getElementById('textControls').hidden,
    };
  });
  console.log('Tauri metin:', JSON.stringify(tState));
  if (tState.text !== 'Şğüöç İı' || Number(tState.weight) !== 700 || !tState.controls) {
    throw new Error('Tauri metin ekleme/biçimlendirme hatalı');
  }
  await page.click('#textDelete');
  await page.waitForFunction(() => document.querySelectorAll('.paper .item').length === 0);

  // 1) PDF yükle (Türkçe dosya adıyla)
  await (await page.$('#file')).uploadFile(trPdf);
  await page.waitForSelector('.paper .item', { timeout: 30000 });
  await page.waitForFunction(() => document.querySelectorAll('.file-item').length === 1);

  async function set(id, value) {
    await page.$eval('#' + id, (el, v) => {
      el.value = v;
      el.dispatchEvent(new Event('input', { bubbles: true }));
    }, String(value));
  }
  await page.select('#scaleMode', 'manual');
  await set('manualW', 80);
  await set('manualH', 100);
  await set('copies', 4);
  await page.click('#cutMarks');
  const info = await page.evaluate(() => ({
    items: document.querySelectorAll('.paper .item').length,
    pageInfo: document.getElementById('pageInfo').textContent,
    tileInfo: document.getElementById('tileInfo').textContent,
    tauri: !!window.__TAURI_INTERNALS__,
    title: document.title,
    h1: document.querySelector('h1').textContent,
    fileName: document.querySelector('.file-item').innerText,
    status: document.getElementById('status').textContent,
  }));
  console.log('Tauri UI:', JSON.stringify(info));
  if (info.items !== 4 || !info.tauri) throw new Error('UI beklenen durumda değil');
  if (info.title !== '🖨️ Baskı Düzenleyici' || !info.h1.includes('Baskı Düzenleyici')) {
    throw new Error('Türkçe arayüz metinleri bozuk');
  }
  if (!info.fileName.includes('Baskı Düzenleyici ğüşiöç.pdf')) {
    throw new Error('Türkçe dosya adı arayüzde bozuk');
  }
  if (!info.status.includes('öğe eklendi')) throw new Error('Türkçe durum mesajı bozuk');

  // 1b) Güncelleme arayüzü: sürüm etiketi + Güncelle + Manuel indir görünür olmalı
  const updateUi = await waitFor(async () => {
    const v = await page.evaluate(() => {
      const box = document.getElementById('updateBox');
      return {
        hidden: box.hidden,
        version: document.getElementById('versionLabel').textContent,
        btn: document.getElementById('updateBtn').textContent,
        btnDisabled: document.getElementById('updateBtn').disabled,
        manual: document.getElementById('updateManual').textContent,
      };
    });
    return v.hidden ? null : v;
  }, 15000);
  console.log('Güncelleme arayüzü:', JSON.stringify(updateUi));
  if (updateUi.version !== `v${pkg.version}`) throw new Error('Sürüm etiketi package.json ile uyuşmuyor');
  if (!updateUi.btn || !updateUi.manual) throw new Error('Güncelleme butonları görünmüyor');

  // 1c) Başlık yerleşimi: güncelleme kutusu ve dil seçici tek satırda, taşmadan sağda
  const layout = await page.evaluate(() => {
    const rect = (sel) => {
      const b = document.querySelector(sel).getBoundingClientRect();
      return { l: Math.round(b.left), r: Math.round(b.right), t: Math.round(b.top), b: Math.round(b.bottom), h: Math.round(b.height) };
    };
    return {
      vw: window.innerWidth,
      header: rect('header'),
      hint: rect('header .hint'),
      update: rect('#updateBox'),
      lang: rect('.lang-switch'),
    };
  });
  console.log('Başlık yerleşimi:', JSON.stringify(layout));
  if (layout.header.h > 70) throw new Error('Başlık tek satıra sığmıyor');
  if (layout.lang.r > layout.vw || layout.update.r > layout.lang.l || layout.update.l < layout.hint.r) {
    throw new Error('Başlık öğeleri çakışıyor/taşıyor');
  }
  const upd = await page.evaluate(async () => {
    try {
      return { ok: true, info: await window.__TAURI_INTERNALS__.invoke('check_update', {}) };
    } catch (e) {
      return { ok: false, err: String(e) };
    }
  });
  console.log('Güncelleme denetimi:', JSON.stringify(upd.ok ? { current: upd.info.current, latest: upd.info.latest, hasUpdate: upd.info.hasUpdate } : { hata: upd.err }));
  if (upd.ok && upd.info.current !== pkg.version) throw new Error('check_update sürümü yanlış döndürdü');

  // 1d) Güncelle butonuna tıklama: denetim biter, buton eski hâline döner
  // Açılıştaki otomatik denetim sürerken buton devre dışı olur; tıklamadan önce onu bekle.
  await page.waitForSelector('#updateBtn:not([disabled])', { timeout: 30000 });
  await page.click('#updateBtn');
  const updClick = await waitFor(async () => {
    const s = await page.evaluate(() => ({
      status: document.getElementById('status').textContent,
      btn: document.getElementById('updateBtn').textContent,
      disabled: document.getElementById('updateBtn').disabled,
    }));
    if (s.disabled) return null;
    const done = s.status.includes('En son sürümü') || s.status.includes('denetlenemedi') || s.status.includes('başarısız') || s.status.includes('indirilecek exe');
    return done ? s : null;
  }, 20000, 200);
  console.log('Güncelle tıklaması:', JSON.stringify(updClick));
  if (upd.ok && !updClick.status.includes('En son sürümü kullanıyorsun')) throw new Error('Güncelle butonu güncel mesajını göstermedi');
  if (updClick.btn !== '🔄 Güncelle') throw new Error('Güncelle butonu eski hâline dönmedi');

  // 2) PDF indir → yerel "Farklı Kaydet" penceresi (UI Automation ile doldurulur)
  const target = path.join(downloads, 'tauri_cikti.pdf');
  if (fs.existsSync(target)) fs.unlinkSync(target);
  await page.click('#download').catch(() => {});
  const saveScript = path.resolve('test/ui-save.ps1');
  const saveOut = execFileSync('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', saveScript, '-TargetPath', target, '-ProcessId', String(child.pid)], { encoding: 'utf8' }).trim();
  console.log('Kaydet penceresi:', saveOut.replace(/\r?\n/g, ' | '));
  if (!saveOut.includes('kaydet-tamam')) throw new Error('Kaydet penceresi doldurulamadı');
  if (!saveOut.includes('Baskı Düzenleyici ğüşiöç_baski.pdf')) {
    throw new Error('Kaydet penceresindeki önerilen Türkçe dosya adı bozuk');
  }
  await waitFor(() => fs.existsSync(target) && fs.statSync(target).size > 1000, 15000);
  const pdfHead = fs.readFileSync(target).subarray(0, 5).toString('latin1');
  console.log('Kaydedilen PDF:', fs.statSync(target).size, 'bayt, başlık:', pdfHead);
  if (pdfHead !== '%PDF-') throw new Error('Kaydedilen dosya PDF değil');

  // 3) Yazdır → WebView2 yazdırma önizlemesi açılmalı ("İptal" ile kapatılır)
  await page.click('#print');
  // Önizleme iframe'deki görseller yüklenince açılır; UIA betiği açılmasını bekler,
  // kısa bir nefes payı UI Automation ağacının tazelenmesine yardımcı olur.
  await new Promise((r) => setTimeout(r, 2000));
  const printScript = path.resolve('test/ui-print.ps1');
  const printRun = spawnSync('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', printScript, '-ProcessId', String(child.pid)], { encoding: 'utf8' });
  const printOut = (printRun.stdout || '').trim();
  console.log('Yazdırma önizlemesi:', printOut || `(çıktı yok, kod ${printRun.status})`);
  if (printRun.status !== 0 || printOut !== 'yazdir-tamam') {
    throw new Error(`Yazdırma önizlemesi açılmadı: ${printOut || printRun.stderr}`);
  }
  // Önizleme kapandıktan sonra arayüz hâlâ çalışıyor mu?
  await page.click('#cutMarks');
  const afterPrint = await page.evaluate(() => ({
    cutlines: document.querySelectorAll('.cutline').length,
    pageInfo: document.getElementById('pageInfo').textContent,
  }));
  console.log('Yazdırma sonrası UI:', JSON.stringify(afterPrint));
  if (afterPrint.cutlines !== 0) throw new Error('Önizleme sonrası arayüz beklenen durumda değil');

  console.log('JS hataları:', errors.length ? errors : 'yok');
  if (errors.length) failed = true;
} catch (e) {
  failed = true;
  console.error('TEST HATASI:', e.message);
} finally {
  try { await browser?.disconnect(); } catch { /* yoksay */ }
  try { child.kill(); } catch { /* yoksay */ }
}
if (failed) process.exitCode = 1;
