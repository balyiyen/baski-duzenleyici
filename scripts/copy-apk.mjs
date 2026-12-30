import fs from 'node:fs';
import path from 'node:path';

function findApk(dir) {
  if (!fs.existsSync(dir)) return [];
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...findApk(full));
    else if (entry.name.endsWith('-release.apk')) out.push(full);
  }
  return out;
}

const base = path.resolve('src-tauri/gen/android/app/build/outputs/apk');
const candidates = findApk(base);
if (!candidates.length) {
  throw new Error(`Derlenmiş release APK bulunamadı: ${base}`);
}
const src = candidates.find((p) => p.includes(`${path.sep}universal${path.sep}`)) ?? candidates[0];
const dest = path.resolve('Baski-Duzenleyici.apk');
fs.copyFileSync(src, dest);
console.log(`APK hazır: ${dest} (${(fs.statSync(dest).size / 1024 / 1024).toFixed(2)} MB)`);
console.log(`Kaynak: ${src}`);
