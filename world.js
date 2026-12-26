'use strict';
/* The world map: a hex grid for overland travel, drawn by the same pencil engine as the battle map.
   Hexes are flat-topped, one unit from middle to corner, in columns q and rows r (odd columns sit half a hex lower).
   Everything lives in the 'world' collection: size, party, journal, one document per place (p...) and the land in
   pieces of 24 columns by 4 rows (h<column>_<row>), four characters a hex: land, road, river, unexplored. */
const LAND = { // name, swatch, shader material, D&D 5.5e: fastest pace (2 Fast, 1 Normal, 0 Slow), encounter distance in feet, DCs to forage, navigate, search
  g: ['Grassland', '#9dcb78', 2, 2, '6d6 × 10', 15, 5, 15], f: ['Forest', '#4f8f4c', 2, 1, '2d8 × 10', 10, 15, 15], h: ['Hills', '#b9c47c', 2, 1, '2d10 × 10', 15, 10, 15],
  m: ['Mountains', '#a3a6b1', 8, 0, '4d10 × 10', 20, 15, 20], s: ['Swamp', '#5f9f94', 49, 0, '2d8 × 10', 10, 15, 20], d: ['Desert', '#e8d3a0', 48, 1, '6d6 × 10', 20, 10, 10],
  a: ['Arctic', '#eef4f8', 40, 2, '6d6 × 10', 20, 10, 10], c: ['Coast', '#dcc49a', 5, 1, '2d10 × 10', 10, 5, 15], w: ['Water', '#8cc0ea', 3, -1, '6d6 × 10', 15, 10, 15], b: ['Blank', '#f7f5ec', 0, 2, '', 0, 0, 0],
};
const PACES = [['Slow', 18, 'Advantage on Perception and Survival checks.'], ['Normal', 24, 'Disadvantage on Stealth checks.'], ['Fast', 30, 'Disadvantage on Perception, Survival and Stealth checks.']];
const PLACES = (() => { // paper models, in the workshop's part format: shape, x, z, y, w, d, h, paper, turn
  const house = (x, z, r = 0, c = 4) => [['b', x, z, 0, 4, 3, 3, 10, r], ['y', x, z, 3, 5, 4, 3, c, r]], keep = (x, z, h, c = 5) => [['c', x, z, 0, 3, 3, h, 1], ['n', x, z, h, 4, 4, 4, c]];
  return {
    village: ['Village', [...house(-4, -2), ...house(4, 0, 2), ...house(-1, 5, 1, 8)]], town: ['Town', [...house(-6, -3), ...house(5, -4, 2, 8), ...house(-5, 4, 1), ...house(5, 4), ...keep(0, 0, 8)]],
    city: ['City', [...house(-7, -2, 2), ...house(-3, -7), ...house(4, -7, 0, 8), ...house(8, -1, 2), ...house(-6, 5, 1, 8), ...house(6, 6, 1), ...house(0, 8), ...keep(-3, 0, 10), ...keep(3, 0, 13), ['b', 0, 0, 0, 7, 5, 7, 1]]],
    castle: ['Castle', [...keep(-5, -5, 8, 4), ...keep(5, -5, 8, 4), ...keep(-5, 5, 8, 4), ...keep(5, 5, 8, 4), ['b', 0, -5, 0, 9, 2, 5, 1], ['b', 0, 5, 0, 9, 2, 5, 1], ['b', -5, 0, 0, 2, 9, 5, 1], ['b', 5, 0, 0, 2, 9, 5, 1], ['b', 0, 0, 0, 5, 5, 11, 1]]],
    tower: ['Tower', [['c', 0, 0, 0, 6, 6, 14, 1], ['n', 0, 0, 14, 8, 8, 6, 9]]], dungeon: ['Dungeon', [['b', 0, -1, 0, 11, 9, 6, 1], ['b', 0, -1, 6, 8, 6, 2, 1], ['b', 0, 4, 0, 4, 1, 4, 3], ['b', -4, 6, 0, 1, 1, 5, 1], ['b', 4, 6, 0, 1, 1, 5, 1]]],
    ruins: ['Ruins', [['b', 0, 0, 0, 13, 11, 1, 1], ['c', -5, -4, 1, 2, 2, 9, 1], ['c', 0, -4, 1, 2, 2, 5, 1], ['c', 5, -4, 1, 2, 2, 8, 1], ['c', -5, 4, 1, 2, 2, 3, 1], ['c', 5, 4, 1, 2, 2, 6, 1], ['c', 1, 3, 1, 2, 6, 2, 1, 1]]],
    temple: ['Temple', [['b', 0, 0, 0, 14, 10, 2, 2], ['b', 0, 0, 2, 7, 6, 6, 10], ...[-5, 0, 5].flatMap(x => [['c', x, -4, 2, 2, 2, 6, 2], ['c', x, 4, 2, 2, 2, 6, 2]]), ['y', 0, 0, 8, 14, 11, 5, 7]]],
    camp: ['Camp', [['w', -4, 1, 0, 6, 3, 5, 6], ['w', -4, -2, 0, 6, 3, 5, 6, 4], ['w', 4, 3, 0, 6, 3, 5, 8], ['w', 4, 0, 0, 6, 3, 5, 8, 4], ['n', 0, 6, 0, 2, 2, 4, 7]]],
    port: ['Port', [...house(-5, -4), ...house(1, -5, 0, 5), ['b', 3, 4, 1, 3, 11, 1, 0], ['b', -4, 5, 0, 4, 8, 2, 0], ['b', -4, 5, 2, 1, 1, 9, 0], ['w', -4, 5, 4, 1, 5, 6, 2]]],
    landmark: ['Landmark', [['b', 0, 0, 0, 5, 5, 2, 1], ['y', 0, 0, 2, 4, 4, 17, 11], ...[[-6, -3], [6, -3], [-5, 5], [5, 5]].map(([x, z]) => ['b', x, z, 0, 2, 2, 6, 1, 1])]],
  };
})();
const placeParts = k => PLACES[k][1].map(([k, x, z, y, w, d, h, m, r = 0]) => ({ k, x, z, y, w, d, h, m, r }));
const R3 = Math.sqrt(3), hexAt = (q, r) => [1.5 * q, R3 * (r + .5 * (q & 1))], CORNER = Array.from({ length: 6 }, (_, i) => [Math.cos(i * Math.PI / 3), Math.sin(i * Math.PI / 3)]);
// Neighbour i lies across the edge from corner i to corner i + 1. Roads and rivers are stored on the hex that owns the edge: directions 0 to 2.
const hexNext = (q, r, i) => { const o = q & 1; return [[q + 1, r + o], [q, r + 1], [q - 1, r + o], [q - 1, r - 1 + o], [q, r - 1], [q + 1, r - 1 + o]][i]; };
const hexFar = (a, b) => { const c = ([q, r]) => { const z = r - (q - (q & 1)) / 2; return [q, z, -q - z]; }, u = c(a), v = c(b); return Math.max(...u.map((n, i) => Math.abs(n - v[i]))); };
const hexUnder = (x, z) => { let best = null, bd = 1e9; const q0 = Math.round(x / 1.5); for (let q = q0 - 1; q < q0 + 2; q++) { const r = Math.round(z / R3 - .5 * (q & 1)), c = hexAt(q, r), d = Math.hypot(c[0] - x, c[1] - z); if (d < bd) { bd = d; best = [q, r]; } } return best; };

