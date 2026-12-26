'use strict';
/* Props people build themselves: paper shapes stacked in a small 3D workshop.
   A prop is a list of parts. Lengths are in sixteenths of a square (about 4 inches), measured from the middle
   of the square the prop stands on: {k: shape, x, z: middle, y: underside, w, d, h: size, r: turn in 45° steps, m: material}. */
const SHAPES = { b: 'Box', c: 'Tube', n: 'Cone', y: 'Pyramid', o: 'Ball', w: 'Ramp' };
// [name, swatch, shader material]. 40 and up index the coloured pencils in engine.js.
const PAPERS = [['Wood', '#dcae78', 6], ['Stone', '#b9bcc6', 8], ['Paper', '#fbfaf4', 40], ['Dark', '#565866', 41], ['Red', '#d8443c', 42], ['Blue', '#3b78c2', 43], ['Green', '#5c9e47', 44], ['Yellow', '#efb32f', 45], ['Orange', '#ea7d2c', 46], ['Violet', '#8a63b5', 47], ['Bone', '#ece4cf', 48], ['Teal', '#3f9c9a', 49]];
const MAX_PARTS = 30, WAYS = [[0, 'Walk past'], [1, 'Slows'], [2, 'Blocks']];
const partCache = new Map();
// Definitions come from the shared table, so clean every number.
function parseParts(str) {
  if (partCache.has(str)) return partCache.get(str); let a = []; try { a = JSON.parse(str); } catch { }
  const n = (v, d, lo, hi) => Number.isFinite(+v) ? Math.min(hi, Math.max(lo, Math.round(+v))) : d;
  a = (Array.isArray(a) ? a : []).slice(0, MAX_PARTS).filter(p => p && SHAPES[p.k]).map(p => ({ k: p.k, x: n(p.x, 0, -24, 24), z: n(p.z, 0, -24, 24), y: n(p.y, 0, 0, 64), w: n(p.w, 6, 1, 48), d: n(p.d, 6, 1, 48), h: n(p.h, 6, 1, 48), r: n(p.r, 0, 0, 7), m: n(p.m, 0, 0, PAPERS.length - 1) }));
  if (partCache.size > 300) partCache.clear(); partCache.set(str, a); return a;
}
const LOOPS = (() => { // unit shapes as stacks of rings, bottom to top: [height 0..1, points]
  const ring = (n, s) => Array.from({ length: n }, (_, i) => [Math.cos(i / n * 6.28319 + .3927) * s, Math.sin(i / n * 6.28319 + .3927) * s]), sq = [[-.5, -.5], [.5, -.5], [.5, .5], [-.5, .5]], tip = [[0, 0]], o = ring(8, .52);
  return { b: [[0, sq], [1, sq]], c: [[0, o], [1, o]], n: [[0, o], [1, tip]], y: [[0, sq], [1, tip]], o: [[0, tip], [.15, ring(8, .37)], [.5, o], [.85, ring(8, .37)], [1, tip]] };
})();
function drawPart(g, p, F = 0) {
  const U = 1 / 16, a = p.r * Math.PI / 4, c = Math.cos(a), s = Math.sin(a), mat = PAPERS[p.m][2] + F, o = { w: .02, over: .018, wob: .5, twice: false };
  const at = (x, y, z) => [(p.x + (x * p.w) * c + (z * p.d) * s) * U, (p.y + y * p.h) * U, (p.z - (x * p.w) * s + (z * p.d) * c) * U];
  if (p.k === 'w') { // ramp, low edge towards +z
    const A = at(-.5, 0, -.5), B = at(.5, 0, -.5), C = at(.5, 0, .5), D = at(-.5, 0, .5), E = at(-.5, 1, -.5), G = at(.5, 1, -.5);
    g.face([A, E, G, B], mat); g.face([D, C, G, E], mat); g.face([A, D, E], mat); g.face([B, G, C], mat);
    for (const [m, n] of [[A, B], [B, C], [C, D], [D, A], [A, E], [B, G], [E, G], [E, D], [G, C]]) g.line(m, n, o); return;
  }
  const L = LOOPS[p.k].map(([y, r]) => r.map(q => at(q[0], y, q[1])));
  L.forEach((r, i) => {
    const n = r.length; if (n > 1 && !(p.k === 'o' && i !== 2)) r.forEach((q, j) => g.line(q, r[(j + 1) % n], o));
    const t = L[i + 1]; if (!t) { if (n > 1) g.face(r.slice().reverse(), mat); return; }
    for (let j = 0; j < Math.max(n, t.length); j++) { const A = r[j % n], B = r[(j + 1) % n], C = t[j % t.length], D = t[(j + 1) % t.length]; g.face(n === 1 ? [A, C, D] : t.length === 1 ? [A, C, B] : [A, C, D, B], mat); if (p.k !== 'c' || j % 2 === 0) g.line(A, C, o); }
  });
}
const drawParts = (g, parts, F) => parts.forEach(p => drawPart(g, p, F));

