import fs from 'node:fs';
import path from 'node:path';

const candidates = [
  path.resolve('src-tauri/target/release/baski-duzenleyici.exe'),
  path.resolve('src-tauri/target/release/Baski-Duzenleyici.exe'),
];
const src = candidates.find((p) => fs.existsSync(p));
if (!src) throw new Error(`Derlenmiş exe bulunamadı: ${candidates.join(', ')}`);
const dest = path.resolve('Baski-Duzenleyici.exe');
fs.copyFileSync(src, dest);
console.log(`Tek dosya exe hazır: ${dest} (${(fs.statSync(dest).size / 1024 / 1024).toFixed(2)} MB)`);
