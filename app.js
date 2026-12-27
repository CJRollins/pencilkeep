'use strict';
/* The table: state, sync, tools and interface. Drawing lives in engine.js, minis in art.js. */
{
const $ = id => document.getElementById(id);
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const svg = d => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 24 24'); const p = document.createElementNS(s.namespaceURI, 'path'); p.setAttribute('d', d); s.append(p); return s; };
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const num = (v, d, a, b) => Number.isFinite(+v) && v !== '' && v !== null ? clamp(+v, a, b) : d;
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const mem = { get(k, d) { try { const v = localStorage.getItem('gpt-' + k); return v === null ? d : JSON.parse(v); } catch { return d; } }, set(k, v) { try { localStorage.setItem('gpt-' + k, JSON.stringify(v)); return true; } catch { return false; } } };

const N = 24, STEP = .5, FT = 5, BAND = 4; // N: squares on a side of one fresh sheet
/* The board is a rectangle of squares from (X0, Z0) up to (X1, Z1). Paper can be added on any side, so
   coordinates may be negative and nothing already on the map ever has to move. */
const MAX_SIDE = 72, MIN_SIDE = 12;
let X0 = 0, Z0 = 0, X1 = N, Z1 = N, W = N, H = N;
const idx = (x, z) => (z - Z0) * W + x - X0, kx = k => X0 + k % W, kz = k => Z0 + (k / W | 0), onBoard = (x, z) => x >= X0 && z >= Z0 && x < X1 && z < Z1;
const COLLS = ['map', 'tokens', 'ink', 'log', 'table', 'props', 'world', 'scenes', 'book'];
const MATS = [['Paper', '#f7f5ec'], ['Stone', '#b9bcc6'], ['Grass', '#9dcb78'], ['Water', '#8cc0ea'], ['Wood', '#dcae78'], ['Dirt', '#d9c19c']];
const PROPS = { t: 'Tree', p: 'Pillar', d: 'Door', s: 'Stairs', b: 'Table', c: 'Chest', u: 'Barrel', x: 'Crate', r: 'Boulder', f: 'Campfire', g: 'Gravestone' };
const OWN = /^[A-Z0-9]$/; // props people built: one document each in 'props', and that id marks the square
const CONDS = [...Object.keys(CONDITIONS), 'Hidden', 'Burning', 'Blessed'];
const PENCILS = [PEN.ink, PEN.red, PEN.blue, PEN.green, PEN.orange];
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);

/* ---------- State ----------
   Everything on the table is a small document in one of five collections. All edits go through change(),
   which gives undo, local saving and sharing for free. */
/* There can be many battle maps. A holds the documents of all of them, where a map other than the first puts its own
   id and a ~ in front of its document ids. S is what the rest of the code works with: the open map, ids without the prefix. */
const SCOPED = new Set(['map', 'tokens', 'ink', 'table']), A = Object.fromEntries(COLLS.map(c => [c, new Map()])), S = Object.fromEntries(COLLS.map(c => [c, new Map()]));
let scene = ''; // '' is the first map
const fullId = (c, id, sc = scene) => !SCOPED.has(c) ? id : id[0] === '~' ? id.slice(1) : id.includes('~') || !sc ? id : sc + '~' + id; // '~x' names a document of the first map from anywhere
const nearId = (c, id) => !SCOPED.has(c) ? id : scene ? (id.startsWith(scene + '~') ? id.slice(scene.length + 1) : null) : id.includes('~') ? null : id;
function lens(cs = COLLS) { for (const c of cs) { S[c] = new Map(); for (const [id, v] of A[c]) { const k = nearId(c, id); if (k !== null) S[c].set(k, v); } } }
let cells = [];                       // W*H of {m,h,p,r,f,d}: material, height, prop, rotation, fogged, difficult terrain
const cell = (x, z) => onBoard(x, z) ? cells[idx(x, z)] : null;
const blankCells = (n = W * H) => Array.from({ length: n }, () => ({ m: 0, h: 0, p: '.', r: 0, f: 0, d: 0 }));
const code = c => `${c.m}${c.h}${c.p}${(c.r + (c.f ? 4 : 0) + (c.d ? 8 : 0)).toString(36)}`, BLANK = '00.0'.repeat(BAND * N);
// The map is stored in pieces 24 squares wide and 4 deep. The first sheet's six pieces are b0 to b5, the rest c<column>_<row>.
const pieceId = (cx, b) => cx === 0 && b >= 0 && b < N / BAND ? 'b' + b : `c${cx}_${b}`;
const pieceAt = id => { let m = /^b([0-5])$/.exec(id); if (m) return [0, +m[1]]; m = /^c(-?\d{1,2})_(-?\d{1,3})$/.exec(id); return m ? [+m[1], +m[2]] : null; };
function parseCells() {
  const out = blankCells();
  for (const [id, v] of S.map) {
    const at = pieceAt(id), d = String(v.d || ''); if (!at) continue;
    for (let i = 0; i < BAND * N; i++) { const x = at[0] * N + i % N, z = at[1] * BAND + (i / N | 0), s = d.substr(i * 4, 4); if (s.length < 4) break; if (!onBoard(x, z)) continue; const r = parseInt(s[3], 16) || 0; out[idx(x, z)] = { m: num(s[0], 0, 0, 5), h: num(s[1], 0, 0, 8), p: PROPS[s[2]] || OWN.test(s[2]) ? s[2] : '.', r: r & 3, f: r >> 2 & 1, d: r >> 3 & 1 }; }
  }
  return out;
}
const ownProp = id => { const v = OWN.test(id) && S.props.get(id); return v ? { id, name: String(v.name || 'My prop').slice(0, 30), str: String(v.parts || '').slice(0, 9000), way: [0, 1, 2].includes(v.way) ? v.way : 0 } : null; };
// Squares cs of board B as documents. What a stored piece holds beyond the board's edge is kept as it is.
function mapDocs(cs, B = { x: X0, z: Z0, w: W, h: H }, keep = true) {
  const out = [];
  for (let b = Math.floor(B.z / BAND); b * BAND < B.z + B.h; b++) for (let cx = Math.floor(B.x / N); cx * N < B.x + B.w; cx++) {
    const id = pieceId(cx, b), old = String(keep && S.map.get(id)?.d || BLANK); let d = '';
    for (let i = 0; i < BAND * N; i++) { const x = cx * N + i % N - B.x, z = b * BAND + (i / N | 0) - B.z; d += x >= 0 && z >= 0 && x < B.w && z < B.h ? code(cs[z * B.w + x]) : old.substr(i * 4, 4).padEnd(4, '0'); }
    out.push(['map', id, { d }]);
  }
  return out;
}
const sheetDocs = cs => mapDocs(cs, { x: 0, z: 0, w: N, h: N }, false);
const newer = ([, id, v]) => (S.map.get(id)?.d ?? BLANK) !== v.d;
// Shared data can come from anyone at the table, so every field is checked before use.
function tok(id, t) {
  const own = typeof t.art === 'string' && t.art, F = own ? {} : FIGS[t.k] || {}, ab = Array.isArray(t.ab) ? t.ab : F.ab || [];
  return { id, name: String(t.name ?? 'Mini').slice(0, 40), k: FIGS[t.k] ? t.k : 'knight', art: typeof t.art === 'string' && t.art.length < 60000 ? t.art : '', x: num(t.x, X0, X0, X1 - 1) | 0, z: num(t.z, Z0, Z0, Z1 - 1) | 0,
    s: num(t.s, 1, 1, 4) | 0, e: num(t.e, 0, 0, 12) | 0, hp: num(t.hp, 0, -999, 9999), max: num(t.max, 10, 1, 9999), i: num(t.i, 0, -20, 99), c: okColor(t.c), cond: (Array.isArray(t.cond) ? t.cond : []).filter(c => CONDS.includes(c)), hid: !!t.hid,
    pc: typeof t.pc === 'boolean' ? t.pc : own ? true : !!F.pc, ac: num(t.ac, F.ac || 10, 0, 40), sp: num(t.sp, F.sp || 30, 0, 300), fly: num(t.fly, F.fly || 0, 0, 300), climb: typeof t.climb === 'boolean' ? t.climb : !!F.climb, pb: num(t.pb, F.pb || 2, 0, 12),
    ab: [0, 1, 2, 3, 4, 5].map(i => num(ab[i], 10, 1, 40)), sv: (Array.isArray(t.sv) ? t.sv : F.sv || []).filter(i => i >= 0 && i < 6), ini: num(t.ini, F.ini ?? Math.floor((num(ab[1], 10, 1, 40) - 10) / 2), -10, 30), atk: String(t.atk ?? F.atk ?? 'Unarmed Strike | +2 | 1 bludgeoning | 5').slice(0, 1500), cr: CR_XP.has(t.cr) ? t.cr : t.cr === undefined ? F.cr || '' : '', sb: typeof t.sb === 'string' ? t.sb.slice(0, 40) : '', note: typeof t.note === 'string' ? t.note.slice(0, 8000) : '',
    tmp: num(t.tmp, 0, 0, 999), exh: num(t.exh, 0, 0, 6) | 0, conc: !!t.conc, cdc: num(t.cdc, 0, 0, 30), mv: num(t.mv, 0, 0, 9999), acts: (Array.isArray(t.acts) ? t.acts : []).filter(a => ACTS.includes(a)), ds: [0, 1].map(i => num(t.ds?.[i], 0, 0, 3) | 0) };
}
let tokens = [];
const undoS = [], redoS = [];
function change(list, how = 'do', sc = scene) {
  const back = [], sent = [];
  for (const [c, id, v] of list) {
    const f = fullId(c, id, sc), k = nearId(c, f); back.push([c, id, A[c].get(f) ?? null]); sent.push([c, f, v]);
    v ? A[c].set(f, v) : A[c].delete(f); if (k !== null) v ? S[c].set(k, v) : S[c].delete(k);
  }
  const step = { sc, b: back.reverse() };
  if (how === 'do') { undoS.push(step); if (undoS.length > 80) undoS.shift(); redoS.length = 0; }
  if (how === 'undo') redoS.push(step);
  if (how === 'redo') undoS.push(step);
  sync.push(sent); refresh(new Set(list.map(l => l[0])));
}
function again(from, how) { // undo and redo go to the map where the change was made
  const e = from.pop(); if (!e) return; if (e.sc !== scene && e.b.some(([c, id]) => SCOPED.has(c) && !id.includes('~')) && (!e.sc || S.scenes.has(e.sc))) openScene(e.sc);
  change(e.b, how, e.sc);
}
const undo = () => again(undoS, 'undo'), redo = () => again(redoS, 'redo');
const setTok = (id, patch, how) => { const t = S.tokens.get(id); if (t) change([['tokens', id, { ...t, ...patch }]], how); };

/* ---------- Sharing ---------- */
const sync = {
  mode: 'wait', remote: Object.fromEntries(COLLS.map(c => [c, new Map()])), pend: new Map(), fly: new Set(), seen: new Set(), db: null,
  push(list) {
    if (this.mode === 'local' || this.mode === 'wait') return this.save();
    if (this.mode === 'seed') { // First edit on an untouched table: store the whole sheet with it.
      this.mode = 'live'; list = []; say('Shared table. Everyone here sees changes live.');
      if (!A.table.has('state')) A.table.set('state', { v: 1, round: 1, turn: '' }); lens(['table']);
      for (const c of COLLS) for (const [id, v] of A[c]) list.push([c, id, v]);
    }
    for (const [c, id, v] of list) this.pend.set(c + '/' + id, v);
    this.pump();
  },
  save() { clearTimeout(this.t); this.t = setTimeout(() => this.store(), 300); }, store() { clearTimeout(this.t); this.t = 0; const ok = mem.set('table', Object.fromEntries(COLLS.map(c => [c, [...A[c]]]))); if (ok !== !this.full) { this.full = !ok; say(ok ? 'Saved in this browser.' : 'Not saved: this browser has no room left.'); if (!ok) toast('This browser could not save your last change. Use Sheet, then Save to a file.'); } },
  async send(key, v, tries = 0) {
    try { const d = this.db.doc(key); await (v ? d.set(v) : d.delete()); }
    catch (e) {
      if (tries < 4 && (e?.code === 'unavailable' || e?.code === 'resource_exhausted')) { await new Promise(r => setTimeout(r, 600 * 2 ** tries + Math.random() * 400)); return this.send(key, this.pend.has(key) ? this.pend.get(key) : v, tries + 1); }
      this.failed = true;
      toast(e?.code === 'invalid_argument' ? 'You can look but not edit. Ask the owner to make you a Contributor.' : e?.code === 'quota_exceeded' ? 'This table is full. Clear old drawings or start a new sheet.' : 'That change was not saved to the shared table.');
    }
  },
  pump() {
    for (const [key, v] of this.pend) {
      if (this.fly.size >= 6) return; if (this.fly.has(key)) continue;
      this.fly.add(key);
      this.send(key, v).then(() => { this.fly.delete(key); if (this.failed || this.pend.get(key) === v) this.pend.delete(key); this.pump(); if (this.failed && !this.fly.size) { this.failed = false; this.pend.clear(); this.adopt(COLLS); } });
    }
  },
  adopt(cs) {
    for (const c of cs) {
      const m = new Map(this.remote[c]);
      for (const [k, v] of this.pend) { const [pc, id] = k.split('/'); if (pc === c) v ? m.set(id, v) : m.delete(id); }
      if (c === 'log' && this.mode === 'live') for (const [id, v] of m) if (!S.log.has(id) && Date.now() - v.t < 8000) showRoll(v);
      A[c] = m;
    }
    lens(cs); refresh(new Set(cs));
  },
  async start() {
    const use = window.claude?.use; if (!use) return this.local('Saved in this browser.');
    const timer = setTimeout(() => this.local('Could not reach the shared table, so changes stay in this browser.'), 10000);
    claude.use('room').then(startRoom, () => { });
    claude.use('downloads').then(d => { downloads = d; }, () => { });
    claude.use('user').then(async u => { if (u && mem.get('gm', null) === null) { gm = await u.canEdit() !== false; paintWho(); refresh(new Set(['map'])); } }).catch(() => { });
    let db = null; try { db = await claude.use('db'); } catch { }
    if (!db) { clearTimeout(timer); return this.local('Sign in to share this table. Changes stay in this browser.'); }
    this.db = db;
    for (const c of COLLS) db.collection(c).onSnapshot(snap => {
      this.remote[c] = new Map(snap.docs.map(d => [d.id, d.data()]));
      if (!snap.metadata.fromCache) this.seen.add(c);
      if (this.mode === 'live') return this.adopt([c]);
      if (this.seen.size < COLLS.length) return;
      clearTimeout(timer);
      if (this.remote.table.has('state')) { undoS.length = redoS.length = 0; this.adopt(COLLS); this.mode = 'live'; say('Shared table. Everyone here sees changes live.'); }
      else if (this.mode !== 'seed') { this.mode = 'seed'; say('Sample encounter. Your first change starts the shared table.'); }
      uncover();
    }, () => { clearTimeout(timer); this.local('Lost the shared table. Changes stay in this browser.'); });
  },
  local(msg) {
    if (this.mode === 'local') return;
    const fresh = this.mode === 'wait'; this.mode = 'local'; say(msg);
    const old = fresh && mem.get('table', null);
    if (old) { for (const c of COLLS) A[c] = new Map(old[c] || []); lens(); refresh(new Set(COLLS)); }
    uncover();
  },
};
const solo = () => sync.mode === 'local'; const say = t => { $('status').textContent = t; };
addEventListener('pagehide', () => { if (sync.t && sync.mode === 'local') sync.store(); }); const uncover = () => { $('cover').hidden = true; };
let toastT; function toast(t) { const e = $('toast'); e.textContent = t; e.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => { e.hidden = true; }, 4200); }

/* Who else is here: pencil tips, minis being dragged, rulers. */
let room = null, peers = [], allPeers = [], downloads = null;
const spotName = () => world.on ? 'world' : scene || 'main', sortPeers = () => { peers = allPeers.filter(p => (p.presence?.at || 'main') === spotName()); dirty = true; };
const myColor = PENCILS[1 + Math.floor(Math.random() * 4)];
const tell = patch => room?.presence(patch).catch(() => { });
function startRoom(r) { if (!r) return; room = r; tell({ n: nick(), c: myColor, at: spotName() }); r.onPeers(ch => { allPeers = ch.peers.filter(p => !p.sameTab && p.kind === 'viewer'); sortPeers(); }, () => { room = null; allPeers = []; peers = []; }); }
const nick = () => ($('nick').value.trim() || 'Player').slice(0, 24);

/* ---------- Starter sheets ---------- */
function mk(k, x, z, o = {}) { const f = FIGS[k]; return ['tokens', uid(), { name: f.name, k, x, z, s: f.size || 1, e: 0, hp: f.hp, max: f.hp, i: 0, c: f.c, cond: [], hid: false, ...o }]; }
const SHEETS = {
  crypt: { name: 'Crypt by the stream', make() {
    const C = blankCells(N * N), at = (x, z) => C[z * N + x] || {}, box = (x0, z0, x1, z1, o) => { for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) Object.assign(at(x, z), o); };
    const room_ = (x0, z0, x1, z1) => { for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) Object.assign(at(x, z), x === x0 || x === x1 || z === z0 || z === z1 ? { m: 0, h: 3 } : { m: 1, h: 0 }); };
    box(0, 15, 23, 23, { m: 2 }); box(0, 0, 3, 15, { m: 2 });
    room_(5, 3, 13, 12); room_(13, 5, 21, 12);
    box(5, 12, 21, 12, { h: 1 }); box(17, 6, 20, 11, { h: 1 }); box(16, 8, 16, 9, { p: 's', r: 3 });
    Object.assign(at(9, 12), { m: 1, h: 0, p: 'd', r: 0 }); Object.assign(at(13, 8), { m: 1, h: 0, p: 'd', r: 1 });
    for (const [x, z] of [[7, 5], [11, 5], [7, 9], [11, 9]]) at(x, z).p = 'p';
    for (const [x, z, p, r] of [[6, 4, 'g', 0], [9, 4, 'g', 0], [12, 4, 'u', 0], [20, 7, 'c', 3], [14, 6, 'x', 0], [14, 7, 'x', 1], [2, 4, 't', 0], [1, 8, 't', 1], [3, 12, 't', 2], [1, 17, 't', 0], [21, 16, 't', 1], [22, 22, 't', 0], [3, 22, 't', 2], [18, 21, 't', 1], [15, 15, 'r', 0], [5, 16, 'f', 0], [4, 14, 'r', 1]]) Object.assign(at(x, z), { p, r });
    for (const [x, z] of [[11, 14], [12, 14], [12, 15], [13, 15], [6, 7], [6, 8]]) at(x, z).d = 1;
    for (let x = 0; x < N; x++) { const z = Math.round(19 + Math.sin(x * .42) * 1.2); for (const d of [0, 1]) Object.assign(at(x, z + d), { m: 3, h: 0, p: '.' }); }
    box(9, 17, 9, 21, { m: 4 }); box(8, 14, 10, 16, { m: 5 }); box(9, 13, 9, 14, { m: 5 });
    box(14, 6, 20, 11, { f: 1 });
    return [...sheetDocs(C), mk('knight', 8, 10, { i: 17 }), mk('wizard', 9, 14, { i: 12, hp: 9 }), mk('rogue', 6, 11, { i: 21, cond: ['Hidden'] }), mk('cleric', 10, 12, { x: 10, z: 10, i: 8 }),
      mk('goblin', 9, 6, { i: 14, hp: 4 }), mk('goblin', 12, 7, { name: 'Goblin archer', i: 14 }), mk('skeleton', 8, 7, { i: 10 }), mk('ogre', 18, 8, { i: 6 }),
      ['ink', uid(), { c: PEN.red, w: .06, p: [790, 560, 860, 640, 925, 700, 1000, 720] }], ['ink', uid(), { c: PEN.red, w: .06, p: [600, 1410, 640, 1490, 700, 1420] }], ['ink', uid(), { c: PEN.red, w: .06, p: [600, 1490, 700, 1400] }],
      ['table', 'state', { v: 1, round: 1, turn: '' }]];
  } },
  forest: { name: 'Forest crossing', make() {
    const C = blankCells(N * N), at = (x, z) => C[z * N + x]; let r = 11; const rnd = () => (r = r * 16807 % 2147483647) / 2147483647;
    for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) {
      const c = at(x, z), river = Math.abs(x - 12 - Math.sin(z * .35) * 2.4), road = Math.abs(z - 12 - Math.sin(x * .3)), hill = 5 - Math.hypot(x - 4, z - 5);
      c.m = 2; if (hill > 0) c.h = Math.min(3, Math.ceil(hill / 1.5));
      if (road < 1.1 && c.h < 1) c.m = 5; if (river < 1.6) Object.assign(c, road < 1.1 ? { m: 4, h: 0 } : { m: 3, h: 0 });
      else if (c.m === 2 && rnd() < .17) Object.assign(c, { p: rnd() < .82 ? 't' : 'r', r: Math.floor(rnd() * 4) });
    }
    return [...sheetDocs(C), mk('ranger', 4, 12, { i: 18 }), mk('knight', 3, 13, { i: 9 }), mk('wizard', 2, 12, { i: 13 }), mk('wolf', 17, 12, { i: 15 }), mk('wolf', 18, 14, { i: 15 }), mk('spider', 18, 6, { i: 11 }), ['table', 'state', { v: 1, round: 1, turn: '' }]];
  } },
  blank: { name: 'Blank sheet', make: () => [...sheetDocs(blankCells(N * N)), ['table', 'state', { v: 1, round: 1, turn: '' }]] },
};
function replaceAll(docs) { const list = []; for (const c of ['map', 'tokens', 'ink', 'table']) for (const id of S[c].keys()) if (!docs.some(d => d[0] === c && d[1] === id)) list.push([c, id, null]); sel = null; change([...list, ...docs]); }

