// The people of the adventure: their pages, scenes and minis, undo, damaged entries and Player view.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openTable } from '../tools/browser.mjs';

test('people', { timeout: 240000 }, async t => {
  const p = await openTable(); t.after(p.close); const get = async code => JSON.parse(await p.run(`JSON.stringify(${code})`)), press = text => p.press(text, '#binder .page'), click = id => p.run(`document.getElementById('${id}').click()`), body = () => p.run(`document.querySelector('#binder .page').innerText`);
  const type = async (id, text) => { await p.run(`(e => { e.focus(); e.select(); })(document.getElementById('${id}'))`); await p.send('Input.insertText', { text }); }, pick = (id, text) => p.run(`(s => { s.value = [...s.options].find(o => o.textContent === ${JSON.stringify(text)}).value; s.onchange(); })(document.getElementById('${id}'))`);
  const folk = () => get(`[...vtt.S.book].filter(d => d[0][0] === 'n').map(d => ({ id: d[0], ...d[1] }))`), menu = async id => { await p.run(`vtt.binder.show(true); [...document.querySelectorAll('#binder .list [data-p]')].find(b => b.dataset.p === '${id}').click()`); }, stands = () => get(`[...vtt.A.tokens].filter(d => d[1].who).map(([k, v]) => [k.includes('~') ? k.split('~')[0] : '', v.name, v.hp])`);
  await p.run(`vtt.change([['book', 'c1', { name: 'One', o: 1 }], ['book', 's1', { ch: 'c1', name: 'The mill', o: 1, at: 'm:mtwo' }], ['book', 's2', { ch: 'c1', name: 'The inn', o: 2 }], ['scenes', 'mtwo', { name: 'Mill map' }], ['map', 'mtwo~b0', { d: '10.0'.repeat(96) }]])`);

  // a page of their own
  await menu('who'); await press('Add a person'); assert.equal(await p.run(`document.activeElement.id`), 'b-name'); await type('b-name', 'Marta <b>Voss'); await type('b-role', 'The nervous miller'); await type('b-look', 'Flour on her sleeves.'); await type('b-want', 'Her son back.'); await type('b-note', 'She let the rats in.'); await pick('b-mood', 'Hostile');
  let [m] = await folk(); assert.deepEqual([m.name, m.role, m.look, m.want, m.note, m.mood], ['Marta <b>Voss', 'The nervous miller', 'Flour on her sleeves.', 'Her son back.', 'She let the rats in.', 'Hostile']); await click('undo'); assert.equal((await folk())[0].mood, ''); assert.equal((await folk())[0].note, 'She let the rats in.'); await click('redo');

  // in scenes, seen from both sides
  await pick('n-in', 'The mill'); assert.deepEqual((await folk())[0].in, ['s1']); await press('The mill'); assert.match(await body(), /Marta <b>Voss[\s\S]*nervous miller/); await press('Take out'); assert.deepEqual((await folk())[0].in, []); await pick('n-add', 'Marta <b>Voss'); await pick('n-add', 'Someone new'); await type('b-name', 'Old Bram'); await menu('who'); assert.deepEqual((await folk()).map(f => [f.name, f.in]).sort(), [['Marta <b>Voss', ['s1']], ['Old Bram', ['s1']]]);
  assert.match(await body(), /Marta[\s\S]*In The mill[\s\S]*Old Bram/); assert.equal(await p.run(`document.querySelectorAll('#binder [aria-current]').length`), 1); await p.run(`vtt.change([['book', 's1', null]])`); assert.doesNotMatch(await body(), /In The mill/); await click('undo'); assert.match(await body(), /In The mill/, 'a scene that comes back finds its people again');

  // a mini from the library, one at a time wherever they go
  await press('Marta <b>Voss'); await press('Choose a mini'); await p.run(`(q => { q.value = 'commoner'; q.oninput(); })(document.getElementById('l-q'))`); await p.press('Choose'); assert.ok(!(await p.run(`document.getElementById('dlg').open`))); assert.equal((await folk()).find(f => f.id === m.id).m.sb, 'Commoner');
  await press('Set on the map'); assert.deepEqual(await stands(), [['', 'Marta <b>Voss', 4]]); assert.ok(!(await p.run(`vtt.binder.on`))); await p.run(`vtt.setTok(vtt.tokens.at(-1).id, { hp: 2 })`); await p.press('About this person', '#card'); assert.equal(await p.run(`document.getElementById('b-name').value`), 'Marta <b>Voss');
  await press('Show on the map'); assert.equal((await stands()).length, 1, 'she is found, not doubled'); await menu('s1'); await press('Set on the map'); assert.deepEqual(await stands(), [['mtwo', 'Marta <b>Voss', 2]], 'she moves to the scene\'s map with her wounds'); await click('undo'); await p.run(`vtt.openScene('')`); assert.deepEqual(await stands(), [['', 'Marta <b>Voss', 2]], 'in one Undo');
  await p.run(`vtt.openScene('mtwo')`); await menu('who'); await press('Marta <b>Voss'); assert.match(await body(), /Stands on/); await press('Bring to the open map'); assert.deepEqual((await stands()).map(s => s[0]), ['mtwo']); await p.run(`vtt.openScene('')`);

  // from a mini that already stands on a map; a copy is somebody else
  await p.run(`vtt.library.all(); vtt.share.put({ ...vtt.library.all().find(r => r.m.name === 'Noble').m, name: 'Lord Ash' })`); const tab = await p.run(`[...document.querySelectorAll('#card button')].find(b => b.textContent === 'Stats') && 1`); assert.equal(tab, 1); await p.press('Stats', '#card'); await p.press('Add to People', '#card'); assert.equal(await p.run(`document.getElementById('b-name').value`), 'Lord Ash'); assert.equal((await stands()).length, 2); await p.run(`vtt.binder.show(false)`); await p.press('Copy', '#card'); assert.equal((await stands()).length, 2);
  await menu('who'); await press('Lord Ash'); await press('Remove'); assert.match(await body(), /Add a person/); assert.equal((await folk()).length, 2); await click('undo'); assert.equal((await folk()).length, 3);

  // kept, hidden from players, and unharmed by damaged entries
  const was = (await folk()).sort((a, b) => a.id < b.id ? -1 : 1); await p.load(); assert.deepEqual((await folk()).sort((a, b) => a.id < b.id ? -1 : 1), was);
  await p.run(`vtt.change([['book', 'nbad1', { name: { a: 1 }, role: ['x'], mood: 'constructor', in: 'zz', m: 7 }], ['book', 'nbad2', { name: '<img src=x onerror="window.hacked=1">', in: [null, 's1', 's1', {}], m: { k: '__proto__', art: '[null]' } }], ['book', 'nbad3', 5], ['tokens', 'odd', { name: 'Odd', x: 1, z: 1, who: { a: 1 } }]])`);
  for (const id of ['who', 's1']) { await menu(id); await p.drawn(); } assert.match(await body(), /<img src=x/); for (const id of ['nbad1', 'nbad2', 'nbad3']) { await p.run(`vtt.binder.open('${id}')`); await p.drawn(); } assert.equal(await p.run(`window.hacked || 0`), 0);
  await p.run(`vtt.binder.show(false)`); await click('who'); await p.run(`vtt.binder.open('${m.id}')`); assert.ok(await p.run(`document.getElementById('binder').hidden`), 'players cannot open a page');
  assert.deepEqual(p.online, []); assert.deepEqual(p.errors, []);
});
