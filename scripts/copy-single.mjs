import fs from 'node:fs';
import path from 'node:path';

const src = path.resolve('dist/Baski-Duzenleyici.html');
const dest = path.resolve('Baski-Duzenleyici.html');
const tauriIndex = path.resolve('dist/index.html');
if (!fs.existsSync(src)) throw new Error(`Çıktı bulunamadı: ${src}`);
fs.copyFileSync(src, dest);
// Tauri derlemesi frontendDist kökünde index.html bekler
fs.copyFileSync(src, tauriIndex);
console.log(`Tek dosya hazır: ${dest} (${(fs.statSync(dest).size / 1024 / 1024).toFixed(2)} MB)`);