/* ---------- Building geometry from the map ---------- */
const canvas = $('gl'); let R;
let gm = mem.get('gm', null) ?? true, sel = null, dirty = true, statics = [], inkMesh, overMesh, baseMesh, kinds;
const hidden = c => c.f && !gm;
const yOf = c => !c || hidden(c) ? 0 : c.h * STEP - (c.m === 3 ? .17 : 0);
let frozen = null; // heights at the start of a stroke, so a block rising under the pointer doesn't move the aim
const pickH = (x, z) => frozen ? (onBoard(x, z) ? frozen[idx(Math.floor(x), Math.floor(z))] : 0) : heightAt(x, z);
// trueAt is the real height, for rules and minis. heightAt is what this viewer sees, with cutaway walls lowered.
const trueAt = (x, z) => yOf(cell(Math.floor(x), Math.floor(z)));
const seenY = (x, z) => { const c = cell(x, z), y = yOf(c), k = idx(x, z); return c && low[k] ? y - low[k] * Math.max(0, y - lowY[k]) : y; };
const heightAt = (x, z) => seenY(Math.floor(x), Math.floor(z));
const groundAt = (x, z) => { const c = cell(Math.floor(x), Math.floor(z)); return yOf(c) + (c && c.p === 's' && !hidden(c) ? .25 : 0); };

function prop(g, c, x, z, y, F, ys = 1) {
  const a = c.r * Math.PI / 2, co = Math.cos(a), si = Math.sin(a);
  g.x = ([px, py, pz]) => [x + .5 + px * co + pz * si, y + py * ys, z + .5 - px * si + pz * co];
  const thin = { w: .02, over: .025, wob: .6, twice: false }, m = k => k + F;
  switch (c.p) {
    case 't': { const s = .92 + ((x * 7 + z * 13) % 5) * .07; g.prism(0, 0, 6, .11, .09, 0, .5 * s, m(6), 0, thin); g.prism(0, 0, 7, .52 * s, 0, .38 * s, 1.15 * s, m(7), .2, thin); g.prism(0, 0, 7, .42 * s, 0, .8 * s, 1.5 * s, m(7), .7, thin); g.prism(0, 0, 7, .3 * s, 0, 1.2 * s, 1.85 * s, m(7), 1.1, thin); break; }
    case 'p': g.box(0, 0, .74, .74, 0, .13, m(8), thin); g.prism(0, 0, 8, .27, .24, .13, 1.4, m(8), .39, thin); g.box(0, 0, .66, .66, 1.4, 1.53, m(8), thin); break;
    case 'd': g.box(-.44, 0, .12, .26, 0, 1.32, m(6)); g.box(.44, 0, .12, .26, 0, 1.32, m(6)); g.box(0, 0, 1, .28, 1.32, 1.5, m(6)); g.box(0, 0, .76, .1, 0, 1.32, m(4)); g.line([-.38, .35, .06], [.38, .35, .06]); g.line([-.38, 1, .06], [.38, 1, .06]); g.prism(.26, .08, 6, .045, .045, .62, .7, m(9), 0, thin); break;
    case 's': for (let i = 0; i < 4; i++) g.box(0, .375 - i * .25, .96, .25, 0, (i + 1) * STEP / 4, m(8), thin); break;
    case 'b': g.box(0, 0, .94, .62, .42, .5, m(6), thin); for (const [i, j] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) g.box(i * .38, j * .23, .08, .08, 0, .42, m(6), thin); g.prism(.2, .05, 6, .06, .05, .5, .64, m(8), 0, thin); break;
    case 'c': g.box(0, 0, .66, .42, 0, .28, m(6), thin); g.prism(0, 0, 4, .001, .001, 0, .01, m(6), 0, thin); g.box(0, 0, .7, .46, .28, .42, m(6), thin); g.box(0, .23, .12, .05, .2, .34, m(9), thin); break;
    case 'u': g.prism(0, 0, 8, .24, .3, 0, .33, m(6), 0, thin); g.prism(0, 0, 8, .3, .24, .33, .66, m(6), 0, thin); break;
    case 'x': g.box(0, 0, .7, .7, 0, .66, m(4), thin); g.line([-.35, 0, .36], [.35, .66, .36]); g.line([-.35, .66, .36], [.35, 0, .36]); g.line([.36, 0, -.35], [.36, .66, .35]); break;
    case 'r': g.prism(.02, 0, 6, .44, .4, 0, .26, m(8), .3, thin); g.prism(0, .02, 6, .4, .2, .26, .52, m(8), .3, thin); break;
    case 'f': for (let i = 0; i < 7; i++) { const t = i / 7 * 6.283; g.prism(Math.cos(t) * .33, Math.sin(t) * .33, 5, .09, .06, 0, .11, m(8), t, thin); } g.prism(0, 0, 5, .2, 0, .02, .62, m(9), 0, thin); g.prism(.09, .06, 4, .1, 0, .02, .38, m(9), 1, thin); g.line([-.26, .06, -.14], [.26, .1, .14], { w: .08 }); g.line([-.2, .06, .2], [.2, .1, -.2], { w: .08 }); break;
    case 'g': g.box(0, -.1, .52, .16, 0, .5, m(8), thin); g.prism(0, -.1, 4, .001, .001, 0, .01, m(8), 0, thin); g.box(0, -.1, .36, .16, .5, .62, m(8), thin); g.line([0, .2, -.01], [0, .48, -.01], thin); g.line([-.1, .39, -.01], [.1, .39, -.01], thin); g.box(0, .24, .5, .4, 0, .05, m(5), thin); break;
  }
  const own = ownProp(c.p); if (own) drawParts(g, parseParts(own.str), F);
  g.x = p => p;
}
/* ---------- Cutaway walls ----------
   Only for this viewer: walls and doors standing between the camera and a room sink to about 2.5 ft above
   its floor and rise again when the camera moves round. The map data, movement and climbing never change. */
let cut = mem.get('cut', true), indoor = new Uint8Array(W * H); // indoor: floor squares with walls around them
let low = new Float32Array(W * H), lowTo = new Uint8Array(W * H), lowY = new Float32Array(W * H); // how far down (0..1), where it is heading, height when down
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]], isDoor = c => c.p === 'd';
function findRooms() {
  const own = new Uint8Array(W * H), seen = new Uint8Array(W * H); indoor = new Uint8Array(W * H);
  for (let k = 0; k < W * H; k++) { // a square is indoors when most directions run into a wall or door
    const c = cells[k]; if (hidden(c) || isDoor(c)) continue; let hits = 0;
    for (const [dx, dz] of DIRS) for (let i = 1; ; i++) { const q = cell(kx(k) + dx * i, kz(k) + dz * i); if (!q || hidden(q)) break; if (q.h >= c.h + 2 || isDoor(q)) { hits++; break; } }
    own[k] = hits >= 6 ? 1 : 0;
  }
  for (let k = 0; k < W * H; k++) { // a mostly enclosed space counts as one room, gaps in its walls included
    if (seen[k] || hidden(cells[k]) || isDoor(cells[k])) continue; const area = [k]; seen[k] = 1;
    for (let i = 0; i < area.length; i++) for (const [dx, dz] of DIRS.slice(0, 4)) { const x = kx(area[i]) + dx, z = kz(area[i]) + dz, q = cell(x, z), j = idx(x, z); if (q && !seen[j] && !hidden(q) && !isDoor(q) && Math.abs(q.h - cells[area[i]].h) < 2) { seen[j] = 1; area.push(j); } }
    const all = area.reduce((n, j) => n + own[j], 0) >= area.length * .6; for (const j of area) indoor[j] = all ? 1 : own[j];
  }
}
const solid = (q, c) => q && !hidden(q) && (isDoor(q) || q.h > c.h - 2);
function aimCut() { // which walls are in the way from here?
  // Full height from straight above, where nothing is hidden, and while building terrain.
  const on = cut && tool !== 'terrain' && R.cam.pitch < 1.4, e = R.eye, busy = new Set(), next = new Uint8Array(W * H); let moving = false;
  for (const t of tokens) if (shown(t)) for (let i = 0; i < t.s; i++) for (let j = 0; j < t.s; j++) busy.add(idx(t.x + i, t.z + j)); // a wall with a mini on it stays up
  for (let k = 0; k < W * H; k++) {
    const c = cells[k], x = kx(k), z = kz(k), door = isDoor(c); let f = -1;
    if (on && !hidden(c) && !busy.has(k) && (door || (c.h >= 2 && !indoor[k]))) {
      const m = lowTo[k] ? -.3 : .3; // a little slack, so a wall seen edge-on doesn't flutter
      for (const [dx, dz] of DIRS) {
        if ((dx && (x + .5 - e[0]) * dx < m) || (dz && (z + .5 - e[2]) * dz < m)) continue;
        // Look through up to 3 squares of solid wall, but never along the length of a wall.
        const thick = !(dx && dz) && solid(cell(x + dz, z + dx), c) && solid(cell(x - dz, z - dx), c) ? 3 : 1;
        for (let i = 1; i <= thick; i++) { const u = x + dx * i, w = z + dz * i, q = cell(u, w); if (!q || hidden(q)) break; if (isDoor(q) || q.h > (door ? c.h + 1 : c.h - 2)) continue; if (indoor[idx(u, w)]) f = Math.max(f, q.h); break; }
      }
    }
    const to = f >= 0 ? 1 : 0; if (to) lowY[k] = Math.min(c.h, f + 1) * STEP; next[k] = to;
  }
  for (let k = 0; k < W * H; k++) { // a corner post between lowered walls goes down with them
    const c = cells[k], x = kx(k), z = kz(k); let to = next[k];
    if (!to && on && c.h >= 2 && !hidden(c) && !indoor[k] && !busy.has(k)) { const by = DIRS.slice(0, 4).filter(([a, b]) => solid(cell(x + a, z + b), c)).map(([a, b]) => idx(x + a, z + b)); if (by.length > 1 && by.every(j => next[j])) { to = 1; lowY[k] = Math.max(...by.map(j => lowY[j])); } }
    lowTo[k] = to; if (low[k] !== to) moving = true;
  }
  return moving;
}
let cutting = false;
function cutStep(dt) {
  if ((!dirty && !cutting) || act?.kind === 'paint' || act?.kind === 'rect') return; R.updateCam();
  if (!aimCut()) { if (cutting) { cutting = false; buildInk(); dirty = true; } return; }
  cutting = true; const d = calm ? 1 : dt / .22; for (let k = 0; k < W * H; k++) low[k] = lowTo[k] ? Math.min(1, low[k] + d) : Math.max(0, low[k] - d);
  buildBlocks(); dirty = true;
}
const inWall = c => isDoor(c) || c.h >= 2; // props that move with the walls are drawn with them
function buildMap() {
  findRooms(); buildBlocks(); const g = new Geo();
  cells.forEach((c, k) => { if (c.p !== '.' && !hidden(c) && !inWall(c)) prop(g, c, kx(k), kz(k), c.h * STEP, c.f ? 100 : 0); }); statics[2] = R.upload(g, statics[2]);
}
function buildBlocks() {
  const g = new Geo(), segs = new Map(), Y = (x, z) => cell(x, z) ? seenY(x, z) : 0, mat = (x, z) => { const c = cell(x, z); return !c ? 0 : hidden(c) ? 10 : c.m + (c.f ? 100 : 0); };
  // Collect unit edges, then join neighbours so a long wall is one long stroke.
  const seg = (dir, k, i, y, w) => { const key = `${dir}|${k}|${y.toFixed(2)}|${w}`; (segs.get(key) || segs.set(key, []).get(key)).push(i); };
  for (let z = Z0; z < Z1; z++) for (let x = X0; x < X1; x++) {
    const y = Y(x, z), c = cell(x, z);
    g.face([[x, y, z], [x, y, z + 1], [x + 1, y, z + 1], [x + 1, y, z]], mat(x, z) + (low[idx(x, z)] > .5 && c.h >= 2 ? 60 : 0)); // 60: hatched like a cut section
    if (c.d && !hidden(c)) for (const [u, v] of [[.24, .4], [.62, .3], [.44, .78]]) { const o = { w: .032, col: [.5, .3, .16], over: .01, twice: false }; g.line([x + u - .1, y + .02, z + v], [x + u, y + .02, z + v - .16], o); g.line([x + u, y + .02, z + v - .16], [x + u + .1, y + .02, z + v], o); }
    if (c.p !== '.' && !hidden(c) && inWall(c)) prop(g, c, x, z, isDoor(c) ? c.h * STEP : y, c.f ? 100 : 0, isDoor(c) ? 1 - low[idx(x, z)] * .667 : 1);
  }
  const wall = (y0, y1, m, a, b) => { m = m % 100 === 2 ? m + 3 : m % 100 === 3 || m === 10 ? 0 : m; g.face([[a[0], y0, a[1]], [a[0], y1, a[1]], [b[0], y1, b[1]], [b[0], y0, b[1]]], m); };
  for (const [dir, k0, k1, i0, i1] of [['x', Z0, Z1, X0, X1], ['z', X0, X1, Z0, Z1]]) for (let k = k0; k <= k1; k++) for (let i = i0; i < i1; i++) {
    const p = dir === 'x' ? [i, k - 1] : [k - 1, i], q = dir === 'x' ? [i, k] : [k, i], yp = Y(...p), yq = Y(...q), mp = mat(...p), mq = mat(...q);
    if (Math.abs(yp - yq) > .01) {
      const a = dir === 'x' ? [i, k] : [k, i], b = dir === 'x' ? [i + 1, k] : [k, i + 1], hiP = yp > yq, flip = (dir === 'x') === hiP;
      wall(Math.min(yp, yq), Math.max(yp, yq), hiP ? mp : mq, flip ? b : a, flip ? a : b);
      seg(dir, k, i, Math.max(yp, yq), .05); seg(dir, k, i, Math.min(yp, yq), .034);
    } else if (mp !== mq && k > k0 && k < k1) seg(dir, k, i, yp, .022);
  }
  for (const [key, list] of segs) {
    const [dir, k, y, w] = key.split('|'); let s = list[0], e = s; const o = { w: +w, over: .09 };
    for (let j = 1; j <= list.length; j++) if (list[j] !== e + 1) { dir === 'x' ? g.line([s, +y, +k], [e + 1, +y, +k], o) : g.line([+k, +y, s], [+k, +y, e + 1], o); s = e = list[j]; } else e = list[j];
  }
  for (let z = Z0; z <= Z1; z++) for (let x = X0; x <= X1; x++) { // upright strokes at corners
    const q = [Y(x - 1, z - 1), Y(x, z - 1), Y(x, z), Y(x - 1, z)], lv = [...new Set(q)].sort((a, b) => a - b); let from = null;
    for (let i = 0; i < lv.length; i++) { const on = i < lv.length - 1 && (() => { const s = q.map(v => v >= lv[i + 1]), n = s.filter(Boolean).length; return n === 1 || n === 3 || (n === 2 && s[0] === s[2]); })(); if (on && from === null) from = lv[i]; if (!on && from !== null) { g.line([x, from, z], [x, lv[i], z], { w: .046, over: .07 }); from = null; } }
  }
  statics[0] = R.upload(g, statics[0]);
}
function padMesh(X0, Z0, X1, Z1, old, whole) { // the notepad the map is drawn on, its wire binding, and the cutting mat
  const g = new Geo(), a = X0 - 2.3, b = X1 + .9, c = Z0 - 1.3, e = Z1 + .9, top = 0, bot = -.34, f = (x0, z0, x1, z1, y, m) => g.face([[x0, y, z0], [x0, y, z1], [x1, y, z1], [x1, y, z0]], m);
    if (whole) f(X0, Z0, X1, Z1, top, 21);
  f(a, c, X0, e, top, 21); f(X1, c, b, e, top, 21); f(X0, c, X1, Z0, top, 21); f(X0, Z1, X1, e, top, 21); f(X0 - 250, Z0 - 250, X1 + 250, Z1 + 250, bot, 20);
  const P = [[a, c], [b, c], [b, e], [a, e]];
  P.forEach((p, i) => { const q = P[(i + 1) % 4]; g.face([[p[0], bot, p[1]], [p[0], top, p[1]], [q[0], top, q[1]], [q[0], bot, q[1]]], 21); g.line([p[0], top, p[1]], [q[0], top, q[1]], { w: .04, over: .12 }); g.line([p[0], bot, p[1]], [q[0], bot, q[1]], { w: .03 }); });
  P.forEach(p => g.line([p[0], bot, p[1]], [p[0], top, p[1]]));
  for (let z = Math.ceil(Z0 / 2) * 2; z <= Z1; z += 2) for (const d of [-.07, .07]) { let last = null; for (let i = 0; i <= 9; i++) { const t = i / 9 * Math.PI, p = [X0 - 1.86 + Math.cos(t) * .6, Math.sin(t) * .5 - .02, z + d]; if (last) g.line(last, p, { w: .055, over: .01, wob: .3, twice: false, a: 1 }); last = p; } }
  return R.upload(g, old);
}
const buildPad = () => { statics[1] = padMesh(X0, Z0, X1, Z1, statics[1]); };
function buildInk() {
  const g = new Geo(); const all = [...S.ink.values()]; if (act?.kind === 'ink') all.push(act.stroke);
  for (const s of all) {
    const p = Array.isArray(s.p) ? s.p : [], col = rgb(okColor(s.c)), w = num(s.w, .05, .02, .3);
    const pt = i => { const x = num(p[i], 0, -9999, 9999) / 100, z = num(p[i + 1], 0, -9999, 9999) / 100; return x < X0 || z < Z0 || x > X1 || z > Z1 ? null : [x, heightAt(x, z) + .025, z]; };
    for (let i = 0; i + 3 < p.length; i += 2) { const a = pt(i), b = pt(i + 2); if (!a || !b || (!gm && cell(Math.floor(a[0]), Math.floor(a[2]))?.f)) continue; g.line(a, b, { w, col, a: .9, over: w * .3, wob: .25, twice: false }); }
  }
  inkMesh = R.upload(g, inkMesh);
}
function buildBase() { const g = new Geo(); g.prism(0, 0, 14, .43, .4, 0, .1, 30, 0, { w: .03, over: .02 }); baseMesh = R.upload(g); }

/* Textures for minis, made once per drawing. */
const texes = new Map();
function cardTex(t) {
  const key = t.art || (FIGS[t.k].lib ? t.k + t.c : t.k); let x = texes.get(key);
  if (!x) { let own = null; if (t.art) try { const a = JSON.parse(t.art); if (Array.isArray(a)) own = a; } catch { } texes.set(key, x = R.texture(drawCard(t.k, own, t.c))); }
  return x;
}

