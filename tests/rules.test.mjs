// Rules, stats and map drawing, checked without a browser.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { ROOT } from '../tools/browser.mjs';

const code = ['art.js', 'props.js', 'rules.js', 'maps.js', 'monsters.js'].map(f => fs.readFileSync(path.join(ROOT, f), 'utf8').replace("'use strict';", '')).join('\n');
const T = vm.runInNewContext(`${code}\n({ FIGS, parseAttacks, damageExpr, damageType, speedOf, saveBonus, gap, outline, inArea, parseParts, sketchBattle, MAP_KINDS, CONDITIONS, CR_XP, BUDGET, fightLevel, SRD, crNum })`, { console, Math });
const plain = v => JSON.parse(JSON.stringify(v)), mini = o => ({ hp: 10, cond: [], exh: 0, sp: 30, fly: 0, e: 0, x: 0, z: 0, s: 1, ab: [10, 14, 10, 10, 10, 10], sv: [1], pb: 2, ...o });

test('attack lines are read', () => {
  const [bow, spear] = T.parseAttacks('Shortbow | +5 | 1d6+3 piercing | 80/320\nSpear | −1 | 1d8 piercing | 10 or 20/60');
  assert.deepEqual([bow.hit, bow.reach, bow.near, bow.far], [5, 0, 80, 320]); assert.deepEqual([spear.hit, spear.reach, spear.near, spear.far], [-1, 10, 20, 60]);
});
test('a Critical Hit doubles the dice, not the bonus', () => { assert.equal(T.damageExpr('2d8+4 bludgeoning', true), '4d8+4'); assert.equal(T.damageExpr('2d8+4 bludgeoning', false), '2d8+4'); assert.equal(T.damageType('1d6 fire'), 'fire'); });
test('Exhaustion and conditions change Speed and saves', () => {
  assert.equal(T.speedOf(mini({ exh: 2 })), 20); assert.equal(T.speedOf(mini({ cond: ['Grappled'] })), 0); assert.equal(T.speedOf(mini({ e: 2, fly: 60 })), 60);
  assert.equal(T.saveBonus(mini(), 1), 4); assert.equal(T.saveBonus(mini({ exh: 1 }), 1), 2);
});
test('distance counts from the nearest squares', () => { assert.equal(T.gap(mini(), mini({ x: 1, z: 1 })), 5); assert.equal(T.gap(mini({ s: 2 }), mini({ x: 4 })), 15); });
test('a cone is as wide as it is long', () => { const cone = T.outline({ t: 'cone', ax: 0, az: 0, bx: 6, bz: 0 }); assert.ok(T.inArea(cone, mini({ x: 5, z: 1 }))); assert.ok(!T.inArea(cone, mini({ x: 5, z: 4 }))); assert.ok(!T.inArea(cone, mini({ x: 1, z: 3 }))); });
test('every mini has complete stats', () => {
  for (const [id, f] of Object.entries(T.FIGS)) { if (f.lib) { assert.ok(f.name && /^#/.test(f.c) && f.art.length && f.art.flat().every(v => v !== undefined), id); continue; } assert.ok(f.name && f.hp > 0 && f.ac > 0 && f.ab.length === 6 && f.art.length, id); for (const a of T.parseAttacks(f.atk)) assert.match(T.damageExpr(a.dmg), /^\d/, `${id}: ${a.name}`); }
  assert.equal(Object.keys(T.CONDITIONS).filter(c => ['Blinded', 'Charmed', 'Deafened', 'Frightened', 'Grappled', 'Incapacitated', 'Invisible', 'Paralyzed', 'Petrified', 'Poisoned', 'Prone', 'Restrained', 'Stunned', 'Unconscious'].includes(c)).length, 14);
});
test('broken prop data is cleaned', () => {
  assert.deepEqual(plain(T.parseParts('not json')), []); assert.deepEqual(plain(T.parseParts('[{"k":"zz"},null]')), []);
  const [p] = plain(T.parseParts('[{"k":"b","w":1e9,"x":"q","m":99}]')); assert.equal(p.w, 48); assert.equal(p.x, 0); assert.equal(T.parseParts(JSON.stringify(Array(200).fill({ k: 'b' }))).length, 30);
});
test('every drawn map has a clear way in to every door and dungeon room', () => {
  const bad = [];
  for (const kind of [...Object.keys(T.MAP_KINDS), 'town', 'city', 'port']) for (const land of 'gfhmsdac') for (let s = 1; s < 12; s++) {
    const { cells, en } = T.sketchBattle(kind, land, s * 7919 + land.charCodeAt(0)), at = (x, z) => x >= 0 && z >= 0 && x < 24 && z < 24 ? cells[z * 24 + x] : null, start = at(...en), seen = new Set([en + '']), queue = [en];
    if (!start || start.h || start.m === 3 || 'pr'.includes(start.p)) { bad.push(`${kind} ${land} ${s}: entry`); continue; }
    while (queue.length) { const [x, z] = queue.pop(), c = at(x, z); for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const q = at(x + a, z + b), id = `${x + a},${z + b}`; if (q && !seen.has(id) && Math.abs(q.h - c.h) < 2 && !'pr'.includes(q.p) && q.m !== 3) { seen.add(id); queue.push([x + a, z + b]); } } }
    cells.forEach((c, i) => { const here = `${i % 24},${i / 24 | 0}`; if (!seen.has(here) && (c.p === 'd' || (kind === 'dungeon' && c.m === 1 && !c.h && c.p === '.'))) bad.push(`${kind} ${land} ${s}: ${here}`); });
  }
  assert.deepEqual(bad, []);
});
test('how hard a fight is', () => { // the examples printed in the SRD 5.2.1, and the edges between steps
  const f = (n, cr) => ({ n, cr, name: 'M' + cr }), go = (...a) => plain(T.fightLevel(...a));
  assert.deepEqual(go([f(6, '1/8')], 4, 1), { xp: 150, cap: [200, 300, 400], step: 0, n: 6, unknown: 0, crowd: false, strong: [] });
  assert.equal(go([f(2, '2'), f(9, '1/8')], 5, 3).xp, 1125); assert.equal(go([f(2, '2'), f(9, '1/8')], 5, 3).step, 1); const big = go([f(2, '17'), f(2, '9')], 6, 15); assert.deepEqual([big.xp, big.cap[2], big.step, big.strong], [46000, 46800, 2, ['M17']]);
  assert.deepEqual([1, 2, 3, 4].map(n => go([f(n, '1/2')], 1, 1).step), [2, 3, 3, 3]); assert.equal(go([f(4, '1/4')], 4, 1).step, 0); assert.equal(go([f(5, '1/4')], 4, 1).step, 1); assert.equal(go([], 4, 1).step, -1); assert.deepEqual([go([f(3, '')], 1, 1).unknown, go([f(3, '')], 1, 1).step, go([f(3, '')], 1, 1).crowd], [3, -1, true]);
  assert.equal(T.BUDGET.length, 20); assert.ok(T.BUDGET.every((b, i) => b[0] < b[1] && b[1] < b[2] && (!i || b.every((v, j) => v > T.BUDGET[i - 1][j])))); assert.deepEqual([T.CR_XP.size, T.CR_XP.get('10'), T.CR_XP.get('30')], [34, 5900, 155000]); for (const m of Object.values(T.FIGS).filter(f => !f.lib)) assert.equal(m.pc ? m.cr : T.CR_XP.has(m.cr), m.pc ? undefined : true);
});
test('the free-rules monsters are complete', () => {
  assert.equal(T.SRD.length, 330); assert.equal(new Set(T.SRD.map(r => r[0])).size, 330);
  for (const [name, kind, cr, s, ac, hp, sp, fly, climb, pb, ini, ab, sv, atk, k, c, text] of T.SRD) {
    assert.ok(name.length <= 40 && T.CR_XP.has(cr) && s >= 1 && s <= 4 && ac > 0 && hp > 0 && sp >= 0 && fly >= 0 && ab.length === 6 && ab.every(v => v >= 1 && v <= 30) && T.FIGS[k] && atk.length <= 1500 && text.length <= 8000, name); assert.match(kind, /^(Tiny|Small|Medium|Large|Huge|Gargantuan)/);
    assert.equal(pb, Math.max(2, Math.ceil(T.crNum(cr) / 4) + 1), `${name}: proficiency follows CR`); assert.ok(!/[_<>−]|undefined|null/.test(text + atk), name);
    for (const a of T.parseAttacks(atk)) { assert.match(T.damageExpr(a.dmg), /^\d+(d\d+)?([+-]\d+)?(\+\d+(d\d+)?)*$/, `${name}: ${a.name}`); assert.ok(T.damageType(a.dmg) && a.hit > 0 && (a.reach || a.near), `${name}: ${a.name}`); }
  }
  const [g, r] = ['Goblin Warrior', 'Adult Red Dragon'].map(n => plain(T.SRD.find(m => m[0] === n))); assert.deepEqual([g[2], g[4], g[5], g[13].split('\n')[0]], ['1/4', 15, 10, 'Scimitar | +4 | 1d6+2 slashing | 5 | adv 1d4']); assert.deepEqual([r[2], r[3], r[5], r[7]], ['17', 3, 256, 80]); assert.match(r[16], /Fire Breath \(Recharge 5–6\)/);
});
