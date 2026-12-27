import fs from 'node:fs';
import path from 'node:path';
import puppeteer from 'puppeteer-core';
import { PDFDocument, rgb, StandardFonts } from 'pdf-lib';

const edge = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const out = path.resolve('docs/ekran.png');

// Örnek etiket: 100 × 150 mm
const MM = 72 / 25.4;
const pdf = await PDFDocument.create();
const page = pdf.addPage([100 * MM, 150 * MM]);
const font = await pdf.embedFont(StandardFonts.HelveticaBold);
page.drawRectangle({ x: 0, y: 0, width: 100 * MM, height: 150 * MM, color: rgb(1, 1, 1) });
page.drawRectangle({ x: 6 * MM, y: 6 * MM, width: 88 * MM, height: 138 * MM, borderColor: rgb(0.18, 0.2, 0.25), borderWidth: 1.2 });
page.drawRectangle({ x: 6 * MM, y: 112 * MM, width: 88 * MM, height: 32 * MM, color: rgb(0.18, 0.4, 0.85) });
page.drawText('KARGO ETIKETI', { x: 12 * MM, y: 126 * MM, size: 20, font, color: rgb(1, 1, 1) });
page.drawText('ALICI: AYSE YILMAZ', { x: 10 * MM, y: 96 * MM, size: 10, font, color: rgb(0.1, 0.1, 0.15) });
page.drawText('ISTANBUL / KADIKOY', { x: 10 * MM, y: 86 * MM, size: 10, font, color: rgb(0.1, 0.1, 0.15) });
await pdf.drawText && null;
const barcodeX = 12 * MM;
for (let i = 0; i < 34; i++) {
  const w = (i % 3 === 0 ? 2.2 : 0.8) * (MM / 2.4);
  page.drawRectangle({ x: barcodeX + i * 2.1 * MM / 2.4, y: 24 * MM, width: w, height: 34 * MM, color: rgb(0.05, 0.05, 0.08) });
}
page.drawText('TRK-0042-1987-5531', { x: 14 * MM, y: 14 * MM, size: 9, font, color: rgb(0.2, 0.2, 0.25) });
const fixture = path.resolve('test/label.pdf');
fs.mkdirSync(path.dirname(fixture), { recursive: true });
fs.writeFileSync(fixture, await pdf.save());

const browser = await puppeteer.launch({
  executablePath: edge,
  headless: true,
  args: ['--no-sandbox', '--disable-gpu', '--window-size=1500,950'],
});
const page2 = await browser.newPage();
await page2.setViewport({ width: 1500, height: 950 });
await page2.goto('http://127.0.0.1:5173/', { waitUntil: 'networkidle0' });
await page2.click('[data-lang-btn="tr"]');
const input = await page2.$('#file');
await input.uploadFile(fixture);
await page2.waitForSelector('.paper .item', { timeout: 30000 });
await page2.waitForFunction(() => document.querySelectorAll('.file-item').length === 1);

async function set(id, value) {
  await page2.$eval('#' + id, (el, v) => {
    el.value = v;
    el.dispatchEvent(new Event('input', { bubbles: true }));
  }, String(value));
}
await page2.select('#scaleMode', 'manual');
await set('manualW', 80);
await set('manualH', 100);
await page2.select('#zoom', 'fit');
await set('copies', 6);
await page2.click('#cutMarks');
await new Promise((r) => setTimeout(r, 500));
await page2.screenshot({ path: out });
console.log('Ekran görüntüsü:', out, fs.statSync(out).size, 'bayt');
await browser.close();
