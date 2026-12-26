// The phone layout with real touch events.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openTable, sleep } from '../tools/browser.mjs';

test('touch controls', { timeout: 60000 }, async t => {
  const p = await openTable({ width: 390, height: 780, touch: true }); t.after(p.close);
  const at = async (x, y, z) => JSON.parse(await p.run(`JSON.stringify(vtt.R.screen([${x}, ${y}, ${z}]).slice(0, 2))`)), wiz = async () => JSON.parse(await p.run(`JSON.stringify((t => [t.x, t.z])(vtt.tokens.find(t => t.name === 'Wizard')))`)), cam = k => p.run(`vtt.R.cam.${k}`), props = () => p.run(`vtt.cells.filter(c => c.p !== '.').length`);
  assert.ok(await p.run(`document.body.classList.contains('mob')`)); assert.equal(await p.run(`document.documentElement.scrollWidth - innerWidth`), 0, 'nothing sticks out sideways');
  await p.run(`Object.assign(vtt.R.cam, { x: 10, z: 14, yaw: .4, pitch: .95, dist: 20 }); vtt.setTool('move')`); await sleep(400);
  let [x, z] = await wiz(); await p.run(`window.clicks = 0; document.addEventListener('click', () => { window.clicks++; }, true)`); await p.touch([await at(x + .5, .6, z + .5)]); assert.equal(await p.run(`vtt.ui`), 'pick', 'a tap opens the card'); assert.equal(await p.run(`window.clicks`), 0, 'and no click follows, which could land on that card');
  await p.run(`vtt.sheet('')`); await sleep(600); await p.touch([await at(x + .5, .6, z + .5)], [await at(x + 1.5, .6, z + 1.5)]); assert.deepEqual(await wiz(), [x + 1, z + 1], 'a drag moves the mini');
  await p.run(`vtt.setTool('props'); vtt.sheet('')`); const n = await props(), dist = await cam('dist'), yaw = await cam('yaw');
  await p.touch([[150, 300], [240, 380]], [[110, 260], [290, 430]]); assert.ok(await cam('dist') < dist - 1, 'a pinch zooms'); await p.touch([[130, 340], [260, 340]], [[195, 275], [195, 405]]); assert.ok(Math.abs(await cam('yaw') - yaw) > .5, 'a twist turns'); assert.equal(await props(), n, 'and neither drops a prop');
  await p.run(`vtt.setTool('terrain'); vtt.sheet(''); vtt.O.mat = 3; vtt.O.h = 0`); const map = await p.run(`JSON.stringify(vtt.cells)`); await p.touch([[150, 330]], [[230, 380]]); assert.notEqual(await p.run(`JSON.stringify(vtt.cells)`), map, 'one finger paints');
  assert.deepEqual(p.errors, []);
});