/* ---------- Refresh after data changes ---------- */
function syncBoard() { // take over the board size from the table; true if it changed
  const v = S.table.get('board') || {}, w = num(v.w, N, MIN_SIDE, MAX_SIDE) | 0, h = num(v.h, N, MIN_SIDE, MAX_SIDE) | 0, x = num(v.x, 0, -300, 300) | 0, z = num(v.z, 0, -300, 300) | 0;
  if (x === X0 && z === Z0 && w === W && h === H) return false;
  const was = { low, lowTo, lowY, X0, Z0, X1, Z1, W }; X0 = x; Z0 = z; W = w; H = h; X1 = x + w; Z1 = z + h;
  low = new Float32Array(W * H); lowTo = new Uint8Array(W * H); lowY = new Float32Array(W * H);
  for (let k = 0; k < W * H; k++) { const u = kx(k), q = kz(k); if (u < was.X0 || q < was.Z0 || u >= was.X1 || q >= was.Z1) continue; const j = (q - was.Z0) * was.W + u - was.X0; low[k] = was.low[j]; lowTo[k] = was.lowTo[j]; lowY[k] = was.lowY[j]; }
  const a = act; act = null; frozen = null; a?.ids?.forEach((q, id) => S.ink.set(id, q)); hoverC = null; buildPad(); return true;
}
function refresh(cs) {
  if (cs.has('scenes') && scene && !S.scenes.has(scene)) openScene('', true); // the map was removed
  if (cs.has('table') && syncBoard()) { for (const c of ['map', 'ink', 'tokens']) cs.add(c); if (tool === 'size') drawOpts(); }
  if ((cs.has('map') || cs.has('props')) && act?.kind !== 'paint') { cells = parseCells(); buildMap(); }
  if (cs.has('map') || cs.has('ink')) buildInk();
  if (cs.has('tokens')) { tokens = [...S.tokens].map(([id, t]) => tok(id, t)); if (sel && !S.tokens.has(sel)) sel = null; syncTags(); }
  if (cs.has('tokens') || cs.has('table')) { drawOrder(); drawCardPanel(); }
  if (cs.has('log')) drawLog(); if (cs.has('world') || cs.has('scenes')) { world.refresh(); showTitle(); } if (cs.has('book') || cs.has('world') || cs.has('scenes') || cs.has('tokens')) { binder.refresh(); stage.refresh(); } if (cs.has('scenes')) follow(); if (cs.has('props') && tool === 'props' && $('tools').childElementCount) drawOpts();
  $('undo').disabled = !undoS.length; $('redo').disabled = !redoS.length; dirty = true;
}
const byId = id => tokens.find(t => t.id === id);
const shown = t => gm || !(t.hid || cell(t.x, t.z)?.f);

/* ---------- Frame ---------- */
const pos = new Map(); // smoothed positions on screen
let act = null, rule = null, dice = [], hoverC = null;
function place(t, dt) {
  const drag = act?.kind === 'move' && act.id === t.id ? act : peers.map(p => p.presence?.drag).find(d => d && d.id === t.id);
  const gx = (drag ? num(drag.x, t.x, X0, X1 - 1) : t.x) + t.s / 2, gz = (drag ? num(drag.z, t.z, Z0, Z1 - 1) : t.z) + t.s / 2, gy = groundAt(gx - .01, gz - .01) + t.e * STEP;
  let p = pos.get(t.id); if (!p) pos.set(t.id, p = { x: gx, y: gy, z: gz });
  const d = Math.hypot(gx - p.x, gz - p.z), k = calm ? 1 : 1 - Math.exp(-dt * 11);
  p.x += (gx - p.x) * k; p.z += (gz - p.z) * k; p.y += (gy - p.y) * k; p.hop = Math.min(.35, d * .3);
  if (d > .004 || Math.abs(gy - p.y) > .004) dirty = true; else Object.assign(p, { x: gx, y: gy, z: gz, hop: 0 });
  return p;
}
const drape = (g, a, b, o) => { const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / .5)); let q = null; for (let i = 0; i <= n; i++) { const x = a[0] + (b[0] - a[0]) * i / n, z = a[1] + (b[1] - a[1]) * i / n, p = [x, heightAt(x, z) + .05, z]; if (q && !(o.dash && i % 2)) g.line(q, p, { over: .02, twice: false, ...o }); q = p; } };
const ring = (g, x, y, z, r, o) => { let q = null; for (let i = 0; i <= 20; i++) { const t = i / 20 * 6.5, k = r * (1 + i * .003), p = [x + Math.cos(t) * k, y, z + Math.sin(t) * k]; if (q) g.line(q, p, { over: .01, twice: false, ...o }); q = p; } };
function shape(g, r, col) { // a measuring line or an area of effect
  const o = { w: .075, col, a: 1 }, h = { w: .035, col, a: .75 }, a = [r.ax, r.az], b = [r.bx, r.bz];
  if (r.t === 'line') { if (Math.hypot(b[0] - a[0], b[1] - a[1]) < .05) return; drape(g, a, b, o); ring(g, a[0], heightAt(...a) + .05, a[1], .14, o); ring(g, b[0], heightAt(...b) + .05, b[1], .14, o); return; }
  const P = outline(r); if (P.length < 3) return;
  P.forEach((p, i) => drape(g, p, P[(i + 1) % P.length], o));
  // Hatch the inside: cut the outline with parallel lines.
  const D = P.map(p => (p[0] + p[1]) * .7071), E = P.map(p => (p[0] - p[1]) * .7071);
  for (let v = Math.min(...D) + .25; v < Math.max(...D); v += .45) { const x = []; for (let i = 0; i < P.length; i++) { const j = (i + 1) % P.length; if ((D[i] < v) !== (D[j] < v)) x.push(E[i] + (E[j] - E[i]) * (v - D[i]) / (D[j] - D[i])); } x.sort((m, n) => m - n); for (let i = 0; i + 1 < x.length; i += 2) drape(g, [(v + x[i]) * .7071, (v - x[i]) * .7071], [(v + x[i + 1]) * .7071, (v - x[i + 1]) * .7071], h); }
}
// 5 ft per square, diagonals count as one square; height counts too.
const feet = (ax, ay, az, bx, by, bz) => Math.round(Math.max(Math.abs(ax - bx), Math.abs(az - bz), Math.abs(ay - by))) * FT;
const ruleText = r => r.t === 'line' ? feet(Math.floor(r.ax), trueAt(r.ax, r.az), Math.floor(r.az), Math.floor(r.bx), trueAt(r.bx, r.bz), Math.floor(r.bz)) + ' ft' : `${areaSize(r) * FT} ft ${AREAS[r.t]}`;
const okRule = r => r && (r.t === 'line' || AREAS[r.t]) && [r.ax, r.az, r.bx, r.bz].every(v => Number.isFinite(v) && Math.abs(v) < 400);

let last = performance.now(), boilN = -1;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(.05, (now - last) / 1000); last = now;
  camStep(dt); if (R.resize()) dirty = true; if (!world.on) cutStep(dt);
  const b = calm ? 0 : Math.floor(now / 260) % 4; if (b !== boilN) { boilN = b; dirty = true; }
  if (R.resize()) dirty = true; if (dice.length) dirty = true;
  if (!dirty || document.hidden) { slow = 0; return; } dirty = false; draw(now, dt); if (mob()) chips();
  // Phones that can't keep up while something moves get a slightly coarser picture.
  slow = now - lastDraw < 400 && now - lastDraw > 34 && (ptr.size || camGoal || dice.length) ? slow + 1 : Math.max(0, slow - 1); lastDraw = now; if (slow > 24 && R.maxDpr > 1.2) { R.maxDpr = Math.max(1.2, Math.min(R.maxDpr, R.dpr) * .8); slow = 0; dirty = true; }
}
let slow = 0, lastDraw = 0;
function draw(now, dt) {
  R.resize(); R.updateCam(); if (world.on) return world.draw(dt, boilN, stepDice(now));
  R.orgX = X0; R.grid = 1;
  const vis = tokens.filter(shown), list = [], g = new Geo(), turn = S.table.get('state')?.turn;
  const tilt = clamp((R.cam.pitch - .75) / .8, 0, 1) * .95; // lean cards back when looking down
  for (const t of vis) {
    const p = place(t, dt), w = t.s * 1.12, hgt = w * 1.25, down = t.hp <= 0, lean = down ? 1.45 : tilt, cy = Math.cos(lean), sy = Math.sin(lean), y = p.y + p.hop;
    const up = [R.fwd[0] * sy, cy, R.fwd[2] * sy], off = sy * hgt * .42;
    list.push({ tex: cardTex(t), base: baseMesh, tint: rgb(t.c), mul: down ? [.72, .72, .75] : [1, 1, 1], baseM: M4.basis([t.s, 0, 0], [0, 1, 0], [0, 0, t.s], [p.x, y + .005, p.z]),
      M: M4.basis(V.mul(R.right, w), V.mul(up, hgt), V.mul(R.dir, -1), [p.x - R.fwd[0] * off, y + .1 + (down ? .05 : 0), p.z - R.fwd[2] * off]) });
    p.top = [p.x + up[0] * hgt - R.fwd[0] * off, y + .1 + hgt * cy, p.z + up[2] * hgt - R.fwd[2] * off];
    if (t.e) { g.line([p.x, groundAt(p.x - .01, p.z - .01), p.z], [p.x, y, p.z], { w: .03 }); ring(g, p.x, groundAt(p.x - .01, p.z - .01) + .04, p.z, t.s * .3, { w: .03 }); }
    if (t.id === turn) ring(g, p.x, y + .04, p.z, t.s * .56, { w: .1, col: rgb(PEN.red), a: 1 });
    if (aim && t.id !== aim.id) ring(g, p.x, y + .035, p.z, t.s * .52, { w: .05, col: rgb(PEN.orange), a: 1 });
    if (t.id === sel) ring(g, p.x, y + .03, p.z, t.s * .49, { w: .07, col: rgb(PEN.blue), a: 1 });
  }
  let label = null;
  if (act?.kind === 'move' && act.moved) {
    const t = byId(act.id); if (t) {
      const h = t.s / 2, m = act.plan ||= planMove(t), go = m.to(act.x, act.z), left = budget(t) - go.cost, o = taken(t, act.x, act.z), blue = rgb(PEN.blue), col = left < 0 || go.blocked || o ? rgb(PEN.red) : blue;
      for (const [p, q] of m.border) drape(g, p, q, { w: .05, col: blue, a: .8 });
      go.path.forEach((p, i) => { if (i) drape(g, [go.path[i - 1][0] + h, go.path[i - 1][1] + h], [p[0] + h, p[1] + h], { w: .08, col, a: 1, dash: true }); });
      label = { bad: left < 0 || go.blocked || o, p: [act.x + h, trueAt(act.x + h - .01, act.z + h - .01) + t.s * 1.5 + .4, act.z + h], s: o ? 'Occupied' : go.blocked ? 'No clear path' : `${go.cost} ft, ${left < 0 ? -left + ' too far' : left + ' left'}` };
    }
  }
  if (tool === 'size') {
    if (quarter() !== drawnQ) drawOpts(); const n = room4();
    if (n > 0) { const [a, b, c, e] = strip(n), o = { w: .11, col: rgb(PEN.blue), a: 1, twice: false }, y = .05; for (const [p, q] of [[[a, b], [c, b]], [[c, b], [c, e]], [[c, e], [a, e]], [[a, e], [a, b]]]) g.line([p[0], y, p[1]], [q[0], y, q[1]], o);
      for (let v = a + b + 1.5; v < c + e; v += 1.5) { const x = Math.min(c, v - b), z = Math.min(e, v - a); g.line([x, y, v - x], [v - z, y, z], { ...o, w: .05, a: .8 }); } label = { p: [(a + c) / 2, .6, (b + e) / 2], s: `+${n * FT} ft` }; }
  }
  if (rule) { shape(g, rule, rgb(PEN.red)); label = { p: [rule.bx, heightAt(rule.bx, rule.bz) + .9, rule.bz], s: ruleText(rule) }; }
  for (const p of peers) if (okRule(p.presence?.rule)) shape(g, p.presence.rule, rgb(okColor(p.presence.c)));
  if (hoverC && ['terrain', 'props', 'minis', 'fog', 'erase'].includes(tool)) {
    const n = tool === 'terrain' || tool === 'fog' ? O.brush : 1, x0 = hoverC[0] - (n >> 1), z0 = hoverC[1] - (n >> 1), y = heightAt(hoverC[0], hoverC[1]) + .06, o = { w: .06, col: rgb(PEN.blue), a: 1 };
    let q = [[x0, z0], [x0 + n, z0], [x0 + n, z0 + n], [x0, z0 + n]];
    if (act?.kind === 'rect') { const [ax, az] = act.a, [bx, bz] = hoverC; q = [[Math.min(ax, bx), Math.min(az, bz)], [Math.max(ax, bx) + 1, Math.min(az, bz)], [Math.max(ax, bx) + 1, Math.max(az, bz) + 1], [Math.min(ax, bx), Math.max(az, bz) + 1]]; }
    q.forEach((p, i) => { const r = q[(i + 1) % 4]; g.line([p[0], y, p[1]], [r[0], y, r[1]], o); });
  }
  overMesh = R.upload(g, overMesh);
  const need = Math.hypot(W, H) / 2 + 3, sr = need <= 20 ? 20 : Math.min(need, [20, 30, 45, 60].find(v => v >= R.cam.dist * 1.1) || 60); // sharp shadows near the view on a big map
  R.sunR = sr; R.sunAt = sr >= need ? [(X0 + X1) / 2, 0, (Z0 + Z1) / 2] : [Math.round(R.cam.x), 0, Math.round(R.cam.z)];
  const ds = stepDice(now);
  R.render({ statics: [...statics, inkMesh], tokens: list, over: overMesh, boil: boilN }, ds);
  placeTags(vis, label);
}

/* Name tags over minis */
const tags = new Map(), peerTags = new Map(), distTag = $('tags').appendChild(el('div', { className: 'tag dist', hidden: true }));
function syncTags() {
  for (const [id, e] of tags) if (!S.tokens.has(id)) { e.remove(); tags.delete(id); pos.delete(id); }
  for (const t of tokens) {
    let e = tags.get(t.id); if (!e) { e = el('div', { className: 'tag' }); tags.set(t.id, e); $('tags').append(e); }
    const bar = el('b'); bar.style.width = clamp(t.hp / t.max * 100, 0, 100) + '%'; e.replaceChildren(t.name, el('i', {}, bar)); if (t.hid) e.prepend('(hidden) ');
    if (t.cond.length) e.append(el('small', { textContent: t.cond.join(', ') })); if (t.hp > 0 && t.hp <= t.max / 2) e.append(el('small', { className: 'blood', textContent: 'Bloodied' })); if (t.conc) e.append(el('small', { textContent: 'Concentrating' })); if (t.pc && t.hp <= 0 && t.ds[1] < 3) e.append(el('small', { className: 'blood', textContent: t.ds[0] > 2 ? 'Stable' : 'Dying' }));
    if (t.exh) e.append(el('small', { textContent: 'Exhaustion ' + t.exh })); e.classList.toggle('out', t.hp <= 0 && !(t.pc && t.ds[1] < 3));
  }
}
function placeTags(vis, label) {
  const on = new Set(vis.map(t => t.id)), W = canvas.clientWidth;
  const at = (e, p, dy = 0) => { const s = R.screen(p); const ok = s[2] > 0 && s[0] > -80 && s[0] < W + 80; e.hidden = !ok; if (ok) e.style.transform = `translate(${s[0].toFixed(1)}px,${(s[1] + dy).toFixed(1)}px) translate(-50%,-100%)`; };
  for (const [id, e] of tags) { const p = pos.get(id); if (!on.has(id) || !p?.top) { e.hidden = true; continue; } at(e, p.top, -3); e.classList.toggle('on', id === sel); if (R.cam.dist > 44 && id !== sel) e.hidden = true; }
  if (label) { distTag.textContent = label.s; distTag.classList.toggle('bad', !!label.bad); at(distTag, label.p); } else distTag.hidden = true;
  const live = new Set();
  for (const p of peers) { const c = p.presence?.cur; if (!Array.isArray(c) || !Number.isFinite(c[0]) || !Number.isFinite(c[1])) continue; live.add(p.peer); let e = peerTags.get(p.peer); if (!e) { e = el('div', { className: 'tag peer' }); peerTags.set(p.peer, e); $('tags').append(e); } e.textContent = String(p.presence.n || 'Player').slice(0, 24); e.style.background = okColor(p.presence.c); at(e, [c[0], heightAt(c[0], c[1]) + .1, c[1]]); }
  for (const [k, e] of peerTags) if (!live.has(k)) { e.remove(); peerTags.delete(k); }
}

/* ---------- Dice ---------- */
const d = n => { const a = new Uint32Array(1), lim = Math.floor(4294967296 / n) * n; do crypto.getRandomValues(a); while (a[0] >= lim); return a[0] % n + 1; };
// 2d6+3, d20, 4d6kh3 (keep highest 3), 2d20kl1 (keep lowest), 1d8+1d4-1
function rollExpr(src) {
  const s = src.toLowerCase().replace(/\s+/g, '').replace(/−/g, '-'); if (!s || s.length > 60) return null;
  const re = /([+-]?)(?:(\d*)d(\d+|%)(?:k([hl])(\d+)?)?|(\d+))/y; let m, out = [], total = 0, i = 0;
  while (i < s.length) {
    re.lastIndex = i; m = re.exec(s); if (!m || (i && !m[1])) return null; i = re.lastIndex; const sg = m[1] === '-' ? -1 : 1;
    if (m[6]) { total += sg * +m[6]; out.push({ n: sg * +m[6] }); continue; }
    const cnt = m[2] ? +m[2] : 1, sides = m[3] === '%' ? 100 : +m[3]; if (cnt < 1 || cnt > 40 || sides < 2 || sides > 1000) return null;
    const r = Array.from({ length: cnt }, () => ({ s: sides, v: d(sides), g: sg }));
    if (m[4]) { const keep = +(m[5] || 1), o = [...r].sort((a, b) => m[4] === 'h' ? b.v - a.v : a.v - b.v); o.slice(keep).forEach(q => { q.x = 1; }); }
    r.forEach(q => { if (!q.x) total += sg * q.v; }); out.push(...r);
  }
  return { expr: s, parts: out, total };
}
function roll(src, note = '') {
  const r = rollExpr(src); if (!r) return toast('I can read rolls like 2d6+3, d20 or 4d6kh3.');
  const doc = { t: Date.now(), who: nick(), expr: r.expr, note, d: JSON.stringify(r.parts), total: r.total };
  const old = [...S.log].sort((a, b) => a[1].t - b[1].t).slice(0, Math.max(0, S.log.size - 59)).map(([id]) => ['log', id, null]);
  change([...old, ['log', uid(), doc]], 'none'); showRoll(doc);
}
const parts = v => { try { const p = JSON.parse(v.d); return Array.isArray(p) ? p.slice(0, 60) : []; } catch { return []; } };
let totT;
function showRoll(v) {
  const ps = parts(v).filter(p => p.s), P = [];
  for (const p of ps) { if (P.length > 13) break; if (p.s === 100) { P.push(['00', Math.floor((p.v % 100) / 10), p], ['10', p.v % 10, p]); } else if (kinds[p.s]) P.push([String(p.s), p.s === 10 ? p.v % 10 : p.v - 1, p]); }
  const t0 = performance.now(); dice = P.map(([k, f, p], i) => { const a = V.norm([Math.random() - .5, Math.random() * .4, Math.random() - .5]); return { kind: kinds[k], f: clamp(f, 0, kinds[k].faces.length - 1), i, n: P.length, t0: t0 + i * 45, axis: a, spin: 14 + Math.random() * 8, x: p.x, tint: p.x ? [.72, .73, .77] : { 4: [.45, .72, .40], 6: [.98, .97, .92], 8: [.55, .75, .95], 10: [.98, .80, .36], '00': [.95, .62, .32], 12: [.78, .62, .90], 20: [.93, .42, .38] }[k] }; });
  const e = $('total'); e.hidden = true; clearTimeout(totT); const nat = ps.find(p => p.s === 20 && !p.x);
  totT = setTimeout(() => { e.replaceChildren(String(v.big || v.total), el('small', { textContent: `${v.who}: ${v.note ? v.note + ' ' : ''}${v.expr}` })); e.className = nat?.v === 20 ? 'crit' : nat?.v === 1 ? 'fumble' : ''; e.hidden = false; dirty = true; totT = setTimeout(() => { e.hidden = true; dice = []; dirty = true; }, 2600); }, calm || !dice.length ? 60 : 1150 + dice.length * 45);
}
function stepDice(now) {
  const s = R.cam.dist * .043 * (dice.length > 7 ? .8 : 1) * Math.min(1, R.asp * .9 * (dice.length < 3 ? 1.9 : dice.length < 5 ? 1.35 : 1)), per = 7;
  return dice.map(q => {
    const u = calm ? 1 : clamp((now - q.t0) / 1150, 0, 1), e = 1 - (1 - u) ** 3, F = q.kind.faces[q.f], row = Math.floor(q.i / per), cols = Math.min(per, q.n - row * per), cx = (q.i % per - (cols - 1) / 2) * 2.35;
    // Final pose: the rolled face looks at the viewer, number upright.
    const nz = V.norm(V.add([0, .55, 0], V.mul(R.dir, -1))), nx = R.right, ny = V.cross(nz, nx), fr = V.cross(F.up, F.n);
    const fin = v => { const a = V.dot(v, fr), b = V.dot(v, F.up), c = V.dot(v, F.n); return V.add(V.add(V.mul(nx, a), V.mul(ny, b)), V.mul(nz, c)); };
    const th = (1 - e) * q.spin, c = Math.cos(th), sn = Math.sin(th), k = q.axis, rot = v => V.add(V.add(V.mul(v, c), V.mul(V.cross(k, v), sn)), V.mul(k, V.dot(k, v) * (1 - c)));
    const ax = [[1, 0, 0], [0, 1, 0], [0, 0, 1]].map(v => V.mul(rot(fin(v)), s));
    const T = [R.cam.x, 0, R.cam.z], hop = Math.abs(Math.sin(e * Math.PI * 3.2)) * (1 - e) * 5 * s;
    const p = V.add(V.add(T, V.mul(R.right, (cx + (1 - e) * 9) * s)), V.add(V.mul(R.upv, ((mob() ? .6 : -1.5) - row * 2.3) * s + hop), V.mul(R.dir, -s * 2)));
    return { kind: q.kind, tint: q.tint, M: M4.basis(...ax, p) };
  });
}

