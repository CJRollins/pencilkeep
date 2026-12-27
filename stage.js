'use strict';
/* The scene view: a social scene as a paper theatre. From back to front: a background, stickers behind the people, the people, stickers in front.
   It is kept in the scene's own document as view: {bg: {k, w, f, h, l, pic}, back: [...], cast: [...], front: [...]}.
   A sticker is {k, c, x, y, s, m: mirrored, art: your own drawing}; one of the cast is {who: person id, x, y, s, m, tag: name shown, off: waiting offstage}.
   The sheet is always 1600 x 900, and x, y is where a thing's foot stands, so a scene looks the same on every screen. */
function makeStage(x) {
  const { S, el, num, toast, change, share, people } = x, W = 1600, H = 900, FULL = 40, ORDER = ['back', 'cast', 'front'], TITLE = { bg: 'Background', back: 'Behind', cast: 'People', front: 'In front' }, MOST_PIC = 400000;
  const LIGHTS = { day: ['Daylight'], dusk: ['Dusk', '#f0a884', '#7a5a86'], candle: ['Candlelight', '#ffe3ab', '#8a5f45'], night: ['Night', '#9fb4dc', '#33406b'] }, PIC = /^data:image\/(jpeg|webp|png);base64,[A-Za-z0-9+/=]+$/;
  const root = document.getElementById('stage'), cv = el('canvas', { tabIndex: 0, id: 'g-cv' }), wrap = el('div', { className: 'view' }, cv), side = el('div', { className: 'side note' }), g = cv.getContext('2d'), G = { on: false };
  let id = '', V = null, tab = 'cast', pick = null, show = false, drag = null, due = false, k = 1;
  const btn = (t, on, o = {}) => el('button', { type: 'button', textContent: t, onclick: on, ...o }), row = (...a) => el('div', { className: 'row' }, ...a), pressed = (b, on) => { b.setAttribute('aria-pressed', !!on); return b; };

  /* ---------- Reading and writing ---------- */
  const obj = v => v && typeof v === 'object' && !Array.isArray(v) ? v : {}, list = v => (Array.isArray(v) ? v : []).slice(0, FULL).map(obj), hex = (c, d) => typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c) ? c : d, arts = new Map();
  const drawn = a => { if (typeof a !== 'string' || !a) return ''; if (!arts.has(a)) { if (arts.size > 60) arts.clear(); arts.set(a, share.cleanArt(a)); } return arts.get(a); };
  const at = v => ({ x: num(v.x, 800, -200, W + 200), y: num(v.y, 800, 0, H + 500), s: num(v.s, 2, .3, 6), m: !!v.m });
  function clean(v) {
    v = obj(v); const b = obj(v.bg), kind = BACKDROPS[b.k] ? b.k : 'tavern', B = BACKDROPS[kind];
    const things = l => list(l).map(i => { const art = drawn(i.art), t = STICKERS[i.k]; return art || t ? { k: t ? i.k : 'own', c: hex(i.c, t?.c || PEN.ink), ...at(i), ...(art ? { art } : {}) } : null; }).filter(Boolean);
    return { bg: { k: kind, w: hex(b.w, B.w), f: hex(b.f, B.f), h: num(b.h, B.h, 300, 860), l: Object.hasOwn(LIGHTS, String(b.l)) ? b.l : 'day', ...(typeof b.pic === 'string' && b.pic.length < MOST_PIC && PIC.test(b.pic) ? { pic: b.pic } : {}) },
      back: things(v.back), cast: list(v.cast).filter(c => people.read(c.who)).map(c => ({ who: c.who, ...at(c), tag: !!c.tag, off: !!c.off })), front: things(v.front) };
  }
  function first() { // a new scene starts with everyone the binder says is there
    const cast = people.all().filter(p => p.m && p.in.includes(id)).slice(0, 5); return clean({ cast: cast.map((p, i) => ({ who: p.id, x: W * (i + 1) / (cast.length + 1), y: 820, s: 2 })) });
  }
  const load = () => { const v = S.book.get(id)?.view; V = v ? clean(v) : first(); if (pick && !V[pick.in]?.[pick.i]) pick = null; };
  const store = () => { const d = S.book.get(id); if (d) change([['book', id, { ...d, view: V }]]); }, cur = () => pick && V[pick.in][pick.i];

  /* ---------- Drawing ---------- */
  const cut = new Map(); let back = null, backKey = '', photo = null, photoKey = '';
  function face(v) { // the cut-out picture of one thing; one made for a smaller screen is made again
    const p = v.who ? people.read(v.who) : null, m = p?.m, r = Math.min(3, Math.max(.6, Math.ceil(v.s * k / 1.28 * 2) / 2)), name = (v.who ? 'who' + (m ? m.art || m.k + m.c : '') : v.k + v.c + (v.art || '')) + r;
    if (!cut.has(name)) { if (cut.size > 70) cut.clear(); cut.set(name, v.who ? (m ? drawCard(m.k, m.art ? JSON.parse(m.art) : null, m.c, r) : drawCard('', SHADE, '', r)) : v.art ? drawCard('', JSON.parse(v.art), '', r) : drawSticker(STICKERS[v.k], v.c, r)); } return cut.get(name);
  }
  const SHADE = [{ c: '#5b5d69', w: 5, f: 1, p: [100, 40, 125, 52, 132, 80, 124, 104, 146, 122, 158, 160, 160, 236, 40, 236, 42, 160, 54, 122, 76, 104, 68, 80, 75, 52, 100, 40] }]; // someone without a mini
  const size = v => { const t = !v.who && !v.art && STICKERS[v.k]; return [(t ? t.w : 200) * v.s, (t ? t.h : 250) * v.s]; };
  function put(c, v) { const [w, h] = size(v), f = face(v); c.save(); c.translate(v.x, v.y); if (v.m) c.scale(-1, 1); c.shadowColor = 'rgba(20,20,35,.32)'; c.shadowOffsetX = 5 * k; c.shadowOffsetY = 6 * k; c.shadowBlur = 5 * k; c.drawImage(f, -w / 2, -h, w, h); c.restore(); }
  function backdrop() {
    const b = V.bg; if (b.pic) { if (photoKey !== b.pic) { photoKey = b.pic; photo = null; const i = new Image(); i.onload = () => { if (photoKey === b.pic) { photo = i; draw(); } }; i.src = b.pic; } if (photo) { const s = Math.max(W / photo.width, H / photo.height); g.drawImage(photo, (W - photo.width * s) / 2, (H - photo.height * s) / 2, photo.width * s, photo.height * s); } return; }
    const key = [b.k, b.w, b.f, b.h, k].join(); if (key !== backKey) { backKey = key; back = paintBackdrop(b.k, b.w, b.f, b.h, k); } g.drawImage(back, 0, 0, W, H);
  }
  function light() { const [, a, b] = LIGHTS[V.bg.l]; if (!a) return; const s = g.createRadialGradient(W / 2, H * .52, 120, W / 2, H * .52, 980); s.addColorStop(0, a); s.addColorStop(1, b); g.save(); g.globalCompositeOperation = 'multiply'; g.fillStyle = s; g.fillRect(0, 0, W, H); g.restore(); }
  function plate(v) { // names go on last, so a table never hides them
    const t = people.read(v.who).name; g.save(); g.font = '700 38px "Cabin Sketch","Patrick Hand",cursive'; const w = Math.min(560, g.measureText(t).width + 44), y = Math.min(H - 40, v.y + 6), q = Math.max(w / 2 + 8, Math.min(W - w / 2 - 8, v.x)); g.translate(q, y); g.beginPath(); g.moveTo(-w / 2, -26); g.lineTo(w / 2 - 4, -30); g.lineTo(w / 2, 26); g.lineTo(-w / 2 + 5, 30); g.closePath(); g.fillStyle = '#fbfaf4'; g.shadowColor = 'rgba(20,20,35,.35)'; g.shadowOffsetX = 3 * k; g.shadowOffsetY = 4 * k; g.fill(); g.shadowColor = 'transparent'; g.lineWidth = 3.5; g.strokeStyle = g.fillStyle = PEN.ink; g.stroke(); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, 0, 1, w - 30); g.restore();
  }
  function paint() {
    due = false; if (!G.on || !V || !cv.width) return; g.setTransform(cv.width / W, 0, 0, cv.height / H, 0, 0); g.fillStyle = '#fbfaf4'; g.fillRect(0, 0, W, H); backdrop();
    for (const l of ORDER) for (const v of V[l]) if (!v.off) put(g, v); else if (!show) { g.globalAlpha = .35; put(g, v); g.globalAlpha = 1; }
    light(); const v = !show && cur(); if (v) { const [w, h] = size(v); g.save(); g.strokeStyle = '#2f68b0'; g.lineWidth = 4; g.setLineDash([16, 10]); g.strokeRect(v.x - w / 2 - 6, v.y - h - 6, w + 12, h + 12); g.restore(); }
    for (const c of V.cast) if (c.tag && (!c.off || !show)) plate(c);
  }
  const draw = () => { if (!due) { due = true; requestAnimationFrame(paint); } };
  function fit() { if (!G.on) return; const s = getComputedStyle(wrap), w = wrap.clientWidth - parseFloat(s.paddingLeft) * 2, h = wrap.clientHeight - parseFloat(s.paddingTop) * 2, n = Math.max(80, Math.min(w, h * W / H)), d = Math.min(2, devicePixelRatio || 1); cv.style.width = n + 'px'; cv.style.height = n * H / W + 'px'; const px = Math.round(n * d); if (px !== cv.width) { cv.width = px; cv.height = Math.round(px * H / W); k = px / W; } draw(); }
  new ResizeObserver(fit).observe(wrap);

  /* ---------- Touching ---------- */
  const spot = e => { const b = cv.getBoundingClientRect(); return [(e.clientX - b.left) / b.width * W, (e.clientY - b.top) / b.height * H]; }, probe = el('canvas', { width: 1, height: 1 }), pg = probe.getContext('2d', { willReadFrequently: true });
  function hit(q, z) { // the front-most thing with paper at this point, not just an empty corner of its card
    for (const l of [...ORDER].reverse()) for (let i = V[l].length - 1; i >= 0; i--) { const v = V[l][i], [w, h] = size(v), f = face(v); let u = (q - v.x) / w + .5; const t = (z - v.y) / h + 1; if (u < 0 || u > 1 || t < 0 || t > 1) continue; if (v.m) u = 1 - u; pg.clearRect(0, 0, 1, 1); pg.drawImage(f, u * f.width, t * f.height, 1, 1, 0, 0, 1, 1); if (pg.getImageData(0, 0, 1, 1).data[3] > 40) return { in: l, i }; } return null;
  }
  const keepIn = v => { v.x = Math.round(num(v.x, 800, 0, W)); v.y = Math.round(num(v.y, 800, 40, H + size(v)[1] * .6)); };
  cv.onpointerdown = e => { if (show || e.button || drag) return; const [q, z] = spot(e), had = pick, h = had && cur() && hit(q, z); pick = h || hit(q, z); if (pick) { tab = pick.in; const v = cur(); drag = { id: e.pointerId, dx: v.x - q, dy: v.y - z, x: v.x, y: v.y, moved: false }; cv.setPointerCapture(e.pointerId); } cv.focus({ preventScroll: true }); panel(); draw(); };
  cv.onpointermove = e => { if (!drag || e.pointerId !== drag.id) return; const [q, z] = spot(e), v = cur(); if (!v) { drag = null; return; } if (!drag.moved && Math.hypot(q + drag.dx - drag.x, z + drag.dy - drag.y) < 8) return; drag.moved = true; v.x = q + drag.dx; v.y = z + drag.dy; keepIn(v); draw(); };
  cv.onpointerup = e => { if (!drag || e.pointerId !== drag.id) return; const m = drag.moved; drag = null; if (m && cur()) store(); }; cv.onpointercancel = () => { if (drag) { drag = null; load(); draw(); } };
  G.key = (e, key) => { // true when the scene view used the key
    if (key === 'escape') { if (show) present(false); else if (pick) { pick = null; panel(); draw(); } else close(); return; } const v = !show && cur(); if (!v) return; const n = e.shiftKey ? 50 : 10, d = { arrowleft: [-n, 0], arrowright: [n, 0], arrowup: [0, -n], arrowdown: [0, n] }[key];
    if (d) { e.preventDefault(); v.x += d[0]; v.y += d[1]; keepIn(v); store(); } else if (key === '+' || key === '=' || key === '-') { v.s = num(v.s * (key === '-' ? .92 : 1.08), 2, .3, 6); store(); } else if (key === 'delete' || key === 'backspace') { e.preventDefault(); cutOff(); }
  };

  /* ---------- Changing ---------- */
  function add(l, v) { if (V[l].length >= FULL) return toast(`${TITLE[l]} is full.`); V[l].push(v); pick = { in: l, i: V[l].length - 1 }; tab = l; store(); }
  function sticker(l, key) { // things land where they make sense: on the wall, along the wall, or before the people
    const t = STICKERS[key], n = V[l].length, B = V.bg, far = l === 'back', s = far ? 1.9 : 2.2, y = t.on === 'top edge' ? t.h * s - 14 : t.on === 'wall' ? Math.max(t.h * s + 30, B.h - 190) : t.on === 'top' ? (far ? B.h + 10 : 700) : far ? B.h + 60 : H + 20;
    add(l, { k: key, c: t.c, x: [800, 420, 1180, 620, 980, 240, 1360][n % 7], y: Math.round(y), s: t.on === 'top' ? 1.6 : s, m: false });
  }
  const cutOff = () => { const v = cur(); V[pick.in].splice(pick.i, 1); pick = null; toast(`${v.who ? people.read(v.who).name + ' has left the scene view' : 'Sticker removed'}. Undo brings it back.`); store(); };
  function shift(by) { const l = V[pick.in], i = pick.i; if (!l[i + by]) return toast(by > 0 ? 'It is already at the front of its layer.' : 'It is already at the back of its layer.'); [l[i], l[i + by]] = [l[i + by], l[i]]; pick.i += by; store(); }
  function join(who) { const p = people.read(who); if (!p.m) return people.choose(who, () => join(who)); const n = V.cast.length; add('cast', { who, x: [800, 460, 1140, 260, 1340][n % 5], y: 820, s: 2, m: false, tag: false, off: false }); }
  async function picture(file) { // shrunk until it is small enough to save with the table
    try {
      const b = await createImageBitmap(file); for (const [w, q] of [[1600, .8], [1280, .7], [960, .6], [640, .5]]) { const s = Math.min(1, w / b.width), c = el('canvas', { width: Math.max(1, Math.round(b.width * s)), height: Math.max(1, Math.round(b.height * s)) }), t = c.getContext('2d'); t.fillStyle = '#fbfaf4'; t.fillRect(0, 0, c.width, c.height); t.drawImage(b, 0, 0, c.width, c.height); const pic = c.toDataURL('image/jpeg', q); if (pic.length < MOST_PIC * .75 && G.on) { V.bg.pic = pic; return store(); } } throw 0;
    } catch { toast('That picture could not be read. Try a JPG or PNG.'); }
  }
  const input = el('input', { type: 'file', accept: 'image/png,image/jpeg,image/webp', id: 'g-file', hidden: true, onchange: () => { const f = input.files[0]; input.value = ''; if (f) picture(f); } }); root.append(input);

  /* ---------- The panel ---------- */
  const thumb = (key, make) => { const c = make(), t = el('canvas', { width: 116, height: 92 }), s = Math.min(112 / c.width, 88 / c.height); t.getContext('2d').drawImage(c, (116 - c.width * s) / 2, 90 - c.height * s, c.width * s, c.height * s); return t; }, small = new Map(), tiny = (key, make) => { if (!small.has(key)) small.set(key, thumb(key, make)); const a = small.get(key), t = el('canvas', { width: 116, height: 92 }); t.getContext('2d').drawImage(a, 0, 0); return t; };
  const slider = (sid, label, min, max, step, value, on) => { const e = el('input', { type: 'range', id: sid, min, max, step }); e.value = value; e.oninput = () => { on(+e.value); draw(); }; e.onchange = () => { on(+e.value); store(); }; return el('div', { className: 'slide' }, el('label', { htmlFor: sid, textContent: label }), e); };
  const hue = (sid, label, value, on) => { const e = el('input', { type: 'color', id: sid, value }); e.oninput = () => { on(e.value); draw(); }; e.onchange = () => { on(e.value); store(); }; return el('div', { className: 'hue' }, e, el('label', { htmlFor: sid, textContent: label })); };
  function notes(p) { // what the game master needs to play this person; never on the sheet itself
    const d = S.book.get(p.id), part = (t, v) => v && String(v).trim() ? [el('p', {}, el('b', { textContent: t + ' ' }), String(v))] : [], dc = Math.max(15, p.m?.ab[3] || 0), how = { Friendly: ', with Advantage because they are Friendly', Hostile: ', with Disadvantage because they are Hostile' }[p.mood] || '';
    return el('div', { className: 'cue' }, ...part('', p.role), ...part('Notice:', d.look), ...part('Wants:', d.want), ...part('Secret:', d.note), el('p', {}, el('b', { textContent: 'To influence them: ' }), `a DC ${dc} check${how}, if they hesitate.`));
  }
  function chosen() {
    const v = cur(); if (!v) return []; const p = v.who && people.read(v.who), l = pick.in, other = l === 'back' ? 'front' : 'back';
    return [el('div', { className: 'picked' }, el('h3', { textContent: p ? p.name : v.art ? 'Your drawing' : STICKERS[v.k].name }), slider('g-size', 'Size', .3, 6, .05, v.s, n => { v.s = n; }),
      row(btn('Mirror', () => { v.m = !v.m; store(); }, { id: 'g-mirror' }), btn('Forward', () => shift(1), { id: 'g-up' }), btn('Back', () => shift(-1), { id: 'g-down' }),
        ...(p ? [pressed(btn('Show name', () => { v.tag = !v.tag; store(); }, { id: 'g-tag' }), v.tag), pressed(btn('Offstage', () => { v.off = !v.off; store(); }, { id: 'g-off', title: 'Players don\'t see them until you bring them on' }), v.off)]
          : [btn(l === 'back' ? 'To the front' : 'To the back', () => { if (V[other].length >= FULL) return toast(`${TITLE[other]} is full.`); V[l].splice(pick.i, 1); V[other].push(v); pick = { in: other, i: V[other].length - 1 }; tab = other; store(); }, { id: 'g-swap' }), btn('Copy', () => add(l, { ...v, x: Math.min(W, v.x + 90) }), { id: 'g-copy' })]), btn('Remove', cutOff, { id: 'g-cut' })),
      ...(p || v.art ? [] : [hue('g-hue', 'Colour', v.c, c => { v.c = c; })]), ...(p ? [notes(p)] : []))];
  }
  const TAB = {
    bg: () => { const b = V.bg, set = v => { Object.assign(b, v); store(); }; return [
      el('div', { className: 'tray two' }, ...Object.entries(BACKDROPS).map(([key, d]) => pressed(btn('', () => set({ k: key, w: d.w, f: d.f, h: d.h, pic: undefined }), { id: 'g-b-' + key }), !b.pic && b.k === key)).map((e, i) => { const [key, d] = Object.entries(BACKDROPS)[i]; e.append(tiny('bg' + key, () => paintBackdrop(key, d.w, d.f, d.h, .16)), d.name); return e; })),
      ...(b.pic ? [] : [row(hue('g-w', 'Walls or distance', b.w, c => { b.w = c; }), hue('g-f', 'Ground', b.f, c => { b.f = c; })), slider('g-h', 'Where the ground meets the wall', 300, 860, 5, b.h, n => { b.h = n; })]),
      el('span', { textContent: 'Light' }), row(...Object.entries(LIGHTS).map(([key, [name]]) => pressed(btn(name, () => set({ l: key }), { id: 'g-l-' + key }), b.l === key))), row(btn(b.pic ? 'Use another picture' : 'Use your own picture', () => input.click(), { id: 'g-pic' }), ...(b.pic ? [btn('Take the picture away', () => set({ pic: undefined }), { id: 'g-nopic' })] : []))]; },
    cast: () => { const here = V.cast.map(c => c.who), all = people.all().filter(p => !here.includes(p.id)), inn = all.filter(p => p.in.includes(id)), rest = all.filter(p => !p.in.includes(id)), line = p => btn(p.name, () => join(p.id), { ariaLabel: `Bring ${p.name} on`, title: p.m ? '' : 'Choose a mini for them first' });
      return [...(V.cast.length ? [el('span', { textContent: 'On the sheet' }), row(...V.cast.map((c, i) => pressed(btn(people.read(c.who).name + (c.off ? ' (offstage)' : ''), () => { pick = { in: 'cast', i }; panel(); draw(); }, { id: 'g-c' + i }), pick?.in === 'cast' && pick.i === i)))] : []), ...(inn.length ? [el('span', { textContent: 'In this scene' }), row(...inn.map(line))] : []), ...(rest.length ? [el('span', { textContent: 'Everyone else' }), row(...rest.map(line))] : []), ...(V.cast.length || all.length ? [] : [el('p', { textContent: 'Nobody yet. Add people to this scene in the binder, and they will be waiting here.' })])]; },
    back: () => tray('back'), front: () => tray('front'),
  };
  const tray = l => [...(V[l].length ? [el('span', { textContent: 'On the sheet' }), row(...V[l].map((v, i) => pressed(btn(v.art ? 'Your drawing' : STICKERS[v.k].name, () => { pick = { in: l, i }; panel(); draw(); }, { id: 'g-i' + i }), pick?.in === l && pick.i === i)))] : []), row(btn('Draw your own', () => x.pad(art => { if (G.on) add(l, { k: 'own', c: PEN.ink, x: 800, y: l === 'back' ? V.bg.h + 60 : 880, s: 1.6, m: false, art }); }), { id: 'g-own' })),
    ...['Furniture', 'On a table', 'On the wall', 'Outdoors'].flatMap(group => [el('span', { textContent: group }), el('div', { className: 'tray' }, ...Object.entries(STICKERS).filter(([, t]) => t.g === group).map(([key, t]) => { const b = btn('', () => sticker(l, key), { id: `g-s-${key}` }); b.append(tiny(key, () => drawSticker(t, '', .5)), t.name); return b; }))])];
  function panel() {
    if (show || !V) return; const had = side.contains(document.activeElement) ? document.activeElement.id : '', body = side.querySelector('.body'), y = body?.scrollTop || 0, same = side.dataset.tab === tab; side.dataset.tab = tab;
    side.replaceChildren(row(btn('Show to players', () => present(true), { id: 'g-show', className: 'main' }), btn('Undo', x.undo, { id: 'g-undo' }), btn('Close', close, { id: 'g-close', title: 'Back to the binder' })), el('div', { className: 'tabs', role: 'tablist' }, ...Object.entries(TITLE).map(([t, name]) => { const b = btn(name, () => { tab = t; if (pick && pick.in !== t) pick = null; panel(); draw(); }, { id: 'g-t-' + t, role: 'tab' }); b.setAttribute('aria-selected', tab === t); return b; })), el('div', { className: 'body' }, ...(pick?.in === tab ? chosen() : []), ...TAB[tab]()));
    if (same) side.querySelector('.body').scrollTop = y; if (had) document.getElementById(had)?.focus({ preventScroll: true });
  }

  /* ---------- Opening and closing ---------- */
  const out = btn('Back', () => present(false), { id: 'g-back', className: 'out' }); root.append(wrap, side, out);
  function present(on) { show = on; root.classList.toggle('show', on); if (on) { cv.focus({ preventScroll: true }); toast('Players see this sheet. Press Escape or Back to go on arranging.'); } else panel(); fit(); }
  G.open = scene => { if (!x.gm() || !S.book.has(scene)) return; x.hide(); id = scene; pick = null; tab = 'cast'; G.on = true; root.hidden = false; document.body.classList.add('staged'); load(); cv.setAttribute('aria-label', 'The scene view. Drag to move things; arrow keys move the chosen one.'); present(false); cv.focus({ preventScroll: true }); document.fonts?.ready.then(draw); };
  function close() { const was = id; G.leave(); x.reopen(was); }
  G.leave = () => { if (!G.on) return; G.on = show = false; drag = null; root.classList.remove('show'); root.hidden = true; document.body.classList.remove('staged'); cut.clear(); back = null; backKey = ''; };
  G.refresh = () => { if (!G.on) return; if (!S.book.has(id)) return G.leave(); if (drag) return; load(); panel(); draw(); };
  Object.defineProperty(G, 'peek', { get: () => ({ id, V, pick, tab, show, hit }) }); return G;
}
