// Saving to a file, opening it again and autosave, offline in a real browser.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { openTable, sleep } from '../tools/browser.mjs';

const ALL = `JSON.stringify(['map', 'tokens', 'ink', 'props', 'world', 'scenes'].map(c => [...vtt.A[c]].filter(d => d[0] !== 'here').sort((a, b) => a[0] < b[0] ? -1 : 1)))`;
test('saving and opening', { timeout: 60000 }, async t => {
  const p = await openTable(); t.after(p.close); const sheet = () => p.run(`document.getElementById('sheets').click()`);
  assert.equal(await p.run(`document.fonts.ready.then(() => [...new Set([...document.fonts].filter(f => f.status === 'loaded').map(f => f.family.replace(/"/g, '')))].sort().join())`), 'Cabin Sketch,Patrick Hand');
  await p.run(`vtt.setTok(vtt.tokens[0].id, { x: 12, z: 16, name: 'Łucja' }); vtt.change([['props', 'A', { name: 'Test', parts: '[{"k":"b"}]', way: 1 }], ['scenes', 'mtest1', { name: 'Second map' }], ['map', 'mtest1~b0', { d: '10.0'.repeat(96) }]])`);
  const was = await p.run(ALL); await sheet(); await p.press('Save to a file');
  let file; for (let i = 0; i < 100 && !file; i++) { await sleep(50); file = fs.readdirSync(p.downloads).find(f => f.endsWith('.json')); }
  assert.match(file || '', /^pencilkeep-\d{4}-\d\d-\d\d\.json$/); await sleep(200);
  const saved = path.join(p.downloads, file), text = fs.readFileSync(saved, 'utf8'); assert.ok(text.includes('"app":"pencilkeep"'));
  fs.writeFileSync(saved, text.replace('"app":"pencilkeep"', '"app":"graph-paper-tabletop"')); // files saved under the first name must still open
  await sheet(); await p.press('Temple'); assert.notEqual(await p.run(ALL), was);
  await sheet(); await p.choose('#file', path.join(p.downloads, file)); await p.until(`document.getElementById('toast').textContent.startsWith('File opened')`); assert.equal(await p.run(ALL), was, 'the file brings everything back');
  await p.run(`vtt.setTok(vtt.tokens[0].id, { name: 'Last second' })`); await p.load(); assert.ok(await p.run(`vtt.tokens.some(t => t.name === 'Last second')`), 'an edit right before closing is kept');
  await p.run(`Storage.prototype.setItem = () => { throw Error('full'); }; vtt.setTok(vtt.tokens[0].id, { hp: 3 })`); await p.until(`document.getElementById('status').textContent.startsWith('Not saved')`);
  assert.deepEqual(p.online, []); assert.deepEqual(p.errors, []);
});
