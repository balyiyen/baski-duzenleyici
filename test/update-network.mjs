// Gerçek ağ testi (isteğe bağlı): GitHub'daki en son sürümün exe asset'ini
// uygulamanın kendi güncelleyicisiyle indirir, SHA-256 doğrulamasını ve
// değiştirmeyi geçici bir klasörde dener. İnternet ve yayınlanmış bir sürüm gerekir.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawn, execFileSync } from 'node:child_process';
import puppeteer from 'puppeteer-core';

const srcExe = path.resolve('Baski-Duzenleyici.exe');
if (!fs.existsSync(srcExe)) { console.error('Önce npm.cmd run build:exe'); process.exit(1); }

const rel = await (await fetch('https://api.github.com/repos/balyiyen/baski-duzenleyici/releases/latest', {
  headers: { 'User-Agent': 'Baski-Duzenleyici-Test', Accept: 'application/vnd.github+json' },
})).json();
const exeAssets = (rel.assets || []).filter((a) => /^Baski-Duzenleyici.*\.exe$/i.test(a.name || ''));
const asset = exeAssets.find((a) => String(a.name).toLowerCase().includes(String(rel.tag_name || '').toLowerCase())) || exeAssets[0];
if (!asset?.browser_download_url || !String(asset.digest || '').startsWith('sha256:')) {
  console.error('Son sürümde exe asset/SHA-256 bulunamadı'); process.exit(1);
}
const expected = asset.digest.slice('sha256:'.length);
console.log('Son sürüm:', rel.tag_name, 'exe:', asset.size, 'bayt');

const runDir = path.join(os.tmpdir(), 'opencode', `baski-update-net-${Date.now()}`);
fs.mkdirSync(runDir, { recursive: true });
const appExe = path.join(runDir, 'Baski-Duzenleyici.exe');
const staged = `${appExe}.update`;
const old = `${appExe}.old`;
const profile = path.join(runDir, 'profile');
const port = 9335;
const psQuote = (s) => s.replace(/'/g, "''");
const ps = (command) => execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', command], { encoding: 'utf8' }).trim();
const pidsOf = (file) => ps(`Get-CimInstance Win32_Process -Filter "Name='Baski-Duzenleyici.exe'" | Where-Object { $_.ExecutablePath -eq '${psQuote(file)}' } | ForEach-Object { $_.ProcessId }`).split(/\s+/).filter(Boolean).map(Number);
const sha256 = (buf) => crypto.createHash('sha256').update(buf).digest('hex');

async function waitFor(fn, timeout = 30000, step = 300) {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    try { const v = await fn(); if (v) return v; } catch { /* devam */ }
    await new Promise((r) => setTimeout(r, step));
  }
  throw new Error('zaman aşımı');
}

fs.writeFileSync(appExe, fs.readFileSync(srcExe));
let child;
let browser;
let failed = false;
try {
  child = spawn(appExe, [], {
    env: { ...process.env, WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: `--remote-debugging-port=${port}`, WEBVIEW2_USER_DATA_FOLDER: profile },
    stdio: 'ignore',
  });
  const oldPid = child.pid;
  await waitFor(async () => (await fetch(`http://127.0.0.1:${port}/json/version`)).ok, 45000);
  browser = await puppeteer.connect({ browserURL: `http://127.0.0.1:${port}` });
  const pages = await browser.pages();
  const page = pages.find((p) => !p.url().startsWith('devtools://')) || pages[0];
  await page.waitForSelector('#file', { timeout: 30000 });
  await waitFor(() => page.evaluate(() => !document.getElementById('updateBox').hidden), 15000);

  // Yanlış özet reddedilmeli ve geride .update bırakmamalı
  const bad = await page.evaluate(async ({ url }) => {
    try { await window.__TAURI_INTERNALS__.invoke('download_update', { url, digest: 'sha256:' + '0'.repeat(64) }); return 'ok'; }
    catch (e) { return 'reddedildi: ' + String(e); }
  }, { url: asset.browser_download_url });
  console.log('Yanlış özet:', bad);
  if (!bad.startsWith('reddedildi')) throw new Error('Yanlış SHA-256 kabul edildi');
  if (fs.existsSync(staged)) throw new Error('Yanlış özet sonrası .update kaldı');

  const dl = await page.evaluate(async ({ url, digest }) => {
    try { await window.__TAURI_INTERNALS__.invoke('download_update', { url, digest }); return 'ok'; }
    catch (e) { return 'HATA: ' + String(e); }
  }, { url: asset.browser_download_url, digest: asset.digest });
  console.log('download_update:', dl);
  if (dl !== 'ok') throw new Error('İndirme başarısız: ' + dl);
  if (!fs.existsSync(staged)) throw new Error('.update dosyası yazılmadı');
  const got = sha256(fs.readFileSync(staged));
  console.log('İndirilen SHA-256:', got.slice(0, 16) + '…', got === expected ? '(eşleşti)' : '(FARKLI)');
  if (got !== expected) throw new Error('İndirilen dosya SHA-256 tutmuyor');

  const res = await page.evaluate(async () => {
    try { await window.__TAURI_INTERNALS__.invoke('apply_update', {}); return 'ok'; }
    catch (e) { return 'HATA: ' + String(e); }
  }).catch((e) => 'kapandı: ' + e.message.split('\n')[0]);
  console.log('apply_update:', res);
  await waitFor(() => child.exitCode !== null || child.signalCode !== null, 15000);
  await waitFor(() => fs.existsSync(appExe) && sha256(fs.readFileSync(appExe)) === expected, 10000, 200);
  console.log('Yerleşen exe yayınlanan sürümle aynı (SHA-256 eşleşti)');
  await waitFor(() => pidsOf(appExe).some((p) => p !== oldPid), 20000);
  console.log('Yeni sürüm süreci başladı');
  await waitFor(() => !fs.existsSync(old), 30000, 400);
  console.log('Eski sürüm yedeği (.old) temizlendi');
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
  try {
    ps(`Start-Sleep -Milliseconds 600; Add-Type -AssemblyName Microsoft.VisualBasic; [Microsoft.VisualBasic.FileIO.FileSystem]::DeleteDirectory('${psQuote(runDir)}', 'OnlyErrorDialogs', 'SendToRecycleBin')`);
  } catch { /* yoksay */ }
}
if (failed) process.exitCode = 1;
