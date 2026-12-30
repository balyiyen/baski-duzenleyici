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

// 0) Boş sayfaya metin ekleme, biçimlendirme, taşıma, geri al/yinele, silme, PDF
await page.click('#addText');
await page.keyboard.press('Escape');
const placeCancel = await page.evaluate(() => ({
  active: document.getElementById('addText').classList.contains('active'),
  placing: document.getElementById('paper').classList.contains('placing'),
}));
console.log('Metin yerleştirme iptali:', JSON.stringify(placeCancel));
if (placeCancel.active || placeCancel.placing) errors.push('Esc metin yerleştirmeyi iptal etmedi');

await page.click('#addText');
const placing = await page.evaluate(() => ({
  active: document.getElementById('addText').classList.contains('active'),
  paperPlacing: document.getElementById('paper').classList.contains('placing'),
  hintHidden: document.getElementById('textPlaceHint').hidden,
  hint: document.getElementById('textPlaceHint').textContent,
  status: document.getElementById('status').textContent,
}));
console.log('Metin yerleştirme modu:', JSON.stringify(placing));
if (!placing.active || !placing.paperPlacing || placing.hintHidden) errors.push('Metin yerleştirme modu açılmadı');
const paperBox = await (await page.$('#paper')).boundingBox();
await page.mouse.click(paperBox.x + paperBox.width / 2, paperBox.y + paperBox.height / 2);
await page.waitForSelector('.paper .item.text-item', { timeout: 5000 });
const textAdded = await page.evaluate(() => {
  const it = document.querySelector('.paper .item.text-item');
  const lines = it.querySelector('.text-lines');
  return {
    count: document.querySelectorAll('.paper .item').length,
    files: document.querySelectorAll('.file-item').length,
    fileIcon: document.querySelector('.file-item .t-ico')?.textContent,
    controlsHidden: document.getElementById('textControls').hidden,
    text: lines?.textContent,
    placingAfter: document.getElementById('paper').classList.contains('placing'),
  };
});
console.log('Metin eklendi:', JSON.stringify(textAdded));
if (textAdded.count !== 1 || textAdded.files !== 1 || textAdded.fileIcon !== 'T' ||
  textAdded.controlsHidden || textAdded.text !== 'Metin' || textAdded.placingAfter) {
  errors.push('Metin ekleme sonucu beklenen değil');
}

await page.$eval('#textContent', (el) => {
  el.value = 'Merhaba Dünya';
  el.dispatchEvent(new Event('input', { bubbles: true }));
});
await page.$eval('#textSize', (el) => {
  el.value = '24';
  el.dispatchEvent(new Event('input', { bubbles: true }));
});
await page.click('#textBold');
await page.click('#textItalic');
await page.$eval('#textColor', (el) => {
  el.value = '#ff0000';
  el.dispatchEvent(new Event('input', { bubbles: true }));
});
await page.select('#textAlign', 'center');
const formatted = await page.evaluate(() => {
  const lines = document.querySelector('.paper .item.text-item .text-lines');
  const st = getComputedStyle(lines);
  return {
    text: lines.textContent,
    weight: st.fontWeight,
    style: st.fontStyle,
    color: st.color,
    align: st.textAlign,
    sizePx: parseFloat(st.fontSize),
    fileText: document.querySelector('.file-item .nm').textContent,
  };
});
console.log('Metin biçimi:', JSON.stringify(formatted));
if (formatted.text !== 'Merhaba Dünya' || Number(formatted.weight) !== 700 || formatted.style !== 'italic' ||
  formatted.color !== 'rgb(255, 0, 0)' || formatted.align !== 'center' ||
  !(formatted.sizePx > 31 && formatted.sizePx < 33) || formatted.fileText !== 'Merhaba Dünya') {
  errors.push('Metin biçimlendirme hatalı');
}

// Metin düzenleme geri al/yinele
await page.$eval('#textContent', (el) => {
  el.value = 'İkinci satır\nAlt satır';
  el.dispatchEvent(new Event('input', { bubbles: true }));
});
await page.click('#undo');
const textUndo = await page.$eval('.paper .item.text-item .text-lines', (el) => el.textContent);
await page.click('#redo');
const textRedo = await page.$eval('.paper .item.text-item .text-lines', (el) => el.textContent);
console.log('Metin geri al/yinele:', JSON.stringify([textUndo, textRedo]));
if (textUndo !== 'Merhaba Dünya' || textRedo !== 'İkinci satır\nAlt satır') errors.push('Metin geri al/yinele hatalı');

// Metin taşıma
const dragBefore = await page.$eval('#posX', (el) => Number(el.value));
const textBox = await (await page.$('.paper .item.text-item')).boundingBox();
await page.mouse.move(textBox.x + textBox.width / 2, textBox.y + textBox.height / 2);
await page.mouse.down();
await page.mouse.move(textBox.x + textBox.width / 2 + 60, textBox.y + textBox.height / 2, { steps: 5 });
await page.mouse.up();
const dragAfter = await page.$eval('#posX', (el) => Number(el.value));
console.log('Metin sürükleme X:', dragBefore, '->', dragAfter);
if (!(dragAfter > dragBefore + 10)) errors.push('Metin sürüklenemedi');

// Metinli PDF indir (boş sayfaya sadece metin)
const clientText = await page.createCDPSession();
await clientText.send('Page.setDownloadBehavior', { behavior: 'allow', downloadPath: downloads });
await page.click('#download');
let textPdf = [];
for (let i = 0; i < 40; i++) {
  await new Promise((r) => setTimeout(r, 250));
  textPdf = fs.readdirSync(downloads).filter((f) => f.endsWith('.pdf'));
  if (textPdf.length) break;
}
const textPdfSize = textPdf.length ? fs.statSync(path.join(downloads, textPdf[0])).size : 0;
console.log('Metinli PDF:', textPdf, textPdfSize, 'bayt');
if (!textPdf.length || textPdfSize < 1000) errors.push('Metinli PDF indirilemedi');
for (const f of fs.readdirSync(downloads)) fs.unlinkSync(path.join(downloads, f));

// Metni sil, geri al, tekrar sil
await page.click('#textDelete');
const deleted = await page.evaluate(() => ({
  items: document.querySelectorAll('.paper .item').length,
  files: document.querySelectorAll('.file-item').length,
  controlsHidden: document.getElementById('textControls').hidden,
}));
console.log('Metin silindi:', JSON.stringify(deleted));
if (deleted.items !== 0 || deleted.files !== 0 || !deleted.controlsHidden) errors.push('Metin silme hatalı');
await page.click('#undo');
const restored = await page.evaluate(() => ({
  items: document.querySelectorAll('.paper .item.text-item').length,
  controlsHidden: document.getElementById('textControls').hidden,
}));
console.log('Metin geri alındı:', JSON.stringify(restored));
if (restored.items !== 1 || restored.controlsHidden) errors.push('Metin silme geri alınamadı');
await page.click('#textDelete');
await page.waitForFunction(() => document.querySelectorAll('.paper .item').length === 0);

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
