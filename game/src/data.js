// data.js — every static definition for Cinderwatch Tactics:
// terrain rules, the six hero classes, enemy kinds, abilities and the
// six-mission campaign across the Ashen Ford. No state lives here.

export const COLS = 12;
export const ROWS = 8;

// Terrain keyed by the single letters used in mission maps.
// move = movement points to enter, cover = hit-chance penalty for attackers
// shooting into the tile, rangeBonus = extra attack range while standing here.
export const TERRAIN = {
  '.': { name: 'Ashen Grass', move: 1, cover: 0, rangeBonus: 0, passable: true },
  ',': { name: 'Meadow', move: 1, cover: 0, rangeBonus: 0, passable: true },
  'f': { name: 'Pine Forest', move: 2, cover: 25, rangeBonus: 0, passable: true },
  'h': { name: 'Watch Hill', move: 2, cover: 10, rangeBonus: 1, passable: true },
  'r': { name: 'Old Road', move: 1, cover: 0, rangeBonus: 0, passable: true },
  'u': { name: 'Ruined Wall', move: 2, cover: 35, rangeBonus: 0, passable: true },
  '~': { name: 'Ford Water', move: 99, cover: 0, rangeBonus: 0, passable: false },
  'b': { name: 'Stone Bridge', move: 1, cover: 0, rangeBonus: 0, passable: true },
  's': { name: 'Cinder Sand', move: 1, cover: 0, rangeBonus: 0, passable: true },
  'x': { name: 'Basalt Rock', move: 99, cover: 0, rangeBonus: 0, passable: false },
  'g': { name: 'Gate Stones', move: 1, cover: 15, rangeBonus: 0, passable: true },
};

// The six wardens of the Cinderwatch. Each carries one signature ability
// (key 1 / the gold button) paid in mana with a cooldown in rounds.
export const HEROES = [
  {
    id: 'knight', name: 'Ser Brannock', cls: 'Knight', color: '#e8b64c', dark: '#8a5a1d',
    hp: 34, atk: 9, def: 4, move: 4, range: 1, minRange: 1, speed: 6, mana: 6,
    blurb: 'Shield of the ford. Holds the bridge alone.',
    ability: { name: 'Shield Wall', cost: 3, cooldown: 3, kind: 'shield',
      text: 'Gain +6 shield and grant +4 to adjacent allies.' },
  },
  {
    id: 'archer', name: 'Wren Halloway', cls: 'Archer', color: '#7ec850', dark: '#3d6b24',
    hp: 22, atk: 8, def: 1, move: 5, range: 3, minRange: 2, speed: 11, mana: 6,
    blurb: 'Counts arrows the way misers count coins.',
    ability: { name: 'Arrow Rain', cost: 4, cooldown: 3, kind: 'aoe', range: 4, radius: 1,
      text: 'Loose a volley: 6 damage to every enemy in a 3x3 patch.' },
  },
  {
    id: 'mage', name: 'Odessa Pyre', cls: 'Pyromancer', color: '#ff7a3c', dark: '#93350f',
    hp: 20, atk: 11, def: 0, move: 4, range: 3, minRange: 1, speed: 8, mana: 9,
    blurb: 'The ford burned once. She remembers how.',
    ability: { name: 'Cinderburst', cost: 5, cooldown: 3, kind: 'aoe', range: 3, radius: 1,
      text: 'Detonate a tile: 9 fire damage in a 3x3 patch, allies included.' },
  },
  {
    id: 'cleric', name: 'Mother Sella', cls: 'Cleric', color: '#f2e6c9', dark: '#9a8552',
    hp: 24, atk: 6, def: 2, move: 4, range: 2, minRange: 1, speed: 7, mana: 10,
    blurb: 'Prays loudly. Heals louder.',
    ability: { name: 'Dawn Mend', cost: 4, cooldown: 2, kind: 'heal', range: 3,
      text: 'Restore 12 HP to an ally and cleanse poison.' },
  },
  {
    id: 'rogue', name: 'Kett Vane', cls: 'Rogue', color: '#b48ce8', dark: '#5b3a8a',
    hp: 24, atk: 10, def: 1, move: 6, range: 1, minRange: 1, speed: 14, mana: 6,
    blurb: 'First across every bridge, last seen leaving.',
    ability: { name: 'Venom Step', cost: 3, cooldown: 3, kind: 'venom', range: 4,
      text: 'Blink beside an enemy, strike for 7 and poison it (3/round).' },
  },
  {
    id: 'lancer', name: 'Tomas Rook', cls: 'Lancer', color: '#4cc3e8', dark: '#1d5f7a',
    hp: 28, atk: 9, def: 3, move: 5, range: 2, minRange: 1, speed: 9, mana: 6,
    blurb: 'His lance has a name. The enemy knows it.',
    ability: { name: 'Skewer Charge', cost: 3, cooldown: 3, kind: 'line', range: 4,
      text: 'Charge in a straight line: 8 damage to all enemies pierced.' },
  },
];

