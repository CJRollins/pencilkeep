'use strict';
/* The monster library: the creatures of monsters.js, and your own. A monster is a mini that isn't on a map yet, cleaned by share.cleanMini().
   Your own live in the 'book' collection as k... {m: mini}, so undo, saving and files work as for the rest of the binder.
   A mini made from the rules only keeps the creature's name in 'sb' and finds the text here. Your own carry their text in 'note'. */
function makeLibrary(x) {
  const { S, A, el, num, uid, toast, change, share, dlg, openDlg } = x, OWN = /^k[\w-]{1,40}$/, STEP = 30;
  const btn = (t, on, o = {}) => el('button', { type: 'button', textContent: t, onclick: on, ...o }), row = (...k) => el('div', { className: 'row' }, ...k), ask = { q: '', kind: '', cr: '' };
  const clean = m => ({ ...share.cleanMini(m), pc: false }), fmt = n => n.toLocaleString('en-US');

  /* ---------- What is in it ---------- */
  let rules = null; const KIND = /(Aberration|Beast|Celestial|Construct|Dragon|Elemental|Fey|Fiend|Giant|Humanoid|Monstrosity|Ooze|Plant|Undead)/;
  const all = () => rules ||= SRD.map(([name, kind, cr, s, ac, max, sp, fly, climb, pb, ini, ab, sv, atk, k, c]) => ({ id: name, kind, type: KIND.exec(kind)[1], m: { name, k, s, max, c: c || FIGS[k].c, pc: false, ac, sp, fly, climb: !!climb, pb, ab, sv, ini, atk, cr, sb: name, note: '', hp: max, i: 0, cond: [], hid: false, e: 0 } }));
  const seen = new WeakMap(), mine = () => [...S.book].filter(([id, v]) => OWN.test(id) && v?.m && typeof v.m === 'object').map(([id, v]) => { if (!seen.has(v)) seen.set(v, clean(v.m)); return { id, own: true, kind: 'Your own', type: '', m: seen.get(v) }; }).sort((a, b) => a.m.name.localeCompare(b.m.name));
  const same = m => JSON.stringify({ ...m, name: m.name.replace(/ \d+$/, '') });
  function onMaps() { // minis with stats of their own, which aren't in the library yet
    const out = [], tray = Object.entries(FIGS).filter(([, f]) => !f.lib && !f.pc).map(([k, f]) => ({ m: { k, name: f.name, s: f.size || 1, max: f.hp, c: f.c } })), had = new Set([...all(), ...tray, ...mine()].map(r => same(clean(r.m)))); for (const t of A.tokens.values()) { if (out.length >= 24) break; const m = share.cleanMini(t); if (m.pc) continue; const n = { ...m, pc: false, name: m.name.replace(/ \d+$/, '') || 'Mini' }, k = same(n); if (!had.has(k)) { had.add(k); out.push({ id: 'map' + out.length, kind: 'On your maps', type: '', m: n }); } } return out;
  }
  const texts = new Map(SRD.map(r => [r[0], r[16]])), text = m => m.note || texts.get(m.sb) || '';
  const keep = (m, id = 'k' + uid()) => { change([['book', id, { m: clean(m) }]]); return id; };

  /* ---------- Showing one ---------- */
  const pics = new Map(); function pic(m) { const k = m.art || m.k + m.c; if (!pics.has(k)) { if (pics.size > 120) pics.clear(); pics.set(k, drawCard(m.k, m.art ? JSON.parse(m.art) : null, m.c)); } const cv = el('canvas', { width: 128, height: 160 }); cv.getContext('2d').drawImage(pics.get(k), 0, 0, 128, 160); return cv; }
  const bold = line => { const p = el('p'); line.split('**').forEach((t, i) => { if (t) p.append(i % 2 ? el('b', { textContent: t }) : t); }); return p; };
  function sheet(m) { // a stat block: numbers first, then the words
    const t = text(m), facts = [`AC ${m.ac}`, `HP ${m.max}`, `Initiative ${sgn(m.ini)}`, ...(/^\*\*Speed/.test(t) ? [] : [`Speed ${m.sp} ft${m.fly ? `, Fly ${m.fly} ft` : ''}${m.climb ? ', climbs' : ''}`]), `Proficiency ${sgn(m.pb)}`, ...(m.cr ? [`CR ${m.cr}, ${fmt(CR_XP.get(m.cr))} XP`] : [])];
    return el('div', { className: 'stats' }, el('p', { textContent: facts.join('  ·  ') }), el('div', { className: 'abs' }, ...ABIL.map((a, i) => el('span', {}, el('b', { textContent: a }), ` ${m.ab[i]}`, el('small', { textContent: `${sgn(mod(m.ab[i]))}, save ${sgn(saveBonus({ ...m, exh: 0 }, i))}` })))),
      ...(m.sb && !m.note ? [] : parseAttacks(m.atk).map(w => bold(`**${w.name}.** ${sgn(w.hit)} to hit, ${w.dmg}`))), ...t.split('\n').filter(l => l.trim()).map(l => l.startsWith('# ') ? el('h4', { textContent: l.slice(2) }) : bold(l)));
  }
  function read(m) { openDlg(el('h2', { textContent: m.name }), sheet(m), row(btn('Close', () => dlg.close()))); }

  /* ---------- Searching ---------- */
  const BANDS = [['0 to 1/2', 0, .5], ['1 to 4', 1, 4], ['5 to 10', 5, 10], ['11 to 16', 11, 16], ['17 and up', 17, 99]];
  function find(list) {
    const words = ask.q.toLowerCase().split(/\s+/).filter(Boolean), band = BANDS.find(b => b[0] === ask.cr);
    return list.filter(r => (!ask.kind || r.type === ask.kind) && (!band || (r.m.cr && crNum(r.m.cr) >= band[1] && crNum(r.m.cr) <= band[2])) && words.every(w => `${r.m.name} ${r.kind}`.toLowerCase().includes(w)));
  }
  function browse(use, verb = 'Add') { // with `use` it is a picker for a scene, without it the library's own page
    const box = el('div', { className: 'lib' }), out = el('div', { className: 'found' }), got = new Map(); let most = STEP, key = '';
    const q = el('input', { type: 'search', id: 'l-q', placeholder: 'Search by name or kind', ariaLabel: 'Search monsters', value: ask.q, maxLength: 40, oninput: () => { ask.q = q.value; most = STEP; draw(); } });
    const pick = (k, id, first, list) => { const s = el('select', { id, ariaLabel: first, onchange: () => { ask[k] = s.value; most = STEP; draw(); } }, el('option', { value: '', textContent: first }), ...list.map(([v, t]) => el('option', { value: v, textContent: t }))); s.value = ask[k]; return s; };
    function card(r) {
      const { m } = r, name = el('span', {}, el('b', { textContent: m.name }), el('small', { textContent: `${m.cr ? `CR ${m.cr}` : 'No CR'}  ·  ${r.kind}` })), d = el('details', {}, el('summary', {}, pic(m), name));
      d.addEventListener('toggle', () => { if (!d.open || d.childElementCount > 1) return; d.append(...(use ? [] : [acts(r)]), sheet(m)); });
      if (!use) return d; const b = btn(got.has(r.id) ? `Added ${got.get(r.id)}` : verb, () => { if (!use(m)) return; got.set(r.id, (got.get(r.id) || 0) + 1); b.textContent = `Added ${got.get(r.id)}`; }, { ariaLabel: `${verb} ${m.name}` }); return el('div', { className: 'pickone' }, d, b);
    }
    const acts = ({ id, own, m }) => row(btn('Set on the map', () => { x.hide(); share.put(m); }), ...(own ? [btn('Change', () => edit(id, m)), btn('Copy', () => edit('', { ...m, name: `${m.name} copy`.slice(0, 40) })), btn('Save to a file', () => share.saveItem(m)), btn('Throw away', () => { change([['book', id, null]]); toast(`${m.name} thrown away. Undo brings it back.`); })] : [btn('Make my own version', () => edit('', { ...m, note: text(m), sb: '' }))]));
    function draw() {
      const own = find(mine()), maps = use ? find(onMaps()) : [], book = find(all()), part = (title, list, none) => [el('h3', { textContent: title }), ...(list.length ? list.map(card) : [el('p', { textContent: none })])], any = ask.q || ask.kind || ask.cr;
      out.replaceChildren(...(own.length || !use ? part('My monsters', own, any && mine().length ? 'None of yours match.' : 'Nothing here yet. Make one, or open any monster below and choose Make my own version.') : []), ...(maps.length ? part('On your maps', maps) : []),
        ...part(any ? `From the free rules: ${book.length}` : 'From the free rules', book.slice(0, most), 'No creature matches. Try fewer words or another Challenge Rating.'), ...(book.length > most ? [btn(`Show more (${book.length - most} left)`, () => { most += STEP; draw(); }, { id: 'l-more' })] : []));
    }
    const live = () => { const k = JSON.stringify(mine()); if (k !== key) { key = k; draw(); } };
    box.append(el('div', { className: 'ask' }, q, pick('kind', 'l-kind', 'Any kind', [...new Set(all().map(r => r.type))].sort().map(t => [t, t])), pick('cr', 'l-cr', 'Any CR', BANDS.map(b => [b[0], 'CR ' + b[0]]))), out); live(); return [box, live];
  }

  /* ---------- Making your own ---------- */
  function edit(id, m) {
    m = clean(m || { name: '', k: 'goblin', c: PEN.green, max: 10, ac: 12, cr: '1/4', atk: 'Claw | +3 | 1d6+1 slashing | 5' }); const fresh = !id, art = m.art || '', get = {};
    const f = (k, label, o = {}, tag = 'input') => { const e = el(tag, { id: 'm-' + k, ...(tag === 'input' ? { type: 'number' } : {}), ...o }); e.value = m[k]; get[k] = () => e.value; return el('div', {}, el('label', { textContent: label, htmlFor: e.id }), e); };
    const name = f('name', 'Name', { type: 'text', maxLength: 40, placeholder: 'Name your monster' }); if (fresh && m.name === 'Mini') name.lastChild.value = '';
    const face = el('select', { id: 'm-k' }, ...(art ? [el('option', { value: 'art', textContent: 'Your drawing' })] : []), ...Object.entries(FIGS).map(([k, g]) => el('option', { value: k, textContent: g.name }))), hue = el('input', { type: 'color', id: 'm-c', value: m.c }), look = el('div', { className: 'look' }); face.value = art ? 'art' : m.k;
    const paint = () => look.replaceChildren(pic({ art: face.value === 'art' ? art : '', k: face.value === 'art' ? m.k : face.value, c: hue.value })); face.onchange = () => { if (FIGS[face.value]) hue.value = FIGS[face.value].c; paint(); }; hue.oninput = paint; paint();
    const cr = f('cr', 'CR', {}, 'select'), crs = cr.lastChild; crs.append(el('option', { value: '', textContent: 'None' }), ...[...CR_XP.keys()].map(c => el('option', { value: c, textContent: c }))); crs.value = m.cr;
    const ab = ABIL.map((a, i) => { const e = el('input', { type: 'number', id: 'm-ab' + i, value: m.ab[i], min: 1, max: 40 }); return [e, el('div', {}, el('label', { textContent: a, htmlFor: e.id }), e)]; }), sv = ABIL.map((a, i) => { const b = btn(a, () => { b.setAttribute('aria-pressed', b.getAttribute('aria-pressed') !== 'true'); }); b.setAttribute('aria-pressed', m.sv.includes(i)); return b; }), climb = btn('Climb Speed', () => { climb.setAttribute('aria-pressed', climb.getAttribute('aria-pressed') !== 'true'); }); climb.setAttribute('aria-pressed', m.climb);
    const store = () => {
      if (!get.name().trim()) { document.getElementById('m-name').focus(); return toast('Give it a name first.'); }
      const n = k => num(get[k]() === '' ? m[k] : +get[k](), m[k], -999, 9999), own = face.value === 'art', next = { ...m, name: get.name(), art: own ? art : '', k: own ? m.k : face.value, c: hue.value, ...Object.fromEntries(['max', 'ac', 'sp', 'fly', 's', 'pb', 'ini'].map(k => [k, n(k)])), cr: crs.value, climb: climb.getAttribute('aria-pressed') === 'true', ab: ab.map(([e], i) => num(e.value === '' ? m.ab[i] : +e.value, m.ab[i], 1, 40)), sv: sv.flatMap((b, i) => b.getAttribute('aria-pressed') === 'true' ? [i] : []), atk: get.atk(), note: get.note(), sb: '' };
      if (!fresh && !S.book.has(id)) id = undefined; keep(next, id || undefined); dlg.close(); toast(`${get.name().trim()} is in My monsters.`);
    };
    openDlg(el('h2', { textContent: fresh ? 'New monster' : 'Change this monster' }), el('div', { className: 'maker' }, look, el('div', {}, name, el('div', { className: 'f' }, el('div', { className: 'two' }, el('label', { textContent: 'Picture', htmlFor: 'm-k' }), face), el('div', {}, el('label', { textContent: 'Colour', htmlFor: 'm-c' }), hue), cr))),
      el('div', { className: 'f' }, f('max', 'HP', { min: 1 }), f('ac', 'AC', { min: 0 }), f('sp', 'Speed', { min: 0, step: 5 }), f('fly', 'Fly', { min: 0, step: 5 }), f('s', 'Squares', { min: 1, max: 4 }), f('pb', 'Prof.', { min: 0 }), f('ini', 'Init. bonus')), el('div', { className: 'f six' }, ...ab.map(a => a[1])), el('span', { textContent: 'Proficient saves' }), row(...sv, climb),
      f('atk', 'Attacks, one a line: name | to hit | damage | reach or range', { rows: 3, maxLength: 1500, spellcheck: false }, 'textarea'), f('note', 'Traits, special actions and notes', { rows: 6, maxLength: 8000, placeholder: 'What it can do, what it wants, how it fights' }, 'textarea'), row(btn('Keep it', store, { id: 'm-keep', className: 'main' }), btn('Cancel', () => dlg.close())));
    if (fresh && !m.name.trim() || m.name === 'Mini') document.getElementById('m-name').focus();
  }

  /* ---------- The binder's page ---------- */
  function page() { const [box, live] = browse(); return [[el('h2', { className: 'big', textContent: 'Monsters' }), row(btn('Make a new monster', () => edit(''), { id: 'l-new', className: 'main' }), btn('Add from a file', () => share.pickMini(m => { keep({ ...m, pc: false }); toast(`${m.name} is in My monsters.`); }))), box], live]; }
  return { page, browse, read, edit, text, pic, all, mine, keep(t) { keep({ ...t, name: t.name.replace(/ \d+$/, '') || t.name, ...(t.note ? {} : { note: text(t), sb: '' }) }); toast(`Kept in My monsters, in the binder.`); } };
}
