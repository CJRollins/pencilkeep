// The download has to work on its own, so every file the page asks for must be here.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from '../tools/browser.mjs';

for (const name of ['index.html', 'play.html']) test(`${name} only loads files that come with it`, () => {
  const page = fs.readFileSync(path.join(ROOT, name), 'utf8'), wanted = [...page.matchAll(/<(?:script|img|link)[^>]*?(?:src|href)="([^"]+)"/g), ...page.matchAll(/url\(([^)]+)\)/g)].map(m => m[1].replace(/["']/g, ''));
  assert.ok(wanted.length > 5); for (const f of wanted) { assert.doesNotMatch(f, /^(https?:)?\/\//); assert.ok(fs.existsSync(path.join(ROOT, f)), f); }
});
test('the download holds everything the tabletop needs', async () => {
  const { FILES } = await import('../tools/make-download.mjs'), zip = fs.readFileSync(path.join(ROOT, 'pencilkeep.zip'));
  for (const f of ['play.html', 'app.js', 'engine.js', 'art.js', 'props.js', 'rules.js', 'maps.js', 'world.js', 'icon.svg', 'fonts/patrick-hand.woff2', 'LICENSE', 'CREDITS.md']) assert.ok(FILES.includes(f) && zip.includes('pencilkeep/' + f), f);
});
test('licences and credits are included', () => {
  for (const f of ['LICENSE', 'CREDITS.md', 'fonts/OFL-CabinSketch.txt', 'fonts/OFL-PatrickHand.txt']) assert.ok(fs.existsSync(path.join(ROOT, f)), f);
  assert.match(fs.readFileSync(path.join(ROOT, 'app.js'), 'utf8'), /System Reference Document 5\.2\.1/);
});
test('links in the guides point at real files', () => {
  for (const doc of ['README.md', 'DESIGN.md', 'CONTRIBUTING.md', 'CREDITS.md']) for (const [, to] of fs.readFileSync(path.join(ROOT, doc), 'utf8').matchAll(/\]\((?!https?:)([^)#]+)(?:#[^)]*)?\)/g)) assert.ok(fs.existsSync(path.join(ROOT, to)), `${doc}: ${to}`);
});
