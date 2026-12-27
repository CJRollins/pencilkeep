// Saving one mini, prop or map to a file and adding it to a table, offline in a real browser.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { openTable, sleep } from '../tools/browser.mjs';

const ALL = `JSON.stringify(['map', 'tokens', 'ink', 'table', 'props', 'world', 'scenes'].map(c => [...vtt.A[c]].filter(d => d[0] !== 'here').sort((a, b) => a[0] < b[0] ? -1 : 1)))`;
test('sharing one creation', { timeout: 60000 }, async t => {
  const p = await openTable(); t.after(p.close); const get = async code => JSON.parse(await p.run(`JSON.stringify(${code})`)), dlg = () => p.run(`document.getElementById('dlg').open ? document.getElementById('dlg').textContent : ''`), toast = () => p.run(`document.getElementById('toast').textContent`);
  const saved = async (name, act) => { await act(); const f = path.join(p.downloads, name); for (let i = 0; i < 100 && !fs.existsSync(f); i++) await sleep(50); await sleep(100); return JSON.parse(fs.readFileSync(f, 'utf8')); };
  const offer = async (name, data) => { const f = path.join(p.downloads, name); if (data !== undefined) fs.writeFileSync(f, typeof data === 'string' ? data : JSON.stringify(data)); await p.run(`document.getElementById('toast').textContent = ''; document.getElementById('dlg').close()`); await p.choose('#addfile', f); await p.until(`document.getElementById('dlg').open || document.getElementById('toast').textContent !== ''`); };
  const add = async () => { await p.run(`document.getElementById('addit').click()`); await sleep(150); }, undoes = async (was, what) => { await p.run(`document.getElementById('undo').click()`); assert.equal(await p.run(ALL), was, `one Undo takes ${what} out again`); };

  // a mini: stats travel, the state of the fight doesn't
  await p.run(`(t => vtt.setTok(t.id, { name: 'Łukasz <b>', hp: 1, max: 33, ac: 17, cond: ['Poisoned'], hid: true, art: JSON.stringify([{ c: '#c9362f', w: 5, f: 1, p: [50, 50, 150, 50, 100, 200] }]) }))(vtt.tokens.find(t => t.name === 'Goblin')); vtt.setTool('move'); [...document.querySelectorAll('#order button')].find(b => b.textContent.includes('Łukasz')).click(); [...document.querySelectorAll('#card .tabs button')].at(-1).click()`);
  const mini = await saved('pencilkeep-mini-łukasz-b.json', () => p.press('Save to a file', '#card'));
  assert.deepEqual([mini.v, mini.kind, mini.item.hp, mini.item.max, mini.item.ac, mini.item.cond, mini.item.hid], [1, 'mini', 33, 33, 17, [], false]);
  let was = await p.run(ALL); await offer('pencilkeep-mini-łukasz-b.json'); assert.match(await dlg(), /Łukasz <b>.*33 HP, AC 17/); assert.equal(await p.run(ALL), was, 'looking adds nothing');
  await p.press('Cancel'); assert.equal(await p.run(ALL), was); await offer('pencilkeep-mini-łukasz-b.json'); await add();
  const two = await get(`['Łukasz <b>', 'Łukasz <b> 2'].map(n => vtt.tokens.find(t => t.name === n)).filter(Boolean).map(t => [t.x, t.z, t.hp, !!t.art])`); assert.equal(two.length, 2); assert.notDeepEqual(two[0].slice(0, 2), two[1].slice(0, 2)); assert.deepEqual(two[1].slice(2), [33, true]); await undoes(was, 'the mini');

  // a map with its own prop, onto a table where that letter means something else
  await p.run(`vtt.change([['props', 'A', { name: 'Well', parts: '[{"k":"c","w":12,"d":12,"h":8,"m":1}]', way: 2 }], ['props', 'B', { name: 'Unused', parts: '[{"k":"b"}]', way: 0 }], ['table', 'board', { x: 0, z: 0, w: 20, h: 24 }]]); (d => vtt.change([['map', 'b0', { d: '20A0' + d.slice(4, 88) + '30A0'.repeat(2) + d.slice(96) }]]))(vtt.S.map.get('b0').d); document.getElementById('where').click()`);
  const map = await saved('pencilkeep-map-crypt-by-the-stream.json', () => p.press('Save to a file'));
  assert.deepEqual(map.item.props.map(q => q[1].name), ['Well'], 'only props that stand on it'); assert.ok(map.item.minis.length > 1 && map.item.minis.every(m => !m.pc), 'heroes stay home'); assert.equal(map.item.map.find(m => m[0] === 'b0')[1].d.slice(80, 96), '00.0'.repeat(4), 'nothing from beyond the edge of the paper');
  await p.run(`vtt.change([['props', 'A', { name: 'Throne', parts: '[{"k":"b","h":20}]', way: 0 }]])`); was = await p.run(ALL); const maps = await p.run(`vtt.A.scenes.size`);
  await offer('pencilkeep-map-crypt-by-the-stream.json'); assert.match(await dlg(), /20 × 24 squares.*Homemade props: Well.*hidden from players/); await add();
  assert.equal(await p.run(`vtt.A.scenes.size`), maps + 1); assert.deepEqual(await get(`[vtt.board[2], vtt.board[3], vtt.tokens.length, vtt.ownProp(vtt.cell(0, 0).p).name, vtt.A.props.get('A').name]`), [20, 24, map.item.minis.length, 'Well', 'Throne']);
  await undoes(was, 'the map');

  // a prop: added once, then recognised
  await p.run(`vtt.O.prop = 'A'; vtt.setTool('props')`); const prop = await saved('pencilkeep-prop-throne.json', () => p.press('Save to a file', '#opts')); assert.equal(prop.item.name, 'Throne');
  await offer('pencilkeep-prop-throne.json'); assert.match(await dlg(), /already have/); await add(); assert.equal(await p.run(ALL), was);
  await offer('chair.json', { ...prop, item: { ...prop.item, name: 'Chair' } }); await add(); assert.equal(await p.run(`vtt.ownProp(vtt.O.prop).name`), 'Chair'); await undoes(was, 'the prop');
  await p.run(`vtt.change([...'BCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'].map(k => ['props', k, { name: 'P' + k, parts: '[{"k":"b"}]', way: 0 }]))`); await offer('chair.json'); assert.ok(await p.run(`document.getElementById('addit').disabled`), 'a full tray says so'); was = await p.run(ALL);

  // files that must not get in
  for (const [data, says] of [['not json', /not a Pencilkeep creation/], ['null', /not a Pencilkeep creation/], [{ kind: 'constructor', item: {} }, /not a Pencilkeep creation/], [{ ...mini, v: 2 }, /newer Pencilkeep/], [{ kind: 'map', item: { map: [['b0', 5], ['x', null]] } }, /empty or damaged/], [{ kind: 'prop', item: { parts: '[7]' } }, /empty or damaged/], [{ kind: 'mini', item: null }, /empty or damaged/], [{ map: [['b0', {}]], tokens: [] }, /whole table/]]) { await offer('bad.json', data); assert.match(await toast(), says); assert.equal(await dlg(), ''); }
  assert.equal(await p.run(ALL), was);
  await offer('odd.json', { kind: 'mini', v: 1, item: { name: '<img src=x onerror="window.hacked=1">', art: '[null,{"p":7},{"c":"url(x)","w":"9e9","p":[1,2,"x",4]}]', s: 99, max: 'lots', c: 'red;', ab: [null, 'x'], extra: 'secret', atk: 5 } }); await add();
  const odd = await get(`[...vtt.A.tokens.values()].at(-1)`); assert.equal(odd.s, 4); assert.equal(odd.max, 10); assert.equal('extra' in odd, false); assert.match(odd.c, /^#[0-9a-f]{6}$/i); assert.equal(await p.run(`window.hacked || document.querySelectorAll('img[src=x]').length`), 0);
  await offer('oddmap.json', { kind: 'map', name: 7, item: { board: { w: 1e9, h: -4, x: 'q' }, map: [['b0', { d: '99Z~'.repeat(500) }], ['c99_999', { d: 'x' }]], minis: [null, { x: 9999, z: -9999, s: 3 }], ink: [{ p: 'zz' }, null], way: [null, 2] } }); await add(); await sleep(200);
  assert.deepEqual(await get(`[vtt.board, vtt.tokens.map(t => t.x + t.s <= 72 && t.z >= 0), vtt.cell(0, 0).p]`), [[0, 0, 72, 12], [true, true], '.']);
  // Sheet, then Open a file knows a single creation too
  await p.run(`document.getElementById('sheets').click()`); await p.choose('#file', path.join(p.downloads, 'pencilkeep-mini-łukasz-b.json')); await p.until(`!!document.getElementById('addit')`);
  await p.run(`document.getElementById('dlg').close()`); was = await p.run(ALL); await p.load(); assert.equal(await p.run(ALL), was, 'it is all still there after a reload');
  assert.deepEqual(p.online, []); assert.deepEqual(p.errors, []);
});