/* ---------- Picking ---------- */
function hitGround(x, y) { // march the view ray over the blocks
  const r = R.ray(x, y); if (r[1] > -.01) return null;
  let t = Math.max(0, (4.2 - R.eye[1]) / r[1]);
  for (let i = 0; i < 3000; i++, t += .03) { const px = R.eye[0] + r[0] * t, py = R.eye[1] + r[1] * t, pz = R.eye[2] + r[2] * t; if (py <= pickH(px, pz) + .001) return [px, pz]; if (py < -1) break; }
  return null;
}
const plane = (x, y) => { const r = R.ray(x, y), t = -R.eye[1] / Math.min(r[1], -.02); return [R.eye[0] + r[0] * t, R.eye[2] + r[2] * t]; };
const toCell = p => p && onBoard(p[0], p[1]) ? [Math.floor(p[0]), Math.floor(p[1])] : null;
function hitToken(x, y, min = 14, skip = aim?.id) { // while aiming, the attacker never gets in the way of a target
  let best = null, bd = 1e9;
  for (const t of tokens) { if (!shown(t) || t.id === skip) continue; const p = pos.get(t.id); if (!p?.top) continue; const a = R.screen([p.x, p.y, p.z]), b = R.screen(p.top), px = R.F * canvas.clientHeight / 2 / a[2], dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy || 1, u = clamp(((x - a[0]) * dx + (y - a[1]) * dy) / L2, 0, 1); if (Math.hypot(x - a[0] - dx * u, y - a[1] - dy * u) < Math.max(min, t.s * .4 * px) && a[2] < bd) { best = t; bd = a[2]; } }
  return best;
}

/* ---------- Tools ---------- */
const O = { mat: 1, h: 0, brush: 1, rect: false, pen: PENCILS[0], thick: .055, prop: 't', rot: 0, mini: 'goblin', own: '', ownName: '', side: 'e', add: 8, match: true, shape: 'line', fog: 1, diff: false, dc: 13, dcAb: 1, dcDmg: '8d6 fire', dcHalf: true, aimMod: 0, rollMod: 0, cover: 0 };
let tool = 'move';
const TOOLS = {
  move: ['Move', 'M7 20l-3-7 2-1 3 3V5q0-2 2-2t2 2v5l5 1q2 1 1.500 3l-1.500 6z'], pencil: ['Pencil', 'M4 20l1-5L16 4l4 4L9 19zM14 6l4 4'], terrain: ['Terrain', 'M3 9l9-5 9 5-9 5zM3 9v6l9 5 9-5V9M12 14v6'],
  props: ['Props', 'M12 21v-5M6 16l6-6 6 6zM8 11l4-8 4 8'], minis: ['Minis', 'M12 3a3 3 0 1 0 .1 0M8 18l1-8h6l1 8M5 21q7-4 14 0z'], measure: ['Measure', 'M3 16L16 3l5 5L8 21zM7 12l2 2M10 9l3 3M13 6l2 2'],
  size: ['Map size', 'M8 8h8v8H8zM12 5V1M12 23v-4M5 12H1M23 12h-4M10 3l2-2 2 2M10 21l2 2 2-2M3 10l-2 2 2 2M21 10l2 2-2 2'],
  fog: ['Hide', 'M3 12q9-9 18 0-9 9-18 0M4 20L20 4'], erase: ['Erase', 'M4 15L14 5l6 6-9 9H8zM9 10l6 6M4 21h16'],
};
for (const k in TOOLS) { const b = el('button', { onclick: () => setTool(k), title: `${TOOLS[k][0]} (${Object.keys(TOOLS).indexOf(k) + 1})` }, svg(TOOLS[k][1]), TOOLS[k][0]); b.dataset.t = k; $('tools').append(b); }
function setTool(k) { const from = tool; tool = k; rule = null; aim = null; drawCardPanel(); tell({ rule: null }); canvas.className = k === 'move' ? 'grab' : ''; for (const b of $('tools').children) b.setAttribute('aria-pressed', b.dataset.t === k); drawOpts(); dirty = true; if (k === 'size' && from !== k) fitMap(); }
const pick = (items, cur, on, face) => el('div', { className: 'row' }, ...items.map(([v, label]) => { const b = el('button', { onclick: () => { on(v); drawOpts(); }, title: label }, ...(face ? face(v, label) : [label])); b.setAttribute('aria-pressed', v === cur); b.setAttribute('aria-label', label); return b; }));
const swatch = c => { const s = el('span', { className: 'sw' }); s.style.background = c; return s; };
const tip = t => el('p', { textContent: t });
const thumbs = {}, fromFile = () => el('button', { textContent: 'Add from a file', title: 'Add a mini, prop or map someone saved', onclick: () => share.pick() });
function drawOpts() {
  dirty = true;
  if (world.on) return $('opts').replaceChildren(...world.opts());
  const o = $('opts'), brush = () => pick([[1, '1'], [2, '2'], [3, '3']], O.brush, v => { O.brush = v; });
  const body = {
    move: () => aim ? aimPanel() : [tip(matchMedia('(pointer:coarse)').matches ? 'Drag a mini to move it. Drag the paper to slide it, pinch to zoom, twist to turn.' : 'Drag a mini to move it. Drag the paper to slide it. Right-drag turns the view, the wheel zooms.')],
    pencil: () => [pick(PENCILS.map((c, i) => [c, ['Graphite', 'Red', 'Blue', 'Green', 'Orange'][i]]), O.pen, v => { O.pen = v; }, c => [swatch(c)]), pick([[.055, 'Fine'], [.12, 'Thick']], O.thick, v => { O.thick = v; }), tip('Sketch straight onto the map.')],
    terrain: () => [pick(MATS.map((m, i) => [i, m[0]]), O.mat, v => { O.mat = v; }, (v, l) => [swatch(MATS[v][1]), ' ' + l]),
      el('div', { className: 'row' }, el('span', { textContent: 'Height' }), el('button', { textContent: '−', ariaLabel: 'Lower', onclick: () => { O.h = Math.max(0, O.h - 1); drawOpts(); } }), el('b', { textContent: O.h ? O.h * 2.5 + ' ft' : 'Flat' }), el('button', { textContent: '+', ariaLabel: 'Higher', onclick: () => { O.h = Math.min(8, O.h + 1); drawOpts(); } })),
      el('div', { className: 'row' }, el('span', { textContent: 'Brush' }), ...brush().children, Object.assign(el('button', { textContent: 'Box', title: 'Drag out a rectangle', ariaPressed: String(O.rect), onclick: () => { O.rect = !O.rect; drawOpts(); } }))), el('div', { className: 'row' }, el('button', { textContent: 'Difficult terrain', ariaPressed: String(O.diff), onclick: () => { O.diff = !O.diff; drawOpts(); } })), tip('For walls, pick Paper and raise the height. Water always counts as difficult.')],
    props: () => {
      const g = el('div', { className: 'minis' }), own = ownProp(O.prop); if (!own && !PROPS[O.prop]) O.prop = 't';
      const add = (id, name, key, draw, big) => { const cv = el('canvas', { width: 132, height: 116 }), b = el('button', { onclick: () => { O.prop = id; drawOpts(); } }, cv, name); cv.getContext('2d').drawImage(Shop.pic(key, draw, big), 0, 0); b.setAttribute('aria-pressed', id === O.prop); g.append(b); };
      for (const k in PROPS) add(k, PROPS[k], k, g => prop(g, { p: k, r: k === 'c' ? 0 : k === 's' ? 3 : 0 }, 0, 0, 0, 0));
      for (const id of [...S.props.keys()].sort()) { const o = ownProp(id); if (o) { const P = parseParts(o.str); add(id, o.name, 'own' + o.str, g => { g.x = p => [p[0] + .5, p[1], p[2] + .5]; drawParts(g, P); }, spread(P)); } }
      return [g, el('button', { id: 'build', textContent: 'Build your own prop', onclick: () => workshop() }), fromFile(), el('div', { className: 'row' }, el('button', { textContent: `Turn (R): ${O.rot * 90}°`, onclick: () => { O.rot = (O.rot + 1) % 4; drawOpts(); } }), ...(own ? [el('button', { textContent: 'Change', onclick: () => workshop(own) }), el('button', { textContent: 'Save to a file', onclick: () => share.saveProp(own) }), el('button', { textContent: 'Throw away', onclick: () => scrap(own) })] : [])), tip('Tap a square to set it down.')];
    },
    minis: () => {
      const g = el('div', { className: 'minis' }), add = (k, name, cv, on, pressed) => { const b = el('button', { onclick: on }, cv, name); b.setAttribute('aria-pressed', pressed); g.append(b); };
      for (const k in FIGS) if (!FIGS[k].lib) add(k, FIGS[k].name, thumbs[k] ||= drawCard(k), () => { O.mini = k; O.own = ''; drawOpts(); }, !O.own && O.mini === k);
      if (O.own) add('own', O.ownName, thumbs[O.own] ||= drawCard('', JSON.parse(O.own)), () => { }, true);
      return [g, el('button', { textContent: 'Draw your own mini', onclick: openPad }), fromFile(), tip('Tap a square to set it down.')];
    },
    size: () => sizePanel(),
    measure: () => areaPanel(),
    fog: () => [pick([[1, 'Scribble over'], [0, 'Rub out']], O.fog, v => { O.fog = v; }), el('div', { className: 'row' }, el('span', { textContent: 'Brush' }), ...brush().children), el('div', { className: 'row' }, el('button', { textContent: 'Cover all', onclick: () => fogAll(1) }), el('button', { textContent: 'Reveal all', onclick: () => fogAll(0) })), tip('Covered squares are scribbled out in Player view. ' + (solo() ? 'Switch to it before you show anyone your screen.' : 'It is an honour system: any player can switch views.'))],
    erase: () => [tip('Rub over props and pencil lines to remove them. To remove a mini, tap it and choose Remove.')],
  }[tool]();
  if (coarse() && ['pencil', 'terrain', 'fog', 'erase', 'measure'].includes(tool)) body.push(tip('One finger draws. Two fingers move the map.'));
  o.replaceChildren(...body);
}
/* ---------- Map size: add paper on any side, or cut some off ---------- */
const SIDES = { n: [0, -1], s: [0, 1], w: [-1, 0], e: [1, 0] };
const quarter = () => ((Math.round(R.cam.yaw / (Math.PI / 2)) % 4) + 4) % 4;
let drawnQ = 0; // the panel names sides the way this viewer is looking
function fitMap() { const a = Math.min(1, R.canvas.clientWidth / Math.max(1, R.canvas.clientHeight)); goTo({ x: (X0 + X1) / 2, z: (Z0 + Z1) / 2, dist: clamp((Math.max(W, H) + O.add) * 1.45 / a, 6, far()), pitch: 1.05 }); $('topv').setAttribute('aria-pressed', false); }
const room4 = () => Math.min(O.add, MAX_SIDE - (SIDES[O.side][0] ? W : H));
function strip(n) { // the paper that would be added on the chosen side: [x0, z0, x1, z1]
  return { n: [X0, Z0 - n, X1, Z0], s: [X0, Z1, X1, Z1 + n], w: [X0 - n, Z0, X0, Z1], e: [X1, Z0, X1 + n, Z1] }[O.side];
}
function addPaper() {
  const n = room4(); if (n <= 0) return; const [dx, dz] = SIDES[O.side], B = { x: X0 - (dx < 0 ? n : 0), z: Z0 - (dz < 0 ? n : 0), w: W + (dx ? n : 0), h: H + (dz ? n : 0) };
  const cs = blankCells(B.w * B.h).map((c, k) => { const x = B.x + k % B.w, z = B.z + (k / B.w | 0); if (onBoard(x, z)) return cell(x, z); if (!O.match) return c; const e = cell(clamp(x, X0, X1 - 1), clamp(z, Z0, Z1 - 1)); return { ...c, m: e.m, h: e.h < 2 ? e.h : 0, f: e.f, d: e.d }; });
  change([...mapDocs(cs, B).filter(newer), ['table', 'board', B]]); fitMap(); toast(`Added ${n * FT} ft. The map is now ${W} × ${H} squares.`);
}
function cutPaper() {
  const [dx, dz] = SIDES[O.side], n = Math.min(O.add, (dx ? W : H) - MIN_SIDE); if (n <= 0) return toast(`The map can't get smaller than ${MIN_SIDE} squares.`);
  const B = { x: X0 + (dx < 0 ? n : 0), z: Z0 + (dz < 0 ? n : 0), w: W - (dx ? n : 0), h: H - (dz ? n : 0) }, on = tokens.filter(t => t.x < B.x || t.z < B.z || t.x + t.s > B.x + B.w || t.z + t.s > B.z + B.h);
  if (on.length) return toast(`Move ${on.map(t => t.name).join(', ')} off that side first.`);
  change([['table', 'board', B]]); fitMap(); toast(`Cut off ${n * FT} ft. Undo tapes it back on.`);
}
function sizePanel() {
  drawnQ = quarter(); const ring4 = ['n', 'w', 's', 'e'], at = i => ring4[(drawnQ + i) % 4], n = room4();
  const b = (i, l, area) => { const e = el('button', { textContent: l, onclick: () => { O.side = at(i); drawOpts(); dirty = true; } }); e.style.gridArea = area; e.setAttribute('aria-pressed', O.side === at(i)); return e; };
  const now = el('span', { textContent: 'Map' }); now.style.gridArea = 'm';
  return [el('b', { textContent: `${W} × ${H} squares (${W * FT} × ${H * FT} ft)` }), el('div', { className: 'sides' }, b(0, 'Far side', 'f'), b(1, 'Left', 'l'), now, b(3, 'Right', 'r'), b(2, 'Near side', 'n')),
    pick([[4, '20 ft'], [8, '40 ft'], [12, '60 ft'], [24, '120 ft']], O.add, v => { O.add = v; dirty = true; }), pick([[true, 'Carry on the edge'], [false, 'Blank paper']], O.match, v => { O.match = v; }),
    el('div', { className: 'row' }, el('button', { id: 'grow', textContent: n > 0 ? `Add ${n * FT} ft` : 'Full size', disabled: n <= 0, onclick: addPaper }), el('button', { id: 'trim', textContent: 'Cut off', onclick: cutPaper })), tip(`Blue shows where the paper goes. You can also tap beside the map to pick a side. Up to ${MAX_SIDE} squares each way.`)];
}
const sideOf = p => { const d = { w: X0 - p[0], e: p[0] - X1, n: Z0 - p[1], s: p[1] - Z1 }, k = Object.keys(d).reduce((a, b) => d[b] > d[a] ? b : a); return d[k] > 0 ? k : null; };
function fogAll(f) { cells.forEach(c => { c.f = f; }); commitMap(); }
function commitMap() { const list = mapDocs(cells).filter(newer); if (list.length) change(list); else refresh(new Set(['map'])); }
const redraw = () => { buildMap(); buildInk(); dirty = true; };
function paint(c) { if (c) { stamp(c); redraw(); } }
function stamp(c) {
  const n = O.brush, x0 = c[0] - (n >> 1), z0 = c[1] - (n >> 1);
  for (let z = z0; z < z0 + n; z++) for (let x = x0; x < x0 + n; x++) { const q = cell(x, z); if (!q) continue; if (tool === 'fog') q.f = O.fog; else { q.m = O.mat; q.h = O.h; q.d = O.diff ? 1 : 0; if (O.mat === 3) q.p = '.'; } }
}
function rub(p) {
  const c = toCell(p); if (!c) return; const q = cell(...c); if (q.p !== '.') { q.p = '.'; act.map = true; buildMap(); }
  for (const [id, s] of S.ink) if (!act.ids.has(id) && Array.isArray(s.p)) for (let i = 0; i + 1 < s.p.length; i += 2) if (Math.hypot(s.p[i] / 100 - p[0], s.p[i + 1] / 100 - p[1]) < .32) { act.ids.set(id, s); S.ink.delete(id); buildInk(); break; }
  dirty = true;
}

