// The scene view: its layers, dragging, what players see, your own pictures, undo, reloads and damaged entries.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { openTable } from '../tools/browser.mjs';

test('scene view', { timeout: 240000 }, async t => {
  const p = await openTable(); t.after(p.close); const get = async code => JSON.parse(await p.run(`JSON.stringify(${code} ?? null)`)), click = id => p.run(`document.getElementById('${id}').click()`), view = () => get(`vtt.S.book.get('s1').view`), set = (id, v, how = 'onchange') => p.run(`(e => { e.value = '${v}'; e.${how}(); })(document.getElementById('${id}'))`);
  const place = (q, z) => get(`(b => [b.left + ${q} / 1600 * b.width, b.top + ${z} / 900 * b.height])(document.getElementById('g-cv').getBoundingClientRect())`), dot = async (q, z) => { await p.drawn(); return get(`[...document.getElementById('g-cv').getContext('2d').getImageData(${q} / 1600 * document.getElementById('g-cv').width, ${z} / 900 * document.getElementById('g-cv').height, 1, 1).data]`); }, text = () => p.run(`document.querySelector('#stage .side').innerText`);
  const key = async (key, code) => { for (const type of ['keyDown', 'keyUp']) await p.send('Input.dispatchKeyEvent', { type, key, windowsVirtualKeyCode: code }); };
  await p.run(`(m => vtt.change([['book', 'c1', { name: 'One', o: 1 }], ['book', 's1', { ch: 'c1', name: 'The inn', o: 1, read: 'Warm.' }], ['book', 'n1', { name: 'Marta', mood: 'Friendly', want: 'Her son back', note: 'She let the rats in', in: ['s1'], m }], ['book', 'n2', { name: 'Bram', in: [] }]]))(vtt.library.all().find(r => r.m.name === 'Commoner').m)`);

  // it opens with the scene's people, and saves nothing until something changes
  await p.run(`vtt.binder.open('s1')`); await p.press('Set up the scene view', '#binder .page'); assert.deepEqual(await get(`[vtt.stage.on, vtt.binder.on, vtt.stage.peek.V.cast.map(c => c.who)]`), [true, false, ['n1']]); assert.equal(await view(), null);

  // the background
  await click('g-t-bg'); await click('g-b-hall'); await set('g-h', 500); await set('g-f', '#5c9e47'); await click('g-l-night'); assert.deepEqual(await get(`(b => [b.k, b.h, b.f, b.l])(vtt.S.book.get('s1').view.bg)`), ['hall', 500, '#5c9e47', 'night']); const night = await dot(60, 850); await click('g-l-day'); const day = await dot(60, 850); assert.ok(day[0] + day[1] + day[2] > night[0] + night[1] + night[2] + 60, 'night is darker'); assert.equal(await p.run(`vtt.S.book.get('s1').read`), 'Warm.');

  // one layer behind, one in front: at the same spot the table covers her, and the shelf doesn't
  await click('g-t-back'); await click('g-s-shelf'); await click('g-t-front'); await click('g-s-counter'); let v = await view(); assert.deepEqual([v.back.map(i => i.k), v.cast.length, v.front.map(i => i.k)], [['shelf'], 1, ['counter']]);
  const [her] = v.cast, seen = z => get(`(h => h && h.in)(vtt.stage.peek.hit(${her.x}, ${z}))`); assert.equal(await seen(her.y - 330), 'cast', 'she stands before the shelf'); assert.equal(await seen(her.y - 80), 'front', 'and behind the counter');
  await click('g-swap'); v = await view(); assert.deepEqual([v.back.map(i => i.k), v.front], [['shelf', 'counter'], []]); assert.equal(await seen(her.y - 80), 'cast'); await click('g-undo'); await p.run(`(b => { b.click(); })(document.getElementById('g-i0') || document.getElementById('g-t-front'))`);

  // dragging, one Undo each, and keys that stay here
  const from = await place(her.x, her.y - 330), to = await place(her.x - 300, her.y - 330); await p.mouse(from, to); v = await view(); assert.ok(Math.abs(v.cast[0].x - (her.x - 300)) < 12, String(v.cast[0].x)); assert.match(await text(), /Her son back[\s\S]*rats in[\s\S]*DC 15 check, with Advantage/); const cam = await get(`[vtt.R.cam.x, vtt.R.cam.z]`); await key('ArrowRight', 39); assert.equal((await view()).cast[0].x, v.cast[0].x + 10); await key('m', 77); assert.deepEqual(await get(`[vtt.world.on, vtt.R.cam.x, vtt.R.cam.z]`), [false, ...cam]); await click('g-undo'); await click('g-undo'); assert.equal((await view()).cast[0].x, her.x);
  await click('g-t-cast'); await click('g-c0'); await set('g-size', 3); await click('g-mirror'); assert.deepEqual(await get(`(c => [c.s, c.m])(vtt.S.book.get('s1').view.cast[0])`), [3, true]); await click('g-undo'); await click('g-undo'); await key('Delete', 46); assert.equal((await view()).cast.length, 0); await click('g-undo'); assert.equal((await view()).cast.length, 1);

  // someone without a mini chooses one on the way in
  await click('g-t-cast'); await p.press('Bram', '#stage'); assert.ok(await p.run(`document.getElementById('dlg').open`)); await p.run(`(q => { q.value = 'noble'; q.oninput(); })(document.getElementById('l-q'))`); await p.press('Choose'); assert.deepEqual((await view()).cast.map(c => c.who), ['n1', 'n2']); assert.equal(await p.run(`vtt.S.book.get('n2').m.k`), 'noble');

  // what players see: no panel, no secrets, nobody who waits offstage
  await click('g-off'); const bram = (await view()).cast[1], look = () => dot(bram.x, bram.y - 340); const faint = await look(); await click('g-show'); const gone = await look(); assert.notDeepEqual(faint, gone); assert.equal(await p.run(`getComputedStyle(document.querySelector('#stage .side')).display`), 'none'); assert.doesNotMatch(await p.run(`document.getElementById('stage').innerText`), /rats|son back/);
  const was = JSON.stringify(await view()); await p.mouse(await place(her.x, her.y - 330), await place(200, 400)); await key('Delete', 46); assert.equal(JSON.stringify(await view()), was, 'nothing moves while players watch'); await key('Escape', 27); await click('g-off'); await click('g-show'); assert.notDeepEqual(await look(), gone, 'on they come'); await click('g-back');

  // your own drawing and your own picture
  await click('g-t-front'); await click('g-own'); assert.match(await p.run(`document.getElementById('dlg').innerText`), /own sticker/); await p.run(`document.getElementById('pad').scrollIntoView()`); const pad = await get(`(b => [b.left, b.top])(document.getElementById('pad').getBoundingClientRect())`); await p.mouse([pad[0] + 40, pad[1] + 40], [pad[0] + 120, pad[1] + 120]); await p.press('Cut it out'); assert.equal((await view()).front.at(-1).k, 'own'); assert.ok((await view()).front.at(-1).art.length > 20);
  const file = path.join(p.downloads, 'pic.png'); fs.writeFileSync(file, Buffer.from(await p.run(`(c => { c.width = 2400; c.height = 1200; const g = c.getContext('2d'); g.fillStyle = '#ff0000'; g.fillRect(0, 0, 2400, 1200); return c.toDataURL('image/png').split(',')[1]; })(document.createElement('canvas'))`), 'base64')); await p.choose('#g-file', file); await p.until(`vtt.S.book.get('s1').view.bg.pic`); await p.until(`(c => { const d = c.getContext('2d').getImageData(4, 4, 1, 1).data; return d[0] > 230 && d[1] < 40; })(document.getElementById('g-cv'))`);
  fs.writeFileSync(file, 'not a picture'); await p.choose('#g-file', file); await p.until(`/could not be read/.test(document.getElementById('toast').textContent)`);

  // kept after a reload; closing leads back to the binder
  const kept = await view(); await click('g-close'); assert.deepEqual(await get(`[vtt.stage.on, vtt.binder.on, document.getElementById('b-name').value]`), [false, true, 'The inn']); await p.load(); assert.deepEqual(await view(), kept);

  // damaged entries, and players can't open it
  await p.run(`vtt.change([['book', 's1', { ch: 'c1', name: 'Odd', view: { bg: { k: 'constructor', w: 'url(x)', h: 'x', l: '__proto__', pic: 'https://example.com/x.png' }, back: [null, 7, { k: '__proto__' }, { k: 'table', x: 1e9, y: 'q', s: -4, c: 5 }, { k: 'own', art: '[null]' }], cast: [{ who: 'n9' }, { who: { a: 1 } }, { who: 'n1', x: null }, 'x'], front: { length: 5 } } }], ['book', 's2', { ch: 'c1', name: 'Odder', view: 'x' }]])`);
  await p.run(`vtt.stage.open('s1')`); await p.drawn(); await p.drawn(); assert.deepEqual(await get(`(V => [V.bg.k, V.bg.pic || '', V.back.map(i => [i.k, i.x, i.s]), V.cast.length, V.front.length])(vtt.stage.peek.V)`), ['tavern', '', [['table', 1800, .3]], 1, 0]); await click('g-close'); await p.run(`vtt.stage.open('s2')`); await p.drawn(); await p.run(`vtt.change([['book', 's2', null]])`); assert.ok(!(await p.run(`vtt.stage.on`)), 'it closes when its scene is removed');
  await click('who'); await p.run(`vtt.stage.open('s1')`); assert.ok(await p.run(`document.getElementById('stage').hidden`));
  assert.deepEqual(p.online, []); assert.deepEqual(p.errors, []);
});

