// Gathers only what the website needs into site/, with a fresh download ZIP. Run it with: npm run site
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from './browser.mjs';
import { FILES } from './make-download.mjs'; // loading this also packs the ZIP
const page = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const wanted = [...page.matchAll(/(?:src|href)="([^":]+)"/g), ...page.matchAll(/url\(([^)]+)\)/g)].map(m => m[1]);
const all = [...new Set(['index.html', ...wanted, ...FILES])];
for (const f of all) { const to = path.join(ROOT, 'site', f); fs.mkdirSync(path.dirname(to), { recursive: true }); fs.copyFileSync(path.join(ROOT, f), to); }
console.log(`Copied ${all.length} files to site/.`);
