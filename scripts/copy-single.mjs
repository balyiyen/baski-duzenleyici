import fs from 'node:fs';
import path from 'node:path';

const src = path.resolve('dist/Baski-Duzenleyici.html');
const dest = path.resolve('Baski-Duzenleyici.html');
if (!fs.existsSync(src)) throw new Error(`Çıktı bulunamadı: ${src}`);
fs.copyFileSync(src, dest);
console.log(`Tek dosya hazır: ${dest} (${(fs.statSync(dest).size / 1024 / 1024).toFixed(2)} MB)`);