test('scene view on a phone', { timeout: 240000 }, async t => {
  const p = await openTable({ width: 375, height: 740, touch: true }); t.after(p.close); const get = async code => JSON.parse(await p.run(`JSON.stringify(${code})`));
  await p.run(`vtt.change([['book', 'c1', { name: 'One', o: 1 }], ['book', 's1', { ch: 'c1', name: 'Inn', o: 1, view: { back: [{ k: 'barrel', x: 800, y: 600, s: 2 }] } }]]); vtt.stage.open('s1')`); await p.drawn(); const b = await get(`(b => [b.left, b.top, b.width, b.height])(document.getElementById('g-cv').getBoundingClientRect())`), at = (x, z) => [b[0] + x / 1600 * b[2], b[1] + z / 900 * b[3]];
  assert.ok(b[0] >= 0 && b[0] + b[2] <= 375 && b[2] > 330); await p.touch([at(800, 480)], [at(400, 480)]); assert.ok(Math.abs(await p.run(`vtt.S.book.get('s1').view.back[0].x`) - 400) < 25); for (const s of ['bg', 'back', 'cast', 'front']) { await p.run(`document.getElementById('g-t-${s}').click()`); assert.equal(await p.run(`(e => e.scrollWidth - e.clientWidth)(document.querySelector('#stage .body'))`), 0, s); }
  assert.deepEqual(p.errors, []);
});
