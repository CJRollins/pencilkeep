// Makes the pictures in docs/, used by the README and the front page. Run it with: npm run screenshots
import path from 'node:path';
import { openTable, ROOT, sleep } from './browser.mjs';
const out = n => path.join(ROOT, 'docs', n + '.webp');
const shoot = async (view, work) => { const p = await openTable(view); try { await work(p); } finally { await p.close(); } };
const bare = p => p.run(`document.head.insertAdjacentHTML('beforeend', '<style>body>:not(#gl,#tags,#total){display:none!important}</style>')`); // the map alone, without the tools
const cam = (p, k) => p.run(`Object.assign(vtt.R.cam, ${JSON.stringify(k)}); vtt.setTool(vtt.O.shotTool || 'move')`);
const at = async (p, x, y, z) => JSON.parse(await p.run(`JSON.stringify(vtt.R.screen([${x}, ${y}, ${z}]).slice(0, 2))`));

const table = p => (async () => {
  await cam(p, { x: 11, z: 10.5, yaw: .5, pitch: .8, dist: 22 }); await sleep(700); await p.picture(out('battle'));
  // a fireball in the crypt
  await p.run(`vtt.O.shotTool = 'measure'; vtt.O.shape = 'circle'`); await cam(p, { x: 9.5, z: 8.5, yaw: .45, pitch: .95, dist: 19 }); await sleep(700);
  const goblin = JSON.parse(await p.run(`JSON.stringify((t => [t.x, t.z])(vtt.tokens.find(t => t.name === 'Goblin')))`)); await p.mouse(await at(p, goblin[0] + .5, 0, goblin[1] + 1), await at(p, goblin[0] + 4.5, 0, goblin[1] + 1)); await sleep(500); await p.picture(out('rules'));
})();
const makers = async p => {
  await p.run(`vtt.setTool('props'); document.getElementById('build').click()`); await sleep(500); await p.press('Statue'); await sleep(700);
  const box = JSON.parse(await p.run(`JSON.stringify((b => ({ x: b.x + b.width / 2 - 416, y: b.y + 14, width: 832, height: 520 }))(document.getElementById('dlg').getBoundingClientRect()))`)); await p.picture(out('props'), false, box);
  await p.run(`document.getElementById('dlg').close(); vtt.setTool('move'); vtt.atlas(true)`); await sleep(400); await p.run(`vtt.world.fit()`); await sleep(1000); await p.picture(out('world'));
};
const castle = async p => {
  await p.run(`(() => { const { cells } = sketchBattle('castle', 'h', 2024), d = {}; cells.forEach((c, i) => { const b = 'b' + (i / 96 | 0); d[b] = (d[b] || '') + c.m + c.h + c.p + (c.r + c.f * 4 + c.d * 8).toString(36); });
    vtt.change([...Object.entries(d).map(([b, v]) => ['map', b, { d: v }]), ...[...vtt.S.ink.keys()].map(k => ['ink', k, null]), ...[...vtt.S.tokens].filter(([, t]) => !['Knight', 'Wizard', 'Rogue', 'Cleric'].includes(t.name)).map(([k]) => ['tokens', k, null])]);
    [['Knight', 11, 18], ['Wizard', 12, 21], ['Rogue', 9, 16], ['Cleric', 13, 17]].forEach(([n, x, z]) => vtt.setTok(vtt.tokens.find(t => t.name === n).id, { x, z })); })()`);
  await bare(p); await cam(p, { x: 5.2, z: 14.2, yaw: .6, pitch: .8, dist: 32 }); // the map sits to the right, leaving room for the title
  await sleep(900); await p.picture(out('castle'));
};
const phone = async p => { await cam(p, { x: 10, z: 10.5, yaw: .5, pitch: .95, dist: 26 }); await sleep(700); await p.picture(out('phone')); };
await Promise.all([shoot({}, table), shoot({}, makers), shoot({ width: 1680, height: 900 }, castle), shoot({ width: 390, height: 780, touch: true, scale: 1.5 }, phone)]);
console.log('Saved battle, rules, props, world, castle and phone in docs/.');
