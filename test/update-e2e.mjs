// Güncelleme değiştirme (swap) testi: exe'yi geçici bir klasöre kopyalar,
// yanına sahte `.update` koyar ve `apply_update`'in çalışan exe'yi yedekleyip
// yenisiyle değiştirdiğini, yeni sürecin açılıp eski dosyayı temizlediğini doğrular.
// Ağa çıkmaz, kullanıcının gerçek Baski-Duzenleyici.exe'sine dokunmaz.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, execFileSync } from 'node:child_process';
import puppeteer from 'puppeteer-core';

const srcExe = path.resolve('Baski-Duzenleyici.exe');
if (!fs.existsSync(srcExe)) { console.error('Önce npm.cmd run build:exe'); process.exit(1); }

const MARKER = Buffer.from('BASKIDUZENLEYICI-UPDATE-TEST');
const runDir = path.join(os.tmpdir(), 'opencode', `baski-update-test-${Date.now()}`);
fs.mkdirSync(runDir, { recursive: true });
const appExe = path.join(runDir, 'Baski-Duzenleyici.exe');
const staged = `${appExe}.update`;
const old = `${appExe}.old`;
const profile = path.join(runDir, 'profile');
const port = 9334;
const psQuote = (s) => s.replace(/'/g, "''");

function ps(command) {
  return execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', command], { encoding: 'utf8' }).trim();
}
function pidsOf(file) {
  const out = ps(`Get-CimInstance Win32_Process -Filter "Name='Baski-Duzenleyici.exe'" | Where-Object { $_.ExecutablePath -eq '${psQuote(file)}' } | ForEach-Object { $_.ProcessId }`);
  return out.split(/\s+/).filter(Boolean).map(Number);
}

async function waitFor(fn, timeout = 30000, step = 300) {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    try { const v = await fn(); if (v) return v; } catch { /* devam */ }
    await new Promise((r) => setTimeout(r, step));
  }
  throw new Error('zaman aşımı');
}

const exeBytes = fs.readFileSync(srcExe);
fs.writeFileSync(appExe, exeBytes);
// Sahte güncelleme dosyası uygulama açıldıktan SONRA yazılır; çünkü açılışta
// eski/yarım `.update` dosyaları temizlenir.

let child;
let browser;
let failed = false;
try {
  child = spawn(appExe, [], {
    env: {
      ...process.env,
      WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: `--remote-debugging-port=${port}`,
      WEBVIEW2_USER_DATA_FOLDER: profile,
    },
    stdio: 'ignore',
  });
  const oldPid = child.pid;

  await waitFor(async () => (await fetch(`http://127.0.0.1:${port}/json/version`)).ok, 45000);
  browser = await puppeteer.connect({ browserURL: `http://127.0.0.1:${port}` });
  const pages = await browser.pages();
  const page = pages.find((p) => !p.url().startsWith('devtools://')) || pages[0];
  await page.waitForSelector('#file', { timeout: 30000 });
  await waitFor(() => page.evaluate(() => !document.getElementById('updateBox').hidden), 15000);

  // Sahte güncelleme: geçerli PE + sonuna işaretçi (indirme sonrası içerik doğrulanabilsin)
  fs.writeFileSync(staged, Buffer.concat([exeBytes, MARKER]));

  // Uygulamayı kapatmadan güncellemeyi uygula; eski süreç çıkınca bağlantı kopar.
  const res = await page.evaluate(async () => {
    try {
      await window.__TAURI_INTERNALS__.invoke('apply_update', {});
      return 'ok';
    } catch (e) {
      return 'HATA: ' + String(e);
    }
  }).catch((e) => 'kapandı: ' + e.message.split('\n')[0]);
  console.log('apply_update:', res);

  await waitFor(() => child.exitCode !== null || child.signalCode !== null, 15000);
  console.log('Eski süreç kapandı, kod:', child.exitCode);

  // Yeni exe yerine konmuş olmalı (boyut + işaretçi)
  await waitFor(() => {
    const cur = fs.readFileSync(appExe);
    return cur.length === exeBytes.length + MARKER.length && cur.subarray(-MARKER.length).equals(MARKER);
  }, 10000, 200);
  console.log('Yeni exe yerleştirildi:', fs.statSync(appExe).size, 'bayt');

  // Yeni süreç başlamış olmalı (eski PID'den farklı)
  const newPid = await waitFor(() => {
    const pids = pidsOf(appExe).filter((p) => p !== oldPid);
    return pids.length ? pids[0] : null;
  }, 20000);
  console.log('Yeni süreç başladı, PID:', newPid, '(eski:', oldPid + ')');

  // Yeni süreç açılışta `.old` yedeğini temizlemeli
  await waitFor(() => !fs.existsSync(old), 30000, 400);
  console.log('Eski sürüm yedeği (.old) temizlendi');
  if (fs.existsSync(staged)) throw new Error('.update dosyası hâlâ duruyor');
} catch (e) {
  failed = true;
  console.error('TEST HATASI:', e.message);
} finally {
  try { await browser?.disconnect(); } catch { /* yoksay */ }
  try { if (child && child.exitCode === null) child.kill(); } catch { /* yoksay */ }
  try {
    const pids = pidsOf(appExe);
    if (pids.length) ps(`Stop-Process -Id ${pids.join(',')} -Force -ErrorAction SilentlyContinue`);
  } catch { /* yoksay */ }
  // Geçici test klasörünü çöp kutusuna taşı
  try {
    ps(`Start-Sleep -Milliseconds 600; Add-Type -AssemblyName Microsoft.VisualBasic; [Microsoft.VisualBasic.FileIO.FileSystem]::DeleteDirectory('${psQuote(runDir)}', 'OnlyErrorDialogs', 'SendToRecycleBin')`);
  } catch { /* yoksay */ }
}
if (failed) process.exitCode = 1;