/* ---------- A made-up region ---------- */
function sketchRegion(seed, w = 24, h = 16) {
  let s = seed % 2147483646 + 1; const rnd = () => (s = s * 16807 % 2147483647) / 2147483647, any = a => a[Math.floor(rnd() * a.length)];
  const field = size => { const g = Array.from({ length: 900 }, rnd), f = (x, y) => { const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, k = (a, b) => g[((b + 40) * 30 + a + 40) % 900], e = t => t * t * (3 - 2 * t), m = (a, b, t) => a + (b - a) * t; return m(m(k(i, j), k(i + 1, j), e(u)), m(k(i, j + 1), k(i + 1, j + 1), e(u)), e(v)); }; return (x, y) => f(x / size, y / size) + .45 * f(x / size * 2.3 + 9, y / size * 2.3 + 5); };
  const hi = field(6), wet = field(5), side = Math.floor(rnd() * 4), all = [];
  for (let r = 0; r < h; r++) for (let q = 0; q < w; q++) { const edge = [q / w, 1 - q / w, r / h, 1 - r / h][side]; all.push({ q, r, e: hi(q, r) + Math.min(.55, edge * 1.9), m: wet(q, r), t: 'g', road: 0, river: 0, f: 0 }); }
  const at = (q, r) => q >= 0 && r >= 0 && q < w && r < h ? all[r * w + q] : null, near = c => [0, 1, 2, 3, 4, 5].map(i => at(...hexNext(c.q, c.r, i))).filter(Boolean);
  const byE = [...all].sort((a, b) => a.e - b.e), n = all.length; byE.forEach((c, i) => { c.t = i < n * .2 ? 'w' : i > n * .9 ? 'm' : i > n * .76 ? 'h' : 'g'; });
  const plain = byE.filter(c => c.t === 'g').sort((a, b) => a.m - b.m); plain.forEach((c, i) => { const u = i / plain.length; if (u < .13 && c.r > h * .35) c.t = 'd'; else if (u > .93 && c.r > h * .2) c.t = 's'; else if (u > .58) c.t = 'f'; });
  for (const c of all) { if (c.r < h * .14 && 'gfh'.includes(c.t) && rnd() < .75) c.t = 'a'; if (c.t === 'g' && rnd() < .6 && near(c).some(o => o.t === 'w')) c.t = 'c'; }
  const mark = (a, b, k) => { for (let i = 0; i < 6; i++) { const o = hexNext(a.q, a.r, i); if (o[0] === b.q && o[1] === b.r) { if (i < 3) a[k] |= 1 << i; else b[k] |= 1 << i - 3; } } };
  const linked = (a, b, k) => { for (let i = 0; i < 6; i++) { const o = hexNext(a.q, a.r, i); if (o[0] === b.q && o[1] === b.r) return i < 3 ? a[k] >> i & 1 : b[k] >> i - 3 & 1; } };
  const path = (from, goal, cost) => { const D = new Map([[from, 0]]), P = new Map(), Q = new Set([from]); while (Q.size) { let c = null; for (const o of Q) if (!c || D.get(o) < D.get(c)) c = o; Q.delete(c); if (goal(c)) { const out = [c]; while (P.has(out[0])) out.unshift(P.get(out[0])); return out; } for (const o of near(c)) { const v = D.get(c) + cost(c, o); if (v < (D.get(o) ?? 1e9)) { D.set(o, v); P.set(o, c); Q.add(o); } } } return []; };
  const lay = (p, k) => p.forEach((c, i) => i && mark(p[i - 1], c, k));
  const peaks = all.filter(c => c.t === 'm'); for (let i = 0; i < 3 && peaks.length; i++) lay(path(any(peaks), c => c.t === 'w', (a, b) => .3 + Math.max(0, b.e - a.e) * 12 + b.e), 'river');
  const sites = [], used = [], wetEdge = c => [0, 1, 2, 3, 4, 5].some(i => { const o = at(...hexNext(c.q, c.r, i)); return o && (o.t === 'w' || linked(c, o, 'river')); });
  const A = ['Ash', 'Bram', 'Cold', 'Dun', 'Elder', 'Fen', 'Grey', 'Hollow', 'Iron', 'King', 'Long', 'Mill', 'North', 'Oak', 'Raven', 'Stone', 'Thorn', 'Wolf'], B = ['brook', 'bury', 'ford', 'gate', 'ham', 'haven', 'mere', 'moor', 'stead', 'wick', 'watch', 'fell'], C = ['Broken', 'Drowned', 'Forgotten', 'Hungry', 'Last', 'Pale', 'Sunken', 'Whispering'], E = { castle: ['Keep', 'Hold'], tower: ['Spire', 'Beacon'], dungeon: ['Crypt', 'Vault', 'Pit'], ruins: ['Halls', 'Columns'], temple: ['Shrine', 'Sanctum'], landmark: ['Stones', 'Needle'], camp: ['Camp'] };
  const name = k => { for (;;) { const v = E[k] ? `The ${any(C)} ${any(E[k])}` : any(A) + any(B); if (!sites.some(p => p.name === v)) return v; } };
  const put = (k, ok, gap = 3) => { const c = all.filter(c => c.t !== 'w' && c.q && c.r && c.q < w - 1 && c.r < h - 1 && ok(c) && used.every(u => hexFar([u.q, u.r], [c.q, c.r]) >= gap)); const p = c.length ? any(c) : null; if (p) { used.push(p); sites.push({ q: p.q, r: p.r, k, name: name(k), c: p }); } return p; };
  const low = c => 'gcf'.includes(c.t); put('city', c => low(c) && wetEdge(c), 4); put('port', c => near(c).some(o => o.t === 'w')); put('town', low, 4); put('town', low, 4); for (let i = 0; i < 4; i++) put('village', c => 'gcfhd'.includes(c.t)); const homes = sites.map(p => p.c);
  put('castle', c => 'hg'.includes(c.t)); put('dungeon', c => 'mhs'.includes(c.t)); put('ruins', c => 'fsd'.includes(c.t)); put('temple', c => 'fhm'.includes(c.t)); put('landmark', c => 'da'.includes(c.t)); put('tower', c => 'hfc'.includes(c.t));
  const step = (a, b) => linked(a, b, 'road') ? .25 : ({ g: 1, c: 1.1, d: 1.6, f: 1.7, a: 1.8, h: 2, s: 4, m: 5, w: 60 })[b.t]; homes.forEach((c, i) => { if (i) { const p = path(c, o => homes.indexOf(o) >= 0 && homes.indexOf(o) < i, step); if (!p.some(o => o.t === 'w')) lay(p, 'road'); } });
  return { w, h, cells: all, sites: sites.map(({ c, ...p }) => p) };
}

