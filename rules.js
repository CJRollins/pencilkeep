'use strict';
/* D&D 5.5e (2024) rules that don't touch the page: conditions, areas, attack lines, movement costs. */
const ABIL = ['Str', 'Dex', 'Con', 'Int', 'Wis', 'Cha'];
const ACTS = ['Dash', 'Dodge', 'Disengage'];
const CONDITIONS = {
  Blinded: "Can't see. Attacks against it have Advantage, its own have Disadvantage.",
  Charmed: "Can't attack the charmer, who has Advantage on social checks with it.",
  Deafened: "Can't hear, and fails checks that need hearing.",
  Frightened: 'Disadvantage on checks and attacks while the source is in sight. Can\'t willingly move closer to it.',
  Grappled: 'Speed 0. Disadvantage on attacks against anyone but the grappler (set that one by hand).',
  Incapacitated: 'No actions, Bonus Actions or Reactions. Concentration ends. Disadvantage on Initiative.',
  Invisible: 'Its attacks have Advantage, attacks against it have Disadvantage. Advantage on Initiative.',
  Paralyzed: 'Incapacitated, Speed 0, fails Str and Dex saves. Hits from within 5 ft are Critical.',
  Petrified: 'Turned to stone: Incapacitated, Speed 0, fails Str and Dex saves, Resistance to all damage.',
  Poisoned: 'Disadvantage on attacks and ability checks.',
  Prone: 'Crawls, or spends half its Speed to stand. Disadvantage on attacks. Attackers within 5 ft have Advantage, others Disadvantage.',
  Restrained: 'Speed 0. Attacks against it have Advantage, its own have Disadvantage. Disadvantage on Dex saves.',
  Stunned: 'Incapacitated, fails Str and Dex saves. Attacks against it have Advantage.',
  Unconscious: 'Incapacitated and Prone, Speed 0, fails Str and Dex saves. Hits from within 5 ft are Critical.',
};
const has = (t, ...c) => c.some(k => t.cond.includes(k));
const down = t => t.hp <= 0 || has(t, 'Incapacitated', 'Paralyzed', 'Petrified', 'Stunned', 'Unconscious');
const stuck = t => t.hp <= 0 || has(t, 'Grappled', 'Paralyzed', 'Petrified', 'Restrained', 'Unconscious');
const mod = n => Math.floor((n - 10) / 2);
const sgn = n => (n < 0 ? '−' : '+') + Math.abs(n);
const speedOf = t => stuck(t) ? 0 : Math.max(0, (t.e > 0 && t.fly ? t.fly : t.sp) - 5 * t.exh);
const saveBonus = (t, i) => mod(t.ab[i]) + (t.sv.includes(i) ? t.pb : 0) - 2 * t.exh;

/* An attack line: name | to hit | damage | reach and/or range | extra dice with Advantage */
function parseAttacks(text) {
  return text.split('\n').map(l => l.split('|').map(s => s.trim())).filter(p => p[0]).slice(0, 12).map(p => {
    const a = { name: p[0].slice(0, 50), hit: parseInt((p[1] || '').replace('−', '-'), 10) || 0, dmg: p[2] || '', reach: 0, near: 0, far: 0, adv: (p[4] || '').replace(/^adv\s*/i, '') };
    for (const s of (p[3] || '5').split(/or|,/i)) { const n = (s.match(/\d+/g) || []).map(Number); if (!n.length) continue; if (n.length > 1) [a.near, a.far] = n; else if (n[0] <= 15) a.reach = n[0]; else a.near = a.far = n[0]; }
    if (!a.reach && !a.near) a.reach = 5; return a;
  });
}
// "2d8+4 bludgeoning" to an expression the roller reads; a Critical Hit rolls the dice twice.
const damageExpr = (s, crit) => { const e = s.toLowerCase().replace(/[a-z]{3,}/g, '').replace(/[^0-9d+\-−]/g, '').replace(/[+\-−]+$/, ''); return crit ? e.replace(/(\d*)d(\d+)/g, (_, a, b) => 2 * (a || 1) + 'd' + b) : e; };
const damageType = s => [...new Set(s.toLowerCase().match(/[a-z]{3,}/g) || [])].join(' and ');

