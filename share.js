'use strict';
/* One creation in a file: a mini with its stats, a prop, or a battle map. Opening one adds it to the table and never replaces
   anything. The file is {app, v, kind, name, item}. Both saving and opening go through clean(), so a file holds only what
   the preview can show, and a broken or hostile file can't put anything unexpected on the table. */
const SHARE_V = 1, KINDS = { mini: 'Mini', prop: 'Prop', map: 'Battle map' };
function makeShare(x) {
  const { el, num, tok, uid, dlg, openDlg, toast } = x, LETTER = /^[A-Z0-9]$/;
  const obj = v => v && typeof v === 'object' && !Array.isArray(v) ? v : {}, rows = v => (Array.isArray(v) ? v : []).filter(r => Array.isArray(r) && typeof r[0] === 'string'), nums = (v, n) => (Array.isArray(v) ? v : []).slice(0, n).map(q => num(q, 0, -99999, 99999));
  const bad = why => { throw Object.assign(Error(why), { told: true }); };

  /* ---------- Cleaning ---------- */
  const STATS = ['name', 'k', 's', 'max', 'c', 'pc', 'ac', 'sp', 'fly', 'climb', 'pb', 'ab', 'sv', 'ini', 'atk', 'cr', 'sb', 'note'];
  function cleanArt(str) {
    let a = []; try { a = JSON.parse(str); } catch { }
    a = (Array.isArray(a) ? a : []).slice(0, 400).map(obj).map(s => ({ c: okColor(s.c), w: num(s.w, 3, 1, 30), f: s.f ? 1 : 0, p: nums(s.p, 20000) })).filter(s => s.p.length > 1);
    const out = JSON.stringify(a); return a.length && out.length < 60000 ? out : '';
  }
  function cleanMini(v) { // fresh for its next fight: full health, no conditions, no place in the turn order
    v = obj(v); const t = tok('', { ...v, art: typeof v.art === 'string' && v.art ? cleanArt(v.art) : '' }), out = Object.fromEntries(STATS.map(k => [k, t[k]]));
    return { ...out, name: out.name.trim() || 'Mini', ...(t.art ? { art: t.art } : {}), hp: t.max, i: 0, cond: [], hid: false, e: 0 };
  }
  function cleanProp(v) { v = obj(v); const parts = parseParts(String(v.parts || '').slice(0, 9000)); return parts.length ? { name: String(v.name || '').trim().slice(0, 30) || 'My prop', parts: JSON.stringify(parts), way: [0, 1, 2].includes(v.way) ? v.way : 0 } : null; }
  function cleanMap(v) {
    v = obj(v); const b = obj(v.board), B = { x: num(b.x, 0, -300, 300) | 0, z: num(b.z, 0, -300, 300) | 0, w: num(b.w, 24, 12, 72) | 0, h: num(b.h, 24, 12, 72) | 0 }, on = (q, z) => q >= B.x && z >= B.z && q < B.x + B.w && z < B.z + B.h;
    const own = {}, used = new Set(); for (const [k, p] of rows(v.props)) { const q = LETTER.test(k) && cleanProp(p); if (q) own[k] = q; }
    const map = []; for (const [id, p] of rows(v.map).slice(0, 400)) { // squares beyond the edge of the paper are left behind
      const at = x.pieceAt(id), d = String(obj(p).d || ''); if (!at || map.some(m => m[0] === id)) continue; let out = '', any = false;
      for (let i = 0; i < 96; i++) {
        const s = d.substr(i * 4, 4); if (s.length < 4 || !on(at[0] * 24 + i % 24, at[1] * 4 + (i / 24 | 0))) { out += '00.0'; continue; }
        const p = own[s[2]] || Object.hasOwn(x.PROPS, s[2]) ? s[2] : '.'; if (own[p]) used.add(p); any = true; out += `${num(s[0], 0, 0, 5) | 0}${num(s[1], 0, 0, 8) | 0}${p}${/[0-9a-f]/.test(s[3]) ? s[3] : 0}`;
      }
      if (any) map.push([id, { d: out }]);
    }
    if (!map.length) return null;
    const minis = (Array.isArray(v.minis) ? v.minis : []).slice(0, 300).map(obj).map(t => { const m = cleanMini(t); return { ...m, x: num(t.x, B.x, B.x, B.x + B.w - m.s) | 0, z: num(t.z, B.z, B.z, B.z + B.h - m.s) | 0, e: num(t.e, 0, 0, 12) | 0, hid: !!t.hid }; });
    const ink = (Array.isArray(v.ink) ? v.ink : []).slice(0, 3000).map(obj).map(s => ({ c: okColor(s.c), w: num(s.w, .05, .02, .3), p: nums(s.p, 4000) })).filter(s => s.p.length > 3);
    const way = Array.isArray(v.way) && v.way.length === 2 && v.way.every(Number.isFinite) ? v.way : null;
    return { board: B, map, props: Object.entries(own).filter(([k]) => used.has(k)), minis, ink, ...(way ? { way } : {}) };
  }
  function clean(j) {
    j = obj(j); if (!Object.hasOwn(KINDS, String(j.kind))) bad(Array.isArray(j.map) ? 'That file holds a whole table. Open it with Sheet, then Open a file, which replaces this table.' : 'That file is not a Pencilkeep creation.');
    if (num(j.v, 1, 0, 1e9) > SHARE_V) bad('That file was made with a newer Pencilkeep. Get the latest version to open it.');
    const item = { mini: cleanMini, prop: cleanProp, map: cleanMap }[j.kind](j.item); if (!item || !Object.keys(obj(j.item)).length) bad('That file is empty or damaged.');
    return { app: 'pencilkeep', v: SHARE_V, kind: j.kind, name: (j.kind === 'map' ? String(j.name || '').trim().slice(0, 40) || 'Battle map' : item.name), item };
  }

  /* ---------- Saving ---------- */
  async function give(filename, data) { // true once the file is on its way
    const d = x.downloads(); if (d) await d.save({ filename, data });
    else if (window.claude?.use) { await navigator.clipboard.writeText(data); toast('Copied. Paste it into a .json file to keep it.'); return false; }
    else { const url = URL.createObjectURL(new Blob([data], { type: 'application/json' })), a = el('a', { href: url, download: filename }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 60000); }
    return true;
  }
  async function save(kind, name, item, note = '') {
    try { const c = clean({ kind, name, item }), slug = c.name.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '') || kind; if (await give(`pencilkeep-${kind}-${slug}.json`, JSON.stringify(c))) { dlg.close(); toast(`${c.name} saved to a file. Look in your downloads.${note}`); } }
    catch (e) { if (e?.code === 'declined') return; dlg.close(); toast(e?.told ? 'There is nothing to save yet.' : 'The file could not be saved.'); }
  }
  const of = (c, sc) => [...x.A[c]].filter(([id]) => sc ? id.startsWith(sc + '~') : !id.includes('~')).map(([id, v]) => [sc ? id.slice(sc.length + 1) : id, v]);
  const mapItem = sc => ({ board: of('table', sc).find(([id]) => id === 'board')?.[1], map: of('map', sc), props: [...x.A.props], minis: of('tokens', sc).map(t => t[1]).filter(t => !tok('', t).pc), ink: of('ink', sc).map(t => t[1]), way: x.A.scenes.get(sc || 'main')?.en });
  const saveMini = t => save('mini', t.name, x.A.tokens.get(x.fullId('tokens', t.id))), saveProp = own => save('prop', own.name, { name: own.name, parts: own.str, way: own.way });
  const saveMap = sc => save('map', x.nameOf(sc), mapItem(sc), of('tokens', sc).some(([, t]) => tok('', t).pc) ? ' Your heroes stay here.' : '');

  /* ---------- Opening ---------- */
  function fit(props) { // which letter each prop gets here: its twin's, a free one, or none when the tray is full
    const to = {}, used = new Set(), docs = []; let lost = 0;
    for (const [k, p] of props) {
      const twin = [...x.A.props].find(([, o]) => { const q = cleanProp(o); return q && q.name === p.name && q.parts === p.parts && q.way === p.way; }), id = twin ? twin[0] : x.freeProp(used);
      if (!id) { lost++; to[k] = '.'; continue; } to[k] = id; if (!twin) { used.add(id); docs.push(['props', id, p]); }
    }
    return { to, docs, lost };
  }
  const clear = (q, z, s, full) => { // room for a mini s squares wide: no wall, water, blocking prop or other mini
    for (let i = 0; i < s; i++) for (let j = 0; j < s; j++) { const c = x.cell(q + i, z + j); if (!c || c.h > 1 || c.m === 3 || 'pr'.includes(c.p) || x.ownProp(c.p)?.way === 2) return false; } return full.every(t => q >= t.x + t.s || t.x >= q + s || z >= t.z + t.s || t.z >= z + s); };
  function freeSpot(s) { // the clear square nearest the middle of the view
    const [X, Z, W, H] = x.board(), { x: cx, z: cz } = x.R().cam, full = x.tokens(), list = [];
    for (let z = Z; z < Z + H; z++) for (let q = X; q < X + W; q++) list.push([q, z, Math.hypot(q + s / 2 - cx, z + s / 2 - cz)]);
    list.sort((a, b) => a[2] - b[2]); return list.find(([q, z]) => clear(q, z, s, full)) || list.find(([q, z]) => q + s <= X + W && z + s <= Z + H);
  }
  const ADD = {
    mini({ item, extra, also = [] }) { if (x.world.on) x.atlas(false); const [q, z] = freeSpot(item.s), id = uid(), names = new Set(x.tokens().map(t => t.name)); let name = item.name; for (let i = 2; names.has(name); i++) name = `${item.name.slice(0, 36)} ${i}`; item = { ...item, name }; x.change([...also, ['tokens', id, { ...item, ...extra, x: q, z }]]); x.choose(id); toast(`${item.name} joins the map. Undo takes it off again.`); },
    prop({ item }) { const f = fit([['A', item]]); if (f.lost) return toast('Your tray is full. Throw one of your own props away first.'); if (f.docs.length) x.change(f.docs); if (x.world.on) x.atlas(false); x.take(f.to.A); toast(f.docs.length ? `${item.name} is in your props tray. Tap a square to set it down.` : `You already have ${item.name}. Tap a square to set it down.`); },
    map({ name, item }) {
      const id = 'm' + uid(), f = fit(item.props), at = (c, k, v) => [c, id + '~' + k, v], d = s => s.replace(/(..)(.)(.)/gs, (m, a, p, b) => a + (LETTER.test(p) ? f.to[p] || '.' : p) + b);
      x.change([...f.docs, ...item.map.map(([k, v]) => at('map', k, { d: d(v.d) })), ...item.minis.map(t => at('tokens', uid(), t)), ...item.ink.map(s => at('ink', uid(), s)), at('table', 'state', { v: 1, round: 1, turn: '' }), at('table', 'board', item.board), ['scenes', id, { name, ...(item.way ? { en: item.way } : {}) }]]);
      x.openScene(id); toast(`${name} is on your list of maps. Undo takes it out again.`);
    },
  };
  function mapPic({ board: B, map, minis }) { // a small plan, seen from above
    const n = Math.max(3, Math.floor(264 / Math.max(B.w, B.h))), cv = el('canvas', { width: B.w * n, height: B.h * n }), g = cv.getContext('2d'); g.fillStyle = '#fbfaf4'; g.fillRect(0, 0, cv.width, cv.height);
    for (const [id, v] of map) { const at = x.pieceAt(id); for (let i = 0; i < 96; i++) {
      const s = v.d.substr(i * 4, 4), q = (at[0] * 24 + i % 24 - B.x) * n, z = (at[1] * 4 + (i / 24 | 0) - B.z) * n; if (q < 0 || z < 0 || q >= cv.width || z >= cv.height) continue;
      g.fillStyle = +s[1] > 1 ? '#5b5d69' : x.MATS[+s[0]][1]; g.fillRect(q, z, n, n); if (s[2] !== '.') { g.fillStyle = '#26262e'; g.globalAlpha = .55; g.fillRect(q + n * .25, z + n * .25, n * .5, n * .5); g.globalAlpha = 1; }
    } }
    g.strokeStyle = '#26262e33'; g.lineWidth = 1; g.beginPath(); for (let i = 0; i <= B.w; i++) { g.moveTo(i * n, 0); g.lineTo(i * n, cv.height); } for (let i = 0; i <= B.h; i++) { g.moveTo(0, i * n); g.lineTo(cv.width, i * n); } g.stroke();
    for (const t of minis) { g.beginPath(); g.arc((t.x - B.x + t.s / 2) * n, (t.z - B.z + t.s / 2) * n, t.s * n * .45, 0, 7); g.fillStyle = t.c; g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 1.5; g.stroke(); }
    return cv;
  }
  const count = (n, one) => `${n} ${one}${n === 1 ? '' : 's'}`;
  const LOOK = {
    mini: ({ item: t }) => [drawCard(t.k, t.art ? JSON.parse(t.art) : null, t.c), [`${t.pc ? 'Player character' : 'Monster or other character'}. ${t.max} HP, AC ${t.ac}, Speed ${t.sp} ft${t.fly ? `, Fly ${t.fly} ft` : ''}${t.cr ? `, CR ${t.cr}` : ''}.`, ABIL.map((a, i) => `${a} ${t.ab[i]}`).join(', '), ...parseAttacks(t.atk).slice(0, 6).map(w => `${w.name}: ${sgn(w.hit)}, ${w.dmg}`), 'It will stand near the middle of your view.'], 'Add to this map'],
    prop: ({ item: p }) => { const P = parseParts(p.parts), f = fit([['A', p]]); return [Shop.pic('own' + p.parts, g => { g.x = q => [q[0] + .5, q[1], q[2] + .5]; drawParts(g, P); }, spread(P)), [`${count(P.length, 'shape')}. When a mini moves through it: ${WAYS[p.way][1].toLowerCase()}.`, f.lost ? 'Your tray holds 36 of your own props and is full. Throw one away first.' : f.docs.length ? 'It goes in your props tray.' : 'You already have this one.'], f.docs.length || f.lost ? 'Add to my props' : 'Pick it from my props', !!f.lost]; },
    map: ({ item: m }) => { const who = new Map(), f = fit(m.props); for (const t of m.minis) who.set(t.name, (who.get(t.name) || 0) + 1); return [mapPic(m), [`${m.board.w} × ${m.board.h} squares.`, m.minis.length ? `${count(m.minis.length, 'mini')}: ${[...who].slice(0, 8).map(([n, c]) => c > 1 ? `${c} × ${n}` : n).join(', ')}${who.size > 8 ? ' and others' : ''}.` : 'No minis.',
      ...(m.props.length ? [`Homemade props: ${m.props.map(p => p[1].name).slice(0, 8).join(', ')}.`] : []), ...(m.map.some(([, v]) => v.d.match(/..../g).some(s => /[4-7c-f]/.test(s[3]))) || m.minis.some(t => t.hid) ? ['Some of it is hidden from players.'] : []), ...(f.lost ? [`Your props tray is full, so ${count(f.lost, 'prop')} will be left out.`] : []), 'It becomes a new map. Your other maps stay as they are.'], 'Add to my maps']; },
  };
  function show(j) { // what is inside, before anything is added
    const c = clean(j), [pic, facts, label, off] = LOOK[c.kind](c), own = el('canvas', { width: pic.width, height: pic.height }); own.getContext('2d').drawImage(pic, 0, 0);
    openDlg(el('h2', { textContent: c.name }), el('div', { className: 'peek ' + c.kind }, own, el('div', {}, el('b', { textContent: KINDS[c.kind] }), ...facts.map(t => el('p', { textContent: t })))), el('div', { className: 'row' }, el('button', { id: 'addit', textContent: label, disabled: !!off, onclick: () => { dlg.close(); ADD[c.kind](c); } }), el('button', { textContent: 'Cancel', onclick: () => dlg.close() })));
  }
  function open(j) { try { show(j); } catch (e) { dlg.close(); toast(e.told ? e.message : 'That file could not be read.'); } }
  let want = null; const input = el('input', { type: 'file', accept: '.json,application/json', hidden: true, id: 'addfile', onchange: async () => {
    const f = input.files[0]; if (!f) return; let j = null; try { if (f.size < 8e6) j = JSON.parse(await f.text()); } catch { } input.value = ''; const f_ = want; want = null; if (!f_) return open(j); try { const c = clean(j); if (c.kind !== 'mini') bad('Choose a file that holds a mini.'); f_(c.item); } catch (e) { toast(e.told ? e.message : 'That file could not be read.'); }
  } }); document.body.append(input);
  return { give, open, put: (m, extra, also) => ADD.mini({ item: cleanMini(m), extra, also }), saveItem: m => save('mini', m.name, m), saveMini, saveProp, saveMap, cleanMini, cleanArt, clear, pick: () => { want = null; dlg.close(); input.click(); }, pickMini: f => { want = f; dlg.close(); input.click(); } };
}
