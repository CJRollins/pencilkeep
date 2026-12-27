// The monster library: finding creatures, using them, and keeping your own.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { openTable } from '../tools/browser.mjs';

test('monster library', { timeout: 60000 }, async t => {
  const p = await openTable(); t.after(p.close); const get = async code => JSON.parse(await p.run(`JSON.stringify(${code})`)), press = text => p.press(text, '#binder'), found = () => get(`[...document.querySelectorAll('#binder .found details b')].filter(b => b.closest('summary')).map(b => b.textContent)`);
  const ask = (id, v) => p.run(`(e => { e.value = '${v}'; (e.oninput || e.onchange)(); })(document.getElementById('${id}'))`), set = (id, v) => p.run(`document.getElementById('${id}').value = ${JSON.stringify(v)}`), open = i => p.run(`[...document.querySelectorAll('#binder .found details')].at(${i}).open = true`), own = () => get(`vtt.library.mine().map(r => r.m)`);
  await p.run(`vtt.binder.show(true); [...document.querySelectorAll('#binder .list [data-p]')].find(b => b.dataset.p === 'lib').click()`);

  // finding
  assert.equal((await found()).length, 30); await p.run(`document.getElementById('l-more').click()`); assert.equal((await found()).length, 60);
  await ask('l-q', 'DRAGON young'); assert.equal((await found()).length, 10); await ask('l-q', 'goblinoid'); assert.ok((await found()).includes('Bugbear Warrior')); await ask('l-q', ''); await ask('l-kind', 'Ooze'); assert.deepEqual(await found(), ['Black Pudding', 'Gelatinous Cube', 'Gray Ooze', 'Ochre Jelly']); await ask('l-cr', '0 to 1/2'); assert.deepEqual(await found(), ['Gray Ooze']); await ask('l-q', 'zzz'); assert.match(await p.run(`document.querySelector('.found').innerText`), /No creature matches/);
  await ask('l-kind', ''); await ask('l-cr', ''); await ask('l-q', 'adult red'); await open(-1); await p.until(`document.querySelector('#binder .stats')`); assert.match(await p.run(`document.querySelector('#binder .stats').innerText`), /AC 19[\s\S]*HP 256[\s\S]*Legendary Resistance[\s\S]*Fire Breath[\s\S]*Legendary Actions/);

  // onto the map, with its text at hand
  await press('Set on the map'); const m = await get(`(t => [t.name, t.max, t.s, t.k, t.sb, t.note, t.pc])(vtt.tokens.at(-1))`); assert.deepEqual(m, ['Adult Red Dragon', 256, 3, 'wyrm', 'Adult Red Dragon', '', false]); assert.ok(!(await p.run(`vtt.binder.on`)));
  await p.press('Traits and actions', '#card'); assert.match(await p.run(`document.getElementById('dlg').innerText`), /Fire Breath/); await p.press('Close'); await p.run(`vtt.share.put(vtt.tokens.at(-1))`); assert.equal(await p.run(`vtt.tokens.at(-1).name`), 'Adult Red Dragon 2');
  await p.run(`vtt.binder.show(true)`);

  // your own version, changed, undone, thrown away
  await ask('l-q', 'ghoul'); await open(-1); await p.until(`document.querySelector('#binder .stats')`); await press('Make my own version'); await set('m-name', 'Hungry <b>Miller'); await set('m-max', '41'); await set('m-k', 'bear'); await set('m-note', '**Flour cloud.** Blinds everyone.\n# Secrets\nHe is <i>sorry</i>.'); await p.press('Keep it');
  let [mine] = await own(); assert.deepEqual([mine.name, mine.max, mine.hp, mine.k, mine.sb, mine.cr], ['Hungry <b>Miller', 41, 41, 'bear', '', '1']); await ask('l-q', 'miller'); await open(0); await p.until(`document.querySelector('#binder .stats')`); assert.match(await p.run(`document.querySelector('#binder .stats').innerText`), /Flour cloud\.[\s\S]*Secrets[\s\S]*<i>sorry<\/i>/);
  await press('Change'); await set('m-ac', '18'); await set('m-max', ''); await p.press('Keep it'); assert.deepEqual(await get(`vtt.library.mine().map(r => [r.m.ac, r.m.max])`), [[18, 41]], 'an empty box keeps the old number'); await p.run(`document.getElementById('undo').click()`); assert.notEqual((await own())[0].ac, 18);
  await open(0); await p.until(`document.querySelector('#binder .stats')`); await press('Throw away'); assert.deepEqual(await own(), []); await p.run(`document.getElementById('undo').click()`); assert.equal((await own()).length, 1);
  await press('Make a new monster'); await p.press('Keep it'); assert.ok(await p.run(`document.getElementById('dlg').open`), 'it needs a name'); await p.press('Cancel'); assert.equal((await own()).length, 1);

  // to a file and back, from the map, and after a reload
  await open(0); await p.until(`document.querySelector('#binder .stats')`); await press('Save to a file'); let file; for (let i = 0; i < 100 && !(file = fs.readdirSync(p.downloads).find(f => f.endsWith('.json'))); i++) await new Promise(r => setTimeout(r, 50)); assert.ok(file); [mine] = await own();
  await p.run(`HTMLInputElement.prototype.click = () => { }`); await press('Add from a file'); await p.choose('#addfile', path.join(p.downloads, file)); await p.until(`vtt.library.mine().length === 2`); assert.deepEqual((await own())[1], mine);
  await p.run(`vtt.library.keep(vtt.tokens.find(t => t.name === 'Adult Red Dragon 2'))`); const dragon = (await own()).find(m => /Dragon/.test(m.name)); assert.equal(dragon.name, 'Adult Red Dragon'); assert.match(dragon.note, /Fire Breath/);
  const all = await own(); await p.run(`vtt.binder.show(false)`); await new Promise(r => setTimeout(r, 450)); await p.load(); assert.deepEqual(await own(), all);

  // damaged entries do no harm
  await p.run(`vtt.change([['book', 'kbad1', { m: { name: '<img src=x onerror="window.hacked=1">', k: '__proto__', c: 'url(x)', art: '[{"p":"x"}]', sb: 'constructor', note: 5, atk: 7, ab: 'x', cr: 'toString' } }], ['book', 'kbad2', { m: 7 }], ['book', 'kbad3', { m: null }]]); vtt.binder.show(true); [...document.querySelectorAll('#binder .list [data-p]')].find(b => b.dataset.p === 'lib').click(); document.querySelectorAll('#binder .found details').forEach(d => { d.open = true; })`); await p.drawn(); assert.equal((await own()).length, all.length + 1); assert.equal(await p.run(`window.hacked || 0`), 0); await p.run(`vtt.change([['tokens', 'odd', { name: 'Odd', k: 'constructor', x: 1, z: 1 }]])`); await p.drawn();

  // players don't get to read it
  await p.run(`vtt.binder.show(false); vtt.share.put(vtt.library.all()[0].m)`); const words = () => p.run(`document.getElementById('card').innerText`); assert.match(await words(), /Traits and actions/); await p.run(`document.getElementById('who').click()`); await p.drawn(); assert.doesNotMatch(await words(), /Traits and actions/);
  assert.deepEqual(p.online, []); assert.deepEqual(p.errors, []);
});
