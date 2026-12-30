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

// 0) Tek dosyada metin ekleme (boş sayfa), Türkçe karakterler ve PDF
await page.click('#addText');
const pBox = await (await page.$('#paper')).boundingBox();
await page.mouse.click(pBox.x + pBox.width / 2, pBox.y + pBox.height / 2);
await page.waitForSelector('.paper .item.text-item', { timeout: 5000 });
await page.$eval('#textContent', (el) => {
  el.value = 'Şğüöç İı\nİkinci satır';
  el.dispatchEvent(new Event('input', { bubbles: true }));
});
await page.$eval('#textSize', (el) => {
  el.value = '20';
  el.dispatchEvent(new Event('input', { bubbles: true }));
});
await page.click('#textBold');
await page.select('#textAlign', 'center');
await page.click('#rotate button[data-deg="90"]');
const textState = await page.evaluate(() => ({
  items: document.querySelectorAll('.paper .item.text-item').length,
  rotated: !!document.querySelector('.paper .item.text-item .text-view')?.style.transform.includes('rotate(90deg)'),
  text: document.querySelector('.paper .item.text-item .text-lines')?.textContent,
  controlsVisible: !document.getElementById('textControls').hidden,
  cropHidden: document.getElementById('cropSection').hidden,
}));
console.log('Tek dosya metin:', JSON.stringify(textState));
if (textState.items !== 1 || !textState.rotated || !textState.text.startsWith('Şğüöç İı') ||
  !textState.controlsVisible || !textState.cropHidden) {
  errors.push('Tek dosyada metin öğesi hatalı');
}
const client0 = await page.createCDPSession();
await client0.send('Page.setDownloadBehavior', { behavior: 'allow', downloadPath: downloads });
await page.click('#download');
let textFiles = [];
for (let i = 0; i < 40; i++) {
  await new Promise((r) => setTimeout(r, 250));
  textFiles = fs.readdirSync(downloads).filter((f) => f.endsWith('.pdf'));
  if (textFiles.length) break;
}
console.log('Tek dosya metinli PDF:', textFiles, textFiles.length ? fs.statSync(path.join(downloads, textFiles[0])).size : 0, 'bayt');
if (!textFiles.length || fs.statSync(path.join(downloads, textFiles[0])).size < 1000) {
  errors.push('Tek dosyada metinli PDF indirilemedi');
}
for (const f of fs.readdirSync(downloads)) fs.unlinkSync(path.join(downloads, f));
await page.click('#textDelete');
await page.waitForFunction(() => document.querySelectorAll('.paper .item').length === 0);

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
  rotated: !!document.querySelector('.paper .item .crop-view')?.style.transform.includes('rotate(90deg)'),
  updateHidden: document.getElementById('updateBox').hidden,
  langRight: Math.round(window.innerWidth - document.querySelector('.lang-switch').getBoundingClientRect().right),
  headerH: Math.round(document.querySelector('header').getBoundingClientRect().height),
}));
console.log('Tek dosya durumu:', JSON.stringify(state));
if (!state.updateHidden) errors.push('Güncelleme kutusu HTML sürümünde görünür olmamalı');
if (state.langRight < 0 || state.langRight > 40) errors.push('Dil seçici sağ üstte değil');
if (state.headerH > 70) errors.push('Başlık beklenenden yüksek (satır kaydı olabilir)');

// 3) Geri al
await page.click('#undo');
const afterUndo = await page.evaluate(() => document.querySelectorAll('.paper .item').length);
console.log('Geri al sonrası kopya düğümü:', afterUndo);

// 4) Kesim çizgileri
await page.click('#cutMarks');
const cuts = await page.evaluate(() => document.querySelectorAll('.paper .cutline').length);
console.log('Kesim çizgisi:', cuts);

// 5) Kırpma: seçili öğeyi %50 kırp, geri al / yinele / sıfırla
async function itemBox() {
  return page.evaluate(() => {
    const it = document.querySelector('.paper .item');
    const img = document.querySelector('.paper .item .crop-view img');
    return {
      w: Math.round(it.offsetWidth),
      h: Math.round(it.offsetHeight),
      imgW: img ? img.style.width : null,
      imgLeft: img ? img.style.left : null,
    };
  });
}
async function dragCropToHalf() {
  await page.click('#cropStart');
  await page.waitForSelector('.paper .crop-editor .crop-sel', { timeout: 5000 });
  const box = await (await page.$('.paper .crop-editor .crop-sel')).boundingBox();
  await page.mouse.move(box.x + box.width - 1, box.y + box.height - 1);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 6 });
  await page.mouse.up();
  await page.click('#cropApply');
  await page.waitForSelector('.paper .crop-editor', { hidden: true, timeout: 5000 });
  await new Promise((r) => setTimeout(r, 150));
}
const cropBefore = await itemBox();
await dragCropToHalf();
const cropAfter = await itemBox();
console.log('Kırpma:', JSON.stringify(cropBefore), '->', JSON.stringify(cropAfter));
await page.click('#undo');
const cropUndo = await itemBox();
await page.click('#redo');
const cropRedo = await itemBox();
await page.click('#cropReset');
const cropReset = await itemBox();
console.log('Kırpma geri al/yinele/sıfırla:', JSON.stringify(cropUndo), JSON.stringify(cropRedo), JSON.stringify(cropReset));
await dragCropToHalf();
const cropFinal = await itemBox();
console.log('Kırpma (PDF öncesi):', JSON.stringify(cropFinal));

// 6) PDF indir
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
const cropOk = cropAfter.w < cropBefore.w * 0.6 && cropAfter.h < cropBefore.h * 0.6 &&
  cropAfter.imgW && parseFloat(cropAfter.imgW) > 190 &&
  cropUndo.w === cropBefore.w && cropUndo.h === cropBefore.h &&
  cropRedo.w === cropAfter.w && cropRedo.h === cropAfter.h &&
  cropReset.w === cropBefore.w && cropReset.h === cropBefore.h &&
  cropFinal.w === cropAfter.w && cropFinal.h === cropAfter.h;
console.log('Kırpma testi:', cropOk ? 'tamam' : 'HATA');
if (!files.length || errors.length || state.items !== 4 || !state.rotated || afterUndo !== 1 || !cropOk) process.exitCode = 1;
