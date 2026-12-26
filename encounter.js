'use strict';
/* Encounters: the monsters of a scene, how hard the fight is, and setting them on the map.
   They live in the scene's own document as foes: [{n: how many, m: a whole mini with its stats}], so a scene carries all it needs.
   Minis set on a map remember their scene in 'from', which is how they can be taken off together. */
function makeEncounter(x) {
  const { S, A, el, num, uid, toast, change, share, dlg, openDlg } = x, seen = new WeakMap(), MOST = 30;
  const mini = m => { if (!seen.has(m)) seen.set(m, { ...share.cleanMini(m), pc: false }); return seen.get(m); };
  const foes = id => (Array.isArray(S.book.get(id)?.foes) ? S.book.get(id).foes : []).filter(f => f && f.m && typeof f.m === 'object').slice(0, 20).map(f => ({ n: num(f.n, 1, 1, MOST) | 0, m: mini(f.m) }));
  const store = (id, list) => change([['book', id, { ...S.book.get(id), foes: list }]]);
  const heroes = () => [...A.tokens.values()].filter(t => x.tok('', t).pc).length, party = () => { const t = S.book.get('title') || {}; return { size: num(t.size, num(heroes() || 4, 4, 1, 12), 1, 12) | 0, level: num(t.level, 1, 1, 20) | 0 }; };
  const mapOf = id => x.mapOf(S.book.get(id)?.at), onMap = (id, sc) => sc === null ? [] : [...A.tokens].filter(([k, t]) => (sc ? k.startsWith(sc + '~') : !k.includes('~')) && t.from === id).map(([k]) => sc ? k : '~' + k);

  /* ---------- Placing ----------
     The group stands together where one can walk between them, near the middle of the map but well away from the heroes and the way in. */
  function spots(sizes) {
    const [X, Z, W, H] = x.board(), full = x.tokens().map(t => ({ x: t.x, z: t.z, s: t.s })), way = x.way(), away = [...x.tokens().filter(t => t.pc).map(t => [t.x, t.z]), ...(way ? [way] : [])], all = [];
    for (let z = Z; z < Z + H; z++) for (let q = X; q < X + W; q++) if (share.clear(q, z, 1, full) && x.cell(q, z).p !== 'd') all.push([q, z]);
    const far = ([q, z]) => Math.min(99, ...away.map(a => Math.hypot(a[0] - q, a[1] - z))), mid = ([q, z]) => Math.hypot(q - X - W / 2, z - Z - H / 2), step = (q, z) => { const c = x.cell(q, z); return c && c.h < 2 && c.m !== 3; };
    const walk = start => { const got = [start], had = new Set([start + '']); for (let i = 0; i < got.length && i < 1500; i++) for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const p = [got[i][0] + a, got[i][1] + b]; if (!had.has(p + '') && step(...p)) { had.add(p + ''); got.push(p); } } return got; };
    const put = order => { const used = [...full], out = []; for (const s of sizes) { const p = order.find(([q, z]) => q >= X && z >= Z && q + s <= X + W && z + s <= Z + H && share.clear(q, z, s, used) && x.cell(q, z).p !== 'd'); if (!p) return null; used.push({ x: p[0], z: p[1], s }); out.push(p); } return out; };
    for (const gap of [6, 4, 2, 0]) for (const a of all.filter(p => far(p) >= gap).sort((a, b) => mid(a) - mid(b)).slice(0, 40)) { const got = put(walk(a).filter(p => far(p) >= Math.min(gap, 3))); if (got) return got; }
    return put(all);
  }
  function place(id) {
    const list = foes(id), sc = mapOf(id), each = list.flatMap(f => Array(f.n).fill(f.m)).sort((a, b) => b.s - a.s); if (sc === null || !each.length) return; x.go(sc); // big ones choose first
    const at = spots(each.map(m => m.s)); if (!at) return toast('There isn\'t enough clear floor on this map for all of them.');
    const names = new Set(x.tokens().map(t => t.name)), call = n => { let out = n; for (let i = 2; names.has(out); i++) out = `${n.slice(0, 36)} ${i}`; names.add(out); return out; };
    change(each.map((m, i) => ['tokens', uid() + i, { ...m, name: call(m.name), x: at[i][0], z: at[i][1], from: id }])); x.look(at); toast(`${each.length === 1 ? each[0].name + ' stands' : each.length + ' monsters stand'} ready. Roll all in Turn order starts the fight.`);
  }
  function clear(id) { const list = onMap(id, mapOf(id)); change(list.map(k => ['tokens', k, null])); toast(`${list.length === 1 ? 'One monster' : list.length + ' monsters'} taken off the map. Undo brings them back.`); }

  /* ---------- Choosing monsters ---------- */
  const same = m => JSON.stringify({ ...m, name: m.name.replace(/ \d+$/, '') });
  function choices() { // the ones that come with Pencilkeep, then your own from any map
    const list = Object.entries(FIGS).filter(([, f]) => !f.pc).map(([k, f]) => mini({ k, name: f.name, s: f.size || 1, max: f.hp, c: f.c })), had = new Set(list.map(same)), own = [];
    for (const t of A.tokens.values()) { if (own.length >= 24 || x.tok('', t).pc) continue; const m = { ...mini(t), name: mini(t).name.replace(/ \d+$/, '') || 'Mini' }, k = same(m); if (!had.has(k)) { had.add(k); own.push(m); } }
    return [list, own];
  }
  const pics = new Map(), pic = m => { const k = m.art || m.k; if (!pics.has(k)) { if (pics.size > 80) pics.clear(); pics.set(k, drawCard(m.k, m.art ? JSON.parse(m.art) : null)); } const from = pics.get(k), cv = el('canvas', { width: 128, height: 160 }); cv.getContext('2d').drawImage(from, 0, 0, 128, 160); return cv; };
  function add(id, m) {
    if (!S.book.has(id)) return; const list = foes(id), i = list.findIndex(f => same(f.m) === same(m)); if (i >= 0) list[i].n = Math.min(MOST, list[i].n + 1); else if (list.length >= 20) return toast('A scene can hold 20 kinds of monster.'); else list.push({ n: 1, m }); store(id, list);
  }
  function choose(id) {
    const [std, own] = choices(), grid = l => el('div', { className: 'minis' }, ...l.map(m => el('button', { onclick: () => { dlg.close(); add(id, m); } }, pic(m), m.name)));
    openDlg(el('h2', { textContent: 'Add a monster' }), grid(std), ...(own.length ? [el('p', { textContent: 'From your maps, with the stats they have now:' }), grid(own)] : []), el('p', { textContent: 'To make your own, set a mini on a map and change it under Stats on its card.' }), el('div', { className: 'row' }, el('button', { textContent: 'Add from a file', onclick: () => share.pickMini(m => add(id, { ...m, pc: false })) }), el('button', { textContent: 'Cancel', onclick: () => dlg.close() })));
  }

  /* ---------- The part of a scene's page ---------- */
  function section(id) {
    const box = el('div', { className: 'foes' }); let key = '';
    const btn = (t, on, o = {}) => el('button', { type: 'button', textContent: t, onclick: on, ...o }), row = (...k) => el('div', { className: 'row' }, ...k), fmt = n => n.toLocaleString('en-US');
    const put = (i, f) => { const l = foes(id); f(l, i); store(id, l); };
    function meter(r) { const top = Math.min(r.cap[2] * 2, Math.max(r.cap[2] * 1.2, r.xp)), bar = el('div', { className: 'gauge s' + r.step }), fill = el('i'); fill.style.width = Math.min(1, r.xp / top) * 100 + '%'; bar.append(fill, ...r.cap.map((v, i) => { const m = el('span', { textContent: ['Low', 'Moderate', 'High'][i] }); m.style.left = v / top * 100 + '%'; return m; })); bar.setAttribute('aria-hidden', 'true'); return bar; }
    function draw() {
      const list = foes(id), p = party(), sc = mapOf(id), out = onMap(id, sc).length, k = JSON.stringify([list.map(f => [f.n, f.m]), p, sc, out]); if (k === key) return; key = k; const had = box.contains(document.activeElement) ? document.activeElement.id : '';
      const r = fightLevel(list.map(f => ({ n: f.n, cr: f.m.cr, name: f.m.name })), p.size, p.level);
      const rows = list.map(({ n, m }, i) => { const cr = el('select', { id: `e-cr${i}`, ariaLabel: `Challenge Rating of ${m.name}`, onchange: () => put(i, l => { l[i] = { n, m: { ...m, cr: cr.value } }; }) }, el('option', { value: '', textContent: 'No CR' }), ...[...CR_XP].map(([c, v]) => el('option', { value: c, textContent: `CR ${c}, ${fmt(v)} XP` }))); cr.value = m.cr;
        return el('li', {}, pic(m), el('div', {}, el('b', { textContent: m.name }), cr), el('div', { className: 'row' }, btn('−', () => put(i, l => { if (n > 1) l[i].n--; else l.splice(i, 1); }), { id: `e-less${i}`, ariaLabel: n > 1 ? `One ${m.name} less` : `Remove ${m.name}` }), el('b', { textContent: n }), btn('+', () => put(i, l => { l[i].n = Math.min(MOST, n + 1); }), { id: `e-more${i}`, ariaLabel: `One ${m.name} more`, disabled: n >= MOST }))); });
      const box_ = (k, label, max) => { const e = el('input', { type: 'number', id: 'e-' + k, min: 1, max, value: p[k] }); e.onchange = () => { const v = num(e.value, p[k], 1, max) | 0; e.value = v; change([['book', 'title', { ...S.book.get('title'), [k]: v }]]); }; return [el('label', { htmlFor: e.id, textContent: label }), e]; };
      const tips = []; if (r.crowd) tips.push(`That is more than two monsters for each hero. Use some that fall quickly${p.level < 3 ? ', above all at this level' : ''}.`); if (r.strong.length) tips.push(`${r.strong.join(' and ')}: a Challenge Rating above the party's level. One hit could drop a hero.`); if (r.unknown) tips.push(`${r.unknown === 1 ? 'One monster has' : r.unknown + ' monsters have'} no Challenge Rating, so ${r.unknown === 1 ? 'it isn\'t' : 'they aren\'t'} counted.`);
      box.replaceChildren(el('h3', { textContent: 'Encounter' }), ...(list.length ? [el('ul', {}, ...rows)] : [el('p', { textContent: 'No monsters in this scene.' })]), row(btn('Add a monster', () => choose(id), { id: 'e-add', className: list.length ? '' : 'main' })),
        ...(list.length ? [el('div', { className: 'who' }, ...box_('size', 'Heroes', 12), ...box_('level', 'Level', 20)), ...(r.step < 0 ? [] : [meter(r), el('p', {}, el('b', { textContent: HARD[r.step][0] + '.' }), ` ${HARD[r.step][1]} ${fmt(r.xp)} XP; this party's limits are ${r.cap.map(fmt).join(', ')}.`)]), ...tips.map(t => el('p', { className: 'tip', textContent: t })),
          row(btn(out ? 'Set out another group' : 'Set them on the map', () => { x.hide(); place(id); }, { id: 'e-place', className: out ? '' : 'main', disabled: sc === null }), ...(out ? [btn(`Take ${out === 1 ? 'it' : 'all ' + out} off the map`, () => clear(id), { id: 'e-clear' })] : [])), ...(sc === null ? [el('p', { className: 'tip', textContent: 'Choose a battle map under Where it happens first.' })] : [])] : []));
      if (had) document.getElementById(had)?.focus({ preventScroll: true });
    }
    return [box, draw];
  }
  return { section, place };
}