/* ---------- Pointer ---------- */
const ptr = new Map(); let slop = 5, pinch = null, camGoal = null;
const edges = () => world.on ? world.box() : [X0, Z0, X1, Z1], far = () => (36 + Math.max(edges()[2] - edges()[0], edges()[3] - edges()[1]) * 1.4) / Math.min(1, innerWidth / innerHeight); // how far out the camera may go
const lim = () => { const k = R.cam; k.pitch = clamp(k.pitch, .3, 1.5); k.dist = clamp(k.dist, 6, far()); const b = edges(); k.x = clamp(k.x, b[0] - 2, b[2] + 2); k.z = clamp(k.z, b[1] - 2, b[3] + 2); dirty = true; clearTimeout(lim.t); lim.t = setTimeout(() => mem.set(camKey(), R.cam), 400); };
const camKey = () => world.on ? 'wcam' : scene ? 'cam-' + scene : 'cam';
const xy = e => { const b = canvas.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
function cancelAct() { if (act?.kind === 'w') { act = null; return world.cancel(); } if (act?.kind === 'move') tell({ drag: null }); if (act?.ids) act.ids.forEach((s, id) => S.ink.set(id, s)); const k = act?.kind; act = null; frozen = null; if (k === 'paint' || k === 'rub') { cells = parseCells(); buildMap(); } buildInk(); dirty = true; }
canvas.addEventListener('contextmenu', e => e.preventDefault());
canvas.addEventListener('pointerdown', e => {
  canvas.setPointerCapture(e.pointerId); canvas.focus({ preventScroll: true }); const [x, y] = xy(e); ptr.set(e.pointerId, [x, y]); camGoal = null; R.updateCam(); const finger = e.pointerType !== 'mouse'; slop = finger ? 11 : 5;
  if (ptr.size === 2) { if (act?.kind === 'rule') rule = null; cancelAct(); pinch = null; return; } if (ptr.size > 2) return;
  if (e.button === 2 || e.button === 1 || e.altKey) { act = { kind: e.shiftKey || e.button === 1 ? 'pan' : 'orbit', x, y, g: plane(x, y) }; return; }
  if (mob() && ui && ui !== 'pick') { const was = ui; sheet(''); if (was !== 'opts') return; } // a touch on the map puts the open sheet away
  if (world.on) { act = world.down(x, y) || { kind: 'pan', g: plane(x, y), sx: x, sy: y, tap: true }; return; }
  const p = hitGround(x, y), c = toCell(p), t = hitToken(x, y) || (finger ? hitToken(x, y, 26) : null), tapDo = run => { act = { kind: 'pan', g: plane(x, y), sx: x, sy: y, tap: true, run }; };
  if (aim) { if (t && t.id !== aim.id) return tapDo(() => { const u = byId(t.id), a = byId(aim?.id); if (u && a) strike(a, aim.atk, u); }); if (!t) { act = { kind: 'pan', g: plane(x, y) }; return; } }
  if (tool === 'move' || (t && tool === 'minis')) {
    if (t) { sel = t.id; act = { kind: 'move', id: t.id, x: t.x, z: t.z, ox: (p?.[0] ?? t.x) - t.x, oz: (p?.[1] ?? t.z) - t.z, sx: x, sy: y, c0: plane(x, y), moved: false }; drawCardPanel(); drawOrder(); }
    else { act = { kind: 'pan', g: plane(x, y), sx: x, sy: y, tap: true }; canvas.classList.add('grabbing'); }
  } else if (tool === 'size') act = { kind: 'pan', g: plane(x, y), sx: x, sy: y, tap: true, side: sideOf(plane(x, y)) };
  else if (!p) act = { kind: 'pan', g: plane(x, y) };
  else if (tool === 'pencil') act = c && { kind: 'ink', stroke: { c: O.pen, w: O.thick, p: [Math.round(p[0] * 100), Math.round(p[1] * 100)] } };
  else if (tool === 'terrain' && O.rect) act = c && { kind: 'rect', a: c };
  else if (tool === 'terrain' || tool === 'fog') { act = { kind: 'paint', c }; frozen = cells.map((_, k) => seenY(kx(k), kz(k))); paint(c); }
  else if (tool === 'props' && c) tapDo(() => { const q = cell(...c); if (!q) return; Object.assign(q, { p: O.prop, r: O.rot }); if (q.m === 3) q.m = 5; commitMap(); });
  else if (tool === 'minis' && c) tapDo(() => {
    const f = O.own ? { name: O.ownName, hp: 10, c: myColor } : FIGS[O.mini], same = tokens.filter(q => q.name.replace(/ \d+$/, '') === f.name).length, id = uid();
    change([['tokens', id, { name: f.name + (same ? ' ' + (same + 1) : ''), k: O.own ? 'knight' : O.mini, art: O.own, x: c[0], z: c[1], s: f.size || 1, e: 0, hp: f.hp, max: f.hp, i: 0, c: f.c, cond: [], hid: false }]]); sel = id; drawCardPanel(); drawOrder();
  });
  else if (tool === 'measure') { rule = { t: O.shape, ax: p[0], az: p[1], bx: p[0], bz: p[1] }; if (O.shape === 'line' && c) { rule.ax = c[0] + .5; rule.az = c[1] + .5; } if (O.shape !== 'line') { const o = O.shape === 'eman' && (t || byId(sel)); if (O.shape === 'eman' && !o) { rule = null; return toast('Start an emanation on a mini.'); } rule.ax = o ? o.x + o.s / 2 : Math.round(p[0] * 2) / 2; rule.az = o ? o.z + o.s / 2 : Math.round(p[1] * 2) / 2; rule.s = o ? o.s : 0; rule.o = o ? o.id : ''; } act = { kind: 'rule' }; }
  else if (tool === 'erase') { act = { kind: 'rub', ids: new Map() }; rub(p); }
  dirty = true;
});
let curT = 0;
canvas.addEventListener('pointermove', e => {
  const [x, y] = xy(e), was = ptr.get(e.pointerId); if (was) ptr.set(e.pointerId, [x, y]); R.updateCam();
  if (ptr.size === 2) {
    const [a, b] = [...ptr.values()], m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], L = Math.hypot(a[0] - b[0], a[1] - b[1]), an = Math.atan2(b[1] - a[1], b[0] - a[0]);
    if (pinch) { const k = R.cam; k.dist *= pinch.L / Math.max(20, L); let da = an - pinch.an; if (da > 3.2) da -= 6.283; if (da < -3.2) da += 6.283; k.yaw += da; lim(); R.updateCam(); const g = plane(...m); k.x += pinch.g[0] - g[0]; k.z += pinch.g[1] - g[1]; lim(); R.updateCam(); }
    pinch = { L, an, g: plane(...m) }; return;
  }
  if (world.on && (!act || act.kind === 'w')) return act ? world.drag(act, x, y) : e.pointerType === 'mouse' && world.hover(x, y);
  const p = world.on || (act && ['pan', 'orbit'].includes(act.kind)) ? null : hitGround(x, y), c = toCell(p);
  if (String(c) !== String(hoverC)) { hoverC = c; if (tool !== 'move') dirty = true; }
  if (p && room && performance.now() - curT > 60) { curT = performance.now(); tell({ cur: [+p[0].toFixed(2), +p[1].toFixed(2)] }); }
  if (!act) { if (tool === 'move' && e.pointerType === 'mouse') canvas.style.cursor = hitToken(x, y) ? 'pointer' : ''; else canvas.style.cursor = ''; return; }
  if (act.kind === 'orbit') { R.cam.yaw -= (x - act.x) * .007; R.cam.pitch += (y - act.y) * .006; act.x = x; act.y = y; lim(); }
  else if (act.kind === 'pan') { const g = plane(x, y); R.cam.x += act.g[0] - g[0]; R.cam.z += act.g[1] - g[1]; if (act.tap && Math.hypot(x - act.sx, y - act.sy) > slop) act.tap = false; lim(); }
  else if (act.kind === 'move') { if (!act.moved && Math.hypot(x - act.sx, y - act.sy) <= slop) return; act.moved = true; const t = byId(act.id); if (!t) return cancelAct(); const g = plane(x, y), nx = clamp(Math.round(t.x + g[0] - act.c0[0]), X0, X1 - t.s), nz = clamp(Math.round(t.z + g[1] - act.c0[1]), Z0, Z1 - t.s); if (nx !== act.x || nz !== act.z) { act.x = nx; act.z = nz; tell({ drag: { id: act.id, x: nx, z: nz } }); } dirty = true; }
  else if (act.kind === 'ink' && c) { const q = act.stroke.p, nx = Math.round(p[0] * 100), nz = Math.round(p[1] * 100); if (Math.hypot(q.at(-2) - nx, q.at(-1) - nz) > 9 && q.length < 1200) { q.push(nx, nz); buildInk(); dirty = true; } }
  else if (act.kind === 'paint') { if (c) { const a = act.c || c, n = Math.max(Math.abs(c[0] - a[0]), Math.abs(c[1] - a[1]), 1); for (let i = 1; i <= n; i++) stamp([Math.round(a[0] + (c[0] - a[0]) * i / n), Math.round(a[1] + (c[1] - a[1]) * i / n)]); redraw(); } act.c = c; }
  else if (act.kind === 'rule' && p) { const s = rule.t === 'line' && c ? [c[0] + .5, c[1] + .5] : p; rule.bx = s[0]; rule.bz = s[1]; tell({ rule: { ...rule } }); dirty = true; }
  else if (act.kind === 'rub' && p) rub(p);
});
function up(e) {
  ptr.delete(e.pointerId); pinch = null; canvas.classList.remove('grabbing'); const a = act; if (!a) return;
  if (e.type === 'pointercancel') return cancelAct();
  act = null; frozen = null; if (world.on) { if (a.kind === 'w') world.done(); else if (a.tap) { world.tap(a.sx, a.sy); if (mob() && world.tool === 'places') sheet('pick'); } return; }
  if (a.run) { if (a.tap) a.run(); dirty = true; return; }
  if (a.kind === 'move') { tell({ drag: null }); if (a.moved) { sheet(''); drop(a); } else if (mob()) { sheet('pick'); reveal(a.sx, a.sy); } }
  if (a.kind === 'pan' && a.tap && a.side) { O.side = a.side; drawOpts(); }
  if (a.kind === 'pan' && a.tap && sel) { sel = null; drawCardPanel(); drawOrder(); }
  if (a.kind === 'ink' && a.stroke.p.length > 2) change([['ink', uid(), a.stroke]]);
  if (a.kind === 'rule') drawOpts();
  if (a.kind === 'paint') commitMap();
  if (a.kind === 'rect' && hoverC) { const [ax, az] = a.a, [bx, bz] = hoverC; for (let z = Math.min(az, bz); z <= Math.max(az, bz); z++) for (let x = Math.min(ax, bx); x <= Math.max(ax, bx); x++) Object.assign(cell(x, z), { m: O.mat, h: O.h, d: O.diff ? 1 : 0 }); commitMap(); }
  if (a.kind === 'rub') { a.ids.forEach((s, id) => S.ink.set(id, s)); const list = [...a.ids.keys()].map(id => ['ink', id, null]); if (a.map) list.push(...mapDocs(cells).filter(newer)); if (list.length) change(list); }
  dirty = true;
}
// Without this a phone follows a tap on the map with a click, which would land on whatever sheet the tap just opened.
canvas.addEventListener('touchend', e => { if (e.cancelable) e.preventDefault(); }, { passive: false });
canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
canvas.addEventListener('pointerleave', () => { hoverC = null; world.leave(); tell({ cur: null }); dirty = true; });
canvas.addEventListener('wheel', e => { e.preventDefault(); camGoal = null; const [x, y] = xy(e); R.updateCam(); const g = plane(x, y); R.cam.dist *= Math.exp(clamp(e.deltaY, -120, 120) * .0016); lim(); R.updateCam(); const h = plane(x, y); R.cam.x += clamp(g[0] - h[0], -3, 3); R.cam.z += clamp(g[1] - h[1], -3, 3); lim(); }, { passive: false });
function camStep(dt) {
  if (!camGoal) return; const k = R.cam; let far = 0;
  for (const a in camGoal) { const df = camGoal[a] - k[a]; far += Math.abs(df); k[a] += df * (calm ? 1 : 1 - Math.exp(-dt * 9)); }
  if (far < .004) camGoal = null; lim();
}
const goTo = o => { camGoal = { ...camGoal, ...o }; };
function view(v) {
  const k = { ...R.cam, ...camGoal };
  if (v === 'l') goTo({ yaw: k.yaw - Math.PI / 4 }); if (v === 'r') goTo({ yaw: k.yaw + Math.PI / 4 }); if (v === '+') goTo({ dist: clamp(k.dist * .78, 6, far()) }); if (v === '-') goTo({ dist: clamp(k.dist * 1.28, 6, far()) });
  if (v === 'c') { cut = !cut; mem.set('cut', cut); $('cutb').setAttribute('aria-pressed', cut); dirty = true; }
  if (v === 't') { const top = k.pitch < 1.4; goTo({ pitch: top ? 1.5 : .85 }); $('topv').setAttribute('aria-pressed', top); }
}
$('view').addEventListener('click', e => { const b = e.target.closest('button'); if (b) view(b.dataset.v); });

addEventListener('keydown', e => {
  if (e.target.matches('input,select,textarea') || $('dlg').open) return;
  const k = e.key.toLowerCase(), t = !world.on && sel && byId(sel);
  if ((e.ctrlKey || e.metaKey) && k === 'z') { e.preventDefault(); return e.shiftKey ? redo() : undo(); }
  if ((e.ctrlKey || e.metaKey) && k === 'y') { e.preventDefault(); return redo(); }
  if (e.ctrlKey || e.metaKey || e.altKey) return; if (stage.on) return stage.key(e, k); if (k === 'b') return binder.toggle(); if (binder.on) { if (k === 'escape') binder.show(false); return; } // the binder lies over the map
  if (world.on && world.key(k)) return;
  const tk = !world.on && Object.keys(TOOLS)[+k - 1]; if (tk) return setTool(tk);
  if (k === 'q') view('l'); if (k === 'e') view('r'); if (k === 't') view('t'); if (k === 'm') atlas(!world.on); if (k === 'l') return openMaps(); if (k === 'c' && !world.on) view('c'); if (k === '+' || k === '=') view('+'); if (k === '-') view('-');
  if (k === 'r') { O.rot = (O.rot + 1) % 4; if (tool === 'props') drawOpts(); } if (k === 'n' && !world.on) nextTurn();
  if (k === 'escape') { cancelAct(); rule = null; tell({ rule: null }); if (aim) aim = null; else sel = null; drawOpts(); drawCardPanel(); drawOrder(); }
  const D = { arrowup: [0, 1], arrowdown: [0, -1], arrowleft: [-1, 0], arrowright: [1, 0], w: [0, 1], s: [0, -1], a: [-1, 0], d: [1, 0] }[k];
  if (D) {
    e.preventDefault(); const wx = R.right[0] * D[0] + R.fwd[0] * D[1], wz = R.right[2] * D[0] + R.fwd[2] * D[1];
    if (t && k.startsWith('arrow')) { const h = Math.abs(wx) > Math.abs(wz); drop({ id: t.id, x: clamp(t.x + (h ? Math.sign(wx) : 0), X0, X1 - t.s), z: clamp(t.z + (h ? 0 : Math.sign(wz)), Z0, Z1 - t.s) }); }
    else { const g = { ...R.cam, ...camGoal }; const b = edges(); goTo({ x: clamp(g.x + wx * 1.6, b[0] - 2, b[2] + 2), z: clamp(g.z + wz * 1.6, b[1] - 2, b[3] + 2) }); }
  }
  if (t && (k === 'delete' || k === 'backspace')) { change([['tokens', t.id, null]]); toast(`${t.name} removed. Undo brings it back.`); }
});

/* ---------- Movement (5.5e) ---------- */
const isTurn = t => S.table.get('state')?.turn === t.id;
const budget = t => speedOf(t) * (t.acts.includes('Dash') ? 2 : 1) - (isTurn(t) ? t.mv : 0);
const taken = (t, x, z) => tokens.find(o => o.id !== t.id && shown(o) && o.hp > 0 && Math.abs(o.e - t.e) < 2 && x < o.x + o.s && o.x < x + t.s && z < o.z + o.s && o.z < z + t.s);
const elev = t => trueAt(t.x + .5, t.z + .5) + t.e * STEP;
/* Cheapest routes from a mini to every square. Difficult terrain, water, climbing and crawling each cost
   1 extra foot per foot; enemies, pillars and boulders block the way. */
function planMove(t) {
  const id = idx, dist = new Float64Array(W * H).fill(Infinity), from = new Int32Array(W * H).fill(-1), done = new Uint8Array(W * H), air = t.e > 0;
  const foe = new Uint8Array(W * H); // 1 = slow, 2 = blocked
  for (const o of tokens) { if (o.id === t.id || o.pc === t.pc || !shown(o) || (air && Math.abs(o.e - t.e) >= 2 * Math.max(o.s, t.s))) continue; const v = down(o) || Math.abs(o.s - t.s) >= 2 ? 1 : 2; for (let i = 0; i < o.s; i++) for (let j = 0; j < o.s; j++) if (cell(o.x + i, o.z + j)) foe[id(o.x + i, o.z + j)] = v; }
  const info = Array.from({ length: W * H }, (_, k) => {
    const x = kx(k), z = kz(k), r = { h: 0, slow: false, no: false, stair: false }; if (x > X1 - t.s || z > Z1 - t.s) { r.no = true; return r; }
    for (let i = 0; i < t.s; i++) for (let j = 0; j < t.s; j++) { const c = cell(x + i, z + j), f = foe[id(x + i, z + j)]; r.h = Math.max(r.h, c.h); if (f === 2) r.no = true; if (f === 1) r.slow = true; if (!air && !hidden(c)) { if (c.d || c.m === 3) r.slow = true; if (c.p === 'p' || c.p === 'r') r.no = true; if (c.p === 's') r.stair = true; const w = OWN.test(c.p) ? ownProp(c.p)?.way : 0; if (w === 2) r.no = true; if (w === 1) r.slow = true; } }
    return r;
  });
  dist[id(t.x, t.z)] = 0;
  const queue = [[id(t.x, t.z)]]; // squares waiting, sorted by cost: every step costs a multiple of 2.5 ft
  for (let n = 0; n < queue.length; n++) for (const k of queue[n] || []) {
    if (done[k]) continue; done[k] = 1;
    const x = kx(k), z = kz(k), A = info[k];
    for (let dz = -1; dz < 2; dz++) for (let dx = -1; dx < 2; dx++) {
      const u = x + dx, w = z + dz; if ((!dx && !dz) || !onBoard(u, w)) continue; const q = id(u, w), B = info[q]; if (B.no || done[q]) continue;
      if (dx && dz && !air) { const top = Math.max(A.h, B.h) + 1; if (info[id(u, z)].h > top || info[id(x, w)].h > top) continue; } // no cutting wall corners
      let c = 5; if (!air) { const up = A.stair || B.stair ? 0 : Math.abs(A.h - B.h) * 2.5; c += (B.slow ? 5 : 0) + up * (t.climb ? 1 : 2) + (has(t, 'Prone') ? 5 : 0); }
      if (dist[k] + c < dist[q] - 1e-6) { dist[q] = dist[k] + c; from[q] = k; (queue[Math.round(dist[q] / 2.5)] ||= []).push(q); }
    }
  }
  const left = budget(t), reach = new Uint8Array(W * H), border = [];
  for (let k = 0; k < W * H; k++) if (dist[k] <= left) for (let i = 0; i < t.s; i++) for (let j = 0; j < t.s; j++) reach[k + i + j * W] = 1;
  const R_ = (x, z) => onBoard(x, z) && reach[id(x, z)];
  for (let z = Z0; z <= Z1; z++) for (let x = X0; x <= X1; x++) { if (!R_(x, z - 1) !== !R_(x, z)) border.push([[x, z], [x + 1, z]]); if (!R_(x - 1, z) !== !R_(x, z)) border.push([[x, z], [x, z + 1]]); }
  return { border, to(x, z) {
    const q = id(x, z), path = []; if (dist[q] === Infinity) return { blocked: true, cost: 5 * Math.max(Math.abs(x - t.x), Math.abs(z - t.z)), path: [[t.x, t.z], [x, z]] };
    for (let k = q; k >= 0; k = from[k]) path.unshift([kx(k), kz(k)]); return { cost: Math.ceil(dist[q]), path };
  } };
}
function drop(a) {
  const t = byId(a.id); if (!t || (a.x === t.x && a.z === t.z)) return; const go = planMove(t).to(a.x, a.z), left = budget(t) - go.cost, msg = [], o = taken(t, a.x, a.z); if (o) msg.push(`${o.name} is in that space. A move can't end there.`);
  if (!t.acts.includes('Disengage') && !go.blocked) {
    const e = elev(t), foes = tokens.filter(o => o.pc !== t.pc && !down(o) && shown(o) && Math.abs(elev(o) - e) < 1.5);
    const near = (o, p) => { const r = Math.max(5, ...parseAttacks(o.atk).map(q => q.reach)); return gap(o, { x: p[0], z: p[1], s: t.s }) <= r; };
    const who = foes.filter(o => go.path.some((p, i) => i && near(o, go.path[i - 1]) && !near(o, p))).map(o => o.name);
    if (who.length) msg.push(`${t.name} leaves the reach of ${who.join(', ')}: Opportunity Attack possible.`);
  }
  if (isTurn(t) && left < 0) msg.push(`${t.name} moved ${-left} ft too far. Undo takes it back.`);
  setTok(t.id, { x: a.x, z: a.z, ...(isTurn(t) ? { mv: t.mv + go.cost } : {}) }); if (msg.length) toast(msg.join(' '));
}