const SAMPLES = {
  Bed: [['b', 0, 0, 3, 12, 28, 3, 0], ['b', 0, -14, 0, 13, 2, 12, 0], ['b', 0, 14, 0, 13, 2, 7, 0], ['b', 0, 2, 6, 11, 22, 2, 4], ['b', 0, -10, 6, 9, 5, 3, 2]],
  Statue: [['b', 0, 0, 0, 13, 13, 3, 1], ['b', 0, 0, 3, 10, 10, 2, 1], ['n', 0, 0, 5, 9, 9, 16, 1], ['b', 0, 0, 14, 12, 3, 3, 1], ['o', 0, 0, 18, 6, 6, 6, 1], ['b', 7, 0, 5, 1, 1, 20, 7]],
  Signpost: [['b', 0, 0, 0, 2, 2, 22, 0], ['b', 3, 1, 16, 12, 1, 4, 0], ['b', -3, 1, 11, 11, 1, 4, 0], ['o', 0, 0, 0, 7, 6, 3, 1]],
  Tent: [['w', 0, 4, 0, 15, 8, 14, 6], ['w', 0, -4, 0, 15, 8, 14, 6, 4], ['b', 0, 0, 0, 1, 1, 17, 0]],
};
const sample = k => SAMPLES[k].map(([k, x, z, y, w, d, h, m, r = 0]) => ({ k, x, z, y, w, d, h, m, r }));

/* One extra renderer, shared by the workshop and the pictures in the props tray. */
const Shop = {
  B: null, pics: new Map(),
  init() {
    if (this.B !== null) return this.B; const cv = document.createElement('canvas'); cv.id = 'shop'; cv.tabIndex = 0; cv.setAttribute('aria-label', 'Prop workshop. Arrow keys move the selected shape, Page Up and Page Down lift it, Delete removes it.');
    try { this.B = new Pencil(cv); } catch { return this.B = false; }
    this.B.sunAt = [.5, 0, .5]; this.B.sunR = 3.4; return this.B;
  },
  pic(key, draw, big = 1) { // a small still of whatever draw(g) builds
    if (this.pics.has(key)) return this.pics.get(key); const B = this.init(), out = document.createElement('canvas'); out.width = 132; out.height = 116; if (!B) return out;
    const g = new Geo(), keep = { ...B.cam }; draw(g); this.pm = B.upload(g, this.pm);
    let top = 0; for (let i = 1; i < g.v.length; i += 7) top = Math.max(top, g.v[i]); const size = Math.max(1, top * .95, big);
    B.size = [132, 116]; B.sky = [.984, .98, .957]; B.cam = { x: .5, y: top * .47, z: .5, yaw: .55, pitch: .5, dist: 2.05 * size + .25 };
    B.resize(); B.render({ statics: [this.pm], tokens: [], over: null, boil: 0 }, []); out.getContext('2d').drawImage(B.canvas, 0, 0, 132, 116);
    B.size = B.sky = null; B.cam = keep; if (this.pics.size > 120) this.pics.clear(); this.pics.set(key, out); return out;
  },
};
const spread = parts => Math.max(1, ...parts.map(p => (Math.max(Math.abs(p.x), Math.abs(p.z)) + Math.max(p.w, p.d) / 2) / 9));

