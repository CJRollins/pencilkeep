// Preparing monsters in a scene and setting them on its map, offline in a real browser.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { openTable, sleep } from '../tools/browser.mjs';

const ALL = `JSON.stringify(['map', 'tokens', 'scenes', 'book'].map(c => [...vtt.A[c]].filter(d => d[0] !== 'here').sort((a, b) => a[0] < b[0] ? -1 : 1)))`;
test('encounters', { timeout: 240000 }, async t => {
  const p = await openTable(); t.after(p.close); const get = async code => JSON.parse(await p.run(`JSON.stringify(${code})`)), click = async id => { await p.run(`document.getElementById('${id}').click()`); await sleep(60); }, foes = () => p.run(`document.querySelector('.foes').innerText`), press = text => p.press(text, '#binder .foes'), set = (id, v) => p.run(`(e => { e.value = '${v}'; e.onchange(); })(document.getElementById('${id}'))`);
  const add = async name => { await press('Add a monster'); await p.run(`(q => { q.value = '${name}'; q.oninput(); [...document.querySelectorAll('.pickone')].find(d => d.querySelector('b').textContent === '${name}').lastChild.click(); q.value = ''; q.oninput(); })(document.getElementById('l-q'))`); await p.press('Done'); await sleep(60); };
  await p.run(`vtt.change([['book', 'c1', { name: 'One', o: 1 }], ['book', 's1', { ch: 'c1', name: 'Ambush', o: 1, note: 'keep me' }]]); vtt.binder.show(true); [...document.querySelectorAll('#binder .list [data-p]')].at(-1).click()`);

  // counting and the guide: four heroes stand on the sample map
  await add('Goblin Warrior'); await add('Goblin Warrior'); await add('Ogre'); assert.deepEqual(await get(`vtt.S.book.get('s1').foes.map(f => [f.n, f.m.name, f.m.cr])`), [[2, 'Goblin Warrior', '1/4'], [1, 'Ogre', '2']]); assert.equal(await p.run(`vtt.S.book.get('s1').note`), 'keep me');
  assert.match(await foes(), /Beyond high[\s\S]*550 XP[\s\S]*200, 300, 400[\s\S]*Ogre: a Challenge Rating above/); await set('e-level', 3); assert.match(await foes(), /Low[\s\S]*600, 900, 1,600/); assert.doesNotMatch(await foes(), /above the party/); await click('e-more0'); await click('e-less1'); assert.deepEqual(await get(`vtt.S.book.get('s1').foes.map(f => [f.n, f.m.name])`), [[3, 'Goblin Warrior']]); await click('undo'); assert.equal(await p.run(`vtt.S.book.get('s1').foes.length`), 2, 'Undo brings the ogre back');
  assert.ok(await p.run(`document.getElementById('e-place').disabled`)); await set('b-at', 'm:main'); assert.ok(!(await p.run(`document.getElementById('e-place').disabled`)));

  // one of your own, from a map, keeps its stats and gets a rating
  await p.run(`vtt.change([['tokens', 'boss', { name: 'Rat king 2', k: 'spider', x: 2, z: 2, s: 2, hp: 1, max: 44, ac: 16, cr: '' }]])`); await add('Rat king'); assert.match(await foes(), /One monster has no Challenge Rating/); await set('e-cr2', '3'); assert.doesNotMatch(await foes(), /no Challenge Rating/); assert.deepEqual(await get(`(m => [m.name, m.hp, m.ac, m.cr])(vtt.S.book.get('s1').foes[2].m)`), ['Rat king', 44, 16, '3']);

  // setting them out: clear floor, together, away from the heroes, one Undo
  let was = await p.run(ALL); const before = await p.run(`vtt.tokens.length`); await click('e-place'); await sleep(200); assert.ok(!(await p.run(`vtt.binder.on`)));
  const look = `(all => { const mine = all.filter(t => vtt.S.tokens.get(t.id).from === 's1'), hit = (a, b) => a.x < b.x + b.s && b.x < a.x + a.s && a.z < b.z + b.s && b.z < a.z + a.s; return { n: mine.length, names: mine.map(t => t.name).sort(), clash: mine.some(a => all.some(b => a !== b && hit(a, b))), floor: mine.every(t => [...Array(t.s * t.s)].every((_, i) => { const c = vtt.cell(t.x + i % t.s, t.z + (i / t.s | 0)); return c && c.h < 2 && c.m !== 3; })), near: Math.min(...mine.flatMap(a => all.filter(h => h.pc).map(h => Math.hypot(a.x - h.x, a.z - h.z)))) }; })(vtt.tokens)`;
  const out = await get(look); assert.equal(out.n, 5); assert.equal(await p.run(`vtt.tokens.length`), before + 5); assert.deepEqual(out.names, ['Goblin Warrior', 'Goblin Warrior 2', 'Goblin Warrior 3', 'Ogre 2', 'Rat king']); assert.ok(!out.clash && out.floor && out.near >= 2, JSON.stringify(out));
  await click('undo'); assert.equal(await p.run(ALL), was, 'one Undo takes the group off'); await click('redo');
  await click('bind'); assert.match(await foes(), /Take all 5 off the map/); await click('e-clear'); assert.equal(await p.run(`vtt.tokens.length`), before); assert.equal(await p.run(ALL), was);

  // a crowd on every kind of map, reached from another map or the world map
  await p.run(`(f => vtt.change([['book', 's1', { ...vtt.S.book.get('s1'), foes: [{ ...f[0], n: 12 }, { ...f[1], n: 3 }] }]]))(vtt.S.book.get('s1').foes)`);
  for (const kind of await get(`Object.keys(MAP_KINDS)`)) {
    await p.run(`(g => { const d = {}; g.cells.forEach((c, i) => { const b = 'mk${kind}~b' + (i / 96 | 0); d[b] = (d[b] || '') + c.m + c.h + c.p + (c.r + c.f * 4 + c.d * 8).toString(36); }); vtt.change([...Object.entries(d).map(([b, v]) => ['map', b, { d: v }]), ['scenes', 'mk${kind}', { name: 'K', en: g.en }], ['book', 's1', { ...vtt.S.book.get('s1'), at: 'm:mk${kind}' }]]); vtt.atlas(true); vtt.encounter.place('s1'); })(sketchBattle('${kind}', 'g', 5))`); await sleep(60);
    const r = await get(look); assert.equal(r.n, 15, kind); assert.ok(!r.clash && r.floor, kind); assert.deepEqual(await get(`[vtt.world.on, vtt.scene]`), [false, 'mk' + kind]);
  }
  await p.run(`vtt.change([...Array(24)].flatMap((_, i) => i % 4 ? [] : [['map', 'b' + i / 4, { d: '03.0'.repeat(96) }]]))`); was = await p.run(ALL); await p.run(`document.getElementById('toast').textContent = ''; vtt.encounter.place('s1')`); assert.equal(await p.run(ALL), was); assert.match(await p.run(`document.getElementById('toast').textContent`), /isn't enough clear floor/);

  // from a file, and a scene from a file that holds nonsense
  await p.run(`vtt.openScene(''); vtt.binder.show(true)`); const f = path.join(p.downloads, 'imp.json'); fs.writeFileSync(f, JSON.stringify({ app: 'pencilkeep', v: 1, kind: 'mini', name: 'Imp', item: { name: 'Imp', k: 'goblin', max: 21, cr: '1', pc: true } })); const n = await p.run(`vtt.tokens.length`);
  await p.run(`vtt.share.pickMini = (g => f => { HTMLInputElement.prototype.click = () => { }; g(f); })(vtt.share.pickMini)`); await press('Add a monster'); await p.press('Add from a file'); await p.choose('#addfile', f); await p.until(`vtt.S.book.get('s1').foes.length === 3`); assert.deepEqual(await get(`(m => [m.name, m.pc, m.cr])(vtt.S.book.get('s1').foes[2].m)`), ['Imp', false, '1']); assert.equal(await p.run(`vtt.tokens.length`), n, 'and it does not land on the map');
  await p.run(`vtt.change([['book', 's1', { ch: 'c1', name: 'Odd', at: 'm:main', o: 1, foes: [null, 5, { n: 'x' }, { n: 1e9, m: { name: '<img src=x onerror="window.hacked=1">', cr: 'constructor', s: 99, art: '[null]' } }] }]])`); await sleep(60); assert.match(await foes(), /<img src=x/); assert.deepEqual(await get(`[window.hacked || 0, document.querySelectorAll('.foes li').length, document.querySelector('.foes li .row b').textContent]`), [0, 1, '30']);
  assert.deepEqual(p.online, []); assert.deepEqual(p.errors, []);
});