/* ---------- D20 Tests, attacks and damage (5.5e) ---------- */
let aim = null; // {id, atk} while an attack is waiting for its target
function d20(t, a) { const r = a ? [d(20), d(20)] : [d(20)], v = a > 0 ? Math.max(...r) : Math.min(...r), k = r.indexOf(v); return { v, parts: r.map((x, i) => ({ s: 20, v: x, g: 1, ...(i === k ? {} : { x: 1 }) })) }; }
const net = (plus, minus) => plus.length && minus.length ? 0 : plus.length ? 1 : minus.length ? -1 : 0;
const why = (plus, minus) => { const n = net(plus, minus); return n ? ` ${n > 0 ? 'Advantage' : 'Disadvantage'} (${(n > 0 ? plus : minus).join(', ')}).` : plus.length ? ' Advantage and Disadvantage cancel out.' : ''; };
function post(doc, more = []) {
  const v = { t: Date.now(), note: '', ...doc, d: JSON.stringify(doc.d) }, old = [...S.log].sort((a, b) => a[1].t - b[1].t).slice(0, Math.max(0, S.log.size - 59)).map(([id]) => ['log', id, null]);
  const list = [...old, ['log', uid(), v]]; if (more.length) change([...more, ...list]); else change(list, 'none'); showRoll(v);
}
// How a save or check goes for t, before the die: {auto, plus, minus, bonus}
function odds(t, i, save) {
  const plus = [], minus = []; if (O.rollMod > 0) plus.push('chosen'); if (O.rollMod < 0) minus.push('chosen');
  if (save) { if (i === 1 && has(t, 'Restrained')) minus.push('Restrained'); if (i === 1 && t.acts.includes('Dodge') && !down(t) && speedOf(t)) plus.push('Dodge'); }
  else for (const c of ['Poisoned', 'Frightened']) if (has(t, c)) minus.push(c);
  return { plus, minus, auto: save && i < 2 && (t.hp <= 0 || has(t, 'Paralyzed', 'Petrified', 'Stunned', 'Unconscious')), bonus: save ? saveBonus(t, i) : mod(t.ab[i]) - 2 * t.exh };
}
function test(t, i, save) {
  const o = odds(t, i, save), what = `${ABIL[i]} ${save ? 'save' : 'check'}`; if (o.auto) return post({ who: t.name, expr: `${what}: fails automatically`, big: 'Fail', total: 0, d: [] });
  const q = d20(t, net(o.plus, o.minus)); post({ who: t.name, expr: `${what} ${sgn(o.bonus)}.${why(o.plus, o.minus)}`, total: q.v + o.bonus, d: [...q.parts, { n: o.bonus }] });
}
function strike(a, w, t) {
  const ft = gap(a, t, elev(a), elev(t)), ranged = !(w.reach && ft <= w.reach), plus = [], minus = [];
  if (ranged && (!w.near || ft > w.far)) return toast(`${t.name} is ${ft} ft away, out of range for ${w.name}.`);
  if (O.aimMod > 0) plus.push('chosen'); if (O.aimMod < 0) minus.push('chosen');
  for (const c of ['Blinded', 'Frightened', 'Poisoned', 'Prone', 'Restrained']) if (has(a, c)) minus.push('attacker ' + c);
  if (has(a, 'Invisible', 'Hidden')) plus.push('attacker unseen'); if (has(t, 'Invisible', 'Hidden')) minus.push('target unseen');
  for (const c of ['Blinded', 'Paralyzed', 'Petrified', 'Restrained', 'Stunned', 'Unconscious']) if (has(t, c)) plus.push('target ' + c);
  if (has(t, 'Prone')) (ft <= 5 ? plus : minus).push('target Prone'); if (t.acts.includes('Dodge') && !down(t) && speedOf(t)) minus.push('Dodge');
  if (ranged && ft > w.near) minus.push('long range');
  if (ranged && tokens.some(o => o.pc !== a.pc && shown(o) && !down(o) && gap(a, o, elev(a), elev(o)) <= 5)) minus.push('enemy within 5 ft');
  const n = net(plus, minus), q = d20(a, n), b = w.hit - 2 * a.exh, ac = t.ac + O.cover, total = q.v + b, hit = q.v === 20 || (q.v > 1 && total >= ac), crit = hit && (q.v === 20 || (ft <= 5 && has(t, 'Paralyzed', 'Unconscious')));
  let dm = null; if (hit) dm = rollExpr(damageExpr(w.dmg + (n > 0 && w.adv ? '+' + w.adv : ''), crit)); const dmg = dm ? Math.max(0, dm.total) : 0;
  const more = has(a, 'Hidden') ? [['tokens', a.id, { ...S.tokens.get(a.id), cond: a.cond.filter(c => c !== 'Hidden') }]] : [];
  aim = null; O.aimMod = 0; post({ who: a.name, expr: `${w.name} at ${t.name}: ${total} against AC ${ac}, ${crit ? 'Critical Hit' : hit ? 'hit' : 'miss'}.${hit ? ` ${dmg} ${damageType(w.dmg)}.` : ''}${why(plus, minus)}`, big: crit ? `Crit ${dmg}` : hit ? `Hit ${dmg}` : 'Miss', total: dmg, d: [...q.parts, ...(dm ? dm.parts : [])], to: JSON.stringify(hit ? [{ id: t.id, n: dmg, crit }] : []) }, more);
  showRolls(); drawOpts(); drawCardPanel(); dirty = true;
}
function hurt(t, n, crit) { // new values for a mini that takes n damage
  if (has(t, 'Petrified')) n = Math.floor(n / 2); if (n <= 0) return {}; const soak = Math.min(t.tmp, n), rest = n - soak, p = { tmp: t.tmp - soak }, dead = [t.ds[0], 3];
  if (t.pc && t.hp <= 0) { p.ds = rest >= t.max ? dead : [t.ds[0] > 2 ? 0 : t.ds[0], Math.min(3, t.ds[1] + (crit ? 2 : 1))]; return p; }
  p.hp = Math.max(0, t.hp - rest);
  if (p.hp === 0) { p.conc = false; p.cdc = 0; if (t.pc) { p.ds = rest - t.hp >= t.max ? dead : [0, 0]; p.cond = [...new Set([...t.cond, 'Unconscious', 'Prone'])]; } }
  else if (t.conc) p.cdc = Math.max(t.cdc, Math.min(30, Math.max(10, Math.floor(n / 2))));
  return p;
}
const heal = (t, n) => t.pc && t.ds[1] > 2 ? {} : { hp: Math.max(t.hp, Math.min(t.max, Math.max(0, t.hp) + n)), ds: [0, 0], ...(t.hp <= 0 ? { cond: t.cond.filter(c => c !== 'Unconscious') } : {}) };
function harm(t, n, crit) { const p = hurt(t, n, crit); note(t, p); return ['tokens', t.id, { ...S.tokens.get(t.id), ...p }]; }
const note = (t, p) => { if (p.cdc) toast(`${t.name}: Concentration save, DC ${p.cdc}. The button is on the card.`); else if (p.ds?.[1] > 2) toast(`${t.name} dies.`); else if (p.hp === 0) toast(t.pc ? `${t.name} drops to 0 and is dying.` : `${t.name} is down.`); };
function applyLog(id, f) {
  const v = S.log.get(id); if (!v || v.ap) return; let to = []; try { to = JSON.parse(v.to) || []; } catch { }
  const list = to.map(o => [byId(o.id), o]).filter(([t]) => t).map(([t, o]) => harm(t, Math.floor(num(o.n, 0, 0, 9999) * f), o.crit)); change([...list, ['log', id, { ...v, ap: 1 }]]);
}
function logRow(v, ps) {
  const li = el('li', {}, el('span', { textContent: `${String(v.who).slice(0, 40)}: ${String(v.expr).slice(0, 400)}` }), el('strong', { textContent: v.big || v.total }), el('small', { textContent: ps }));
  let to = []; try { to = JSON.parse(v.to || '[]'); } catch { } to = Array.isArray(to) ? to.filter(o => o && o.n > 0) : [];
  if (to.length) li.append(v.ap ? el('small', { className: 'wide', textContent: 'Damage applied' }) : el('div', { className: 'row wide' }, ...[['Apply', 1], ['Half', .5], ['Double', 2]].map(([l, f]) => el('button', { textContent: l, title: l === 'Half' ? 'Resistance' : l === 'Double' ? 'Vulnerability' : 'Take the damage off the target', onclick: () => applyLog(v.id, f) }))));
  return li;
}
function deathSave(t) {
  const q = d20(t, O.rollMod), v = q.v - 2 * t.exh; let p, r;
  if (q.v === 20) { p = { ...heal(t, 1), hp: 1 }; r = 'back up with 1 HP'; } else if (q.v === 1) { p = { ds: [t.ds[0], Math.min(3, t.ds[1] + 2)] }; r = 'two failures'; } else if (v >= 10) { p = { ds: [t.ds[0] + 1, t.ds[1]] }; r = 'success'; } else { p = { ds: [t.ds[0], t.ds[1] + 1] }; r = 'failure'; }
  if (p.ds[0] > 2) r = 'stable'; if (p.ds[1] > 2) r = 'dead'; post({ who: t.name, expr: `Death save: ${r}`, total: v, d: [...q.parts, ...(t.exh ? [{ n: -2 * t.exh }] : [])] }, [['tokens', t.id, { ...S.tokens.get(t.id), ...p }]]);
}
function concSave(t) {
  const o = odds(t, 2, true), q = d20(t, net(o.plus, o.minus)), v = q.v + o.bonus, ok = v >= t.cdc;
  post({ who: t.name, expr: `Concentration, DC ${t.cdc}: ${ok ? 'holds' : 'broken'}.${why(o.plus, o.minus)}`, total: v, d: [...q.parts, { n: o.bonus }] }, [['tokens', t.id, { ...S.tokens.get(t.id), cdc: 0, conc: ok }]]);
}

/* ---------- Attack and area panels ---------- */
const seg = (items, cur, on) => pick(items, cur, on);
function aimPanel() {
  const a = byId(aim.id); if (!a) { aim = null; return []; }
  return [el('b', { textContent: `${aim.atk.name}: tap a target` }), seg([[0, 'Normal'], [1, 'Advantage'], [-1, 'Disadvantage']], O.aimMod, v => { O.aimMod = v; }), seg([[0, 'No cover'], [2, 'Half'], [5, 'Three-quarters']], O.cover, v => { O.cover = v; }), tip('Conditions, range and nearby enemies are counted for you. Use Advantage for things like Pack Tactics.'), el('button', { textContent: 'Cancel', onclick: () => { aim = null; drawOpts(); drawCardPanel(); dirty = true; } })];
}
const caught = () => { if (!rule || rule.t === 'line') return []; const P = outline(rule); return ordered().filter(t => shown(t) && t.id !== rule.o && inArea(P, t) && !(t.hp <= 0 && !t.pc)); };
function areaPanel() {
  const out = [pick([['line', 'Distance'], ['circle', 'Sphere'], ['cone', 'Cone'], ['cube', 'Cube'], ['beam', 'Line'], ['eman', 'Emanation']], O.shape, v => { O.shape = v; rule = null; tell({ rule: null }); dirty = true; })];
  if (O.shape === 'line') return [...out, tip('Drag to measure. Diagonals count as one square, and height counts too.')];
  const c = caught(); if (!rule) return [...out, tip({ circle: 'Drag out from the centre. Works for cylinders too.', eman: 'Drag out from a mini. It is left out of its own emanation.', beam: 'Drag away from the caster. The line is 5 ft wide.' }[O.shape] || 'Drag away from the caster.')];
  const f = (k, label, props) => { const i = el('input', { id: 'o-' + k, value: O[k], ...props }); i.onchange = () => { O[k] = k === 'dc' ? num(i.value, 13, 1, 40) : i.value; }; return el('div', {}, el('label', { textContent: label, htmlFor: i.id }), i); };
  const s = el('select', { id: 'o-ab' }, ...ABIL.map((a, i) => el('option', { value: i, textContent: a }))); s.value = O.dcAb; s.onchange = () => { O.dcAb = +s.value; };
  return [...out, el('p', { textContent: c.length ? 'Catches ' + c.map(t => t.name).join(', ') + '.' : 'Nobody is inside.' }), el('div', { className: 'f3' }, el('div', {}, el('label', { textContent: 'Save', htmlFor: 'o-ab' }), s), f('dc', 'DC', { type: 'number' }), f('dcDmg', 'Damage')), el('div', { className: 'row' }, el('button', { textContent: 'Half on a save', ariaPressed: String(O.dcHalf), onclick: () => { O.dcHalf = !O.dcHalf; drawOpts(); } }), el('button', { textContent: 'Roll saves', disabled: !c.length, onclick: rollSaves }))];
}
function rollSaves() {
  const c = caught(), i = O.dcAb, src = damageExpr(O.dcDmg), dm = src ? rollExpr(src) : null; if (src && !dm) return toast('I can read damage like 8d6 fire.'); if (!c.length) return;
  const dmg = dm ? Math.max(0, dm.total) : 0, keep = O.rollMod; O.rollMod = 0; const to = [], text = [], dice_ = [];
  for (const t of c) { const o = odds(t, i, true), q = o.auto ? null : d20(t, net(o.plus, o.minus)), v = q ? q.v + o.bonus : 0, ok = !!q && v >= O.dc, n = ok ? (O.dcHalf ? Math.floor(dmg / 2) : 0) : dmg; if (q) dice_.push(...q.parts); text.push(`${t.name} ${q ? v : 'auto'} ${ok ? 'saves' : 'fails'}${dm ? ', ' + n : ''}`); to.push({ id: t.id, n }); }
  O.rollMod = keep; post({ who: nick(), expr: `${ABIL[i]} save, DC ${O.dc}${dm ? `, ${dmg} ${damageType(O.dcDmg)}` : ''}. ${text.join('; ')}.`, big: dm ? dmg : `${to.length} saves`, total: dmg, d: [...(dm ? dm.parts : []), ...dice_], to: JSON.stringify(to) }); showRolls();
}

/* ---------- Mini card ---------- */
let cardFor = null, cardTab = 'Fight', cardUp = [];
// The card is built once per mini and tab, then updated in place so a field being typed in is never replaced.
function drawCardPanel() {
  const c = $('card'), t = sel && byId(sel); c.hidden = !t || !!aim || tool !== 'move' || world.on; // the card would cover the other tools' trays
   if (!t) { cardFor = null; return; }
  if (cardFor === sel + cardTab + gm + people.of(t)) return cardUp.forEach(f => f(t));
  cardFor = sel + cardTab + gm + people.of(t); cardUp = []; const id = sel, cur = () => byId(id), live = f => { cardUp.push(f); };
  const input = (k, label, o = {}) => { const i = el('input', { type: 'number', id: 'f-' + k, ...o }); live(t => { if (i !== document.activeElement) i.value = t[k]; }); i.onchange = () => { const v = i.type === 'number' ? (i.value === '' ? cur()[k] : +i.value) : i.value || 'Mini', n = tok(id, { ...S.tokens.get(id), [k]: v })[k]; setTok(id, { [k]: n }); i.value = n; }; return el('div', {}, el('label', { textContent: label, htmlFor: i.id }), i); };
  const btn = (text, on, up, title = '') => { const b = el('button', { textContent: text, title, onclick: () => on(cur()) }); if (up) live(t => up(b, t)); return b; };
  const flip = (text, get, set, title) => btn(text, t => setTok(id, set(t)), (b, t) => b.setAttribute('aria-pressed', !!get(t)), title);
  const row = (...k) => el('div', { className: 'row' }, ...k), nm = input('name', '', { type: 'text', maxLength: 40, ariaLabel: 'Name' }).lastChild;
  const tabs = el('div', { className: 'tabs' }, ...['Fight', 'Rolls', 'Conditions', 'Stats'].map(n => { const b = el('button', { textContent: n, onclick: () => { cardTab = n; drawCardPanel(); } }); b.setAttribute('aria-pressed', n === cardTab); return b; }));
  const body = {
    Fight() {
      const n = el('input', { type: 'number', id: 'amount', min: 0, placeholder: '0', ariaLabel: 'Amount of damage or healing' }), amt = () => { const v = num(n.value, 0, 0, 9999); n.value = ''; return v; };
      const move = el('span'); live(t => { const b = budget(t), all = speedOf(t) * (t.acts.includes('Dash') ? 2 : 1); move.textContent = isTurn(t) ? `Move: ${Math.max(0, b)} of ${all} ft left` : `Speed ${all} ft`; });
      const save = el('div', { className: 'row' }); live(t => { const k = []; if (t.pc && t.hp <= 0) { k.push(el('span', { textContent: t.ds[1] > 2 ? 'Dead' : t.ds[0] > 2 ? 'Stable' : `Dying: ${t.ds[0]} passed, ${t.ds[1]} failed` })); if (t.ds[0] < 3 && t.ds[1] < 3) k.push(el('button', { textContent: 'Death save', onclick: () => deathSave(cur()) })); } if (t.cdc) k.push(el('button', { textContent: `Concentration save, DC ${t.cdc}`, onclick: () => concSave(cur()) })); save.replaceChildren(...k); save.hidden = !k.length; });
      return [el('div', { className: 'f' }, input('hp', 'HP'), input('max', 'Max'), input('tmp', 'Temp'), input('ac', 'AC')),
        el('div', { className: 'row hp' }, n, btn('Damage', t => { const v = amt(); if (v) change([harm(t, v)]); }), btn('Heal', t => { const v = amt(); if (v) setTok(id, heal(t, v)); })), save,
        row(move, btn('Stand up', t => { const h = Math.floor(speedOf(t) / 2); if (!speedOf(t) || (isTurn(t) && budget(t) < h)) return toast('Not enough movement left to stand up.'); setTok(id, { cond: t.cond.filter(c => c !== 'Prone'), ...(isTurn(t) ? { mv: t.mv + h } : {}) }); }, (b, t) => { b.hidden = !has(t, 'Prone') || t.hp <= 0; }, 'Costs half its Speed')),
        row(...ACTS.map(a => flip(a, t => t.acts.includes(a), t => ({ acts: t.acts.includes(a) ? t.acts.filter(x => x !== a) : [...t.acts, a] }), 'Lasts until its next turn starts'))),
        ...(gm && people.of(t) ? [btn('About this person', t => binder.open(people.of(t)), null, 'Their page in the binder')] : []), ...(gm && library.text(t) ? [btn('Traits and actions', t => library.read(t), null, 'Everything it can do')] : []), ...parseAttacks(t.atk).map(w => btn(`${w.name}  ${sgn(w.hit)}, ${w.dmg}`, () => { setTool('move'); aim = { id, atk: w }; O.aimMod = 0; drawOpts(); drawCardPanel(); dirty = true; sheet(''); }, null, 'Attack: then tap a target'))];
    },
    Rolls() {
      const g = el('div', { className: 'abil' }, ...ABIL.flatMap((a, i) => { const s = el('span'); live(t => { s.textContent = `${a} ${t.ab[i]}`; }); return [s, btn('', t => test(t, i, false), (b, t) => { b.textContent = 'Check ' + sgn(mod(t.ab[i]) - 2 * t.exh); }), btn('', t => test(t, i, true), (b, t) => { b.textContent = 'Save ' + sgn(saveBonus(t, i)); })]; }));
      return [row(...[[0, 'Normal'], [1, 'Advantage'], [-1, 'Disadvantage']].map(([v, l]) => btn(l, () => { O.rollMod = v; drawCardPanel(); }, b => b.setAttribute('aria-pressed', (O.rollMod || 0) === v)))), g];
    },
    Conditions: () => [el('div', { className: 'row cond' }, ...CONDS.map(n => flip(n, t => t.cond.includes(n), t => { const on = !t.cond.includes(n), p = { cond: on ? [...t.cond, n] : t.cond.filter(z => z !== n) }; if (on && n === 'Unconscious' && !t.cond.includes('Prone')) p.cond.push('Prone'); if (on && down({ ...t, ...p })) { p.conc = false; p.cdc = 0; } if (on && coarse() && CONDITIONS[n]) toast(`${n}: ${CONDITIONS[n]}`); return p; }, CONDITIONS[n] || ''))),
      row(btn('−', t => setTok(id, { exh: Math.max(0, t.exh - 1) })), btn('', () => { }, (b, t) => { b.textContent = 'Exhaustion ' + t.exh; b.disabled = true; }), btn('+', t => { setTok(id, { exh: Math.min(6, t.exh + 1) }); if (t.exh >= 5) toast(`Exhaustion level 6: ${t.name} dies.`); }), tip('Each level: −2 to D20 Tests, −5 ft Speed.')),
      row(flip('Concentrating', t => t.conc, t => ({ conc: !t.conc, cdc: 0 })), flip('Only GM sees', t => t.hid, t => ({ hid: !t.hid })))],
    Stats() {
      const ab = ABIL.map((a, i) => { const n = el('input', { type: 'number', id: 'ab' + i }); live(t => { if (n !== document.activeElement) n.value = t.ab[i]; }); n.onchange = () => setTok(id, { ab: cur().ab.map((v, j) => j === i ? num(n.value, v, 1, 40) : v) }); return el('div', {}, el('label', { textContent: a, htmlFor: n.id }), n); });
      const x = el('textarea', { id: 'atk', rows: 3, spellcheck: false }); live(t => { if (x !== document.activeElement) x.value = t.atk; }); x.onchange = () => setTok(id, { atk: x.value.slice(0, 1500) });
      return [el('div', { className: 'f' }, input('sp', 'Speed'), input('fly', 'Fly'), input('pb', 'Prof.'), input('ini', 'Init. bonus'), input('i', 'Turn'), input('s', 'Squares', { min: 1, max: 4 }), (e => { live(t => { e.value = t.cr; }); e.onchange = () => setTok(id, { cr: e.value }); return el('div', {}, el('label', { textContent: 'CR', htmlFor: e.id }), e); })(el('select', { id: 'f-cr' }, ...['', ...CR_XP.keys()].map(c => el('option', { value: c, textContent: c || 'None' }))))), el('div', { className: 'f six' }, ...ab), el('span', { textContent: 'Proficient saves' }), row(...ABIL.map((a, i) => flip(a, t => t.sv.includes(i), t => ({ sv: t.sv.includes(i) ? t.sv.filter(v => v !== i) : [...t.sv, i] })))),
        el('label', { textContent: 'Attacks, one a line: name | to hit | damage | reach or range', htmlFor: 'atk' }), x, row(flip('Player character', t => t.pc, t => ({ pc: !t.pc }), 'Heroes roll death saves. Heroes and others count as enemies.'), flip('Climb Speed', t => t.climb, t => ({ climb: !t.climb }))),
        row(btn('Copy', t => { const n = uid(); change([['tokens', n, { ...S.tokens.get(id), who: '', x: clamp(t.x + t.s, X0, X1 - t.s) }]]); sel = n; drawCardPanel(); drawOrder(); }), btn('Fly up', t => setTok(id, { e: Math.min(12, t.e + 1) })), btn('Down', t => setTok(id, { e: Math.max(0, t.e - 1) })), btn('Save to a file', t => share.saveMini(t), null, 'Keep this mini and its stats, or give it to someone'), ...(gm && !t.pc ? [btn('Keep in My monsters', t => library.keep(t), null, 'Use it again from the binder')] : []), ...(gm && !t.pc && !people.of(t) ? [btn('Add to People', t => binder.open(people.from(t)), null, 'Give them a page in the binder, with wishes and secrets')] : []), btn('Remove', t => { change([['tokens', id, null]]); toast(`${t.name} removed. Undo brings it back.`); }))];
    },
  }[cardTab]();
  const col = el('input', { type: 'color', id: 'f-c', title: 'Base colour', ariaLabel: 'Base colour' }); live(t => { col.value = t.c; }); col.onchange = () => setTok(id, { c: col.value });
  c.replaceChildren(el('h2', {}, nm, col), tabs, ...body); cardUp.forEach(f => f(t));
}
const srd = () => { const a = (h, t) => el('a', { href: h, textContent: t, target: '_blank', rel: 'noopener' }); return el('p', { className: 'srd' }, 'This work includes material from the System Reference Document 5.2.1 (“SRD 5.2.1”) by Wizards of the Coast LLC, available at ', a('https://www.dndbeyond.com/srd', 'dndbeyond.com/srd'), '. The SRD 5.2.1 is licensed under the Creative Commons Attribution 4.0 International License, available at ', a('https://creativecommons.org/licenses/by/4.0/legalcode', 'creativecommons.org'), '. The hero minis carry sample numbers.'); };

