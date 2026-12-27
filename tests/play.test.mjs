// Moving, damage, undo, linked maps, travel and solo wording in a real browser.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openTable } from '../tools/browser.mjs';

test('playing', { timeout: 240000 }, async t => {
  const p = await openTable(); t.after(p.close); const j = async code => JSON.parse(await p.run(`JSON.stringify(${code})`)), toast = () => p.run(`document.getElementById('toast').textContent`);
  await t.test('movement costs follow the rules', async () => {
    const cost = await j(`(() => { const k = vtt.tokens.find(t => t.name === 'Knight'), m = vtt.planMove(k); return { near: m.to(k.x, k.z + 1).cost, stay: m.to(k.x, k.z).cost }; })()`); assert.deepEqual(cost, { near: 5, stay: 0 });
  });
  await t.test('damage, dying and healing', async () => {
    const r = await j(`(() => { const k = vtt.tokens.find(t => t.name === 'Knight'), soaked = vtt.hurt({ ...k, tmp: 5 }, 8), gone = vtt.hurt(k, k.hp); return [soaked.tmp, k.hp - soaked.hp, gone.hp, gone.cond.includes('Unconscious'), vtt.hurt({ ...k, conc: true, hp: 99 }, 30).cdc, vtt.heal({ ...k, hp: 0, cond: ['Unconscious'] }, 4).hp]; })()`);
    assert.deepEqual(r, [0, 3, 0, true, 15, 4]);
  });
  await t.test('undo and redo', async () => {
    const x = await p.run(`vtt.tokens[0].x`); await p.run(`vtt.setTok(vtt.tokens[0].id, { x: 3 }); document.getElementById('undo').click()`); assert.equal(await p.run(`vtt.tokens[0].x`), x); await p.run(`document.getElementById('redo').click()`); assert.equal(await p.run(`vtt.tokens[0].x`), 3); await p.run(`document.getElementById('undo').click()`);
  });
  await t.test('taking the party to a new map and back', async () => {
    const heroes = `vtt.tokens.filter(t => t.pc).map(t => t.name).sort().join()`, who = await p.run(heroes);
    await p.run(`document.getElementById('where').click()`); assert.equal(await p.run(`[...document.querySelectorAll('#dlg button')].some(b => b.textContent === 'Show everyone')`), false); await p.press('New battle map'); await p.press('Dungeon'); const id = await p.run(`vtt.scene`); assert.match(id, /^m/); assert.equal(await p.run(heroes), '');
    await p.run(`vtt.takeParty(vtt.scene)`); assert.equal(await p.run(heroes), who); assert.match(await toast(), /^4 heroes walk into [^.]+\.$/); await p.run(`vtt.takeParty('')`); assert.equal(await p.run(heroes), who); assert.equal(await p.run(`vtt.scene`), '');
  });
  await t.test('the world map plans a journey', async () => {
    await p.run(`vtt.atlas(true)`); const w = await j(`(() => { const w = vtt.world.peek(); return { hexes: w.hex.length, size: w.box.w * w.box.h, places: w.sites.length }; })()`); assert.equal(w.hexes, w.size); assert.ok(w.places > 5); await p.run(`vtt.atlas(false)`);
  });
  await t.test('nothing on screen talks about other players', async () => {
    const seen = [], read = async () => seen.push(await p.run(`[document.body, ...document.querySelectorAll('[title],[placeholder]')].map(e => (e === document.body ? e.innerText : '') + ' ' + (e.title || '') + ' ' + (e.placeholder || '')).join(' ')`)), close = () => p.run(`document.getElementById('dlg').close()`);
    for (const tool of ['move', 'pencil', 'terrain', 'props', 'minis', 'measure', 'size', 'fog', 'erase']) { await p.run(`vtt.setTool('${tool}')`); await read(); }
    await p.run(`document.getElementById('sheets').click()`); await read(); await close(); await p.run(`document.getElementById('where').click()`); await read(); await close();
    await p.run(`vtt.atlas(true)`); await read(); await p.run(`document.getElementById('sheets').click()`); await read(); await close(); await p.run(`vtt.atlas(false)`);
    assert.doesNotMatch(seen.join(' '), /everyone|everybody|honour system|contributor|only you see/i);
  });
  assert.deepEqual(p.online, []); assert.deepEqual(p.errors, []);
});