// Enemy kinds: raiders rush, slingers kite, hexers curse, shamans mend,
// brutes soak, wargs flank, and the Warlord ends arguments.
export const ENEMIES = {
  raider: { cls: 'Raider', color: '#c84b4b', dark: '#6e2323', hp: 20, atk: 7, def: 1,
    move: 5, range: 1, minRange: 1, speed: 8, ai: 'rush' },
  slinger: { cls: 'Slinger', color: '#d98a4b', dark: '#7a451c', hp: 15, atk: 6, def: 0,
    move: 5, range: 3, minRange: 2, speed: 10, ai: 'kite' },
  brute: { cls: 'Brute', color: '#a03a5c', dark: '#571d33', hp: 38, atk: 10, def: 3,
    move: 3, range: 1, minRange: 1, speed: 4, ai: 'rush' },
  hexer: { cls: 'Hexer', color: '#7a4bc8', dark: '#3f2370', hp: 16, atk: 9, def: 0,
    move: 4, range: 3, minRange: 1, speed: 9, ai: 'kite', curse: true },
  warg: { cls: 'Ash Warg', color: '#8a8f9a', dark: '#454a55', hp: 17, atk: 8, def: 0,
    move: 7, range: 1, minRange: 1, speed: 13, ai: 'flank' },
  shaman: { cls: 'Shaman', color: '#4bc8a0', dark: '#1f6b52', hp: 18, atk: 5, def: 1,
    move: 4, range: 2, minRange: 1, speed: 7, ai: 'mend' },
  warlord: { cls: 'Ashen Warlord', color: '#e83c3c', dark: '#5c0f0f', hp: 64, atk: 12, def: 4,
    move: 4, range: 1, minRange: 1, speed: 10, ai: 'boss', boss: true },
};

const RAIDER_NAMES = ['Ghor', 'Mirek', 'Sava', 'Dun', 'Orla', 'Karg', 'Vessa', 'Tol',
  'Runa', 'Brek', 'Ilsa', 'Marn', 'Coda', 'Fen', 'Yara', 'Sten'];
export function enemyName(kind, index) {
  if (kind === 'warlord') return 'Vargath the Ashen';
  return RAIDER_NAMES[index % RAIDER_NAMES.length];
}

