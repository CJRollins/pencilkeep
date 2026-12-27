'use strict';
/* The people of the adventure: who they are, what they want, their secrets, their mini and the scenes they are in.
   Each is one 'book' document, n... {name, role, mood, look, want, note, in: [scene ids], m: a whole mini}. Scenes don't store who is in them,
   so removing a scene or a person never leaves the other one damaged. A mini on a map remembers its person in 'who'. */
function makePeople(x) {
  const { S, A, el, uid, toast, change, share, library, dlg, openDlg } = x, WHO = /^n[\w-]{1,40}$/, SCENE = /^s[\w-]{1,40}$/, MOODS = ['Friendly', 'Indifferent', 'Hostile'], seen = new WeakMap(), str = (v, n) => String(v ?? '').slice(0, n).trim();
  const doc = id => WHO.test(id) ? S.book.get(id) : null, mini = m => { if (!m || typeof m !== 'object') return null; if (!seen.has(m)) seen.set(m, { ...share.cleanMini(m), pc: false }); return seen.get(m); };
  const read = id => { const v = doc(id); return v ? { id, name: str(v.name, 60) || 'Someone unnamed', role: str(v.role, 120), mood: MOODS.includes(v.mood) ? v.mood : '', in: [...new Set((Array.isArray(v.in) ? v.in : []).filter(s => typeof s === 'string' && SCENE.test(s)))], m: mini(v.m) } : null; };
  const all = () => [...S.book.keys()].map(read).filter(Boolean).sort((a, b) => a.name.localeCompare(b.name) || (a.id < b.id ? -1 : 1));
  const set = (id, v) => { if (doc(id)) change([['book', id, { ...doc(id), ...v }]]); }, fresh = v => { const id = 'n' + uid(); change([['book', id, { name: '', role: '', mood: '', look: '', want: '', note: '', in: [], ...v }]]); return id; };
  const link = (id, scene, on) => { const p = read(id); if (p) set(id, { in: on ? [...p.in.filter(s => s !== scene), scene] : p.in.filter(s => s !== scene) }); };

  /* ---------- Their mini ----------
     A person stands in one place at a time. Bringing them to another map moves the same mini, wounds and all. */
  function where(id) { for (const [k, t] of A.tokens) if (t.who === id) { const i = k.indexOf('~'); return { k, t, sc: i < 0 ? '' : k.slice(0, i) }; } return null; }
  function bring(id, sc) {
    const p = read(id), at = where(id); if (!p || !(at || p.m)) return; x.hide(); x.openMap(sc);
    if (at && at.sc === sc) return x.pick(at.k.slice(at.k.indexOf('~') + 1));
    const { hp, cond, hid, tmp, exh } = at?.t || {}; share.put(at ? at.t : { ...p.m, name: p.name }, { who: id, ...(at ? { hp, cond, hid, tmp, exh } : {}) }, at ? [['tokens', at.sc ? at.k : '~' + at.k, null]] : []);
  }
  function choose(id, then) { // take one of the library's minis, stats and all
    const take = m => { set(id, { m: mini(m) }); dlg.close(); then?.(); return true; };
    openDlg(el('h2', { textContent: 'Choose a mini' }), library.browse(take, 'Choose')[0], el('div', { className: 'row' }, el('button', { textContent: 'Choose from a file', onclick: () => share.pickMini(take) }), el('button', { textContent: 'Cancel', onclick: () => dlg.close() })));
  }
  function dress(id, key) { // another picture with the same stats, also for the mini that already stands on a map
    const p = read(id), at = where(id), as = { k: key, c: FIGS[key].c, art: '' }; change([['book', id, { ...doc(id), m: { ...p.m, ...as } }], ...(at ? [['tokens', at.sc ? at.k : '~' + at.k, { ...at.t, ...as }]] : [])]);
  }
  const face = p => p.m ? library.pic(p.m) : el('span', { className: 'noface', ariaHidden: 'true', textContent: '?' }), about = p => [p.role, p.mood].filter(Boolean).join('  ·  ');

  /* ---------- Pages and lists. `k` holds the binder's own helpers ---------- */
  const redraw = (box, state, build) => { let key = ''; return () => { const now = JSON.stringify(state()); if (now === key) return; key = now; const had = box.contains(document.activeElement) ? document.activeElement.id : ''; box.replaceChildren(...build()); if (had) document.getElementById(had)?.focus({ preventScroll: true }); }; };
  const opt = (value, textContent) => el('option', { value, textContent }), scenes = k => k.read().flatMap(c => c.kids.map(s => ({ ...s, chap: c.name }))), put = (box, k, ...a) => { k.live(redraw(box, ...a)); return box; };
  const line = (p, k, ...more) => el('li', {}, face(p), el('div', {}, k.btn(p.name, () => k.turn(p.id), { className: 'plain' }), ...(about(p) ? [el('small', { textContent: about(p) })] : [])), el('div', { className: 'row' }, ...more));
  const add = (k, v = {}) => { k.flush(); k.turn(fresh(v), 'b-name'); };

  function index(k) {
    const box = el('div', { className: 'folk' });
    return [el('h2', { className: 'big', textContent: 'People' }), k.row(k.btn('Add a person', () => add(k), { id: 'n-new', className: 'main' })),
      put(box, k, () => [all(), scenes(k)], () => { const list = all(), sc = scenes(k); return list.length ? [el('ul', {}, ...list.map(p => { const li = line(p, k), names = p.in.map(i => sc.find(s => s.id === i)?.name).filter(Boolean); if (names.length) li.children[1].append(el('small', { textContent: 'In ' + names.join(', ') })); return li; }))] : [el('p', { textContent: 'The villagers, villains and allies your players meet. Give each a name, a wish and a secret, and they will be easy to play.' })]; })];
  }
  function page(id, k) {
    const mood = el('select', { id: 'b-mood', onchange: () => { const v = mood.value; k.flush(); set(id, { mood: v }); } }, opt('', 'Not decided'), ...MOODS.map(m => opt(m, m))); k.live(() => { mood.value = read(id)?.mood || ''; });
    const body = put(el('div', { className: 'folk' }), k, () => { const p = read(id); return [p?.m, where(id)?.k, x.scene()]; }, () => {
      const p = read(id), at = where(id), here = at && at.sc === x.scene(), spot = at && x.nameOf(at.sc); if (!p) return [];
      const wear = p.m && el('select', { id: 'n-face', ariaLabel: 'Their picture', onchange: () => { const v = wear.value; k.flush(); if (FIGS[v]) dress(id, v); } }, ...(p.m.art ? [opt('', 'Your drawing')] : []), ...Object.entries(FIGS).sort((a, b) => a[1].name.localeCompare(b[1].name)).map(([key, f]) => opt(key, f.name))); if (wear) wear.value = p.m.art ? '' : p.m.k;
      return [el('h3', { textContent: 'Mini' }), ...(p.m ? [el('ul', {}, el('li', {}, face(p), el('div', {}, k.btn('Read the stats', () => library.read(p.m), { className: 'plain' }), el('small', { textContent: `AC ${p.m.ac}, HP ${p.m.max}${p.m.cr ? `, CR ${p.m.cr}` : ''}${at ? `. Stands on ${spot}` : ''}` })), wear))] : [el('p', { textContent: at ? `Stands on ${spot}.` : 'Choose a mini to set them on a map. A Commoner or a Noble will do for most villagers.' })]),
        k.row(...(at ? [k.btn('Show on the map', () => bring(id, at.sc), { id: 'n-find', className: 'main' }), ...(here ? [] : [k.btn('Bring to the open map', () => bring(id, x.scene()), { id: 'n-bring' })])] : p.m ? [k.btn('Set on the map', () => bring(id, x.scene()), { id: 'n-put', className: 'main' })] : []), k.btn(p.m ? 'Choose another mini' : 'Choose a mini', () => { k.flush(); choose(id); }, { id: 'n-mini' }))];
    });
    const places = put(el('div', { className: 'folk' }), k, () => [read(id)?.in, k.read()], () => {
      const p = read(id), sc = scenes(k), inn = sc.filter(s => p?.in.includes(s.id)), left = k.read().map(c => [c.name, c.kids.filter(s => !inn.some(q => q.id === s.id))]).filter(c => c[1].length);
      const more = el('select', { id: 'n-in', ariaLabel: 'Add them to a scene', onchange: () => { const v = more.value; k.flush(); if (v) link(id, v, true); } }, opt('', 'Add them to a scene'), ...left.map(([label, l]) => el('optgroup', { label }, ...l.map(s => opt(s.id, s.name)))));
      return [el('h3', { textContent: 'Scenes' }), ...(inn.length ? [el('ul', {}, ...inn.map(s => el('li', { className: 'noface' }, el('div', {}, k.btn(s.name, () => k.turn(s.id), { className: 'plain' }), el('small', { textContent: s.chap })), k.btn('Take out', () => { k.flush(); link(id, s.id, false); }, { ariaLabel: `Take them out of ${s.name}` }))))] : []), ...(left.length ? [more] : inn.length ? [] : [el('p', { textContent: 'Your adventure has no scenes yet.' })])];
    });
    return [k.btn('All people', () => k.turn('who'), { className: 'up' }), k.tag('Person', 'b-name'), k.field(id, 'name', 'input', { className: 'big', placeholder: 'Name this person' }), k.tag('In a few words', 'b-role'), k.field(id, 'role', 'input', { maxLength: 120, placeholder: 'The nervous miller of Reedford' }), k.tag('Attitude to the heroes', 'b-mood'), mood,
      k.tag('What the players notice', 'b-look'), k.field(id, 'look', 'textarea', { className: 'aloud', min: 90, placeholder: 'Looks, voice and habits' }), k.tag('What they want', 'b-want', k.secret()), k.field(id, 'want', 'textarea', { min: 70, placeholder: 'And what they would do to get it' }), k.tag('Secrets', 'b-note', k.secret()), k.field(id, 'note', 'textarea', { min: 110, placeholder: 'What they hide, and what gives it away' }), body, places, k.row(k.btn('Remove', () => k.remove(id), { id: 'b-cut' }))];
  }
  function section(scene, k, map) { // the people in a scene; `map` tells which map it happens on, or null
    return put(el('div', { className: 'folk' }), k, () => [all(), all().map(p => where(p.id)?.k), map()], () => {
      const list = all(), inn = list.filter(p => p.in.includes(scene)), left = list.filter(p => !p.in.includes(scene)), sc = map();
      const more = el('select', { id: 'n-add', ariaLabel: 'Add a person to this scene', onchange: () => { const v = more.value; k.flush(); if (v === '+') add(k, { in: [scene] }); else if (v) link(v, scene, true); } }, opt('', 'Add someone'), opt('+', 'Someone new'), ...left.map(p => opt(p.id, p.name)));
      return [el('h3', { textContent: 'People' }), ...(inn.length ? [el('ul', {}, ...inn.map(p => { const at = where(p.id); return line(p, k, ...(sc !== null && (at || p.m) ? [k.btn(at?.sc === sc ? 'Show on the map' : 'Set on the map', () => bring(p.id, sc), { ariaLabel: `${at?.sc === sc ? 'Show' : 'Set'} ${p.name} on the map` })] : []), k.btn('Take out', () => { k.flush(); link(p.id, scene, false); }, { ariaLabel: `Take ${p.name} out of this scene` })); }))] : []), more];
    });
  }
  const of = t => { const id = S.tokens.get(t.id)?.who; return id && doc(id) ? id : ''; };
  function from(t) { const id = 'n' + uid(), name = t.name.replace(/ \d+$/, '') || t.name; change([['book', id, { name, role: '', mood: '', look: '', want: '', note: '', in: [], m: mini(S.tokens.get(t.id)) }], ['tokens', t.id, { ...S.tokens.get(t.id), who: id }]]); toast(`${name} has a page under People.`); return id; }
  return { index, page, section, of, from, all, read, choose };
}
