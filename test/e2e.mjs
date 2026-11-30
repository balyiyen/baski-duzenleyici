import fs from 'node:fs';
import path from 'node:path';
import puppeteer from 'puppeteer-core';
import { writeFixturePdf } from './fixture.mjs';

const edge = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const pdf = await writeFixturePdf(path.resolve('test/fixture.pdf'));
const downloads = path.resolve('test/downloads');
fs.mkdirSync(downloads, { recursive: true });
for (const f of fs.readdirSync(downloads)) fs.unlinkSync(path.join(downloads, f));

const browser = await puppeteer.launch({
  executablePath: edge,
  headless: true,
  args: ['--no-sandbox', '--disable-gpu', '--window-size=1500,950'],
});
const page = await browser.newPage();
await page.setViewport({ width: 1500, height: 950 });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('response', (r) => { if (r.status() === 404) errors.push('404: ' + r.url()); });
page.on('console', (m) => { if (m.type() === 'error' && !m.text().includes('404')) errors.push(m.text()); });

await page.goto('http://127.0.0.1:5173/', { waitUntil: 'networkidle0' });

// 0) Dil seçici ve Telegram bağlantısı
await page.click('[data-lang-btn="tr"]');
const tr = await page.evaluate(() => ({
  lang: document.documentElement.lang,
  title: document.title,
  footer: document.querySelector('footer .telegram')?.href,
}));
console.log('TR:', JSON.stringify(tr));
await page.click('[data-lang-btn="en"]');
const en = await page.evaluate(() => ({
  lang: document.documentElement.lang,
  title: document.title,
  download: document.getElementById('download').textContent.trim(),
}));
console.log('EN:', JSON.stringify(en));
await page.click('[data-lang-btn="tr"]');

async function set(id, value) {
  await page.$eval('#' + id, (el, v) => {
    el.value = v;
    el.dispatchEvent(new Event('input', { bubbles: true }));
  }, String(value));
}

// 1) PDF yükle
const input = await page.$('#file');
await input.uploadFile(pdf);
await page.waitForSelector('.paper .item', { timeout: 30000 });
await page.waitForFunction(() => document.querySelectorAll('.file-item').length === 1);

const info = await page.evaluate(() => {
  const it = document.querySelector('.paper .item');
  const p = document.querySelector('.paper');
  return {
    files: document.querySelectorAll('.file-item').length,
    items: document.querySelectorAll('.paper .item').length,
    itemPx: [Math.round(it.offsetWidth), Math.round(it.offsetHeight)],
    paperPx: [Math.round(p.offsetWidth), Math.round(p.offsetHeight)],
    pageInfo: document.getElementById('pageInfo').textContent,
  };
});
console.log('Yükleme:', JSON.stringify(info));

// 2) Elle mm ölçek
await page.select('#scaleMode', 'manual');
await set('manualW', 80);
await set('manualH', 100);
const manual = await page.evaluate(() => {
  const it = document.querySelector('.paper .item');
  return [Math.round(it.offsetWidth), Math.round(it.offsetHeight)];
});
console.log('Elle 80x100 mm -> px:', manual);

// 3) İkinci dosya + combine
await (await page.$('#file')).uploadFile(pdf);
await page.waitForFunction(() => document.querySelectorAll('.file-item').length === 2);
await page.click('input[name=mode][value=combine]');
await page.waitForFunction(() => document.querySelectorAll('.paper .item').length === 2);
const comb = await page.evaluate(() => ({
  items: document.querySelectorAll('.paper .item').length,
  info: document.getElementById('pageInfo').textContent,
  gridVisible: !document.getElementById('gridSection').hidden,
  lefts: [...document.querySelectorAll('.paper .item')].map((x) => Math.round(x.offsetLeft)),
}));
console.log('Birleştirme:', JSON.stringify(comb));

// 4) Sürükleme
const before = await page.$eval('#posX', (e) => e.value);
const box = await (await page.$('.paper .item')).boundingBox();
await page.mouse.move(box.x + 10, box.y + 10);
await page.mouse.down();
await page.mouse.move(box.x + 60, box.y + 10, { steps: 5 });
await page.mouse.up();
const after = await page.$eval('#posX', (e) => e.value);
console.log('Sürükleme X:', before, '->', after);

// 5) PDF indir
const client = await page.createCDPSession();
await client.send('Page.setDownloadBehavior', { behavior: 'allow', downloadPath: downloads });
await page.click('#download');
let files = [];
for (let i = 0; i < 40; i++) {
  await new Promise((r) => setTimeout(r, 250));
  files = fs.readdirSync(downloads).filter((f) => f.endsWith('.pdf'));
  if (files.length) break;
}
console.log('İndirilen:', files, files.length ? fs.statSync(path.join(downloads, files[0])).size : 0, 'bayt');
console.log('JS hataları:', errors.length ? errors : 'yok');

await browser.close();
if (!files.length || errors.length) process.exitCode = 1;
