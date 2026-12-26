'use strict';
/* Sketches a 24 x 24 battle map that fits a place on the world map.
   sketchBattle(kind, land, seed) returns {cells, en}: the squares, and the square where a party would walk in. */
const MAP_KINDS = { dungeon: 'Dungeon', village: 'Village', castle: 'Castle', temple: 'Temple', ruins: 'Ruins', tower: 'Tower', camp: 'Camp', landmark: 'Standing stones', wild: 'Open country' };
function sketchBattle(kind, land = 'g', seed = 1) {
  const N = 24, C = Array.from({ length: N * N }, () => ({ m: 0, h: 0, p: '.', r: 0, f: 0, d: 0 })), keep = new Uint8Array(N * N); // keep: squares the wilderness leaves alone
  let s = seed % 2147483646 + 1, en = [12, 22]; const rnd = () => (s = s * 16807 % 2147483647) / 2147483647, int = (a, b) => a + Math.floor(rnd() * (b - a + 1)), any = a => a[Math.floor(rnd() * a.length)];
  const on = (x, z) => x >= 0 && z >= 0 && x < N && z < N, at = (x, z) => on(x, z) ? C[z * N + x] : null, set = (x, z, o) => { const c = at(x, z); if (c) { Object.assign(c, o); keep[z * N + x] = 1; } };
  const box = (x0, z0, x1, z1, o) => { for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) set(x, z, o); };
  const hall = (x0, z0, x1, z1, floor = 1, h = 3) => { box(x0, z0, x1, z1, { m: 0, h, p: '.' }); box(x0 + 1, z0 + 1, x1 - 1, z1 - 1, { m: floor, h: 0, p: '.' }); };
  const door = (x, z, r, m = 1) => { set(x, z, { m, h: 0, p: 'd', r }); for (const i of [-2, -1, 1, 2]) { const u = r ? x + i : x, v = r ? z : z + i; if (on(u, v)) keep[v * N + u] = 1; } }, // nothing grows in front of a door
    prop = (x, z, p, r = 0) => { const c = at(x, z); if (c && !c.h && c.p === '.') set(x, z, { p, r }); };
  const ground = { g: 2, f: 2, h: 2, m: 1, s: 2, d: 5, a: 0, c: 5, b: 0 }[land] ?? 2; for (const c of C) c.m = ground;

  if (kind === 'dungeon') {
    for (const c of C) c.m = 0; const rooms = [], floor = new Uint8Array(N * N), dig = (x, z, v) => { const k = z * N + x; if (on(x, z) && !floor[k]) floor[k] = v; };
    for (let i = 0; i < 90 && rooms.length < 6; i++) { const w = int(4, 7), h = int(3, 6), x = int(2, N - 3 - w), z = int(2, N - 5 - h); if (rooms.every(o => x > o.x + o.w + 1 || o.x > x + w + 1 || z > o.z + o.h + 1 || o.z > z + h + 1)) rooms.push({ x, z, w, h }); }
    rooms.sort((a, b) => b.z + b.h - a.z - a.h); rooms.forEach(o => { for (let z = o.z; z < o.z + o.h; z++) for (let x = o.x; x < o.x + o.w; x++) floor[z * N + x] = 1; o.c = [o.x + (o.w >> 1), o.z + (o.h >> 1)]; });
    rooms.forEach((o, i) => { if (!i) return; const near = rooms.slice(0, i).reduce((a, b) => Math.hypot(a.c[0] - o.c[0], a.c[1] - o.c[1]) < Math.hypot(b.c[0] - o.c[0], b.c[1] - o.c[1]) ? a : b); let [x, z] = o.c; const [u, w] = near.c, first = rnd() < .5; const go = a => { while (a ? x !== u : z !== w) { a ? x += Math.sign(u - x) : z += Math.sign(w - z); dig(x, z, 2); } }; go(first); go(!first); });
    const g = rooms[0]; for (let z = g.z + g.h; z < N; z++) dig(g.c[0], z, 2); en = [g.c[0], N - 2];
    const F = (x, z) => on(x, z) ? floor[z * N + x] : 0; for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) if (F(x, z)) set(x, z, { m: 1 }); else { let by = false; for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) by ||= F(x + a, z + b) > 0; if (by) set(x, z, { m: 0, h: 3 }); }
    for (let z = 1; z < N - 2; z++) for (let x = 1; x < N - 1; x++) { if (F(x, z) !== 2) continue; const ns = !F(x - 1, z) && !F(x + 1, z) && (F(x, z - 1) === 1 || F(x, z + 1) === 1), ew = !F(x, z - 1) && !F(x, z + 1) && (F(x - 1, z) === 1 || F(x + 1, z) === 1); if ((ns || ew) && rnd() < .7 && ![[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => at(x + a, z + b)?.p === 'd')) set(x, z, { p: 'd', r: ns ? 0 : 1 }); }
    rooms.forEach((o, i) => {
      const free = (x, z) => [[1, 0], [-1, 0], [0, 1], [0, -1]].every(([a, b]) => F(x + a, z + b) !== 2);
      if (o.w > 5 && o.h > 4) for (const [x, z] of [[o.x + 1, o.z + 1], [o.x + o.w - 2, o.z + 1], [o.x + 1, o.z + o.h - 2], [o.x + o.w - 2, o.z + o.h - 2]]) prop(x, z, 'p');
      for (let k = int(1, 3); k--;) { const x = any([o.x, o.x + o.w - 1]), z = int(o.z, o.z + o.h - 1); if (free(x, z)) prop(x, z, any(['u', 'x', 'g', 'b', 'u'])); }
      if (rnd() < .5) { const x = int(o.x, o.x + o.w - 2), z = int(o.z, o.z + o.h - 2); for (const [a, b] of [[0, 0], [1, 0], [0, 1]]) set(x + a, z + b, { d: 1 }); }
      if (i === rooms.length - 1) prop(...(free(o.x + (o.w >> 1), o.z) ? [o.x + (o.w >> 1), o.z] : [o.x, o.z]), 'c');
    });
    return { cells: C, en };
  }
  const house = (x, z, w, h, side) => { // side: which wall the door is in
    hall(x, z, x + w, z + h, 4); const mx = x + (w >> 1), mz = z + (h >> 1); if (side === 's') door(mx, z + h, 0, 4); if (side === 'n') door(mx, z, 0, 4); if (side === 'e') door(x + w, mz, 1, 4); if (side === 'w') door(x, mz, 1, 4);
    prop(x + 1, side === 'n' ? z + h - 1 : z + 1, any(['b', 'c', 'u'])); prop(x + w - 1, side === 'n' ? z + h - 1 : z + 1, any(['u', 'x', 'b']));
  };
  if (['village', 'town', 'city', 'port'].includes(kind)) {
    const road = kind === 'city' ? 1 : 5; box(0, 11, N - 1, 12, { m: road }); box(11, 0, 12, N - 1, { m: road }); const n = { village: 3, port: 4 }[kind] || 6;
    const lots = [[2, 4, 's'], [15, 4, 's'], [2, 14, 'n'], [15, 14, 'n'], [4, 17, 'e'], [14, 17, 'w']].slice(0, 4); if (kind === 'village') lots.splice(int(0, 3), 1);
    for (const [x, z, sd] of lots) house(x + int(0, 1), sd === 's' ? 5 : 14, int(5, 6), sd === 's' ? 5 : int(4, 5), sd); if (n > 4) { box(1, 1, 9, 2, { m: road }); prop(4, 1, 'x'); prop(5, 1, 'u'); prop(18, 2, 'x', 1); }
    if (kind === 'port') { box(0, 0, N - 1, 3, { m: 3, h: 0, p: '.' }); box(11, 0, 12, 4, { m: 4 }); box(4, 1, 5, 4, { m: 4 }); prop(4, 4, 'x'); prop(5, 4, 'u'); }
    set(8, 13, { p: 'u' }); prop(14, 10, 'x'); en = [12, 22];
  } else if (kind === 'castle') {
    box(3, 2, 20, 19, { m: 0, h: 3 }); box(4, 3, 19, 18, { m: 5, h: 0 }); for (const [x, z] of [[2, 1], [19, 1], [2, 18], [19, 18]]) box(x, z, x + 2, z + 2, { m: 0, h: 5 }); door(11, 19, 0, 5); door(12, 19, 0, 5); box(11, 20, 12, N - 1, { m: 5 });
    hall(7, 4, 16, 11); door(11, 11, 0); for (const x of [9, 14]) for (const z of [6, 9]) prop(x, z, 'p'); box(9, 5, 14, 5, { m: 1, h: 1 }); prop(12, 7, 'b'); prop(8, 10, 'c'); hall(4, 13, 8, 17, 4); door(8, 15, 1, 4); prop(5, 14, 'b'); prop(5, 16, 'u'); prop(17, 14, 'x'); prop(18, 14, 'u'); prop(17, 15, 'u'); prop(14, 15, 'f');
  } else if (kind === 'temple') {
    hall(6, 2, 17, 18); door(11, 18, 0); door(12, 18, 0); for (const x of [8, 15]) for (const z of [7, 10, 13, 16]) prop(x, z, 'p'); box(7, 3, 16, 5, { m: 1, h: 1 }); set(11, 6, { p: 's', r: 0 }); set(12, 6, { p: 's', r: 0 }); set(11, 4, { p: 'b' }); set(12, 4, { p: 'b' }); set(8, 4, { p: 'f' }); set(15, 4, { p: 'f' }); box(11, 19, 12, N - 1, { m: 1 });
  } else if (kind === 'tower') {
    for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) { const d = Math.hypot(x - 12, z - 9); if (d < 6.2) set(x, z, d < 4.9 ? { m: 1, h: 0 } : { m: 0, h: 5 }); } door(12, 14, 0); set(12, 15, { m: 1, h: 0 }); set(12, 13, { m: 1, h: 0 }); prop(12, 5, 'b'); prop(9, 7, 'c', 1); prop(15, 7, 'u'); prop(15, 11, 'x'); prop(12, 9, 'f'); box(12, 16, 12, N - 1, { m: 5 });
  } else if (kind === 'ruins') {
    for (const [x, z, w, h] of [[3, 3, 9, 7], [13, 7, 8, 8], [5, 13, 6, 6]]) { hall(x, z, x + w, z + h); for (let k = 0; k < 9; k++) { const a = rnd() < .5, u = a ? int(x + 1, x + w - 1) : any([x, x + w]), v = a ? any([z, z + h]) : int(z + 1, z + h - 1); set(u, v, { m: 1, h: rnd() < .35 ? 1 : 0, d: 1 }); } for (let k = 0; k < 5; k++) set(int(x + 1, x + w - 1), int(z + 1, z + h - 1), { d: 1 }); prop(x + 2, z + 2, 'p'); prop(x + w - 2, z + h - 2, any(['r', 'p'])); }
    prop(18, 9, 'c'); prop(6, 6, 'g'); prop(9, 5, 'r');
  } else if (kind === 'camp') {
    for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) if (Math.hypot(x - 12, z - 11) < 6.5) set(x, z, { m: 5 }); prop(12, 11, 'f'); for (const [x, z, p, r] of [[10, 8, 'x', 0], [11, 7, 'x', 1], [15, 9, 'u', 0], [16, 10, 'u', 0], [8, 12, 'b', 0], [15, 14, 'c', 2], [9, 15, 'r', 0], [16, 7, 'r', 1]]) prop(x, z, p, r);
  } else if (kind === 'landmark') {
    for (let i = 0; i < 9; i++) prop(12 + Math.round(Math.cos(i / 9 * 6.283) * 6), 10 + Math.round(Math.sin(i / 9 * 6.283) * 6), i % 4 === 3 ? 'r' : 'p', i % 4); box(11, 9, 13, 11, { m: 1, h: 1 }); set(12, 10, { p: 'g' }); for (const [x, z] of [[9, 8], [15, 12], [10, 13]]) set(x, z, { d: 1 });
  }
  // The country round about: water, hills, trees and stones wherever nothing was built. The way in stays clear.
  for (let z = en[1] - 2; z < N; z++) for (let x = en[0] - 2; x <= en[0] + 2; x++) if (on(x, z)) keep[z * N + x] = 1;
  const wild = (x, z, gap) => { for (let a = -gap; a <= gap; a++) for (let b = -gap; b <= gap; b++) if (on(x + a, z + b) && keep[(z + b) * N + x + a]) return false; return on(x, z); };
  const blob = (r, f, gap) => { const x = int(0, N - 1), z = int(0, N - 1); for (let v = z - r; v <= z + r; v++) for (let u = x - r; u <= x + r; u++) { const d = Math.hypot(u - x, v - z); if (d < r - rnd() * .8 && wild(u, v, gap)) f(at(u, v), d / r); } };
  if (land === 'c') for (let x = 0; x < N; x++) { const w = 3 + Math.round(Math.sin(x * .5 + seed % 7) * 1.2); for (let z = 0; z < w; z++) if (wild(x, z, 0)) at(x, z).m = 3; }
  if (land === 's') for (let i = 0; i < 7; i++) blob(int(2, 4), c => { c.m = 3; }, 0); if (land === 'g' && rnd() < .5) blob(3, c => { c.m = 3; }, 1);
  if ('hm'.includes(land)) for (let i = 0; i < 6; i++) blob(int(3, 5), (c, d) => { c.h = Math.max(c.h, d < .45 ? (land === 'm' ? 3 : 2) : 1); }, 1);
  const T = { g: [.04, .01], f: [.24, .03], h: [.06, .05], m: [.02, .12], s: [.09, .01], d: [0, .05], a: [.05, .05], c: [.02, .05], b: [0, 0] }[land] || [.05, .02];
  for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) { const c = at(x, z); if (!wild(x, z, 0) || c.m === 3) continue; const v = rnd(); if (v < T[0]) Object.assign(c, { p: 't', r: int(0, 3) }); else if (v < T[0] + T[1]) Object.assign(c, { p: 'r', r: int(0, 3) }); else if (land === 's' && v > .85) c.d = 1; else if ('fm'.includes(land) && v > .94) c.d = 1; }
  return { cells: C, en };
}