// Six missions, west bank to east. Heroes deploy on the left columns,
// enemies hold the right. Maps are 12x8 strings of terrain letters.
export const MISSIONS = [
  {
    title: 'Mission 1 — Smoke on the West Bank',
    objective: 'Defeat every raider. Learn the ford: blue tiles are movement, red is reach.',
    brief: 'Raiders test the shallows at dawn. Wren saw their cookfires first. ' +
      'Hold the meadow, use the pines for cover, and send them back wet.',
    map: [
      '..f....f....',
      '.,..f....,.f',
      '....hh......',
      '.f..hh..f...',
      '....rr......',
      '..f.rr...f..',
      '.,...rr..,..',
      '....f....f..',
    ],
    heroes: [[1, 1], [1, 3], [0, 4], [1, 5], [2, 6], [0, 2]],
    foes: [['raider', 9, 2], ['raider', 10, 4], ['slinger', 11, 1], ['warg', 9, 6],
      ['raider', 8, 5], ['slinger', 11, 6]],
  },
  {
    title: 'Mission 2 — The Broken Bridge',
    objective: 'Cross the bridge and clear the east bank. Water cannot be entered.',
    brief: 'The old bridge is the only dry crossing for a mile, and a brute ' +
      'has parked himself on it. Hills extend an archer\'s reach — use them.',
    map: [
      '....f~~.f...',
      '..f...~~....',
      '.hh...~~.f..',
      '.hh...bb....',
      '......bb..h.',
      '..f...~~.hh.',
      '....f.~~....',
      '.,....~~..f.',
    ],
    heroes: [[1, 1], [2, 3], [0, 4], [1, 6], [3, 2], [0, 6]],
    foes: [['brute', 7, 3], ['raider', 8, 4], ['slinger', 10, 2], ['slinger', 11, 5],
      ['warg', 9, 6], ['raider', 10, 3], ['hexer', 11, 1]],
  },
  {
    title: 'Mission 3 — Ruins of Saint Cinder',
    objective: 'Clear the ruins. Ruined walls give heavy cover; flank for +damage.',
    brief: 'Saint Cinder\'s chapel fell a century ago; its walls still stop ' +
      'arrows. Hexers nest in the rubble — Kett knows a quiet way in.',
    map: [
      '..f..u..u...',
      '....uu..f...',
      '.f..u....u..',
      '....u.hh....',
      '..u...hh.u..',
      '....u....f..',
      '.f..uu..u...',
      '....u....u..',
    ],
    heroes: [[1, 1], [0, 3], [1, 5], [0, 6], [2, 2], [1, 7]],
    foes: [['hexer', 9, 1], ['raider', 8, 3], ['brute', 9, 4], ['slinger', 11, 2],
      ['warg', 8, 6], ['shaman', 11, 6], ['raider', 10, 5], ['hexer', 11, 7]],
  },
  {
    title: 'Mission 4 — The Cinder Flats',
    objective: 'Survive the flats. Wargs flank fast; shamans keep raiders standing.',
    brief: 'No cover, no shade, just black sand and whatever the wind ' +
      'carries. Kill the shaman first or this fight never ends.',
    map: [
      '.ss..x..ss..',
      's...ss....s.',
      '..x....x....',
      '.ss..hh..ss.',
      '....hh......',
      '..s....x..s.',
      '.x..ss....x.',
      '...ss..ss...',
    ],
    heroes: [[1, 1], [1, 3], [0, 4], [1, 6], [2, 5], [0, 2]],
    foes: [['warg', 8, 1], ['warg', 9, 6], ['shaman', 11, 3], ['raider', 8, 3],
      ['raider', 9, 4], ['slinger', 11, 1], ['brute', 10, 5], ['hexer', 11, 7]],
  },
  {
    title: 'Mission 5 — Gate of Embers',
    objective: 'Take the gate stones. Gate tiles grant cover; hold them.',
    brief: 'Beyond the gate the warlord\'s banners already fly. His ' +
      'rearguard holds the stones — take them before nightfall.',
    map: [
      '..f...gg....',
      '....f.gg.f..',
      '.hh...gg....',
      '.hh...gg..h.',
      '......gg.hh.',
      '..f...gg....',
      '....f.gg.f..',
      '.,....gg....',
    ],
    heroes: [[1, 1], [2, 3], [0, 4], [1, 6], [2, 2], [0, 6]],
    foes: [['brute', 7, 2], ['brute', 7, 5], ['hexer', 9, 1], ['slinger', 10, 3],
      ['slinger', 10, 5], ['shaman', 11, 4], ['warg', 8, 7], ['raider', 8, 0],
      ['raider', 9, 6]],
  },
  {
    title: 'Mission 6 — Vargath the Ashen',
    objective: 'Slay Vargath the Ashen Warlord. End the raids for good.',
    brief: 'He burned the ford villages and took their bell for a trophy. ' +
      'Tonight the Cinderwatch takes it back — all six of you, together.',
    map: [
      '..f..u..f...',
      '....hh......',
      '.f..hh..u...',
      '....rr..gg..',
      '..u.rr..gg..',
      '....rr......',
      '.f..hh..f...',
      '....hh..u...',
    ],
    heroes: [[1, 1], [1, 3], [0, 4], [1, 6], [2, 2], [0, 6]],
    foes: [['warlord', 9, 3], ['brute', 8, 5], ['hexer', 11, 1], ['shaman', 11, 6],
      ['warg', 8, 1], ['warg', 8, 7], ['slinger', 11, 3], ['raider', 7, 4],
      ['raider', 9, 6]],
  },
];

// Skirmish mixes for the endless / daily-seed mode.
export const SKIRMISH_POOLS = [
  ['raider', 'raider', 'slinger', 'warg', 'raider', 'slinger'],
  ['brute', 'raider', 'hexer', 'warg', 'slinger', 'shaman', 'raider'],
  ['brute', 'hexer', 'warg', 'warg', 'shaman', 'slinger', 'raider', 'hexer'],
];

export const HOW_TO = [
  'Units act in initiative order (top bar). On a hero turn: move on blue',
  'tiles, then attack a red-outlined enemy or use the gold ability.',
  'Hover an enemy to preview hit chance and damage before you commit.',
  'Forest and ruins give cover. Hills add +1 range. Flanking adds damage.',
  'Keys: Arrows + Enter aim, 1 ability, U undo move, Space end turn, M mute.',
];
