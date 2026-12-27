// Turns the SRD 5.2.1 monsters, as JSON, into monsters.js. Only needed when the rules change: node tools/make-monsters.mjs <folder>
// The folder holds monsters.json and animals.json from https://github.com/JHerrin00/5.5e_SRD_5.2.1 (.build/03_json), CC-BY-4.0.
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from './browser.mjs';
const from = process.argv[2]; if (!from) throw Error('Say which folder holds monsters.json and animals.json.');
const all = ['monsters.json', 'animals.json'].flatMap(f => JSON.parse(fs.readFileSync(path.join(from, f), 'utf8'))), plain = s => s.replace(/−/g, '-').replace(/\*\*_|_\*\*/g, '**').replace(/_/g, '').replace(/[ \t]+/g, ' ').trim();
const SIZE = { Tiny: 1, Small: 1, Medium: 1, Large: 2, Huge: 3, Gargantuan: 4 }, AB = ['STR', 'DEX', 'CON', 'INT', 'WIS', 'CHA'];

/* One attack a line: name | to hit | damage | reach or range | extra dice with Advantage */
function attack({ name, desc }) {
  const d = plain(desc), hit = /Attack Roll: ?\+(\d+)/.exec(d), hurt = /Hit: ?(.*)/s.exec(d); if (!hit || !hurt) return null;
  const head = d.slice(0, d.indexOf('Hit:')), reach = /reach (\d+)/.exec(head)?.[1], range = /range (\d+(?:\/\d+)?)/.exec(head)?.[1], first = hurt[1].split(/\. |\n|, or |, plus/)[0], dice = [];
  for (const m of first.matchAll(/(?:^|plus )(?:\d+ \((\d+d\d+(?: [+-] \d+)?)\)|(\d+)) ([A-Z][a-z]+)?/g)) dice.push(`${(m[1] || m[2]).replace(/ /g, '')}${m[3] ? ' ' + m[3].toLowerCase() : ''}`);
  if (!dice.length) return null; const adv = /plus \d+ \((\d+d\d+)\) \w+ damage if the attack roll had Advantage/.exec(d);
  return [name.replace(/ ?\(.*\)/, ''), '+' + hit[1], dice.join(' + '), [reach, range].filter(Boolean).join(' or ') || '5', ...(adv ? ['adv ' + adv[1]] : [])].join(' | ');
}

/* Which drawing each creature gets, first match wins: [name or kind, drawing, colour] */
const HUE = { Black: '#4a4b57', Blue: '#3b78c2', Green: '#5c9e47', Red: '#d8443c', White: '#b9cbd8', Brass: '#c99a3d', Bronze: '#a9713f', Copper: '#c8693a', Gold: '#efb32f', Silver: '#9aa0ad' };
const LOOKS = [[/Pseudodragon/, 'wyrm', '#a9713f'], [/Half-Dragon/, 'lizard', '#d8443c'], [/Wyvern/, 'wyrm', '#8a7a5c'], [/Dragon Turtle|Archelon/, 'crab', '#5c9e47'], [/Kobold/, 'lizard', '#c8693a'], [/Skeleton/, 'skeleton', ''], [/Lich/, 'skeleton', '#8a63b5'],
  [/^Goblin|Hobgoblin|Bugbear/, 'goblin', ''], [/Ogre Zombie/, 'zombie', '#7d9a6a'], [/Ogre$|Oni|Troll$|Ettin|Giant$|Giant Ape/, 'ogre', ''], [/Zombie|Ghoul|Ghast|Wight|Mummy|Vampire|Grimlock|Troll Limb/, 'zombie', '#8fa38a'], [/Ghost|Specter|Shadow|Wraith|Wisp|Invisible/, 'ghost', '#9aa0ad'],
  [/Giant (Wolf )?Spider|^Spider|Phase Spider|Ettercap|Drider/, 'spider', ''], [/Shark|Whale|Piranha|Plesiosaurus|[Ss]eahorse|Merfolk|Merrow|Sahuagin/, 'fish', '#3f9c9a'], [/Octopus|Kraken|Aboleth|Roper|Grick|Chuul|Otyugh|Gibbering|Darkmantle|Cloaker/, 'squid', '#8a63b5'],
  [/Scorpion|Crab|Ankheg|Remorhaz/, 'crab', '#c8693a'], [/Beetle|Centipede|Wasp|Insects|Stirge|Rust Monster|Bulette|Umber/, 'bug', '#a9713f'], [/Snake|Naga|Worm|Couatl|Behir|Salamander|Hydra/, 'snake', '#5c9e47'], [/\bBats?$/, 'bat', '#565866'],
  [/Rats?$|Weasel|Badger|Wererat/, 'rat', '#a08a78'], [/Eagle|Hawk|Owl$|Raven|Vulture|Roc$|Axe Beak|Cockatrice|Harpy|Griffon|Hippogriff|Pteranodon|Vrock/, 'bird', '#a9713f'],
  [/Horse|Mule|Pony|Pegasus|Unicorn|Nightmare|Warhorse|Camel|Centaur/i, 'horse', '#a9713f'], [/Deer|Elk|Goat|Minotaur|Gorgon|Satyr/, 'stag', '#a9713f'], [/Bear$|bear$|Boar|boar$|Hippopotamus|Rhinoceros|Elephant|Mammoth|Triceratops|Ape$|Baboon/, 'bear', '#8d6a4f'],
  [/Lion|Tiger|tiger$|Panther|^Cat$|Sphinx|Rakshasa|Manticore|Chimera|Lamia/, 'cat', '#ea9a3c'], [/Wolf$|wolf$|Worg|Dog|Hound|Mastiff|Jackal|Hyena|Gnoll/, 'wolf', ''], [/Lizard|Crocodile|Frog|Toad|saur|Basilisk|Tarrasque/, 'lizard', '#6f9a4d'],
  [/Cube|Ooze|Pudding|Jelly|Mimic/, 'slime', '#5fa88a'], [/Fungus|Shrub|Tree$|Treant|Mound|Dryad/, 'tree', '#5c9e47'], [/Golem|Armor|Guardian|Gargoyle|Homunculus|Xorn|Earth/, 'golem', '#9aa0ad'], [/Animated/, 'ghost', '#c9a15a'],
  [/Fire|Magmin|Magma|Efreeti|Azer/, 'flame', '#ea7d2c'], [/[Mm]age|Druid|Hag|Cultist/, 'wizard', ''], [/Priest/, 'cleric', ''], [/Noble/, 'noble', ''], [/Commoner/, 'villager', ''], [/Scout|Tough|Pirate/, 'ranger', ''], [/Assassin|Spy|Bandit|Doppelganger|Familiar|Medusa/, 'rogue', ''], [/Swarm of Crawling/, 'spider', ''],
  [/Celestial/, 'angel', '#efb32f'], [/Elemental/, 'flame', '#5b9fc9'], [/Fiend/, 'demon', '#c2453f'], [/Fey/, 'angel', '#5c9e47'], [/Humanoid/, 'knight', '']];