function makeWorld(x) {
  const { S, $, el, pick, swatch, tip, clamp, num, uid, rgb, toast } = x, COLS = 24, ROWS = 4, MAXW = 48, MIN = 8;
  const W = { on: false, tool: 'travel' }, o = { land: 'g', brush: 1, line: 'road', place: 'village', fog: 1, add: 4, side: 'e', match: true };
  let box = { q: 0, r: 0, w: 24, h: 16 }, mi = 6, hex = [], sites = [], party = null, lines = [], sel = null, plan = null, hover = null, ground, over, pad, faces = null, pos = null, first = null, drawnQ = 0;
  const inBox = (q, r) => q >= box.q && r >= box.r && q < box.q + box.w && r < box.r + box.h, at = (q, r) => inBox(q, r) ? hex[(r - box.r) * box.w + q - box.q] : null;
  const hidden = c => c.f && !x.gm(), topOf = c => !c ? 0 : hidden(c) ? .06 : c.t === 'w' ? .04 : .1;
  W.box = () => [1.5 * box.q - 1, R3 * (box.r - .5), 1.5 * (box.q + box.w - 1) + 1, R3 * (box.r + box.h)]; // edges of the paper in world units

  /* ---------- Reading and writing ---------- */
  const piece = (cx, b) => `h${cx}_${b}`, EMPTY = 'b000'.repeat(COLS * ROWS), code = c => c.t + c.road + c.river + (c.f ? 1 : 0);
  function pieces(cs, B, keep = true) {
    const out = [];
    for (let b = Math.floor(B.r / ROWS); b * ROWS < B.r + B.h; b++) for (let cx = Math.floor(B.q / COLS); cx * COLS < B.q + B.w; cx++) {
      const id = piece(cx, b), old = String(keep && S.world.get(id)?.d || EMPTY); let d = '';
      for (let i = 0; i < COLS * ROWS; i++) { const q = cx * COLS + i % COLS - B.q, r = b * ROWS + (i / COLS | 0) - B.r; d += q >= 0 && r >= 0 && q < B.w && r < B.h ? code(cs[r * B.w + q]) : old.substr(i * 4, 4).padEnd(4, '0'); }
      out.push(['world', id, { d }]);
    }
    return out;
  }
  const newer = ([, id, v]) => (S.world.get(id)?.d ?? EMPTY) !== v.d;
  function docsOf(g) { // a whole region as documents
    const start = g.sites.find(p => p.k === 'town') || g.sites[0] || { q: 2, r: 2 };
    return [...pieces(g.cells, { q: 0, r: 0, w: g.w, h: g.h }, false), ...g.sites.map((p, i) => ['world', 'p' + i + 's', { ...p, note: '', hid: false }]), ['world', 'size', { q: 0, r: 0, w: g.w, h: g.h, mi }], ['world', 'party', { q: start.q, r: start.r, day: 0, prog: 0, pace: 1, boat: 0, fly: false, route: '[]' }], ['world', 'journal', { l: '[]' }]];
  }
  // Until somebody changes something, everyone sees the same ready-made region and nothing is stored.
  const source = () => { if (S.world.has('size')) return S.world; if (!first) { const g = sketchRegion(SAMPLE_SEED), c = g.sites.find(p => p.k === 'dungeon'); if (c) { c.name = 'Crypt by the stream'; c.map = 'main'; } first = new Map(docsOf(g).map(([, id, v]) => [id, v])); } return first; };
  const whole = list => { if (S.world.has('size')) return list; const have = new Set(list.map(l => l[1])); return [...[...source()].filter(([id]) => !have.has(id)).map(([id, v]) => ['world', id, v]), ...list]; };
  const put = list => x.change(whole(list));
  W.link = (id, map) => whole([['world', id, { ...raw(id), map }]]); W.places = () => { if (!hex.length) W.refresh(); return sites; }; W.find = id => { const p = W.places().find(p => p.id === id); if (!p) return; if (W.tool !== 'travel') W.setTool('travel'); sel = [p.q, p.r]; plan = null; card(); x.drawOpts(); x.goTo({ x: 1.5 * p.q, z: R3 * (p.r + (p.q & 1) / 2) }); x.dirty(); };
  const save = extra => { const list = [...pieces(hex, box).filter(newer), ...(extra || [])]; if (list.length) put(list); else W.refresh(); };
  const raw = id => source().get(id) || {}, setParty = p => ['world', 'party', { ...raw('party'), ...p }];
  let stroke = false; // while a stroke is being drawn, changes from the table wait until it is finished
  W.refresh = () => {
    if (stroke) return;
    const D = source(), z = D.get('size') || {}; box = { q: num(z.q, 0, -200, 200) | 0, r: num(z.r, 0, -200, 200) | 0, w: num(z.w, 24, MIN, MAXW) | 0, h: num(z.h, 16, MIN, MAXW) | 0 }; mi = num(z.mi, 6, .25, 500);
    hex = Array.from({ length: box.w * box.h }, (_, k) => ({ q: box.q + k % box.w, r: box.r + (k / box.w | 0), t: 'b', road: 0, river: 0, f: 0 })); sites = [];
    for (const [id, v] of D) {
      const m = /^h(-?\d{1,2})_(-?\d{1,3})$/.exec(id);
      if (m) { const d = String(v.d || ''); for (let i = 0; i < COLS * ROWS; i++) { const s = d.substr(i * 4, 4); if (s.length < 4) break; const c = at(m[1] * COLS + i % COLS, m[2] * ROWS + (i / COLS | 0)); if (c) Object.assign(c, { t: LAND[s[0]] ? s[0] : 'b', road: num(s[1], 0, 0, 7), river: num(s[2], 0, 0, 7), f: s[3] === '1' ? 1 : 0 }); } }
      else if (id[0] === 'p' && id !== 'party' && PLACES[v.k]) sites.push({ id, q: num(v.q, 0, -999, 999) | 0, r: num(v.r, 0, -999, 999) | 0, k: v.k, name: String(v.name || PLACES[v.k][0]).slice(0, 40), note: String(v.note || '').slice(0, 2000), hid: !!v.hid, map: /^(main|m[\w-]{3,40})$/.test(v.map) ? v.map : '' });
    }
    sites = sites.filter(p => at(p.q, p.r)); const p = D.get('party') || {}; let route = []; try { route = JSON.parse(p.route || '[]'); } catch { }
    party = { q: clamp(num(p.q, box.q, -999, 999) | 0, box.q, box.q + box.w - 1), r: clamp(num(p.r, box.r, -999, 999) | 0, box.r, box.r + box.h - 1), day: num(p.day, 0, 0, 99999), prog: num(p.prog, 0, 0, 999), pace: num(p.pace, 1, 0, 2) | 0, boat: num(p.boat, 0, 0, 999), fly: !!p.fly, route: [] };
    let a = [party.q, party.r]; for (const s of Array.isArray(route) ? route.slice(0, 300) : []) { if (!Array.isArray(s) || !at(s[0], s[1]) || hexFar(a, s) !== 1) break; party.route.push([s[0], s[1]]); a = s; }
    try { lines = JSON.parse(raw('journal').l || '[]'); } catch { lines = []; } if (!Array.isArray(lines)) lines = [];
    if (sel && !at(...sel)) sel = null; plan = plan && at(...plan) ? plan : null;
    if (W.on) { build(); drawPad(); tags(); card(); journal(); x.dirty(); }
  };

  /* ---------- Drawing ---------- */
  const chance = (q, r, i) => { const v = Math.sin(q * 127.1 + r * 311.7 + i * 74.7) * 43758.5453; return v - Math.floor(v); };
  const seen = p => { const c = at(p.q, p.r); return x.gm() || (!p.hid && c && !c.f); }, siteAt = (q, r) => sites.find(p => p.q === q && p.r === r && seen(p));
  function decor(g, c, busy) { // little paper hills, trees and peaks; the middle stays clear for places and roads
    const thin = { w: .018, over: .015, wob: .5, twice: false }, j = i => chance(c.q, c.r, i), F = c.f ? 100 : 0;
    const spots = (n, lo, hi, z = 0) => Array.from({ length: n }, (_, i) => { const a = (i + j(i + z) * .6) / n * 6.283 + j(9 + z) * 6, d = busy ? .66 : lo + (hi - lo) * j(i + 20 + z); return [Math.cos(a) * d, Math.sin(a) * d, j(i + 40 + z)]; });
    const cone = (X, Z, r, h, y, m, n = 5) => g.prism(X, Z, n, r, 0, y, y + h, m + F, X * 9, thin);
    if (c.t === 'f') for (const [X, Z, k] of spots(busy ? 5 : 7, .18, .66)) { const s = (busy ? .7 : 1) * (.8 + k * .4); cone(X, Z, .17 * s, .46 * s, .02, 7); }
    if (c.t === 'm') { const L = busy ? spots(3, .6, .7) : [[-.24, .1, .8], [.3, -.16, .35], [.18, .42, 0]]; for (const [X, Z, k] of L) { const s = (busy ? .5 : .85) + k * .35, r = .36 * s, h = .92 * s; cone(X, Z, r, h, 0, 8); cone(X, Z, r * .36, h * .36, h * .65, 40); } }
    if (c.t === 'h') for (const [X, Z, k] of spots(3, .3, .42)) { const s = (busy ? .6 : 1) * (.8 + k * .4); g.prism(X, Z, 7, .3 * s, .13 * s, 0, .2 * s, 2 + F, k * 6, thin); }
    if (c.t === 's') for (const [X, Z] of spots(6, .2, .7)) for (const d of [-.05, 0, .05]) g.line([X + d, .01, Z], [X + d * 2.2, .17, Z], { ...thin, w: .02, col: [.2, .36, .2] });
    if (c.t === 'd') for (const [X, Z] of spots(4, .2, .6)) { let p = null; for (let i = 0; i < 5; i++) { const q = [X - .2 + i * .1, .012, Z - Math.sin(i / 4 * Math.PI) * .09]; if (p) g.line(p, q, { ...thin, w: .024, col: [.68, .47, .2] }); p = q; } }
    if (c.t === 'a') for (const [X, Z] of spots(4, .2, .65)) g.line([X - .11, .012, Z], [X + .11, .012, Z + .03], { ...thin, col: [.36, .58, .8] });
    if (c.t === 'a' && j(3) > .5 && !busy) cone(.3, -.2, .15, .4, 0, 40);
  }
  function build() {
    const g = new Geo(), edge = (c, i) => { const [X, Z] = hexAt(c.q, c.r), a = CORNER[i], b = CORNER[(i + 1) % 6]; return [[X + a[0], Z + a[1]], [X + b[0], Z + b[1]]]; };
    for (const c of hex) {
      const [X, Z] = hexAt(c.q, c.r), y = topOf(c), hide = hidden(c), F = c.f && !hide ? 100 : 0, m = hide ? 10 : LAND[c.t][2] + F;
      g.face(CORNER.map(p => [X + p[0], y, Z + p[1]]).reverse(), m);
      for (let i = 0; i < 6; i++) {
        const n = at(...hexNext(c.q, c.r, i)), yn = topOf(n), [a, b] = edge(c, i);
        if (y > yn) g.face([[a[0], yn, a[1]], [a[0], y, a[1]], [b[0], y, b[1]], [b[0], yn, b[1]]], hide || c.t === 'w' ? 0 : 5);
        if (i < 3 || !n) { const shore = !n || (c.t === 'w') !== (n.t === 'w'), h = Math.max(y, yn) + .004; g.line([a[0], h, a[1]], [b[0], h, b[1]], shore && !hide && !(n && hidden(n)) ? { w: .055, over: .04 } : { w: .02, over: .02, twice: false, a: .6 }); }
      }
      if (hide) continue; const s = siteAt(c.q, c.r), busy = !!s || links(c, 'road').length > 0 || links(c, 'river').length > 0;
      g.x = p => [p[0] + X, p[1] + y, p[2] + Z]; decor(g, c, busy);
      for (const [k, w, col] of [['river', .13, [.2, .45, .78]], ['road', .085, [.5, .3, .15]]]) for (const i of links(c, k)) { // each hex draws its own half, bowed a little so lines look drawn by hand
        const n = hexNext(c.q, c.r, i), t = hexAt(...n), e = [(t[0] - X) / 2, (t[1] - Z) / 2], bow = (chance(Math.min(c.q, n[0]), Math.min(c.r, n[1]), k === 'road' ? 5 : 6) - .5) * .2 * (i < 3 ? 1 : -1), mid = [e[0] * .5 - e[1] * bow, e[1] * .5 + e[0] * bow];
        if (k === 'river' && c.t === 'w') continue; g.line([0, .014, 0], [mid[0], .014, mid[1]], { w, col, over: .03, a: .95, wob: .5, twice: k === 'road' }); g.line([mid[0], .014, mid[1]], [e[0], .014, e[1]], { w, col, over: .03, a: .95, wob: .5, twice: k === 'road' });
      }
      if (s) drawParts(g, placeParts(s.k), F); g.x = p => p;
    }
    ground = x.R().upload(g, ground);
  }
  const drawPad = () => { const [a, b, c, d] = W.box(); pad = x.pad(a, b, c, d, pad, true); };
  const links = (c, k) => [0, 1, 2, 3, 4, 5].filter(i => { const n = at(...hexNext(c.q, c.r, i)); return n && (i < 3 ? c[k] >> i & 1 : n[k] >> i - 3 & 1); });
  function link(a, b, k, on) { for (let i = 0; i < 6; i++) { const n = hexNext(a.q, a.r, i); if (n[0] !== b.q || n[1] !== b.r) continue; const c = i < 3 ? a : b, bit = 1 << i % 3; c[k] = on ? c[k] | bit : c[k] & ~bit; } }
  const ringAt = (g, q, r, k, opt) => { const c = at(q, r), [X, Z] = hexAt(q, r), y = topOf(c) + .03; CORNER.forEach((p, i) => { const n = CORNER[(i + 1) % 6]; g.line([X + p[0] * k, y, Z + p[1] * k], [X + n[0] * k, y, Z + n[1] * k], { twice: false, over: .02, a: 1, ...opt }); }); };
  const spot = () => { // where the party stands, part way along its next step
    const a = hexAt(party.q, party.r), n = party.route[0]; if (!n || !party.prog) return [a[0], topOf(at(party.q, party.r)), a[1]]; const b = hexAt(...n), t = clamp(party.prog / Math.max(.001, cost([party.q, party.r], n)), 0, .95); return [a[0] + (b[0] - a[0]) * t, Math.max(topOf(at(party.q, party.r)), topOf(at(...n))), a[1] + (b[1] - a[1]) * t];
  };
  W.draw = (dt, boil, dice) => {
    const R = x.R(), g = new Geo(), to = spot(), blue = rgb(PEN.blue), red = rgb(PEN.red); if (!ground) W.refresh();
    if (!pos) pos = [...to]; const k = x.calm ? 1 : 1 - Math.exp(-dt * 6); pos = pos.map((v, i) => v + (to[i] - v) * k); if (Math.hypot(pos[0] - to[0], pos[2] - to[2]) > .01) x.dirty(); else pos = [...to];
    const go = shownRoute(); if (go.length) { let a = [to[0], to[2]], ya = to[1]; for (const s of go) { const b = hexAt(...s), y = topOf(at(...s)); for (let i = 0; i < 4; i += 2) g.line([a[0] + (b[0] - a[0]) * i / 4, Math.max(y, ya) + .05, a[1] + (b[1] - a[1]) * i / 4], [a[0] + (b[0] - a[0]) * (i + 1) / 4, Math.max(y, ya) + .05, a[1] + (b[1] - a[1]) * (i + 1) / 4], { w: .1, col: red, a: 1, over: .03, twice: false }); a = b; ya = y; } }
    if (sel && at(...sel)) ringAt(g, ...sel, .9, { w: .07, col: blue }); if (hover && at(...hover)) for (const c of W.tool === 'land' || W.tool === 'hide' ? disc(hover, o.brush - 1) : [hover]) ringAt(g, ...c, .97, { w: .045, col: blue });
    let label = null; if (W.tool === 'size') { if (quarter() !== drawnQ) x.drawOpts(); const n = room(); if (n > 0) { const B = grown(n), sideHex = []; for (let r = B.r; r < B.r + B.h; r++) for (let q = B.q; q < B.q + B.w; q++) if (!inBox(q, r)) sideHex.push([q, r]); for (const h of sideHex) ringAt(g, ...h, .96, { w: .05, col: blue }); } }
    over = R.upload(g, over); faces ||= ['wizard', 'knight', 'rogue'].map(n => R.texture(drawCard(n)));
    const tilt = clamp((R.cam.pitch - .75) / .8, 0, 1) * .95, up = [R.fwd[0] * Math.sin(tilt), Math.cos(tilt), R.fwd[2] * Math.sin(tilt)], base = x.base(), here = siteAt(party.q, party.r) && !party.prog, list = [], z = clamp(R.cam.dist / 20, 1, 2.2); // the party grows as you zoom out, so it stays easy to find
    [[-.27, 0], [0, .1], [.27, 0]].forEach(([dx, dz], i) => { dx *= z; const w = .58 * z, h = w * 1.25, f = here ? -.62 : 0, px = pos[0] + R.right[0] * dx - R.fwd[0] * (dz - f), pz = pos[2] + R.right[2] * dx - R.fwd[2] * (dz - f); list.push({ tex: faces[i], base, tint: rgb([PEN.violet, PEN.red, PEN.dark][i]), baseM: M4.basis([.46 * z, 0, 0], [0, .5, 0], [0, 0, .46 * z], [px, pos[1] + .02, pz]), M: M4.basis(V.mul(R.right, w), V.mul(up, h), V.mul(R.dir, -1), [px - R.fwd[0] * Math.sin(tilt) * h * .4, pos[1] + .07, pz - R.fwd[2] * Math.sin(tilt) * h * .4]) }); });
    const [a, b, c, d] = W.box(), need = Math.hypot(c - a, d - b) / 2 + 3, sr = need <= 26 ? need : Math.min(need, [20, 30, 45, 60].find(v => v >= R.cam.dist * 1.1) || 60); R.sunR = sr; R.sunAt = sr >= need ? [(a + c) / 2, 0, (b + d) / 2] : [Math.round(R.cam.x), 0, Math.round(R.cam.z)]; R.orgX = a; R.grid = 0;
    R.render({ statics: [pad, ground], tokens: list, over, boil }, dice); placeTags();
  };
  const tagOf = new Map(), partyTag = $('tags').appendChild(el('div', { className: 'tag wt on' }));
  function tags() { const live = new Set(); for (const p of sites) { live.add(p.id); let e = tagOf.get(p.id); if (!e) { e = el('div', { className: 'tag wt' }); tagOf.set(p.id, e); $('tags').append(e); } e.textContent = (p.hid ? '(hidden) ' : '') + p.name; } for (const [id, e] of tagOf) if (!live.has(id)) { e.remove(); tagOf.delete(id); } }
  function placeTags() {
    const R = x.R(), set = (e, p, show, at = 'translate(-50%,-100%)') => { const s = R.screen(p); e.hidden = !show || s[2] <= 0; if (!e.hidden) e.style.transform = `translate(${s[0].toFixed(1)}px,${s[1].toFixed(1)}px) ${at}`; };
    for (const p of sites) { const [X, Z] = hexAt(p.q, p.r), e = tagOf.get(p.id), big = ['city', 'town', 'castle', 'port'].includes(p.k), me = sel && sel[0] === p.q && sel[1] === p.r; if (e) { set(e, [X, 1.25, Z], seen(p) && (me || R.cam.dist < 34 || (big && R.cam.dist < 60))); e.classList.toggle('on', !!me); } }
    partyTag.textContent = dayText(party.day); const f = siteAt(party.q, party.r) && !party.prog ? .62 : 0; set(partyTag, [pos[0] - R.fwd[0] * f, pos[1], pos[2] - R.fwd[2] * f], true, 'translate(-50%,9px)');
  }

  /* ---------- Travel (5.5e): 8 hours a day at a pace the land allows ---------- */
  const dayText = d => { const f = d % 1; return `Day ${Math.floor(d + 1e-6) + 1}${f < .01 || f > .999 ? '' : f < .4 ? ', morning' : f < .7 ? ', midday' : ', evening'}`; };
  function paceIn(a, b) { // miles a day on the way from a to b, 0 if it can't be done
    const c = at(...b); if (party.fly) return PACES[2][1]; if (!c) return 0; if (hidden(c)) return PACES[Math.min(party.pace, 1)][1];
    if (c.t === 'w') return party.boat; const h = at(...a), i = [0, 1, 2, 3, 4, 5].find(i => { const n = hexNext(...a, i); return n[0] === b[0] && n[1] === b[1]; }), road = i !== undefined && h && links(h, 'road').includes(i);
    return PACES[Math.min(party.pace, LAND[c.t][3] + (road ? 1 : 0))][1];
  }
  const cost = (a, b) => { const m = paceIn(a, b); return m > 0 ? mi / m : Infinity; };
  function route(goal) { // quickest way from the party
    const key = c => c[0] + ',' + c[1], D = new Map([[key([party.q, party.r]), 0]]), P = new Map(), Q = [[0, [party.q, party.r]]], done = new Set();
    while (Q.length) { let b = 0; for (let i = 1; i < Q.length; i++) if (Q[i][0] < Q[b][0]) b = i; const [d, c] = Q.splice(b, 1)[0], k = key(c); if (done.has(k)) continue; done.add(k); if (c[0] === goal[0] && c[1] === goal[1]) break; for (let i = 0; i < 6; i++) { const n = hexNext(...c, i), v = d + cost(c, n), kn = key(n); if (at(...n) && v < (D.get(kn) ?? Infinity) - 1e-9) { D.set(kn, v); P.set(kn, c); Q.push([v, n]); } } }
    if (!P.has(key(goal))) return null; const out = [goal]; while (P.has(key(out[0]))) out.unshift(P.get(key(out[0]))); return out.slice(1);
  }
  const shownRoute = () => plan && W.tool === 'travel' ? route(plan) || [] : party.route;
  const lengthOf = r => { let a = [party.q, party.r], d = 0; for (const s of r) { d += cost(a, s); a = s; } return Math.max(0, d - (same(r) ? party.prog : 0)); }, same = r => r[0] && party.route[0] && r[0][0] === party.route[0][0] && r[0][1] === party.route[0][1];
  const span = d => { const n = Math.floor(d + 1e-6), h = Math.round((d - n) * 8); return [n && `${n} day${n > 1 ? 's' : ''}`, h && `${h} hour${h > 1 ? 's' : ''}`].filter(Boolean).join(' ') || 'under an hour'; };
  const logLines = add => ['world', 'journal', { l: JSON.stringify([...lines, ...add].slice(-150)) }];
  function travel(all) {
    const r = shownRoute(); if (!r.length) return; let p = [party.q, party.r], prog = same(r) ? party.prog : 0, day = party.day, i = 0; const add = [], names = new Set(); let miles = 0, news = [];
    const jot = () => { add.push({ d: Math.floor(day - 1e-6) + 1, t: `${Math.round(miles)} miles through ${[...names].join(', ').toLowerCase()}.${news.length ? ' ' + news.join(' ') : ''}` }); miles = 0; names.clear(); news = []; };
    while (i < r.length && add.length < 200) {
      const left = 1 - day % 1 < 1e-4 ? 1 : 1 - day % 1, c = cost(p, r[i]); if (!isFinite(c)) { news.push('The way is blocked.'); break; } const need = c - prog, land = LAND[at(...r[i]).t][0]; names.add(land);
      if (need <= left + 1e-9) { day += need; miles += need / c * mi; prog = 0; p = r[i++]; for (const h of disc(p, 1)) { const q = at(...h); if (q?.f) q.f = 0; } const s = sites.find(s => s.q === p[0] && s.r === p[1] && !s.hid); if (s) news.push(`${i === r.length ? 'Arrived at' : 'Passed'} ${s.name}.`); }
      else { day += left; miles += left / c * mi; prog += left; }
      const f = day % 1; if (f < 1e-6 || f > 1 - 1e-6) { day = Math.round(day); jot(); if (!all) break; }
    }
    if (miles > .01) jot(); const rest = r.slice(i); if (!rest.length) plan = null; put([...pieces(hex, box).filter(newer), setParty({ q: p[0], r: p[1], day, prog: rest.length ? prog : 0, route: JSON.stringify(rest) }), logLines(add)]);
    if (!rest.length) sel = p; x.goTo({ x: hexAt(...p)[0], z: hexAt(...p)[1] }); toast(add.at(-1) ? `Day ${add.at(-1).d}: ${add.at(-1).t}` : 'No distance covered.'); x.drawOpts(); card();
  }
  const rest = () => { const d = Math.floor(party.day + 1e-6) + 1; put([setParty({ day: d }), logLines([{ d, t: 'Rested.' }])]); x.drawOpts(); };

  /* ---------- Tools ---------- */
  W.TOOLS = { travel: ['Travel', 'M5 21V4l12 4-12 5M17 21h3'], land: ['Land', 'M3 19l6-11 4 6 3-4 5 9zM9 8l1.500-3 1.500 3'], lines: ['Roads', 'M9 21q-6-6 2-9t3-9M14 21q-3-5 3-8t2-10'], places: ['Places', 'M4 20v-9l5-4 5 4v9zM14 20v-6h6v6M9 20v-4'], size: ['Map size', 'M12 6l5 3v6l-5 3-5-3V9zM12 3V1M12 23v-2M3 12H1M23 12h-2'], hide: ['Hide', 'M3 12q9-9 18 0-9 9-18 0M4 20L20 4'], erase: ['Erase', 'M4 15L14 5l6 6-9 9H8zM9 10l6 6M4 21h16'] };
  Object.entries(W.TOOLS).forEach(([k, [n, d]], i) => { const b = el('button', { title: `${n} (${i + 1})`, onclick: () => W.setTool(k) }, x.svg(d), n); b.dataset.t = k; $('wtools').append(b); });
  W.setTool = k => { W.tool = k; hover = null; for (const b of $('wtools').children) b.setAttribute('aria-pressed', b.dataset.t === k); x.drawOpts(); card(); if (k === 'size') W.fit(); x.dirty(); };
  const disc = ([q, r], n) => { const out = []; for (let a = q - n; a <= q + n; a++) for (let b = r - n - 1; b <= r + n + 1; b++) if (at(a, b) && hexFar([q, r], [a, b]) <= n) out.push([a, b]); return out; };
  const quarter = () => ((Math.round(x.R().cam.yaw / (Math.PI / 2)) % 4) + 4) % 4, room = () => Math.min(o.add, MAXW - ('we'.includes(o.side) ? box.w : box.h));
  const grown = n => ({ q: box.q - (o.side === 'w' ? n : 0), r: box.r - (o.side === 'n' ? n : 0), w: box.w + ('we'.includes(o.side) ? n : 0), h: box.h + ('ns'.includes(o.side) ? n : 0) });
  W.fit = () => { const [a, b, c, d] = W.box(), k = Math.min(1, innerWidth / innerHeight); x.goTo({ x: (a + c) / 2, z: (b + d) / 2, dist: (Math.max(c - a, d - b) + 5) * 1.28 / k, pitch: 1.05 }); };
  const sizeDoc = B => ['world', 'size', { ...raw('size'), ...B }];
  function extend() {
    const n = room(); if (n <= 0) return; const B = grown(n), cs = Array.from({ length: B.w * B.h }, (_, k) => { const q = B.q + k % B.w, r = B.r + (k / B.w | 0), c = at(q, r); if (c) return c; const e = at(clamp(q, box.q, box.q + box.w - 1), clamp(r, box.r, box.r + box.h - 1)); return { t: o.match ? e.t : 'b', road: 0, river: 0, f: o.match ? e.f : 0 }; });
    put([...pieces(cs, B).filter(newer), sizeDoc(B)]); W.fit(); x.drawOpts(); toast(`Added ${n * mi} miles.`);
  }
  function trim() {
    const n = Math.min(o.add, ('we'.includes(o.side) ? box.w : box.h) - MIN); if (n <= 0) return toast(`The world can't get smaller than ${MIN} hexes.`); const s = o.side, B = { q: box.q + (s === 'w' ? n : 0), r: box.r + (s === 'n' ? n : 0), w: box.w - ('we'.includes(s) ? n : 0), h: box.h - ('ns'.includes(s) ? n : 0) };
    if (party.q < B.q || party.r < B.r || party.q >= B.q + B.w || party.r >= B.r + B.h) return toast('The party is on that side.'); put([sizeDoc(B)]); W.fit(); x.drawOpts(); toast('Cut off. Undo tapes it back on.');
  }
  const fresh = g => { const docs = docsOf(g), ids = new Set(docs.map(d => d[1])); sel = plan = pos = null; x.change([...[...S.world.keys()].filter(id => !ids.has(id)).map(id => ['world', id, null]), ...docs]); W.fit(); x.drawOpts(); };
  W.sheet = () => { const row = (...k) => el('div', { className: 'row' }, ...k), b = (t, f) => el('button', { textContent: t, onclick: () => { f(); x.dlg.close(); } }); x.openDlg(el('h2', { textContent: 'World map' }), el('p', { textContent: `Start a new world. It replaces the land, places and journal${x.solo() ? '' : ' for everyone'}, and Undo brings them back. The battle map stays as it is.` }), row(b('Sketch me a region', () => fresh(sketchRegion(Math.floor(Math.random() * 1e9)))), b('Blank paper', () => fresh({ w: 24, h: 16, sites: [], cells: Array.from({ length: 384 }, () => ({ t: 'b', road: 0, river: 0, f: 0 })) }))), el('p', { textContent: 'To save a world to a file, go back to the battle map and use Sheet there. The file holds both.' }), el('button', { textContent: 'Close', onclick: () => x.dlg.close() })); };
  W.opts = () => ({
    travel: () => {
      const r = shownRoute(), d = lengthOf(r), boat = el('input', { id: 'w-boat', type: 'number', min: 0, value: party.boat }); boat.onchange = () => { put([setParty({ boat: num(boat.value, 0, 0, 999) })]); x.drawOpts(); };
      const info = plan && !r.length && !(plan[0] === party.q && plan[1] === party.r) ? 'Water is in the way. Give the party a boat, or let them fly.' : r.length ? `${Math.round(r.length * mi)} miles, about ${span(d)}.` : 'Tap a hex to plan the way there.';
      return [el('b', { textContent: dayText(party.day) }), el('p', { textContent: info, className: 'big' }), el('div', { className: 'row' }, el('button', { id: 'w-day', textContent: 'Travel until nightfall', disabled: !r.length, onclick: () => travel(false) }), el('button', { id: 'w-all', textContent: 'Go all the way', disabled: !r.length, onclick: () => travel(true) }), el('button', { textContent: 'Rest a day', onclick: rest })),
        ...(party.fly ? [] : [pick(PACES.map((p, i) => [i, p[0]]), party.pace, v => put([setParty({ pace: v })])), tip(`Up to ${PACES[party.pace][1]} miles a day. ${PACES[party.pace][2]}`)]), pick([[false, 'By land'], [true, 'Flying']], party.fly, v => put([setParty({ fly: v })])), ...(party.fly ? [] : [el('div', { className: 'f3 boat' }, el('label', { textContent: 'Boat, miles a day (0 for none)', htmlFor: 'w-boat' }), boat)])];
    },
    land: () => [pick(Object.entries(LAND).map(([k, v]) => [k, v[0]]), o.land, v => { o.land = v; }, (k, l) => [swatch(LAND[k][1]), ' ' + l]), el('div', { className: 'row' }, el('span', { textContent: 'Brush' }), ...pick([[1, '1'], [2, '2'], [3, '3']], o.brush, v => { o.brush = v; }).children)],
    lines: () => [pick([['road', 'Road'], ['river', 'River']], o.line, v => { o.line = v; }), tip(o.line === 'road' ? 'Drag from hex to hex. A good road lets the party go one pace faster than the land allows.' : 'Drag from hex to hex.')],
    places: () => { const g = el('div', { className: 'minis' }); for (const k in PLACES) { const cv = el('canvas', { width: 132, height: 116 }), b = el('button', { onclick: () => { o.place = k; x.drawOpts(); } }, cv, PLACES[k][0]); cv.getContext('2d').drawImage(Shop.pic('place' + k, h => { h.x = p => [p[0] + .5, p[1], p[2] + .5]; drawParts(h, placeParts(k)); }, 1.1), 0, 0); b.setAttribute('aria-pressed', k === o.place); g.append(b); } return [g, tip('Tap a hex to set it down, or tap a place to change it.')]; },
    size: () => {
      drawnQ = quarter(); const n = room(), b = (i, l, a) => { const s = 'nwse'[(drawnQ + i) % 4], e = el('button', { textContent: l, onclick: () => { o.side = s; x.drawOpts(); x.dirty(); } }); e.style.gridArea = a; e.setAttribute('aria-pressed', o.side === s); return e; }, mid = el('span', { textContent: 'World' }); mid.style.gridArea = 'm';
      return [el('b', { textContent: `${box.w} × ${box.h} hexes, ${mi} miles each` }), el('div', { className: 'sides' }, b(0, 'Far side', 'f'), b(1, 'Left', 'l'), mid, b(3, 'Right', 'r'), b(2, 'Near side', 'n')), pick([[2, '2 hexes'], [4, '4'], [8, '8'], [12, '12']], o.add, v => { o.add = v; x.dirty(); }), pick([[true, 'Carry on the edge'], [false, 'Blank paper']], o.match, v => { o.match = v; }),
        el('div', { className: 'row' }, el('button', { id: 'w-grow', textContent: n > 0 ? `Add ${n * mi} miles` : 'Full size', disabled: n <= 0, onclick: extend }), el('button', { textContent: 'Cut off', onclick: trim })), el('span', { textContent: 'Miles across one hex' }), pick([[1, '1'], [3, '3'], [6, '6'], [12, '12'], [24, '24']], mi, v => put([sizeDoc({ mi: v })]))];
    },
    hide: () => [pick([[1, 'Scribble over'], [0, 'Rub out']], o.fog, v => { o.fog = v; }), el('div', { className: 'row' }, el('span', { textContent: 'Brush' }), ...pick([[1, '1'], [2, '2'], [3, '3']], o.brush, v => { o.brush = v; }).children), el('div', { className: 'row' }, el('button', { textContent: 'Cover all', onclick: () => { hex.forEach(c => { c.f = 1; }); for (const h of disc([party.q, party.r], 1)) at(...h).f = 0; save(); } }), el('button', { textContent: 'Reveal all', onclick: () => { hex.forEach(c => { c.f = 0; }); save(); } })), tip('Unexplored land is scribbled out in Player view. As the party travels, the hexes around it are uncovered.')],
    erase: () => [tip('Rub over a hex to remove its roads and rivers. To remove a place, tap it with the Places or Travel tool.')],
  })[W.tool]();
  const stamp = h => { const c = at(...h); if (!c) return; if (W.tool === 'erase') { for (let i = 0; i < 6; i++) { const n = at(...hexNext(c.q, c.r, i)); if (n) { link(c, n, 'road', 0); link(c, n, 'river', 0); } } } else for (const p of disc(h, o.brush - 1)) { const q = at(...p); if (W.tool === 'hide') q.f = o.fog; else q.t = o.land; } };
  const under = (sx, sy) => { const R = x.R(), r = R.ray(sx, sy), t = (.08 - R.eye[1]) / Math.min(r[1], -.02), h = hexUnder(R.eye[0] + r[0] * t, R.eye[2] + r[2] * t); return h && at(...h) ? h : null; };
  // Returns what the drag does, or nothing to slide the paper. A tap on the paper comes back through tap().
  W.down = (sx, sy) => { const h = under(sx, sy); if (!h) return null; if (['land', 'hide', 'erase'].includes(W.tool)) { stroke = true; stamp(h); build(); x.dirty(); return { kind: 'w', at: h }; } if (W.tool === 'lines') stroke = true; if (stroke) return { kind: 'w', at: h }; return null; };
  W.drag = (a, sx, sy) => {
    const h = under(sx, sy); hover = h; x.dirty(); if (!h || (h[0] === a.at[0] && h[1] === a.at[1])) return; const p = hexAt(...a.at), q = hexAt(...h), n = hexFar(a.at, h) * 2; let was = a.at; // walk the hexes in between, so fast strokes leave no gaps
    for (let i = 1; i <= n; i++) { const c = hexUnder(p[0] + (q[0] - p[0]) * i / n + 1e-4, p[1] + (q[1] - p[1]) * i / n + 1e-4); if (!at(...c) || (c[0] === was[0] && c[1] === was[1])) continue; if (W.tool === 'lines') { if (hexFar(was, c) === 1) link(at(...was), at(...c), o.line, 1); } else stamp(c); was = c; } a.at = h; build();
  };
  W.done = () => { stroke = false; save(); }; W.cancel = () => { stroke = false; W.refresh(); };
  W.hover = (sx, sy) => { const h = under(sx, sy); if (String(h) !== String(hover)) { hover = h; x.dirty(); } }; W.leave = () => { hover = null; };
  W.tap = (sx, sy) => {
    const h = under(sx, sy); if (!h) { sel = plan = null; card(); x.drawOpts(); return; }
    if (W.tool === 'places' && !siteAt(...h)) { if (at(...h).t === 'w') return toast('Places need dry land.'); if (sites.some(p => p.q === h[0] && p.r === h[1])) return toast('Something is already there.'); const id = 'p' + uid(); sel = h; put([['world', id, { q: h[0], r: h[1], k: o.place, name: PLACES[o.place][0], note: '', hid: false }]]); return; }
    sel = h; if (W.tool === 'travel') { plan = h[0] === party.q && h[1] === party.r ? null : h; x.drawOpts(); } card(); x.dirty();
  };
  W.brief = () => { // what the strip on a phone says: the tool, and the chosen hex
    const c = sel && at(...sel), p = c && siteAt(...sel), r = shownRoute(), t = W.tool;
    return [{ travel: r.length ? `${Math.round(r.length * mi)} miles, ${span(lengthOf(r))}` : dayText(party.day), land: LAND[o.land][0], lines: o.line === 'road' ? 'Road' : 'River', places: PLACES[o.place][0], size: 'Map size', hide: o.fog ? 'Scribble over' : 'Rub out', erase: 'Erase' }[t], c && ['travel', 'places'].includes(t) ? (p ? p.name : hidden(c) ? 'Unexplored' : LAND[c.t][0]) : ''];
  };
  W.key = k => { const t = Object.keys(W.TOOLS)[+k - 1]; if (t) { W.setTool(t); return true; } if (k === 'escape') { sel = plan = null; card(); x.drawOpts(); x.dirty(); return true; } };

  /* ---------- Card for the chosen hex, and the journal ---------- */
  let cardKey = '';
  function card() {
    const box_ = $('site'), c = sel && at(...sel); box_.hidden = !W.on || !c || !['travel', 'places'].includes(W.tool); if (!c) { cardKey = ''; return; } const p = siteAt(...sel), unknown = hidden(c), L = LAND[c.t], key = JSON.stringify([sel, unknown, c.t, mi, p && [p.id, p.k, p.hid, p.map, x.maps.ok(p.map)], x.gm()]);
    if (key === cardKey) { if (p) for (const k of ['name', 'note']) { const i = $('w-' + k); if (i && i !== document.activeElement) i.value = p[k]; } return; } cardKey = key;
    const facts = unknown ? 'Unexplored.' : c.t === 'b' ? 'Blank paper.' : c.t === 'w' ? `Foraging DC ${L[5]}, navigation DC ${L[6]}, search DC ${L[7]}. Encounters start ${L[4]} ft away.` : `${PACES[L[3]][0]} pace at most${c.t === 'a' ? ' (Fast needs skis or the like)' : ''}. Foraging DC ${L[5]}, navigation DC ${L[6]}, search DC ${L[7]}. Encounters start ${L[4]} ft away.`, kids = [];
    if (p) {
      const set = v => { const cur = raw(p.id); put([['world', p.id, { ...cur, ...v }]]); }, name = el('input', { id: 'w-name', value: p.name, maxLength: 40, ariaLabel: 'Name' }), note = el('textarea', { id: 'w-note', rows: 2, value: p.note, placeholder: x.solo() ? 'Notes' : 'Notes. Everyone at the table can read these.', ariaLabel: 'Notes' }), hid = el('button', { textContent: 'Only GM sees', onclick: () => set({ hid: !p.hid }) }); hid.setAttribute('aria-pressed', p.hid);
      name.onchange = () => set({ name: name.value.trim() || PLACES[p.k][0] }); note.onchange = () => set({ note: note.value });
      const has = p.map && x.maps.ok(p.map), b = (t, f, title = '') => el('button', { textContent: t, title, onclick: f }), rows = has ? [b('Open battle map', () => x.maps.open(p.map), x.solo() ? 'Look without moving the heroes' : 'Only you see it'), b('Take the party in', () => x.maps.take(p.map), x.solo() ? 'Moves the heroes to this map' : 'Moves the heroes and everyone\'s view')] : x.gm() ? [b('Make a battle map', () => x.maps.make({ id: p.id, name: p.name, k: p.k, land: c.t }))] : [];
      if (rows.length) kids.push(el('div', { className: 'row lead' }, ...rows)); kids.unshift(el('h2', {}, name)); kids.push(note, el('p', { textContent: `${PLACES[p.k][0]}. ${L[0]}. ${facts}` }), el('div', { className: 'row' }, hid, el('button', { textContent: 'Remove', onclick: () => { put([['world', p.id, null]]); toast(`${p.name} removed. Its battle map stays in the list of maps.`); } }), ...(has && x.gm() ? [b('Unlink map', () => set({ map: '' }), 'The map stays in the list of maps')] : [])));
    } else kids.push(el('h2', { textContent: unknown ? 'Unexplored' : L[0] }), el('p', { textContent: facts }));
    kids.push(el('div', { className: 'row' }, el('button', { textContent: 'Put the party here', title: 'Moves the party without travelling', onclick: () => { plan = null; put([setParty({ q: sel[0], r: sel[1], prog: 0, route: '[]' })]); x.drawOpts(); } }))); box_.replaceChildren(...kids);
  }
  function journal() { const l = [...lines].reverse(); $('trail').replaceChildren(...l.map(v => el('li', {}, el('b', { textContent: 'Day ' + num(v?.d, 1, 1, 99999) }), el('span', { textContent: String(v?.t ?? '').slice(0, 400) })))); if (!l.length) $('trail').append(el('li', { textContent: 'The road is still ahead. Each day of travel is written down here.' })); }
  $('jot').onsubmit = e => { e.preventDefault(); const v = $('jotin').value.trim(); if (!v) return; $('jotin').value = ''; put([logLines([{ d: Math.floor(party.day + 1e-6) + 1, t: v.slice(0, 400) }])]); };
  W.show = on => { W.on = on; if (on) { W.refresh(); W.setTool(W.tool); if (!x.savedCam('wcam')) W.fit(); } else $('site').hidden = true; };
  W.peek = () => ({ box, mi, hex, sites, party, lines, sel, plan, at, route, cost, lengthOf, docs: docsOf }); return W;
}
const SAMPLE_SEED = 20;