/* The workshop. ui = {el, swatch, dlg, openDlg, toast}; from = {name, parts, way}; save(def) stores the result. */
function openWorkshop(ui, from, save) {
  const { el, swatch, dlg, openDlg, toast } = ui, B = Shop.init(); if (!B) return toast('The prop workshop needs a second 3D view, which this browser refused.');
  let parts = from.parts.map(p => ({ ...p })), way = from.way, name = from.name, sel = parts.length - 1, m = 0; const past = [], cv = B.canvas;
  const mark = () => { past.push(JSON.stringify(parts)); if (past.length > 60) past.shift(); }, cur = () => parts[sel];
  const tidy = () => { parts = [...parseParts(JSON.stringify(parts))].map(p => ({ ...p })); };
  B.cam = { x: .5, y: .45, z: .5, yaw: .6, pitch: .55, dist: 4.6 };
  const floor = new Geo(); floor.face([[-1, 0, -1], [-1, 0, 2], [2, 0, 2], [2, 0, -1]], 0);
  for (const [a, b] of [[[0, 0], [1, 0]], [[1, 0], [1, 1]], [[1, 1], [0, 1]], [[0, 1], [0, 0]]]) floor.line([a[0], .006, a[1]], [b[0], .006, b[1]], { w: .03, col: [.23, .47, .76], a: 1 });
  Shop.floor ||= B.upload(floor);
  if (!Shop.fig) { const g = new Geo(); g.prism(0, 0, 14, .43, .4, 0, .1, 30, 0, { w: .02, over: .02 }); Shop.fig = { base: B.upload(g), tex: B.texture(drawCard('knight')) }; }
  let tris = [], queued = false;
  const draw = () => { if (!queued) { queued = true; requestAnimationFrame(() => { queued = false; if (dlg.open && cv.isConnected) paint(); }); } };
  function paint() {
    const g = new Geo(); tris = []; g.x = p => [p[0] + .5, p[1], p[2] + .5]; parts.forEach((p, i) => { const s = g.v.length; drawPart(g, p); tris.push([s, g.v.length, i]); }); tris.v = g.v; Shop.pm = B.upload(g, Shop.pm);
    const o = new Geo(), p = cur(); if (p) { // blue frame round the selected shape
      o.x = q => [q[0] + .5, q[1], q[2] + .5]; const a = p.r * Math.PI / 4, c = Math.cos(a), s = Math.sin(a), k = (x, y, z) => { x *= p.w + .7; z *= p.d + .7; return [(p.x + x * c + z * s) / 16, Math.max(.012, (p.y + (y ? p.h + .35 : -.2)) / 16), (p.z - x * s + z * c) / 16]; }, l = { w: .026, col: [.18, .41, .69], a: 1, over: 0, wob: .2, twice: false }, P = [[-.5, -.5], [.5, -.5], [.5, .5], [-.5, .5]];
      P.forEach((q, i) => { const r = P[(i + 1) % 4]; for (const y of [0, 1]) o.line(k(q[0], y, q[1]), k(r[0], y, r[1]), l); o.line(k(q[0], 0, q[1]), k(q[0], 1, q[1]), l); });
    }
    Shop.over = B.upload(o, Shop.over); B.resize(); B.updateCam(); const t = [-.5, 0, .5], w = 1.12; // a knight stands by for scale
    B.render({ statics: [Shop.floor, Shop.pm], over: Shop.over, boil: 0, tokens: [{ tex: Shop.fig.tex, base: Shop.fig.base, baseM: M4.basis([1, 0, 0], [0, 1, 0], [0, 0, 1], [t[0], .005, t[2]]), tint: [.23, .47, .76], M: M4.basis(V.mul(B.right, w), [0, w * 1.25, 0], V.mul(B.dir, -1), [t[0], .1, t[2]]) }] }, []);
  }
  const hit = (x, y) => { // nearest triangle under the pointer
    B.updateCam(); const r = B.ray(x, y), v = tris.v || []; let best = null, bt = 1e9;
    for (const [s, e, i] of tris) for (let j = s; j < e; j += 21) { const a = v.slice(j, j + 3), u = V.sub(v.slice(j + 7, j + 10), a), w = V.sub(v.slice(j + 14, j + 17), a), h = V.cross(r, w), det = V.dot(u, h); if (Math.abs(det) < 1e-9) continue; const q = V.sub(B.eye, a), f = V.dot(q, h) / det, n = V.cross(q, u), g = V.dot(r, n) / det, t = V.dot(w, n) / det; if (f >= 0 && g >= 0 && f + g <= 1 && t > 0 && t < bt) { bt = t; best = { i, p: V.add(B.eye, V.mul(r, t)) }; } }
    return best;
  };
  const level = (x, y, h) => { B.updateCam(); const r = B.ray(x, y), t = (h - B.eye[1]) / (Math.abs(r[1]) < .02 ? -.02 : r[1]); return V.add(B.eye, V.mul(r, t)); };
  const lim = () => { const c = B.cam; c.pitch = Math.min(1.5, Math.max(.08, c.pitch)); c.dist = Math.min(12, Math.max(1.6, c.dist)); draw(); };
  const xy = e => { const b = cv.getBoundingClientRect(); return [e.clientX - b.left - cv.clientLeft, e.clientY - b.top - cv.clientTop]; }, ptr = new Map(); let act = null, pinch = 0;
  cv.oncontextmenu = e => e.preventDefault();
  cv.onpointerdown = e => {
    cv.setPointerCapture(e.pointerId); const [x, y] = xy(e); ptr.set(e.pointerId, [x, y]); if (ptr.size > 1) { act = null; pinch = 0; return; }
    const h = e.button ? null : hit(x, y); if (h) { sel = h.i; const p = cur(); act = { part: p, g: level(x, y, h.p[1]), h: h.p[1], x: p.x, z: p.z }; side(); } else act = { x, y }; draw();
  };
  cv.onpointermove = e => {
    if (!ptr.has(e.pointerId)) return; const [x, y] = xy(e); ptr.set(e.pointerId, [x, y]);
    if (ptr.size > 1) { const [a, b] = [...ptr.values()], L = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) B.cam.dist *= pinch / Math.max(20, L); pinch = L; return lim(); }
    if (!act) return; if (!act.part) { B.cam.yaw -= (x - act.x) * .01; B.cam.pitch += (y - act.y) * .008; act.x = x; act.y = y; return lim(); }
    const g = level(x, y, act.h), c = v => Math.min(24, Math.max(-24, v)), nx = c(act.x + Math.round((g[0] - act.g[0]) * 16)), nz = c(act.z + Math.round((g[2] - act.g[2]) * 16)); if (nx === act.part.x && nz === act.part.z) return;
    if (!act.moved) { mark(); act.moved = true; } act.part.x = nx; act.part.z = nz; draw();
  };
  cv.onpointerup = cv.onpointercancel = e => { ptr.delete(e.pointerId); if (act?.moved) side(); act = null; pinch = 0; };
  cv.onwheel = e => { e.preventDefault(); B.cam.dist *= Math.exp(Math.min(120, Math.max(-120, e.deltaY)) * .0016); lim(); };
  cv.onkeydown = e => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); return undo(); }
    const p = cur(); if (!p) return; const D = { ArrowUp: [0, 1], ArrowDown: [0, -1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.key];
    if (D) { const x = B.right[0] * D[0] + B.fwd[0] * D[1], z = B.right[2] * D[0] + B.fwd[2] * D[1]; if (Math.abs(x) > Math.abs(z)) set('x', p.x + Math.sign(x)); else set('z', p.z + Math.sign(z)); }
    else if (e.key === 'PageUp') set('y', p.y + 1); else if (e.key === 'PageDown') set('y', p.y - 1); else if (e.key === 'Delete' || e.key === 'Backspace') cut(); else return; e.preventDefault();
  };
  const undo = () => { if (past.length) { parts = JSON.parse(past.pop()); sel = Math.min(sel, parts.length - 1); all(); } };
  const set = (k, v) => { const p = cur(); if (!p) return; mark(); p[k] = v; tidy(); all(); };
  const cut = () => { if (!cur()) return; mark(); parts.splice(sel, 1); sel = Math.min(sel, parts.length - 1); all(); };
  const full = () => parts.length >= MAX_PARTS && (toast(`A prop can have ${MAX_PARTS} shapes.`), true);
  const add = k => { if (full()) return; mark(); const p = cur(); parts.push({ k, x: p ? p.x : 0, z: p ? p.z : 0, y: p ? p.y + p.h : 0, w: 8, d: 8, h: 8, r: 0, m }); sel = parts.length - 1; tidy(); B.cam.y = Math.min(2, Math.max(.45, Math.max(...parts.map(q => q.y + q.h)) / 32)); all(); };
  const settle = () => { // rest on the highest shape under any part of this one, or on the paper
    const p = cur(); if (!p) return; const box = q => { const a = q.r % 2 ? .3536 * (q.w + q.d) : q.r % 4 ? q.d / 2 : q.w / 2, b = q.r % 2 ? .3536 * (q.w + q.d) : q.r % 4 ? q.w / 2 : q.d / 2; return [q.x - a, q.x + a, q.z - b, q.z + b]; }, a = box(p);
    set('y', Math.max(0, ...parts.filter(q => { const b = box(q); return q !== p && q.y + q.h <= p.y + 1 && a[0] < b[1] - .01 && b[0] < a[1] - .01 && a[2] < b[3] - .01 && b[2] < a[3] - .01; }).map(q => q.y + q.h)));
  };
  const box = el('div', { className: 'ctl' }), title = el('input', { id: 'propname', maxLength: 30, value: name, placeholder: 'Name your prop' }); title.oninput = () => { name = title.value; };
  const btn = (t, on, o = {}) => el('button', { type: 'button', textContent: t, onclick: on, ...o }), row = (...k) => el('div', { className: 'row' }, ...k);
  // Rebuilding the controls must not lose keyboard focus, so buttons are found again by id.
  function side() {
    const had = document.activeElement?.id, p = cur(), step = (k, l, by = 1) => el('div', { className: 'step' }, el('span', { textContent: l }), btn('−', () => set(k, p[k] - by), { id: 'p-' + k + '0', ariaLabel: l + ' less' }), el('b', { textContent: p[k] }), btn('+', () => set(k, p[k] + by), { id: 'p-' + k + '1', ariaLabel: l + ' more' }));
    const mat = p ? p.m : m;
    box.replaceChildren(el('div', {}, el('span', { textContent: 'Add a shape' }), row(...Object.entries(SHAPES).map(([k, l]) => btn(l, () => add(k), { id: 'p-add' + k })))),
      el('div', {}, el('span', { textContent: 'Paper' }), row(...PAPERS.map(([l, c], i) => { const b = el('button', { type: 'button', id: 'p-m' + i, title: l, ariaLabel: l, onclick: () => { m = i; if (p) set('m', i); else side(); } }, swatch(c)); b.setAttribute('aria-pressed', i === mat); return b; }))),
      ...(p ? [el('div', { className: 'steps' }, step('w', 'Width'), step('d', 'Depth'), step('h', 'Height'), step('y', 'Lift')), row(btn('Turn', () => set('r', (p.r + 1) % 8), { id: 'p-turn' }), btn('Drop down', settle, { id: 'p-drop', title: 'Rest it on whatever is below' }), btn('Copy', () => { if (full()) return; mark(); parts.push({ ...p, x: Math.min(24, p.x + 3) }); sel = parts.length - 1; all(); }, { id: 'p-copy' }), btn('Remove', cut, { id: 'p-cut' }))]
        : [el('div', {}, el('span', { textContent: 'Or start from' }), row(...Object.keys(SAMPLES).map(k => btn(k, () => { mark(); parts = sample(k); sel = -1; if (!name || SAMPLES[name]) { name = k; title.value = k; } all(); }))))]),
      row(btn('Undo', undo, { id: 'p-undo', disabled: !past.length }), btn('Clear', () => { if (parts.length) { mark(); parts = []; sel = -1; all(); } }, { id: 'p-clear' })));
    if (had?.startsWith('p-')) document.getElementById(had)?.focus();
  }
  const all = () => { side(); draw(); };
  const ways = row(), drawWays = () => ways.replaceChildren(...WAYS.map(([v, l]) => { const b = btn(l, () => { way = v; drawWays(); }); b.setAttribute('aria-pressed', v === way); return b; }));
  drawWays(); side();
  openDlg(el('h2', { textContent: from.edit ? 'Change your prop' : 'Build your own prop' }), el('div', { className: 'shop' },
    el('div', { className: 'bench' }, cv, el('p', { textContent: 'Drag a shape to slide it. Drag the paper to turn the view, scroll or pinch to zoom. The blue square is one 5 ft square.' })), box, el('div', { className: 'done' }, el('label', { textContent: 'Name', htmlFor: 'propname' }), title, el('span', { textContent: 'When a mini moves through it' }), ways,
      row(btn(from.edit ? 'Save changes' : 'Glue it together', () => { if (!parts.length) return toast('Add a shape first.'); const str = JSON.stringify(parts); if (save({ name: name.trim().slice(0, 30) || 'My prop', parts: str, way }) !== false) dlg.close(); }, { id: 'glue' }), btn('Cancel', () => dlg.close())))));
  dlg.classList.add('wide'); dlg.addEventListener('close', () => dlg.classList.remove('wide'), { once: true }); draw();
}