/* Areas of effect, in squares. r = {t: shape, ax, az: origin, bx, bz: where the pointer is, s: size of the mini an emanation starts from} */
const AREAS = { circle: 'sphere', cone: 'cone', cube: 'cube', beam: 'line', eman: 'emanation' };
const areaSize = r => Math.min(60, Math.max(1, Math.round(Math.hypot(r.bx - r.ax, r.bz - r.az) - (r.t === 'eman' ? (+r.s || 1) / 2 : 0))));
function outline(r) {
  const S = areaSize(r), a = [r.ax, r.az]; let th = Math.atan2(r.bz - r.az, r.bx - r.ax); if (r.t === 'cube') th = Math.round(th / (Math.PI / 4)) * Math.PI / 4;
  const d = [Math.cos(th), Math.sin(th)], n = [-d[1], d[0]], at = (f, w) => [a[0] + d[0] * f + n[0] * w, a[1] + d[1] * f + n[1] * w];
  if (r.t === 'cone') return [a, at(S, S / 2), at(S, -S / 2)]; // as wide as it is long
  if (r.t === 'cube') return [at(0, -S / 2), at(S, -S / 2), at(S, S / 2), at(0, S / 2)];
  if (r.t === 'beam') return [at(0, -.5), at(S, -.5), at(S, .5), at(0, .5)];
  const h = r.t === 'eman' ? Math.min(4, Math.max(1, +r.s || 1)) / 2 : 0; // emanations spread from the whole space of the mini
  return Array.from({ length: 36 }, (_, i) => { const q = (i + .5) / 36 * Math.PI * 2, c = Math.cos(q), s = Math.sin(q); return [a[0] + c * S + Math.sign(c) * h, a[1] + s * S + Math.sign(s) * h]; });
}
const inside = (P, x, z) => { let k = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i][1] > z) !== (P[j][1] > z) && x < (P[j][0] - P[i][0]) * (z - P[i][1]) / (P[j][1] - P[i][1]) + P[i][0]) k = !k; return k; };
const inArea = (P, t) => { for (let i = 0; i < t.s; i++) for (let j = 0; j < t.s; j++) if (inside(P, t.x + i + .5, t.z + j + .5)) return true; return false; };
// Feet between two minis, counted from their nearest squares.
const gap = (a, b, ea = 0, eb = 0) => 5 * Math.max(0, b.x - (a.x + a.s - 1), a.x - (b.x + b.s - 1), b.z - (a.z + a.s - 1), a.z - (b.z + b.s - 1), Math.round(Math.abs(ea - eb)));

/* ---------- How hard a fight is ----------
   From "Combat Encounter Difficulty" in the SRD 5.2.1: each hero brings a budget of XP for their level, and the monsters spend it. */
const CR_XP = new Map([['0', 10], ['1/8', 25], ['1/4', 50], ['1/2', 100], ...[200, 450, 700, 1100, 1800, 2300, 2900, 3900, 5000, 5900, 7200, 8400, 10000, 11500, 13000, 15000, 18000, 20000, 22000, 25000, 33000, 41000, 50000, 62000, 75000, 90000, 105000, 120000, 135000, 155000].map((v, i) => [String(i + 1), v])]);
const crNum = cr => cr.includes('/') ? 1 / cr.slice(2) : +cr;
const BUDGET = [[50, 75, 100], [100, 150, 200], [150, 225, 400], [250, 375, 500], [500, 750, 1100], [600, 1000, 1400], [750, 1300, 1700], [1000, 1700, 2100], [1300, 2000, 2600], [1600, 2300, 3100],
  [1900, 2900, 4100], [2200, 3700, 4700], [2600, 4200, 5400], [2900, 4900, 6200], [3300, 5400, 7800], [3800, 6100, 9800], [4500, 7200, 11700], [5000, 8700, 14200], [5500, 10700, 17200], [6400, 13200, 22000]]; // levels 1 to 20: low, moderate, high
const HARD = [['Low', 'The heroes should win, with a scary moment or two.'], ['Moderate', 'It could go badly without healing, and a hero might fall.'], ['High', 'It could kill a hero. They will need good tactics.'], ['Beyond high', 'More than the rules suggest for this party. Expect deaths, or give them a way out.']];
function fightLevel(foes, size, level) { // foes: [{n, cr, name}]
  const cap = BUDGET[level - 1].map(v => v * size), xp = foes.reduce((a, f) => a + f.n * (CR_XP.get(f.cr) || 0), 0), n = foes.reduce((a, f) => a + f.n, 0), unknown = foes.filter(f => !CR_XP.has(f.cr)).reduce((a, f) => a + f.n, 0), step = xp ? cap.filter(v => xp > v).length : -1;
  return { xp, cap, step, n, unknown, crowd: n > 2 * size, strong: foes.filter(f => CR_XP.has(f.cr) && crNum(f.cr) > level).map(f => f.name) };
}
