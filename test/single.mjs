import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import puppeteer from 'puppeteer-core';
import { writeFixturePdf } from './fixture.mjs';

const edge = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const pdf = await writeFixturePdf(path.resolve('test/fixture.pdf'));
const downloads = path.resolve('test/downloads');
fs.mkdirSync(downloads, { recursive: true });
for (const f of fs.readdirSync(downloads)) fs.unlinkSync(path.join(downloads, f));
const single = path.resolve('Baski-Duzenleyici.html');
if (!fs.existsSync(single)) { console.error('Önce npm.cmd run build'); process.exit(1); }

const browser = await puppeteer.launch({
  executablePath: edge,
  headless: true,
  args: ['--no-sandbox', '--disable-gpu', '--window-size=1500,950', '--allow-file-access-from-files'],
});
const page = await browser.newPage();
await page.setViewport({ width: 1500, height: 950 });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });

await page.goto(pathToFileURL(single).href, { waitUntil: 'load' });
await page.waitForSelector('#file');

// 1) PDF yükle (worker blob URL ile file:// üzerinde çalışmalı)
const input = await page.$('#file');
await input.uploadFile(pdf);
await page.waitForSelector('.paper .item', { timeout: 30000 });
await page.waitForFunction(() => document.querySelectorAll('.file-item').length === 1);

async function set(id, value) {
  await page.$eval('#' + id, (el, v) => {
    el.value = v;
    el.dispatchEvent(new Event('input', { bubbles: true }));
  }, String(value));
}

// 2) Elle mm ölçek + döndürme + kopya
await page.select('#scaleMode', 'manual');
await set('manualW', 80);
await set('manualH', 100);
await page.click('#rotate button[data-deg="90"]');
await set('copies', 4);
await new Promise((r) => setTimeout(r, 100));
const state = await page.evaluate(() => ({
  items: document.querySelectorAll('.paper .item').length,
  pageInfo: document.getElementById('pageInfo').textContent,
  tileInfo: document.getElementById('tileInfo').textContent,
  rotated: !!document.querySelector('.paper .item img')?.style.transform.includes('rotate(90deg)'),
}));
console.log('Tek dosya durumu:', JSON.stringify(state));

// 3) Geri al
await page.click('#undo');
const afterUndo = await page.evaluate(() => document.querySelectorAll('.paper .item').length);
console.log('Geri al sonrası kopya düğümü:', afterUndo);

// 4) Kesim çizgileri
await page.click('#cutMarks');
const cuts = await page.evaluate(() => document.querySelectorAll('.paper .cutline').length);
console.log('Kesim çizgisi:', cuts);

// 5) PDF indir
const client = await page.createCDPSession();
await client.send('Page.setDownloadBehavior', { behavior: 'allow', downloadPath: downloads });
await page.click('#download');
let files = [];
for (let i = 0; i < 60; i++) {
  await new Promise((r) => setTimeout(r, 250));
  files = fs.readdirSync(downloads).filter((f) => f.endsWith('.pdf'));
  if (files.length) break;
}
console.log('İndirilen:', files, files.length ? fs.statSync(path.join(downloads, files[0])).size : 0, 'bayt');
console.log('JS hataları:', errors.length ? errors : 'yok');
await browser.close();
if (!files.length || errors.length || state.items !== 4 || !state.rotated || afterUndo !== 1) process.exitCode = 1;