function look(m) { const hue = /(\w+) Dragon/.exec(m.name)?.[1]; if (m.type === 'Dragon' && HUE[hue]) return ['wyrm', HUE[hue]]; const l = LOOKS.find(([r]) => r.test(m.name)) || LOOKS.find(([r]) => r.test(m.type)); if (!l) throw Error('No drawing for ' + m.name); return l.slice(1); }

const FACTS = [['skills', 'Skills'], ['vulnerabilities', 'Vulnerabilities'], ['resistances', 'Resistances'], ['immunities', 'Immunities'], ['gear', 'Gear'], ['senses', 'Senses'], ['languages', 'Languages']], PARTS = [['traits', 'Traits'], ['actions', 'Actions'], ['bonus_actions', 'Bonus Actions'], ['reactions', 'Reactions'], ['legendary_actions', 'Legendary Actions']];
const rows = all.map(m => {
  const ab = AB.map(k => m.abilities[k]), sv = ab.flatMap((a, i) => a.save !== a.mod ? [i] : []), [k, c] = look(m), text = [`**Speed.** ${plain(m.speed_text)}`, ...FACTS.filter(([f]) => m[f]).map(([f, n]) => `**${n}.** ${plain(m[f])}`),
    ...PARTS.filter(([f]) => m[f].length).flatMap(([f, n]) => ['# ' + n, ...(f === 'legendary_actions' && m.legendary_description ? [plain(m.legendary_description)] : []), ...m[f].map(t => `**${plain(t.name)}.** ${plain(t.desc)}`)])].join('\n');
  return [m.name, `${m.size.join(' or ')} ${m.type}${m.subtype ? ` (${m.subtype})` : ''}, ${m.alignment}`, m.cr, Math.max(...m.size.map(s => SIZE[s])), m.ac, m.hp, m.speed.walk, m.speed.fly || 0, m.speed.climb ? 1 : 0, m.pb, m.initiative, ab.map(a => a.score), sv, [...m.actions, ...m.bonus_actions].map(attack).filter(Boolean).join('\n'), k, c, text];
}).sort((a, b) => a[0] < b[0] ? -1 : 1);
fs.writeFileSync(path.join(ROOT, 'monsters.js'), `'use strict';
/* The ${rows.length} creatures of the System Reference Document 5.2.1 by Wizards of the Coast LLC, https://www.dndbeyond.com/srd, licensed under
   CC-BY-4.0, https://creativecommons.org/licenses/by/4.0/legalcode. Changed: made into data, with a drawing and a short line for each attack.
   Made by tools/make-monsters.mjs, so change that file instead of this one. Each row:
   name, kind, CR, squares, AC, HP, Speed, Fly, climbs, proficiency, Initiative, abilities, proficient saves, attacks, drawing, colour, rules text. */
const SRD = [
${rows.map(r => JSON.stringify(r)).join(',\n')}
];
`); console.log(`${rows.length} creatures, ${Math.round(fs.statSync(path.join(ROOT, 'monsters.js')).size / 1024)} KB.`);
