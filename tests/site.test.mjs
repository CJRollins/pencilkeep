// The front page: it fits every screen, loads its pictures and leads to the tabletop.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openTable } from '../tools/browser.mjs';

test('front page', { timeout: 240000 }, async t => {
  const p = await openTable({ page: 'index.html' }); t.after(p.close);
  for (const width of [1920, 1280, 1024, 768, 390, 320]) { await p.send('Emulation.setDeviceMetricsOverride', { width, height: 800, deviceScaleFactor: 1, mobile: width < 700 }); assert.equal(await p.run(`document.documentElement.scrollWidth - document.documentElement.clientWidth`), 0, `nothing sticks out at ${width}`); }
  assert.equal(await p.run(`Promise.all([...document.images].map(i => { i.loading = 'eager'; return i.decode().then(() => i.naturalWidth === +i.getAttribute('width') && i.naturalHeight === +i.getAttribute('height'), () => false); })).then(a => a.length > 4 && a.every(Boolean))`), true, 'every picture loads at its stated size');
  await p.run(`document.querySelector('.play').click()`); await p.until(`location.href.endsWith('play.html') && !!window.vtt?.R && document.getElementById('cover').hidden`);
  assert.deepEqual(p.online, []); assert.deepEqual(p.errors, []);
});