/* ---------- Notebook ---------- */
const ordered = () => [...tokens].sort((a, b) => b.i - a.i || a.name.localeCompare(b.name) || (a.id < b.id ? -1 : 1));
function drawOrder() {
  const st = S.table.get('state') || {}; $('round').textContent = 'Round ' + num(st.round, 1, 1, 9999);
  const list = ordered().filter(shown);
  $('order').replaceChildren(...list.map(t => { const b = el('button', { onclick: () => { sel = t.id; if (tool !== 'move') setTool('move'); focusTok(t); drawCardPanel(); drawOrder(); sheet('pick'); dirty = true; } }, el('b', { textContent: t.i }), el('span', { textContent: t.name }), el('em', { textContent: `${t.hp}/${t.max}` })); b.setAttribute('aria-current', st.turn === t.id); return el('li', {}, b); }));
  if (!list.length) $('order').append(el('li', { textContent: 'No minis yet. Pick Minis in the toolbar and tap a square.' }));
}
const focusTok = t => goTo({ x: t.x + t.s / 2, z: t.z + t.s / 2 });
const upNow = t => t.hp > 0 || (t.pc && t.ds[0] < 3 && t.ds[1] < 3); // the dying still take turns to roll death saves
function nextTurn() {
  const all = ordered(), st = S.table.get('state') || { v: 1, round: 1, turn: '' }, i = all.findIndex(t => t.id === st.turn); let round = num(st.round, 1, 1, 9999);
  let nxt = all.slice(i + 1).find(upNow); if (!nxt) { nxt = all.find(upNow); if (!nxt) return; if (i >= 0) round++; }
  sel = nxt.id; aim = null; change([['tokens', nxt.id, { ...S.tokens.get(nxt.id), mv: 0, acts: [] }], ['table', 'state', { ...st, turn: nxt.id, round }]]); drawOpts();
  if (shown(nxt)) focusTok(nxt); if (nxt.hp <= 0) toast(`${nxt.name} is dying. Roll a death save on the card.`);
}
$('next').onclick = nextTurn;
$('rollInit').onclick = () => {
  if (!tokens.length) return; const list = tokens.map(t => { const q = d20(t, (has(t, 'Invisible') ? 1 : 0) - (down(t) ? 1 : 0)); return ['tokens', t.id, { ...S.tokens.get(t.id), i: q.v + t.ini - 2 * t.exh, mv: 0, acts: [] }]; });
  change([...list, ['table', 'state', { ...S.table.get('state'), v: 1, turn: '', round: 1 }]]);
};
function drawLog() {
  const l = [...S.log].map(([id, v]) => ({ ...v, id })).sort((a, b) => b.t - a.t).slice(0, 60);
  $('log').replaceChildren(...l.map(v => { const ps = parts(v).map((p, i) => p.s ? (p.x ? `(${p.v})` : (p.g < 0 ? '−' : '') + p.v) : (p.n < 0 ? '−' : '+') + Math.abs(p.n)).join(' '); return logRow(v, ps); }));
  if (!l.length) $('log').append(el('li', { textContent: 'Rolls show up here.' }));
}
function tab(r) { for (const b of ['tabT', 'tabW']) $(b).setAttribute('aria-selected', !r); $('tabR').setAttribute('aria-selected', r); $('turns').hidden = r || world.on; $('trek').hidden = r || !world.on; $('rolls').hidden = !r; }
$('tabW').onclick = () => tab(false);
$('tabT').onclick = () => tab(false); $('tabR').onclick = () => tab(true);
$('nick').value = mem.get('nick', ''); $('nick').onchange = () => { mem.set('nick', $('nick').value); tell({ n: nick() }); };
const book = on => { $('panel').hidden = !on; $('book').setAttribute('aria-expanded', on); }; $('book').onclick = () => mob() ? sheet(ui === 'book' ? '' : 'book') : book($('panel').hidden);
for (const [t, x] of [...[4, 6, 8, 10, 12, 20, 100].map(n => ['d' + n, 'd' + n]), ['Adv', '2d20kh1'], ['Dis', '2d20kl1']]) $('dbtn').append(el('button', { type: 'button', textContent: t, title: t === 'Adv' ? 'Two d20s, keep the higher' : t === 'Dis' ? 'Two d20s, keep the lower' : 'Roll a ' + t, onclick: () => roll(x) }));
$('dice').onsubmit = e => { e.preventDefault(); roll($('expr').value || $('expr').placeholder); };
$('undo').onclick = undo; $('redo').onclick = redo;
const paintWho = () => { $('who').textContent = gm ? 'GM view' : 'Player view'; $('who').setAttribute('aria-pressed', !gm); binder.gate(); };
$('who').onclick = () => { gm = !gm; mem.set('gm', gm); paintWho(); refresh(new Set(['map', 'tokens', 'world'])); };

/* ---------- Phones ----------
   Small screens keep the map clear: tools sit in a strip at the bottom and one sheet at a time opens above it.
   ui is the open sheet: opts (the tool's choices), pick (the chosen mini or hex), dice, book, or nothing. */
const small = matchMedia('(max-width:640px), (max-height:500px) and (pointer:coarse)'), coarse = () => matchMedia('(pointer:coarse)').matches; let ui = '';
const mob = () => small.matches, showRolls = () => { tab(true); sheet('book'); };
function sheet(name) {
  if (!mob()) return; ui = name; document.body.dataset.sheet = name; $('book').setAttribute('aria-expanded', name === 'book'); $('diceb').setAttribute('aria-expanded', name === 'dice'); if (!name) document.activeElement?.closest?.('#opts,#card,#site,#dice,#panel') && document.activeElement.blur(); chips();
}
function layout() { const on = mob(); document.body.classList.toggle('mob', on); if (on) { $('panel').hidden = false; ui = ''; sheet(''); } else { ui = ''; delete document.body.dataset.sheet; book(innerWidth >= 760); } dirty = true; }
small.addEventListener('change', layout);
// The strip above the tools says what a touch will do and what is chosen; tapping it opens or closes that sheet.
let chipKey = '';
function chips() {
  const t = !world.on && sel && byId(sel), feetUp = O.h ? O.h * 2.5 + ' ft' : 'flat';
  const say_ = world.on ? world.brief() : [aim ? `${aim.atk.name}: tap a target` : { terrain: `${MATS[O.mat][0]}, ${feetUp}`, pencil: O.thick > .1 ? 'Thick pencil' : 'Fine pencil', props: PROPS[O.prop] || ownProp(O.prop)?.name || 'Props', minis: O.own ? O.ownName : FIGS[O.mini].name, measure: rule ? ruleText(rule) : O.shape === 'line' ? 'Distance' : `Area: ${AREAS[O.shape]}`, size: 'Map size', fog: O.fog ? 'Scribble over' : 'Rub out', erase: 'Erase' }[tool] || '', t && tool === 'move' && !aim ? `${t.name} ${t.hp}/${t.max}` : ''];
  const key = say_.join('|') + ui; if (key === chipKey) return; chipKey = key;
  $('chips').replaceChildren(...[['opts', say_[0]], ['pick', say_[1]]].filter(c => c[1] || c[0] === ui).map(([k, l]) => { const b = el('button', { className: 'note', textContent: l || 'Close', onclick: () => sheet(ui === k ? '' : k) }); b.setAttribute('aria-expanded', ui === k); return b; }));
  if (['dice', 'book'].includes(ui)) $('chips').append(el('button', { className: 'note', textContent: 'Close', ariaExpanded: 'true', onclick: () => sheet('') }));
}
for (const n of ['tools', 'wtools']) { let was = ''; $(n).addEventListener('click', e => { const b = e.target.closest('button'); if (!b || !mob()) return; const k = b.dataset.t, again_ = k === was && ui === 'opts'; was = k; b.scrollIntoView({ inline: 'center', block: 'nearest' }); sheet(again_ || k === 'move' ? '' : 'opts'); }); }
$('diceb').onclick = () => sheet(ui === 'dice' ? '' : 'dice');
function reveal(x, y) { // slide the map so the chosen mini isn't under the sheet
  const h = canvas.clientHeight, w = canvas.clientWidth, side = w > h; R.updateCam(); if (side ? x < w * .45 : y < h * .4) return; const a = plane(x, y), b = side ? plane(w * .25, y) : plane(x, h * .3); goTo({ x: R.cam.x + a[0] - b[0], z: R.cam.z + a[1] - b[1] });
}
$('more').onclick = () => {
  const b = (t, f, on) => { const e = el('button', { textContent: t, onclick: () => { dlg.close(); f(); } }); if (on !== undefined) e.setAttribute('aria-pressed', on); return e; };
  openDlg(el('h2', { textContent: 'More' }), el('div', { className: 'more' }, b('Redo', redo), b('All maps', openMaps), ...(gm ? [b('Adventure binder', () => binder.show(true))] : []), b(world.on ? 'New world' : 'Sheet, save and open', () => $('sheets').click()), b(gm ? 'See what players see' : 'Back to GM view', () => $('who').click())),
    el('p', { textContent: 'Drag with one finger to slide the map, pinch to zoom, and twist two fingers to turn it. Tap a mini for its card, or drag it to move.' }), el('button', { textContent: 'Close', onclick: () => dlg.close() }));
};
// Keep sheets above the on-screen keyboard.
const vv = window.visualViewport; vv?.addEventListener('resize', () => { const k = Math.max(0, innerHeight - vv.height - vv.offsetTop); document.body.style.setProperty('--kb', k + 'px'); document.body.classList.toggle('typing', k > 120); if (k > 120) setTimeout(() => document.activeElement?.scrollIntoView?.({ block: 'nearest' }), 60); else scrollTo(0, 0); });

