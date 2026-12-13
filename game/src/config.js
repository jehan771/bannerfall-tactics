// Bannerfall Vale — shared constants, terrain table, class roster, the vale itself.
export const W = 1280, H = 720;
export const COLS = 10, ROWS = 8;
export const TILE_W = 76, TILE_H = 64;
export const BOARD_X = 28, BOARD_Y = 96;
export const SIDE_X = 804, SIDE_W = 448;

export const tileCenter = (x, y) => ({
  x: BOARD_X + x * TILE_W + TILE_W / 2,
  y: BOARD_Y + y * TILE_H + TILE_H / 2,
});

// Terrain: move cost (Infinity = blocked), cover = hit-chance penalty for attackers,
// def = flat damage reduction for a defender standing there.
export const TERRAIN = {
  '.': { name: 'Meadow', cost: 1, cover: 0, def: 0 },
  'F': { name: 'Pinewood', cost: 2, cover: 20, def: 0 },
  'H': { name: 'High ground', cost: 2, cover: 0, def: 1 },
  '~': { name: 'River', cost: Infinity, cover: 0, def: 0 },
  '=': { name: 'Old bridge', cost: 1, cover: 0, def: 0 },
};

// The vale: a river splits the map; two bridges are the chokepoints.
export const MAP_ROWS = [
  '..F..~.F..',
  '.F..H~....',
  '....F~.F.H',
  '.....=....',
  '..H..~..F.',
  '.F...~.H..',
  '....F=....',
  '..F..~.F..',
];

// Hero classes: range is [min, max] in Manhattan tiles. ability = signature move.
export const HEROES = [
  { cls: 'knight', name: 'Ser Brann', title: 'Knight', hp: 34, mov: 4, atk: 9, def: 3, spd: 6, range: [1, 1],
    color: '#3f6fd8', accent: '#d9e6ff', ability: 'Shield Wall', abilityCd: 3,
    abilityText: 'Gain 8 shield; stun adjacent foes.' },
  { cls: 'archer', name: 'Wren', title: 'Archer', hp: 22, mov: 4, atk: 7, def: 1, spd: 10, range: [2, 3],
    color: '#2e9e6b', accent: '#d8ffe9', ability: 'Piercing Shot', abilityCd: 3,
    abilityText: 'Range 2-4, +3 dmg, no cover, poison.' },
  { cls: 'mage', name: 'Ilsa', title: 'Ember Mage', hp: 20, mov: 3, atk: 8, def: 0, spd: 7, range: [1, 2],
    color: '#8b4fd8', accent: '#f0e2ff', ability: 'Ember Nova', abilityCd: 3,
    abilityText: 'Blast a 3x3 area for 7 fire damage.' },
  { cls: 'cleric', name: 'Mother Odde', title: 'Cleric', hp: 24, mov: 4, atk: 5, def: 1, spd: 5, range: [1, 2],
    color: '#e8b93c', accent: '#fff3cf', ability: 'Radiant Mend', abilityCd: 3,
    abilityText: 'Heal all allies in 3x3 for 9; smite foes for 4.' },
];

export const FOES = [
  { cls: 'goblin', name: 'Skrit', title: 'Goblin', hp: 16, mov: 5, atk: 6, def: 0, spd: 8, range: [1, 1],
    color: '#7fae3f', accent: '#eaffd0' },
  { cls: 'slinger', name: 'Pik', title: 'Goblin Slinger', hp: 14, mov: 4, atk: 5, def: 0, spd: 7, range: [2, 3],
    color: '#a8b83a', accent: '#f4ffd0' },
  { cls: 'orc', name: 'Ghorza', title: 'Orc Raider', hp: 26, mov: 4, atk: 8, def: 2, spd: 5, range: [1, 1],
    color: '#4f7a4a', accent: '#dcffd8' },
  { cls: 'orc', name: 'Mog', title: 'Orc Raider', hp: 26, mov: 4, atk: 8, def: 2, spd: 4, range: [1, 1],
    color: '#557f4e', accent: '#dcffd8' },
  { cls: 'shaman', name: 'Vexka', title: 'Hex Shaman', hp: 18, mov: 3, atk: 7, def: 0, spd: 6, range: [1, 2],
    color: '#b84a6e', accent: '#ffdce8' },
  { cls: 'brute', name: 'Ulg the Wall', title: 'Ogre Brute', hp: 42, mov: 3, atk: 11, def: 2, spd: 3, range: [1, 1],
    color: '#8a5a3b', accent: '#ffe3c4' },
  { cls: 'goblin', name: 'Nix', title: 'Goblin', hp: 16, mov: 5, atk: 6, def: 0, spd: 8, range: [1, 1],
    color: '#86b545', accent: '#eaffd0' },
];

export const HERO_STARTS = [[2, 3], [1, 1], [1, 5], [0, 4]];
export const FOE_STARTS = [[7, 2], [8, 6], [7, 4], [8, 1], [9, 3], [9, 5], [6, 6]];
