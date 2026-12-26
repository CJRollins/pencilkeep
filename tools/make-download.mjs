// Packs the tabletop into pencilkeep.zip, which the front page's Download button serves. Run it with: npm run download
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { ROOT } from './browser.mjs';
const page = fs.readFileSync(path.join(ROOT, 'play.html'), 'utf8');
export const FILES = [...new Set(['play.html', ...[...page.matchAll(/(?:src|href)="([^":]+)"/g), ...page.matchAll(/url\(([^)]+)\)/g)].map(m => m[1]), 'fonts/OFL-CabinSketch.txt', 'fonts/OFL-PatrickHand.txt', 'LICENSE', 'CREDITS.md'])];
const parts = [], index = []; let at = 0;
for (const f of FILES) {
  const data = fs.readFileSync(path.join(ROOT, f)), body = zlib.deflateRawSync(data, { level: 9 }), name = Buffer.from('pencilkeep/' + f), h = Buffer.alloc(26);
  h.writeUInt16LE(20, 0); h.writeUInt16LE(0x800, 2); h.writeUInt16LE(8, 4); h.writeUInt16LE(0, 6); h.writeUInt16LE(0x21, 8); // a fixed date, so the same files always make the same ZIP
  h.writeUInt32LE(zlib.crc32(data), 10); h.writeUInt32LE(body.length, 14); h.writeUInt32LE(data.length, 18); h.writeUInt16LE(name.length, 22);
  const entry = Buffer.concat([Buffer.from('PK\x03\x04'), h, name, body]), tail = Buffer.alloc(14); tail.writeUInt32LE(at, 10);
  index.push(Buffer.concat([Buffer.from('PK\x01\x02\x14\x00'), h, tail, name])); parts.push(entry); at += entry.length;
}
const list = Buffer.concat(index), end = Buffer.alloc(18); end.writeUInt16LE(FILES.length, 4); end.writeUInt16LE(FILES.length, 6); end.writeUInt32LE(list.length, 8); end.writeUInt32LE(at, 12);
fs.writeFileSync(path.join(ROOT, 'pencilkeep.zip'), Buffer.concat([...parts, list, Buffer.from('PK\x05\x06'), end]));
console.log(`Packed ${FILES.length} files, ${Math.round((at + list.length + 22) / 1024)} KB.`);
