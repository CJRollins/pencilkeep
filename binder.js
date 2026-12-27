'use strict';
/* The adventure binder: a cover page, chapters, and scenes with text to read aloud, secret notes and a link to where they happen.
   Everything lives in the 'book' collection, one document a page, so undo, saving and files work as for the rest of the table:
   'title' {name, note}, c... {name, note, o: order} and s... {ch: chapter, name, read, note, at: 'm:<map>' or 'p:<place>', o, foes: see encounter.js, view: see stage.js}. Your own monsters, k..., are looked after by library.js, and people, n..., by people.js. */
function makeBinder(x) {
  const { S, el, num, uid, toast, change } = x, box = document.getElementById('binder'), str = (v, n = 40) => String(v ?? '').slice(0, n), LONG = 12000, AT = /^(m:(main|m[\w-]{3,40})|p:p[\w-]{1,40})$/;
  const B = { on: false }, FIXED = ['title', 'lib', 'who']; let page = 'title', built = '', live = [], pend = null, timer = 0, step = null;

  /* ---------- Reading ---------- */
  const doc = id => S.book.get(id), named = (id, v) => str(v?.name, 60).trim() || ({ c: 'Untitled chapter', n: 'This person' }[id[0]] || 'Untitled scene');
  function read() { // chapters in order, each with its scenes; scenes whose chapter is gone come last
    const by = (a, b) => a.o - b.o || (a.id < b.id ? -1 : 1), chs = [], scs = [];
    for (const [id, v] of S.book) { if (!/^[cs][\w-]{1,40}$/.test(id) || !v) continue; (id[0] === 'c' ? chs : scs).push({ id, name: named(id, v), o: num(v.o, 0, -1e6, 1e6), ch: str(v.ch), at: AT.test(v.at) ? v.at : '' }); }
    chs.sort(by).forEach(c => { c.kids = scs.filter(s => s.ch === c.id).sort(by); }); const loose = scs.filter(s => !chs.some(c => c.id === s.ch)).sort(by);
    return loose.length ? [...chs, { id: '', name: 'Loose pages', kids: loose }] : chs;
  }
  const spots = () => [...x.maps().map(([id, n]) => ['m:' + id, n]), ...x.places().map(p => ['p:' + p.id, p.name])], spotName = at => spots().find(s => s[0] === at)?.[1];

  /* ---------- Writing ----------
     Typing is kept half a second after the last key. One stretch of typing is one Undo; a pause or any other change starts the next. */
  function flush() {
    clearTimeout(timer); const p = pend; pend = null; if (!p) return; const cur = doc(p.id) || (p.id === 'title' ? {} : null); if (!cur || str(cur[p.k], LONG) === p.e.value) return;
    const key = p.id + p.k, same = step && step.key === key && step.s === x.lastStep() && Date.now() - step.t < 15000; change([['book', p.id, { ...cur, [p.k]: p.e.value }]], same ? 'none' : 'do'); step = { key, s: x.lastStep(), t: Date.now() };
  }
  const grow = e => { if (e.tagName === 'TEXTAREA' && e.isConnected) { const y = e.closest('.page')?.scrollTop; e.style.height = 'auto'; e.style.height = Math.max(e.dataset.min, e.scrollHeight + 4) + 'px'; if (y !== undefined) e.closest('.page').scrollTop = y; } };
  function field(id, k, tag, o) {
    const e = el(tag, { id: 'b-' + k, maxLength: tag === 'input' ? 60 : LONG, ...o }); if (tag === 'textarea') e.dataset.min = o.min;
    e.oninput = () => { if (pend && pend.e !== e) flush(); pend = { id, k, e }; clearTimeout(timer); timer = setTimeout(flush, 500); grow(e); }; e.onchange = flush;
    live.push(() => { const v = str(doc(id)?.[k], e.maxLength); if (pend?.e !== e && e.value !== v) e.value = v; grow(e); }); return e;
  }
  const last = list => Math.max(0, ...list.map(v => v.o)) + 1, inOrder = list => list.map((v, i) => [v, i + 1]).filter(([v, i]) => v.o !== i).map(([v, i]) => ['book', v.id, { ...doc(v.id), o: i }]);
  function addChapter() { flush(); const chs = read().filter(c => c.id), c = 'c' + uid(), s = 's' + uid(); change([['book', c, { name: `Chapter ${chs.length + 1}`, note: '', o: last(chs) }], ['book', s, { ch: c, name: 'New scene', read: '', note: '', at: '', o: 1 }]]); turn(c, 'b-name'); }
  function addScene(ch) { flush(); const c = read().find(c => c.id === ch); if (!c) return; const s = 's' + uid(); change([['book', s, { ch, name: 'New scene', read: '', note: '', at: '', o: last(c.kids) }]]); turn(s, 'b-name'); }
  function move(id, by) { // a scene moved past the end of its chapter goes into the next one
    flush(); const chs = read().filter(c => c.id), swap = (l, i) => { const a = [...l]; [a[i], a[i + by]] = [a[i + by], a[i]]; return inOrder(a); }; let list = [];
    if (id[0] === 'c') { const i = chs.findIndex(c => c.id === id); if (chs[i + by]) list = swap(chs, i); }
    else { const n = chs.findIndex(c => c.kids.some(s => s.id === id)), kids = chs[n]?.kids || [], i = kids.findIndex(s => s.id === id); if (kids[i + by]) list = swap(kids, i); else { const to = n < 0 ? chs[0] : chs[n + by]; if (to) list = [['book', id, { ...doc(id), ch: to.id, o: by < 0 || n < 0 ? last(to.kids) : Math.min(1, ...to.kids.map(s => s.o)) - 1 }]]; } }
    if (list.length) change(list); else toast(by < 0 ? 'It is already first.' : 'It is already last.');
  }
  function remove(id) {
    flush(); const kids = id[0] === 'c' ? read().find(c => c.id === id).kids : [], name = named(id, doc(id)), ch = doc(id).ch; page = id[0] === 'n' ? 'who' : id[0] === 's' && doc(ch) ? ch : 'title';
    change([id, ...kids.map(s => s.id)].map(k => ['book', k, null])); toast(`${name} removed${kids.length ? `, with its ${kids.length === 1 ? 'scene' : kids.length + ' scenes'}` : ''}. Undo brings it back.`);
  }

  /* ---------- Pages ---------- */
  const btn = (t, on, o = {}) => el('button', { type: 'button', textContent: t, onclick: on, ...o }), row = (...k) => el('div', { className: 'row' }, ...k), tag = (t, id, small) => el('label', { htmlFor: id }, t, ...(small ? [el('small', { textContent: ' ' + small })] : []));
  const secret = () => x.solo() ? 'Only you see this. Hidden in Player view.' : 'Hidden in Player view, but other people\'s browsers still receive it.';
  const foot = id => row(btn('Move up', () => move(id, -1), { id: 'b-up' }), btn('Move down', () => move(id, 1), { id: 'b-down' }), btn('Remove', () => remove(id), { id: 'b-cut' }));
  const kit = { read, field, tag, btn, row, secret, flush, remove, turn: (id, focus) => turn(id, focus), live: f => { live.push(f); f(); } };
  const PAGE = {
    who: () => x.people.index(kit), n: id => x.people.page(id, kit),
    lib: () => { const [body, show] = x.library.page(); live.push(show); return body; },
    title: () => [tag('Adventure', 'b-name'), field('title', 'name', 'input', { className: 'big', placeholder: 'Name your adventure' }), tag('What it\'s about', 'b-note', secret()), field('title', 'note', 'textarea', { min: 130, placeholder: 'Who is in trouble, who is behind it, and what happens if nobody helps?' }),
      ...(read().length ? [] : [el('p', { textContent: 'An adventure is a few chapters, and each chapter is a few scenes. A scene holds what you read aloud, what only you know, and the map where it happens.' }), row(btn('Add the first chapter', addChapter, { className: 'main' }))])],
    c: id => [tag('Chapter', 'b-name'), field(id, 'name', 'input', { className: 'big', placeholder: 'Name this chapter' }), tag('Secret notes', 'b-note', secret()), field(id, 'note', 'textarea', { min: 160, placeholder: 'What this chapter is for, and how it leads to the next' }), row(btn('Add a scene', () => addScene(id), { className: 'main' })), foot(id)],
    s: id => {
      const cur = doc(id), at = AT.test(cur.at) ? cur.at : '', [k, to] = [at[0], at.slice(2)], here = spotName(at), pickAt = el('select', { id: 'b-at', onchange: () => { flush(); change([['book', id, { ...doc(id), at: pickAt.value }]]); } });
      const group = (label, list) => list.length ? [el('optgroup', { label }, ...list.map(([v, t]) => el('option', { value: v, textContent: t })))] : []; pickAt.append(el('option', { value: '', textContent: 'Nowhere yet' }), ...(at && !here ? [el('option', { value: at, textContent: 'Somewhere that was removed' })] : []), ...group('Battle maps', spots().filter(s => s[0][0] === 'm')), ...group('Places on the world map', spots().filter(s => s[0][0] === 'p'))); pickAt.value = at;
      const site = k === 'p' && x.places().find(p => p.id === to), map = k === 'm' ? to : site && x.mapOk(site.map) ? site.map : '', go = f => () => { B.show(false); f(); }, folk = x.people.section(id, kit, () => x.mapOf(doc(id)?.at)), [foes, tally] = x.encounter.section(id); live.push(tally);
      return [tag('Scene', 'b-name'), field(id, 'name', 'input', { className: 'big', placeholder: 'Name this scene' }), tag('Where it happens', 'b-at'), pickAt,
        row(...(here && map ? [btn('Open the map', go(() => x.openMap(map)), { className: 'main', title: 'Look without moving the heroes' }), btn('Take the party here', go(() => x.takeParty(map)))] : []), ...(here && site ? [btn('Show on the world map', go(() => x.findPlace(to)))] : []), ...(at && here ? [] : [btn('Make a new map for it', () => { flush(); x.newMap({ name: named(id, doc(id)), link: m => { B.show(false); return [['book', id, { ...doc(id), at: 'm:' + m }]]; } }); })])),
        tag('Scene view', 'b-stage', 'A paper stage for scenes full of talk'), row(btn(cur.view ? 'Open the scene view' : 'Set up the scene view', () => { flush(); x.openStage(id); }, { id: 'b-stage' })),
        tag('Read aloud', 'b-read'), field(id, 'read', 'textarea', { className: 'aloud', min: 110, placeholder: 'What the players see, hear and smell' }), tag('Secret notes', 'b-note', secret()), field(id, 'note', 'textarea', { min: 130, placeholder: 'What is really going on, and what happens next' }), folk, foes, foot(id)];
    },
  };
  function draw() {
    if (!B.on) return; if (!FIXED.includes(page) && !doc(page)) page = page[0] === 'n' ? 'who' : 'title'; const all = read(), kind = FIXED.includes(page) ? page : page[0];
    const key = JSON.stringify([page, kind === 's' ? [doc(page).at, !!doc(page).view, spots(), x.places().map(p => p.map)] : kind === 'title' && !all.length]);
    if (key !== built) { // a page is built once, then kept up to date, so a field being typed in is never replaced
      const had = box.contains(document.activeElement) ? document.activeElement.id : ''; built = key; live = []; box.querySelector('.page').replaceChildren(btn('Contents', () => { flush(); box.dataset.side = 'list'; }, { className: 'back' }), ...PAGE[kind](page)); if (had.startsWith('b-')) document.getElementById(had)?.focus({ preventScroll: true });
    }
    live.forEach(f => f()); const mark = (b, id) => { if (id === page || (id === 'who' && kind === 'n')) b.setAttribute('aria-current', 'page'); return b; }, wasOn = document.activeElement?.dataset?.p, y = box.querySelector('.list').scrollTop;
    const go = (id, name, cls) => { const b = mark(btn(name, () => turn(id), { className: cls }), id); b.dataset.p = id; return b; };
    box.querySelector('.list').replaceChildren(go('title', str(doc('title')?.name, 60).trim() || 'Your adventure', 'cover'), go('lib', 'Monsters', 'chap'), go('who', 'People', 'chap'), el('ol', {}, ...all.map(c => el('li', {}, c.id ? go(c.id, c.name, 'chap') : el('b', { textContent: c.name }), el('ol', {}, ...c.kids.map(s => { const b = go(s.id, s.name, 'scene'), w = spotName(s.at); if (w) b.append(el('small', { textContent: w })); return el('li', {}, b); })), ...(c.id ? [btn('Add a scene', () => addScene(c.id), { className: 'plus', ariaLabel: `Add a scene to ${c.name}` })] : [])))), btn('Add a chapter', addChapter, { className: 'plus' }));
    box.querySelector('.list').scrollTop = y; if (wasOn) [...box.querySelectorAll('[data-p]')].find(b => b.dataset.p === wasOn)?.focus({ preventScroll: true });
  }
  function turn(id, focus) { flush(); page = id; box.dataset.side = 'page'; draw(); box.querySelector('.page').scrollTop = 0; if (focus) { const e = document.getElementById(focus); e?.focus(); e?.select(); } }

  /* ---------- Opening and closing ---------- */
  const button = document.getElementById('bind');
  B.show = on => { flush(); on = on && x.gm(); if (on === B.on) return; B.on = on; box.hidden = !on; button.setAttribute('aria-expanded', on); document.body.classList.toggle('reading', on); built = ''; if (on) { box.dataset.side = page === 'title' && read().length ? 'list' : 'page'; draw(); box.focus({ preventScroll: true }); } else if (box.contains(document.activeElement)) document.activeElement.blur(); };
  B.open = id => { B.show(true); if (B.on) turn(id); }; B.toggle = () => B.show(!B.on); B.refresh = draw; B.gate = () => { button.hidden = !x.gm(); if (!x.gm()) B.show(false); };
  box.append(el('div', { className: 'list' }), el('div', { className: 'page' }), btn('Close', () => { B.show(false); button.focus(); }, { className: 'shut' })); button.onclick = B.toggle;
  box.addEventListener('keydown', e => { if (e.key === 'Escape') { e.stopPropagation(); B.show(false); button.focus(); } });
  addEventListener('pagehide', () => { if (pend) { flush(); x.storeNow(); } }); document.addEventListener('visibilitychange', () => { if (document.hidden && pend) { flush(); x.storeNow(); } });
  return B;
}
