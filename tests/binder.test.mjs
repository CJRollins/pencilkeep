// Writing an adventure, linking scenes to maps, undo, saving and Player view, offline in a real browser.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { openTable, sleep } from '../tools/browser.mjs';

test('adventure binder', { timeout: 60000 }, async t => {
  const p = await openTable(); t.after(p.close); const get = async code => JSON.parse(await p.run(`JSON.stringify(${code})`)), click = id => p.run(`document.getElementById('${id}').click()`), press = text => p.press(text, '#binder .page'), toast = () => p.run(`document.getElementById('toast').textContent`);
  const type = async (id, text) => { await p.run(`(e => { e.focus(); e.select(); })(document.getElementById('${id}'))`); await p.send('Input.insertText', { text }); }, settled = () => sleep(650), list = () => get(`[...document.querySelectorAll('#binder .list [data-p]:not([data-p=lib])')].map(b => b.firstChild.textContent)`), steps = () => p.run(`document.getElementById('undo').disabled`);
  const turn = name => p.run(`[...document.querySelectorAll('#binder .list [data-p]:not([data-p=lib])')].find(b => b.firstChild.textContent === '${name}').click()`), key = async (key, code) => { for (const type of ['keyDown', 'keyUp']) await p.send('Input.dispatchKeyEvent', { type, key, windowsVirtualKeyCode: code, ...(type === 'keyDown' && key.length === 1 ? { text: key } : {}) }); await sleep(60); };

  // the first chapter comes with a scene, and typing is kept
  await click('bind'); assert.ok(await p.run(`vtt.binder.on`)); await press('Add the first chapter'); assert.equal(await p.run(`document.activeElement.id`), 'b-name'); await type('b-name', 'The missing miller'); await settled(); await turn('New scene'); await type('b-name', 'The <b>old</b> mill');
  await type('b-read', 'Flour hangs in the air.'); await sleep(200); await p.send('Input.insertText', { text: ' Something moves.' }); await type('b-note', 'The miller is a wererat.'); await settled();
  const book = () => get(`Object.fromEntries([...vtt.S.book.values()].map(v => [v.name, v]))`); let b = await book(); assert.deepEqual([b['The <b>old</b> mill'].read, b['The <b>old</b> mill'].note], ['Flour hangs in the air. Something moves.', 'The miller is a wererat.']); assert.equal(await p.run(`document.querySelectorAll('#binder [data-p=lib]').length`), 1); assert.deepEqual(await list(), ['Your adventure', 'The missing miller', 'The <b>old</b> mill']);
  assert.equal(await p.run(`document.activeElement.id`), 'b-note', 'saving never steals the cursor'); assert.equal(await p.run(`document.querySelectorAll('#binder .list b').length`), 0, 'names stay text');
  await click('undo'); assert.equal((await book())['The <b>old</b> mill'].note, '', 'one Undo takes back one stretch of typing'); assert.equal(await p.run(`document.getElementById('b-note').value`), ''); assert.equal((await book())['The <b>old</b> mill'].read, 'Flour hangs in the air. Something moves.'); await click('redo');
  // the text field keeps letters that are shortcuts elsewhere
  const tool = await p.run(`document.querySelector('#tools [aria-pressed=true]').dataset.t`); await p.run(`document.getElementById('b-note').focus()`); await key('b', 66); await key('3', 51); assert.ok(await p.run(`vtt.binder.on`)); assert.equal(await p.run(`document.querySelector('#tools [aria-pressed=true]').dataset.t`), tool); await settled(); await click('undo');

  // order: a scene leaves its chapter at either end
  await p.press('Add a chapter', '#binder .list'); await type('b-name', 'Rats below'); await settled(); await turn('New scene'); await type('b-name', 'The cellar'); await settled(); await press('Move up'); assert.deepEqual(await list(), ['Your adventure', 'The missing miller', 'The <b>old</b> mill', 'The cellar', 'Rats below']);
  await press('Move up'); assert.deepEqual((await list()).slice(1, 4), ['The missing miller', 'The cellar', 'The <b>old</b> mill']); await press('Move up'); assert.match(await toast(), /already first/); await press('Move down'); await press('Move down'); assert.equal((await list()).at(-1), 'The cellar'); await turn('Rats below'); await press('Move up'); assert.deepEqual(await list(), ['Your adventure', 'Rats below', 'The cellar', 'The missing miller', 'The <b>old</b> mill']);
  let was = await get(`[...vtt.S.book]`); await press('Remove'); assert.deepEqual(await list(), ['Your adventure', 'The missing miller', 'The <b>old</b> mill']); await click('undo'); assert.equal((await list()).length, 5, 'a chapter comes back with its scenes'); assert.deepEqual((await get(`[...vtt.S.book]`)).sort(), was.sort());

  // where a scene happens: a new map, an old map, a place
  await turn('The cellar'); const maps = await p.run(`vtt.A.scenes.size`); await press('Make a new map for it'); await p.press('Cave').catch(() => p.press('Blank paper')); assert.equal(await p.run(`vtt.A.scenes.size`), maps + 1); assert.ok(!(await p.run(`vtt.binder.on`)), 'the binder makes way for the map'); assert.equal(await p.run(`document.getElementById('where').textContent`), 'The cellar');
  const made = await p.run(`vtt.scene`); await p.run(`vtt.openScene('')`); await key('b', 66); assert.equal(await p.run(`document.getElementById('b-name').value`), 'The cellar', 'it opens where you left off'); await press('Open the map'); assert.equal(await p.run(`vtt.scene`), made);
  await click('bind'); await press('Take the party here'); assert.equal(await p.run(`vtt.tokens.filter(t => t.pc).length`), 4); await click('undo');
  const place = await get(`vtt.world.places().find(q => q.map === 'main')`); await click('bind'); await turn('The <b>old</b> mill'); await p.run(`(s => { s.value = 'p:${place.id}'; s.onchange(); })(document.getElementById('b-at'))`); await press('Show on the world map'); assert.ok(await p.run(`vtt.world.on`)); assert.deepEqual(await get(`vtt.world.peek().sel`), [place.q, place.r]);
  await click('bind'); await press('Open the map'); assert.deepEqual(await get(`[vtt.world.on, vtt.scene]`), [false, '']);
  await p.run(`vtt.change([['scenes', '${made}', null]])`); await click('bind'); await turn('The cellar'); assert.equal(await p.run(`document.getElementById('b-at').selectedOptions[0].textContent`), 'Somewhere that was removed');

  // players don't see it
  await click('who'); assert.deepEqual(await get(`[vtt.binder.on, document.getElementById('bind').hidden, document.getElementById('binder').hidden]`), [false, true, true]); await key('b', 66); assert.ok(!(await p.run(`vtt.binder.on`))); await click('who');

  // files: the whole table holds the binder, a single map doesn't
  await click('sheets'); await p.press('Save to a file'); let f; for (let i = 0; i < 100 && !f; i++) { await sleep(50); f = fs.readdirSync(p.downloads).find(n => n.endsWith('.json')); } await sleep(150); const file = path.join(p.downloads, f), text = fs.readFileSync(file, 'utf8'); assert.match(text, /wererat/); was = await get(`[...vtt.S.book]`);
  await p.run(`vtt.share.saveMap('')`); for (let i = 0; i < 100 && !(f = fs.readdirSync(p.downloads).find(n => n.includes('-map-') && n.endsWith('.json'))); i++) await sleep(50); await sleep(150); assert.doesNotMatch(fs.readFileSync(path.join(p.downloads, f), 'utf8'), /wererat|miller/);
  await p.run(`vtt.change([...vtt.S.book.keys()].map(k => ['book', k, null]))`); const open = async () => { await p.run(`document.getElementById('toast').textContent = ''; document.getElementById('sheets').click()`); await p.choose('#file', file); await p.until(`document.getElementById('toast').textContent.startsWith('File opened')`); }; await open(); assert.deepEqual((await get(`[...vtt.S.book]`)).sort(), was.sort());
  const old = JSON.parse(text); delete old.book; fs.writeFileSync(file, JSON.stringify(old)); await open(); assert.equal(await p.run(`vtt.S.book.size`), was.length, 'a file from before the binder leaves it alone');
  old.book = [['title', { name: { a: 1 }, note: 5 }], ['c1', { name: '<img src=x onerror="window.hacked=1">', o: 'x' }], ['s1', { ch: 'gone', at: 'm:../x', read: ['a'], name: '' }], ['s2', { ch: 'c1', at: 'p:p__proto__' }], ['zz', { name: 'odd' }]]; fs.writeFileSync(file, JSON.stringify(old)); await open(); await p.run(`vtt.binder.show(true)`); assert.deepEqual((await list()).slice(1), ['<img src=x onerror="window.hacked=1">', 'Untitled scene', 'Untitled scene']); for (const n of [1, 2, 3]) { await p.run(`document.querySelectorAll('#binder .list [data-p]:not([data-p=lib])')[${n}].click()`); } assert.equal(await p.run(`window.hacked || 0`), 0);

  // words typed right before the page closes
  await p.run(`document.querySelectorAll('#binder .list [data-p]:not([data-p=lib])')[1].click()`); await type('b-note', 'Last words'); await p.load(); assert.ok(await p.run(`[...vtt.S.book.values()].some(v => v.note === 'Last words')`), 'are kept');
  assert.deepEqual(p.online, []); assert.deepEqual(p.errors, []);
});