/* ---------- Dialogs ---------- */
const dlg = $('dlg'); const openDlg = (...k) => { dlg.replaceChildren(...k); if (!dlg.open) dlg.showModal(); };
dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); });
$('sheets').onclick = () => { if (world.on) return world.sheet();
  const file = el('input', { type: 'file', accept: '.json,application/json', hidden: true, id: 'file' });
  const KEYS = ['map', 'tokens', 'ink', 'table'], good = (id, v) => /^[\w-]{1,60}$/.test(id) && v && typeof v === 'object';
  file.onchange = async () => {
    try {
      const j = JSON.parse(await file.files[0].text()); if (j?.kind) return share.open(j); if (j?.v > 1) { dlg.close(); return toast('That file was made with a newer Pencilkeep. Get the latest version to open it.'); } const docs = [], every = Array.isArray(j.scenes); // older files hold one map, newer ones all of them
      for (const c of KEYS) for (const [id, v] of j[c] || []) if (good(id, v)) docs.push([c, id, v]); if (!docs.some(q => q[0] === 'map')) throw 0;
      if (every) for (const [id, v] of j.scenes) { if (!SCENE.test(id) || !good(id, v)) continue; docs.push(['scenes', id, v]); for (const c of KEYS) for (const [k, w] of j.maps?.[id]?.[c] || []) if (good(k, w)) docs.push([c, id + '~' + k, w]); }
      const to = {}, used = new Set();
      for (const [id, v] of j.props || []) { if (!OWN.test(id) || !v) continue; const same = [...S.props].find(([, o]) => o.parts === v.parts && o.name === v.name), k = same ? same[0] : freeProp(used); to[id] = k || '.'; if (k && !same) { used.add(k); docs.push(['props', k, { name: String(v.name || 'My prop'), parts: String(v.parts || ''), way: v.way || 0 }]); } }
      for (const q of docs) if (q[0] === 'map') q[2] = { d: String(q[2].d || '').replace(/(..)([A-Z0-9])(.)|(....)/gs, (m, a, p, b) => p ? a + (to[p] || '.') + b : m) };
      if (Array.isArray(j.world) && j.world.length) { for (const [id, v] of j.world) if (good(id, v)) docs.push(['world', id, v]); for (const id of S.world.keys()) if (!docs.some(q => q[0] === 'world' && q[1] === id)) docs.push(['world', id, null]); }
      if (Array.isArray(j.book)) { for (const [id, v] of j.book) if (good(id, v)) docs.push(['book', id, v]); for (const id of S.book.keys()) if (!docs.some(q => q[0] === 'book' && q[1] === id)) docs.push(['book', id, null]); } if (every) { openScene(''); const have = new Set(docs.map(q => q[0] + '/' + q[1])); for (const c of [...KEYS, 'scenes']) for (const id of A[c].keys()) if ((c === 'scenes' ? id !== 'here' : id.includes('~')) && !have.has(c + '/' + id)) docs.push([c, id, null]); }
      replaceAll(docs); dlg.close(); toast('File opened. Undo brings the old one back.');
    } catch { toast('That file is not a saved sheet.'); }
  };
  const part = sc => Object.fromEntries(KEYS.map(c => [c, [...A[c]].filter(([id]) => sc ? id.startsWith(sc + '~') : !id.includes('~')).map(([id, v]) => [sc ? id.slice(sc.length + 1) : id, v])]));
  const data = () => { const sc = [...S.scenes].filter(([id]) => id !== 'here'); return JSON.stringify({ app: 'pencilkeep', v: 1, ...part(''), props: [...S.props], world: [...S.world], book: [...S.book], scenes: sc, maps: Object.fromEntries(sc.filter(([id]) => id !== 'main').map(([id]) => [id, part(id)])) }); };
  const copyOnly = window.claude?.use && !downloads, fileName = () => { const d = new Date(), two = n => String(n).padStart(2, '0'); return `pencilkeep-${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}.json`; }; const save = el('button', { textContent: copyOnly ? 'Copy sheet data' : 'Save to a file', onclick: async () => { try { const name = fileName(); if (await share.give(name, data())) { dlg.close(); toast(`Saved as ${name}. Look in your downloads.`); } } catch (e) { if (e?.code !== 'declined') toast('Could not save the sheet here.'); } } });
  const keys = [['1 to 9', 'Pick a tool'], ['Esc', 'Cancel an attack or a measurement'], ['Right-drag, Q, E', 'Turn the view'], ['T', 'Look straight down'], ['C', 'Cutaway walls on or off'], ['W A S D', 'Slide the paper'], ['Arrow keys', 'Move the selected mini'], ['R', 'Turn the next prop'], ['N', 'Next turn'], ['B', 'Adventure binder'], ['M', 'World map or battle map'], ['L', 'List of battle maps'], ['Ctrl+Z', 'Undo']];
  openDlg(el('h2', { textContent: 'Sheet' }), el('p', { textContent: `Start this battle map afresh. It replaces the map and minis${solo() ? '' : ' for everyone'}, and Undo brings them back.` }), el('div', { className: 'row' }, ...Object.values(SHEETS).map(s => el('button', { textContent: s.name, onclick: () => { replaceAll(s.make()); dlg.close(); } }))),
    el('p', { textContent: 'Or have a new one drawn:' }), el('div', { className: 'row' }, ...Object.entries(MAP_KINDS).map(([k, l]) => el('button', { textContent: l, onclick: () => { const g = sketchBattle(k, 'g', Math.floor(Math.random() * 1e9)); replaceAll([...sheetDocs(g.cells), ['table', 'state', { v: 1, round: 1, turn: '' }]]); dlg.close(); } }))), el('p', { textContent: 'Saving keeps your binder, every battle map, the world map and your own props in one file.' }),
    el('p', {}), el('div', { className: 'row' }, save, el('button', { textContent: 'Open a file', onclick: () => file.click() }), file, el('button', { textContent: 'Rub out all pencil', onclick: () => { if (S.ink.size) change([...S.ink.keys()].map(id => ['ink', id, null])); dlg.close(); } })),
    el('h2', { textContent: 'Keys', style: 'margin-top:18px;font-size:22px' }), el('dl', { className: 'keys' }, ...keys.flatMap(([a, b]) => [el('dt', { textContent: a }), el('dd', { textContent: b })])), srd(), el('button', { textContent: 'Close', onclick: () => dlg.close() }));
};
const freeProp = used => { const free = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'].filter(k => !S.props.has(k) && !used?.has(k)), left = new Set(); for (const v of A.map.values()) for (let i = 2, d = String(v.d || ''); i < d.length; i += 4) left.add(d[i]); return free.find(k => !left.has(k)) || free[0]; }; // a letter still standing on some map would turn into the new prop
function workshop(own) {
  openWorkshop({ el, swatch, dlg, openDlg, toast }, own ? { name: own.name, parts: parseParts(own.str), way: own.way, edit: true } : { name: '', parts: [], way: 0 }, def => {
    const id = own ? own.id : freeProp(); if (!id) { toast('The tray holds 36 of your own props. Throw one away first.'); return false; }
    change([['props', id, def]]); O.prop = id; setTool('props'); toast(own ? 'Changed everywhere it stands on the map.' : 'Tap a square to set it down.');
  });
}
function scrap(own) { // the prop and every copy on the map go together, so one Undo brings all of it back
  const cs = cells.map(c => c.p === own.id ? { ...c, p: '.' } : c); change([['props', own.id, null], ...mapDocs(cs).filter(newer)]); toast(`${own.name} thrown away. Undo brings it back.`);
}
function openPad(use) { use = typeof use === 'function' && use; // the scene view asks for a sticker, the Minis tray for a mini
  let st = O.own && !use ? JSON.parse(O.own) : [], col = PEN.ink, w = 4, fill = false, cur = null;
  const cv = el('canvas', { id: 'pad', width: 400, height: 500 }), x = cv.getContext('2d'), name = el('input', { id: 'padname', maxLength: 40, value: O.ownName || '', placeholder: 'Name your mini' });
  const paintPad = () => { x.setTransform(2, 0, 0, 2, 0, 0); x.clearRect(0, 0, 200, 250); x.lineCap = x.lineJoin = 'round'; for (const s of cur ? [...st, cur] : st) { const p = strokesToPath(s.p); x.strokeStyle = x.fillStyle = s.c; if (s.f) { x.globalAlpha = .6; x.fill(p); x.globalAlpha = 1; } x.lineWidth = s.w; x.stroke(p); } };
  const pt = e => { const b = cv.getBoundingClientRect(); return [Math.round((e.clientX - b.left - cv.clientLeft) / cv.clientWidth * 200), Math.round((e.clientY - b.top - cv.clientTop) / cv.clientHeight * 250)]; };
  cv.onpointerdown = e => { cv.setPointerCapture(e.pointerId); cur = { c: col, w, f: fill ? 1 : 0, p: pt(e) }; paintPad(); };
  cv.onpointermove = e => { if (!cur) return; const p = pt(e), q = cur.p; if (Math.hypot(p[0] - q.at(-2), p[1] - q.at(-1)) >= 2) { q.push(...p); paintPad(); } };
  cv.onpointerup = cv.onpointercancel = () => { if (cur) st.push(cur); cur = null; paintPad(); };
  const side = el('div'), tools = () => {
    const set = (arr, v, on, face) => el('div', { className: 'row' }, ...arr.map(([a, l]) => { const b = el('button', { type: 'button', title: l, ariaLabel: l, onclick: () => { on(a); tools(); } }, face ? face(a) : l); b.setAttribute('aria-pressed', a === v); return b; }));
    side.replaceChildren(set([[PEN.ink, 'Graphite'], [PEN.red, 'Red'], [PEN.blue, 'Blue'], [PEN.green, 'Green'], [PEN.gold, 'Yellow'], [PEN.brown, 'Brown'], [PEN.skin, 'Peach'], [PEN.violet, 'Violet']], col, v => { col = v; }, swatch), set([[3, 'Fine'], [6, 'Medium'], [14, 'Fat']], w, v => { w = v; }), set([[false, 'Line'], [true, 'Colour in shape']], fill, v => { fill = v; }),
      el('div', { className: 'row' }, el('button', { textContent: 'Undo', onclick: () => { st.pop(); paintPad(); } }), el('button', { textContent: 'Clear', onclick: () => { st = []; paintPad(); } })), ...(use ? [] : [el('div', {}, el('label', { textContent: 'Name', htmlFor: 'padname' }), name)]),
      el('div', { className: 'row' }, el('button', { textContent: 'Cut it out', onclick: () => { if (!st.length) return toast('Draw something first.'); const a = JSON.stringify(st); if (a.length > 58000) return toast('Too many strokes. Undo a few and try again.'); if (use) { dlg.close(); return use(a); } O.own = a; O.ownName = name.value.trim() || 'My mini'; dlg.close(); setTool('minis'); toast('Tap a square to stand it on the map.'); } }), el('button', { textContent: 'Cancel', onclick: () => dlg.close() })));
  };
  tools(); paintPad(); openDlg(el('h2', { textContent: use ? 'Draw your own sticker' : 'Draw your own mini' }), el('p', { textContent: use ? 'It gets cut out and stands on its bottom edge.' : 'Stand the feet near the bottom edge. It gets cut out and set on a base.' }), el('div', { className: 'draw' }, cv, side));
}

const topRow = document.querySelector('.top'), topRo = new ResizeObserver(() => document.body.style.setProperty('--top', topRow.offsetTop + topRow.offsetHeight + 10 + 'px')); topRo.observe(topRow);

/* ---------- World map ---------- */
const world = makeWorld({ S, $, el, svg, pick, swatch, tip, clamp, num, uid, rgb, toast, change, goTo, drawOpts, openDlg, dlg, calm, R: () => R, gm: () => gm, solo, base: () => baseMesh, dirty: () => { dirty = true; }, pad: padMesh, savedCam: k => mem.get(k, null),
  maps: { ok: id => id === 'main' || (SCENE.test(id || '') && S.scenes.has(id)), open: id => openScene(id === 'main' ? '' : id), take: id => takeParty(id === 'main' ? '' : id), make: site => newMap(site) } });
const cams = { on: null, off: null };
const pickTok = id => { sel = id; setTool('move'); focusTok(byId(id)); drawCardPanel(); drawOrder(); }, mapOf = at => { const id = at?.[0] === 'm' ? at.slice(2) : at?.[0] === 'p' ? world.places().find(p => p.id === at.slice(2))?.map : ''; return id === 'main' ? '' : id && S.scenes.has(id) ? id : null; }, share = makeShare({ A, el, num, tok, uid, dlg, openDlg, toast, change, world, atlas, cell, ownProp, freeProp, fullId, nameOf: sc => nameOf(sc), openScene, pieceAt, PROPS, MATS, R: () => R, board: () => [X0, Z0, W, H], tokens: () => tokens, downloads: () => downloads, choose: id => pickTok(id), take: id => { O.prop = id; setTool('props'); } }); const library = makeLibrary({ S, A, el, num, uid, toast, change, share, dlg, openDlg, hide: () => binder.show(false) }); const encounter = makeEncounter({ S, library, A, el, num, uid, toast, change, share, dlg, openDlg, tok, cell, board: () => [X0, Z0, W, H], tokens: () => tokens, way: () => { const e = S.scenes.get(scene || 'main')?.en; return Array.isArray(e) && e.length === 2 && e.every(Number.isFinite) ? e : null; }, mapOf, go: sc => { atlas(false); openScene(sc); setTool('move'); }, look: l => goTo({ x: l.reduce((a, p) => a + p[0], 0) / l.length + .5, z: l.reduce((a, p) => a + p[1], 0) / l.length + .5 }), hide: () => binder.show(false) }); const people = makePeople({ S, A, el, uid, toast, change, share, library, dlg, openDlg, nameOf: sc => nameOf(sc), scene: () => scene, openMap: sc => { atlas(false); openScene(sc); }, pick: pickTok, hide: () => binder.show(false) }); const stage = makeStage({ S, el, num, toast, change, share, people, gm: () => gm, undo: () => undo(), pad: f => openPad(f), hide: () => binder.show(false), reopen: id => binder.open(id) }); const binder = makeBinder({ openStage: id => stage.open(id), S, encounter, library, people, mapOf, el, num, uid, toast, change, solo, gm: () => gm, lastStep: () => undoS.at(-1), storeNow: () => { if (sync.mode === 'local') sync.store(); }, maps: () => ['main', ...[...S.scenes.keys()].filter(k => k !== 'here' && k !== 'main')].map(k => [k, nameOf(k === 'main' ? '' : k)]), mapOk: id => id === 'main' || S.scenes.has(id), places: () => world.places(), openMap: id => { atlas(false); openScene(id === 'main' ? '' : id); }, takeParty: id => takeParty(id === 'main' ? '' : id), findPlace: id => { atlas(true); world.find(id); }, newMap: page => newMap(null, page) }); function atlas(on) { // swap between the two maps; each keeps its own camera
  if (on === world.on) return; cancelAct(); camGoal = null; aim = null; rule = null; clearTimeout(lim.t); cams[world.on ? 'on' : 'off'] = R.cam;
  R.cam = cams[on ? 'on' : 'off'] || { x: 18, z: 14, yaw: .35, pitch: .9, dist: 34, ...mem.get(on ? 'wcam' : scene ? 'cam-' + scene : 'cam', {}) };
  document.body.classList.toggle('world', on); $('atlasT').textContent = on ? 'Battle map' : 'World map'; canvas.setAttribute('aria-label', on ? 'The world map. Tap a hex to choose it.' : 'The tabletop.'); $('topv').setAttribute('aria-pressed', R.cam.pitch > 1.4);
  const r = $('tabR').getAttribute('aria-selected') === 'true'; world.show(on); if (!on) setTool(tool); drawCardPanel(); drawOrder(); tab(r); tell({ cur: null, rule: null, drag: null, at: spotName() }); sortPeers(); showTitle(); lim(); dirty = true;
  try { if ((location.hash === '#world') !== on) history.replaceState(null, '', on ? '#world' : '#'); } catch { }
}
$('atlas').onclick = () => atlas(!world.on); addEventListener('hashchange', () => atlas(location.hash === '#world'));

/* ---------- Battle maps for places ----------
   'scenes' has a document for each extra map ({name, en: way in}), 'main' for the first map's name, and 'here': the map the
   table was last called to. Opening a map only changes your own view; taking the party there moves the heroes and everyone's view. */
const SCENE = /^(main|m[\w-]{3,40})$/, NEWCAM = { x: 12, z: 13, yaw: .5, pitch: .9, dist: 30 }, sceneCams = {};
const siteOf = sc => world.places().find(p => p.map === (sc || 'main')), nameOf = sc => siteOf(sc)?.name || String(S.scenes.get(sc || 'main')?.name || (sc ? 'Battle map' : 'Battle map 1')).slice(0, 40);
const showTitle = () => { $('where').textContent = world.on ? 'World map' : nameOf(scene); };
function openScene(sc, stay) {
  if (world.on && !stay) atlas(false); if (sc === scene) return;
  cancelAct(); aim = null; rule = null; sel = null; camGoal = null; clearTimeout(lim.t); if (!world.on) sceneCams[scene] = R.cam;
  scene = sc; lens(); pos.clear(); const cam = sceneCams[sc] || { ...NEWCAM, ...mem.get(sc ? 'cam-' + sc : 'cam', {}) }; if (world.on) cams.off = cam; else R.cam = cam;
  refresh(new Set(SCOPED)); low.fill(0); if (!world.on) { setTool(tool); lim(); $('topv').setAttribute('aria-pressed', R.cam.pitch > 1.4); } showTitle(); tell({ cur: null, rule: null, drag: null, at: spotName() }); sortPeers();
}
let called = null; // the last call to gather that this page has answered
function follow() {
  const h = S.scenes.get('here'); if (!h || h.t === called) return; const m = String(h.m || 'main'); if (!h.w && m !== 'main' && !S.scenes.has(m)) return; // its map hasn't arrived yet
  const first = called === null; called = h.t; if (first && location.hash === '#world') return; const before = spotName(); if (h.w) atlas(true); else openScene(m === 'main' ? '' : m); if (!first && before !== spotName()) toast(h.w ? 'Everyone looks at the world map.' : `Everyone moves to ${nameOf(scene)}.`);
}
const call = (m, w = false) => { called = Date.now(); return ['scenes', 'here', { m: m || 'main', w, t: called }]; };
const heroesIn = sc => [...A.tokens].filter(([id]) => sc ? id.startsWith(sc + '~') : !id.includes('~')).filter(([id, v]) => tok(id, v).pc);
function takeParty(sc) {
  const h = S.scenes.get('here'), order = [h && !h.w && h.m !== 'main' ? String(h.m) : '', scene, '', ...S.scenes.keys()].filter(k => k !== 'here' && k !== 'main' && k !== sc), from = order.find(k => heroesIn(k).length), who = from === undefined ? [] : heroesIn(from);
  openScene(sc); const en = S.scenes.get(sc || 'main')?.en, gate = Array.isArray(en) && Number.isFinite(en[0]) && Number.isFinite(en[1]) ? en : [(X0 + X1) >> 1, Z1 - 2];
  const spots = cells.map((_, k) => [kx(k), kz(k)]).sort((a, b) => Math.hypot(a[0] - gate[0], a[1] - gate[1]) - Math.hypot(b[0] - gate[0], b[1] - gate[1])), full = tokens.map(t => [t.x, t.z, t.s]), list = [];
  for (const [id, v] of who) {
    const s = tok(id, v).s, ok = ([x, z]) => { for (let i = 0; i < s; i++) for (let j = 0; j < s; j++) { const c = cell(x + i, z + j); if (!c || c.h > 1 || c.m === 3 || 'pr'.includes(c.p) || ownProp(c.p)?.way === 2) return false; } return full.every(([a, b, n]) => x >= a + n || a >= x + s || z >= b + n || b >= z + s); }, p = spots.find(ok) || gate;
    full.push([p[0], p[1], s]); const short = id.includes('~') ? id.split('~')[1] : id; list.push(['tokens', from ? id : '~' + id, null], ['tokens', short, { ...v, x: p[0], z: p[1], e: 0, mv: 0, acts: [] }]);
  }
  change([...list, call(sc)]); goTo({ x: gate[0], z: gate[1] - 2, dist: Math.min(R.cam.dist, 26) }); toast(who.length ? `${who.length} ${who.length > 1 ? 'heroes walk' : 'hero walks'} into ${nameOf(sc)}.${solo() ? '' : ' Everyone\'s view moves too.'}` : solo() ? `No heroes to bring, so here is ${nameOf(sc)}.` : `Everyone looks at ${nameOf(sc)}.`);
}
function newMap(site, page) { // choose what the new map looks like; site is the place it belongs to, if any
  const land = site?.land || 'g', fits = !site ? null : MAP_KINDS[site.k] ? site.k : 'village', unused = [...['main'], ...[...S.scenes.keys()].filter(k => k !== 'here' && k !== 'main')].filter(k => !siteOf(k === 'main' ? '' : k));
  const link = id => site ? world.link(site.id, id) : page ? page.link(id) : [], b = (t, f) => el('button', { textContent: t, onclick: () => { dlg.close(); f(); } });
  const make = (kind, l = land) => { const id = 'm' + uid(), g = kind === 'blank' ? { cells: blankCells(N * N), en: [12, 22] } : sketchBattle(kind, l, Math.floor(Math.random() * 1e9)), count = [...S.scenes.keys()].filter(k => k !== 'here' && k !== 'main').length; change([...sheetDocs(g.cells).map(([c, k, v]) => [c, id + '~' + k, v]), ['table', id + '~state', { v: 1, round: 1, turn: '' }], ['scenes', id, { name: site ? site.name : page ? page.name.slice(0, 40) : `Battle map ${count + 2}`, en: g.en }], ...link(id)]); openScene(id); toast('Only you are looking at this map so far.'); };
  openDlg(el('h2', { textContent: site || page ? `Battle map for ${(site || page).name}` : 'New battle map' }), ...(site ? [el('p', { textContent: 'Have one drawn to suit the place and the land around it, then change it however you like.' }), el('div', { className: 'row' }, b('Draw one that fits', () => make(site.k in { village: 1, town: 1, city: 1, port: 1 } ? site.k : fits)), b('Blank paper', () => make('blank'))), el('p', { textContent: 'Or pick another kind:' })] : [el('div', { className: 'row' }, b('Blank paper', () => make('blank')))]),
    el('div', { className: 'row' }, ...Object.entries(MAP_KINDS).map(([k, l]) => b(l, () => make(k)))), ...(site && unused.length ? [el('p', { textContent: 'Or use a map you already have:' }), el('div', { className: 'row' }, ...unused.map(k => b(nameOf(k === 'main' ? '' : k), () => { change(link(k)); toast(`${site.name} now opens that map.`); })))] : []), el('p', {}), el('button', { textContent: 'Cancel', onclick: () => dlg.close() }));
}
function openMaps() {
  const go = f => () => { dlg.close(); f(); }, ids = ['', ...[...S.scenes.keys()].filter(k => k !== 'here' && k !== 'main')].filter(k => { const p = siteOf(k); return gm || !p || !p.hid; });
  const rows = ids.map(sc => {
    const p = siteOf(sc), all = [...A.tokens.keys()].filter(id => sc ? id.startsWith(sc + '~') : !id.includes('~')).length, h = heroesIn(sc).length, open = !world.on && sc === scene;
    const name = p ? el('b', { textContent: p.name }) : el('input', { value: nameOf(sc), maxLength: 40, ariaLabel: 'Map name' }); if (!p) name.onchange = () => change([['scenes', sc || 'main', { ...S.scenes.get(sc || 'main'), name: name.value.trim() || 'Battle map' }]]);
    const first = el('button', { textContent: open ? 'Open now' : 'Open', disabled: open, title: solo() ? 'Look without moving the heroes' : 'Only you see it', onclick: go(() => openScene(sc)) }), take = el('button', { textContent: 'Take the party here', title: solo() ? 'Moves the heroes to this map' : 'Moves the heroes and everyone\'s view', onclick: go(() => takeParty(sc)) });
    const drop = sc ? el('button', { textContent: 'Remove', onclick: () => { if (heroesIn(sc).length) return toast('Take the heroes somewhere else first.'); const list = [['scenes', sc, null]]; for (const c of SCOPED) for (const id of A[c].keys()) if (id.startsWith(sc + '~')) list.push([c, id, null]); change(list); toast('Map removed. Undo brings it back.'); openMaps(); } }) : '';
    return el('li', {}, el('div', {}, name, el('small', { textContent: `${p ? 'On the world map. ' : ''}${h ? `${h} hero${h > 1 ? 'es' : ''}` : 'No heroes'}${all - h ? `, ${all - h} other mini${all - h > 1 ? 's' : ''}` : ''}` })), el('div', { className: 'row' }, first, take, gm ? el('button', { textContent: 'Save to a file', title: 'The map and its minis, without your heroes', onclick: () => share.saveMap(sc) }) : '', drop));
  });
  rows.push(el('li', {}, el('div', {}, el('b', { textContent: 'World map' })), el('div', { className: 'row' }, el('button', { textContent: world.on ? 'Open now' : 'Open', disabled: world.on, onclick: go(() => atlas(true)) }), ...(solo() ? [] : [el('button', { textContent: 'Show everyone', onclick: go(() => { atlas(true); change([call(scene, true)], 'none'); toast('Everyone looks at the world map.'); }) })]))));
  openDlg(el('h2', { textContent: 'Maps' }), el('ul', { className: 'maps' }, ...rows), el('div', { className: 'row' }, el('button', { textContent: 'New battle map', onclick: () => newMap(null) }), fromFile(), el('button', { textContent: 'Close', onclick: () => dlg.close() })));
}
$('where').onclick = openMaps;

/* ---------- Start ---------- */
function boot() {
  R.cam = { x: 11.2, z: 11.2, yaw: .5, pitch: .88, dist: innerWidth < 700 ? 30 : 23, ...mem.get('cam', {}) };
  buildPad(); buildBase(); kinds = buildDice(R, '"Patrick Hand",cursive');
  for (const [c, id, v] of SHEETS.crypt.make()) A[c].set(id, v); lens();
  refresh(new Set(COLLS)); paintWho(); $('cutb').setAttribute('aria-pressed', cut); setTool('move'); layout();
  if (location.hash === '#world') atlas(true); requestAnimationFrame(frame); sync.start();
}
try {
  R = new Pencil(canvas);
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); $('cover').textContent = 'The graphics card dropped the map. Reload the page to redraw it.'; $('cover').hidden = false; });
  const f = document.fonts?.load ? Promise.race([document.fonts.load('80px "Patrick Hand"'), new Promise(r => setTimeout(r, 1500))]) : Promise.resolve();
  f.then(boot, boot).catch(e => { console.error(e); $('cover').textContent = 'Something went wrong while drawing the map.'; });
} catch (e) { console.error(e); $('cover').textContent = 'This table needs WebGL 2. Try a current browser with graphics acceleration on.'; }
window.vtt = { stage, share, binder, encounter, library, get ui() { return ui; }, sheet, S, A, world, openScene, takeParty, get scene() { return scene; }, atlas, get low() { return low; }, get indoor() { return indoor; }, buildBlocks, trueAt, heightAt, ownProp, change, planMove, strike, hurt, heal, budget, parseAttacks, nextTurn, setTok, get R() { return R; }, get tokens() { return tokens; }, get cells() { return cells; }, cell, get board() { return [X0, Z0, W, H]; }, roll, rollExpr, setTool, O }; // handy in the console
}
