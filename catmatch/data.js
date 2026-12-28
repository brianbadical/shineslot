'use strict';
// ============================================================
// Cat Tower Match: all the numbers and lists (cats, pests, levels)
// ============================================================

// ---------- cats (names and attacks follow Cat Tower Survivors) ----------
// unlock = the level number you beat to get the cat (0 = from the start)
const CATS = {
  tabby:     { name: 'Tabby',       col: '#ffb45e', dmg: 15, cd: .55, range: 215, unlock: 0,  desc: 'Throws yarn balls at the nearest pest.' },
  siamese:   { name: 'Siamese',     col: '#8fd0ff', dmg: 9,  cd: 1.0, range: 125, unlock: 0,  desc: 'Hisses at every pest in front of it.' },
  ninja:     { name: 'Ninja',       col: '#ff7b7b', dmg: 11, cd: .8,  range: 215, unlock: 0,  desc: 'Claw stars fly through several pests.' },
  chonk:     { name: 'Chonk',       col: '#c9c2b4', dmg: 22, cd: 1.6, range: 90,  unlock: 0,  desc: 'Belly slam hurts everything close to the box.' },
  sphynx:    { name: 'Sparky',      col: '#ffe35e', dmg: 18, cd: 1.15, range: 215, unlock: 0, desc: 'Lightning jumps from pest to pest.' },
  persian:   { name: 'Fluff Queen', col: '#f7a8d8', dmg: 10, cd: 1.9, range: 200, unlock: 3,  desc: 'Leaves a fluff cloud that keeps hurting pests.' },
  kitten:    { name: 'Mittens',     col: '#b9d46a', dmg: 8,  cd: .26, range: 105, unlock: 6,  desc: 'Very fast scratches up close.' },
  frosty:    { name: 'Snowball',    col: '#bfe9f5', dmg: 10, cd: .7,  range: 215, unlock: 10, desc: 'Snowballs slow pests down.' },
  blackcat:  { name: 'Hex',         col: '#b48cf0', dmg: 12, cd: 1.0, range: 215, unlock: 14, desc: 'Cursed pests take 50% more damage from every cat.' },
  mainecoon: { name: 'Big Paws',    col: '#d69a62', dmg: 26, cd: 1.1, range: 115, unlock: 19, desc: 'Big swipe that knocks pests back.' },
  calico:    { name: 'Nap Cat',     col: '#9fb4e8', dmg: 16, cd: 2.6, range: 120, unlock: 24, desc: 'Puts pests near the box to sleep.' },
  lucky:     { name: 'Lucky',       col: '#ffd0c2', dmg: 13, cd: 1.8, range: 240, unlock: 29, desc: 'Coins hit every pest. Lucky hits do double damage, and wins pay more bones.' },
};
const CAT_IDS = Object.keys(CATS);
const TEAM_SIZE = 5;
const LVMUL = [1, 1.6, 2.4];       // damage by form (1, 2, 3)
const LVNEED = [3, 5];             // matches needed to reach form 2, then form 3
const TOWER_MAX = 6;
const UP_MAX = 10;                 // upgrade steps per cat, bought with bones
const UP_DMG = .12;
const upCost = n => 15 + n * 15;

// ---------- pests ----------
const PESTS = {
  mouse:    { hp: 60,  sp: 30, w: 44 },
  ants:     { hp: 42,  sp: 40, w: 44 },
  roach:    { hp: 110, sp: 32, w: 46 },
  snail:    { hp: 260, sp: 15, w: 46 },
  rat:      { hp: 180, sp: 36, w: 48 },
  fly:      { hp: 55,  sp: 46, w: 38, air: 46 },
  moth:     { hp: 95,  sp: 28, w: 42, air: 58 },
  squirrel: { hp: 90,  sp: 58, w: 46 },
  crow:     { hp: 120, sp: 40, w: 46, air: 70, litter: 1 },     // drops trash on the board instead of hurting you
  mole:     { hp: 150, sp: 26, w: 46, dig: 1 },                 // pops up closer to the box
  bfish:    { hp: 100, sp: 44, w: 44 },
  pduck:    { hp: 210, sp: 24, w: 48 },
  strider:  { hp: 70,  sp: 52, w: 46 },
  raccoonking: { hp: 4200, sp: 7,  w: 96,  boss: 1, name: 'Raccoon King', attack: 'trash', say: 'throws trash!', trick: 'loot' },
  bulldog:     { hp: 4300, sp: 7, w: 96,  boss: 1, name: 'Bulldog',      attack: 'bark',  say: 'barks! Cats got scared.', trick: 'jaw' },
  ratmech:     { hp: 4200, sp: 6.5,  w: 96,  boss: 1, name: 'Rat Mech',     attack: 'trash', say: 'throws trash!', trick: 'magnet' },
  vacuum:      { hp: 4000, sp: 7, w: 100, boss: 1, name: 'The Vacuum',   attack: 'crate', say: 'coughs up crates!', trick: 'suck' },
  cucumber:    { hp: 4200, sp: 6.5, w: 104, boss: 1, name: 'Cucumber',     attack: 'bubble', say: 'blows bubbles!', trick: 'spook' },
};

// ---------- yards ----------
const YARDS = [
  { name: 'Backyard',  tile: 'grass',     floor: '#8cc63f', sky: ['#7fd0ff', '#d8f4ff'], hill: '#9bd66a', box: 'box',  boss: 'raccoonking', props: ['L_backyard_0', 'sunflower', 'gnome', 'stump', 'flowers', 'mushroom'],
    mix: [['mouse', 'ants'], ['mouse', 'ants', 'roach'], ['roach', 'mouse', 'snail'], ['roach', 'snail', 'squirrel']] },
  { name: 'Garden',    tile: 'g_garden',  floor: '#8bbf3f', sky: ['#ffd39b', '#fff3d6'], hill: '#7fb24a', box: 'box3', boss: 'bulldog',     props: ['L_garden_0', 'fern', 'wateringcan', 'sunflower', 'flowers', 'mushroom'],
    mix: [['snail', 'ants', 'mouse'], ['moth', 'mole', 'ants'], ['crow', 'mole', 'squirrel'], ['crow', 'squirrel', 'mole', 'rat']] },
  { name: 'Kitchen',   tile: 'g_kitchen', floor: '#e9e6c8', sky: ['#ffe9b8', '#fff8e4'], hill: '#e6c98f', box: 'box2', boss: 'ratmech',     props: ['L_kitchen_0', 'cookiejar', 'milk', 'plates', 'apple', 'cheese'],
    mix: [['roach', 'ants', 'mouse'], ['fly', 'roach', 'mouse'], ['rat', 'roach', 'fly'], ['rat', 'fly', 'squirrel']] },
  { name: 'Pantry',    tile: 'g_pantry',  floor: '#c98a45', sky: ['#c99767', '#e9c79c'], hill: '#a9744a', box: 'box4', boss: 'vacuum',      props: ['L_pantry_0', 'L_pantry_1', 'flour', 'tincan', 'herb', 'cheese'],
    mix: [['mouse', 'moth', 'roach'], ['rat', 'moth', 'mouse'], ['rat', 'crow', 'moth'], ['rat', 'crow', 'snail']] },
  { name: 'Bath Time', tile: 'g_bath',    floor: '#a9d6ee', sky: ['#a8e4f0', '#e8fbff'], hill: '#8fd0e0', box: 'box5', boss: 'cucumber',    props: ['L_bath_0', 'L_bath_1', 'duck', 'soap', 'shampoo', 'towel'],
    mix: [['strider', 'fly', 'ants'], ['strider', 'bfish', 'fly'], ['pduck', 'bfish', 'strider'], ['pduck', 'bfish', 'crow', 'rat']] },
];

// ---------- board shapes ('.' = play, '#' = hole) ----------
const SHAPES = {
  full:    ['.......', '.......', '.......', '.......', '.......', '.......', '.......'],
  round:   ['#.....#', '.......', '.......', '.......', '.......', '.......', '#.....#'],
  diamond: ['##...##', '#.....#', '.......', '.......', '.......', '#.....#', '##...##'],
  donut:   ['.......', '.......', '.......', '...#...', '.......', '.......', '.......'],
  bridge:  ['.......', '.......', '.......', '##...##', '.......', '.......', '.......'],
  ears:    ['..###..', '.......', '.......', '.......', '.......', '.......', '#.....#'],
  posts:   ['.......', '.......', '.#...#.', '.......', '.#...#.', '.......', '.......'],
};

// ---------- levels ----------
// goal: pests = stop that many, crates = break them all, puddles = mop them all,
//       fish = drop that many to the bottom, cats = match that many tiles of one cat, boss = beat the boss
// tag: 'hard' is shown on the map before you play, so nobody is ambushed
const LEVELS = [
  // Backyard: learn matching, then crates
  { goal: { pests: 10 }, tip: 'Swap two cats to line up 3 of a kind. They jump on the tower and fight for you.' },
  { goal: { pests: 22 }, tip: 'Match 4 to make a Yarn Ball. Tap it to pop it.', gift: 'yarn' },
  { goal: { crates: 6 }, crates: 6, tip: 'Match next to a crate to break it.' },
  { goal: { pests: 25, cats: 36 }, shape: 'round', tip: 'Match an L or T shape to make Catnip. It calls the Stampede.', gift: 'nip' },
  { goal: { pests: 28, crates: 10 }, crates: 10, tag: 'hard', tip: 'Tower Relay: match 3 different cats in a row and they attack together.' },
  { goal: { pests: 25 }, shape: 'ears', tip: 'Swap two power pieces together for a giant combo.', gift: 'combo' },
  { goal: { crates: 14, cats: 42 }, crates: 14, tag: 'hard' },
  { goal: { boss: 1 }, tip: 'Match 5 in a row for a Golden Paw. Save one for the boss!', gift: 'paw' },
  // Garden: puddles
  { goal: { puddles: 10 }, puddles: 10, tip: 'Match on top of a puddle to mop it up.' },
  { goal: { pests: 34, puddles: 8 }, puddles: 8, shape: 'round' },
  { goal: { puddles: 12, crates: 6 }, puddles: 12, crates: 6, tip: 'Crows drop trash on your board. Match next to it to clear it.' },
  { goal: { pests: 36, cats: 45 }, shape: 'donut' },
  { goal: { puddles: 18 }, puddles: 18, shape: 'diamond', tag: 'hard' },
  { goal: { pests: 34 }, shape: 'round' },
  { goal: { puddles: 14, crates: 10 }, puddles: 14, crates: 10, tag: 'hard' },
  { goal: { boss: 1 }, tip: 'The Bulldog bites a whole row. Match next to either end to make him let go.' },
  // Kitchen: drop the fish
  { goal: { fish: 2 }, tip: 'Clear the tiles under a fish to drop it to the bottom.' },
  { goal: { fish: 5, pests: 34 } },
  { goal: { fish: 5, crates: 8 }, crates: 8 },
  { goal: { pests: 39, cats: 48 }, shape: 'posts' },
  { goal: { fish: 6, puddles: 12 }, puddles: 12, tag: 'hard' },
  { goal: { pests: 36 }, shape: 'ears' },
  { goal: { fish: 6, crates: 12 }, crates: 12, shape: 'round', tag: 'hard' },
  { goal: { boss: 1 }, crates: 6 },
  // Pantry: strong crates
  { goal: { crates: 8 }, crates: 8, strong: 1, tip: 'These crates are strong. They take 2 hits.' },
  { goal: { pests: 39, puddles: 12 }, puddles: 12, shape: 'donut' },
  { goal: { fish: 5, crates: 8 }, crates: 8, strong: 1 },
  { goal: { cats: 54, pests: 39 }, shape: 'bridge' },
  { goal: { crates: 14 }, crates: 14, strong: 1, tag: 'hard' },
  { goal: { pests: 39 }, shape: 'round' },
  { goal: { fish: 6, puddles: 14, crates: 6 }, puddles: 14, crates: 6, tag: 'hard' },
  { goal: { boss: 1 }, crates: 6, strong: 1 },
  // Bath: bubbles
  { goal: { pests: 36 }, bubbles: 8, tip: 'A cat in a bubble cannot be moved. Match it where it is to free it.' },
  { goal: { puddles: 14 }, puddles: 14, bubbles: 6 },
  { goal: { fish: 6 }, bubbles: 10, shape: 'round' },
  { goal: { cats: 60, pests: 42 }, bubbles: 8, shape: 'posts' },
  { goal: { crates: 10, puddles: 14 }, crates: 10, puddles: 14, bubbles: 6, tag: 'hard' },
  { goal: { pests: 42 }, shape: 'ears' },
  { goal: { fish: 6, crates: 10 }, crates: 10, strong: 1, bubbles: 8, tag: 'hard' },
  { goal: { boss: 1 }, bubbles: 8 },
];
const PER_YARD = 8;
LEVELS.forEach((l, i) => { l.n = i + 1; l.yard = Math.floor(i / PER_YARD); if (l.goal.boss) l.tag = 'boss'; });

// ---------- balance (each can be set in the link for testing, e.g. ?hp=1.2) ----------
const Q = new URLSearchParams(location.search);
const knob = (k, d) => Q.has(k) ? +Q.get(k) : d;
const BAL = {
  hp: knob('hp', 1.6),            // all pest health
  perLevel: knob('pl', .065),    // pest health added per level number
  perWave: knob('pw', .3),      // pest health added per wave inside a level
  waveLen: knob('wl', 22),      // seconds per wave
  every: knob('ev', 1.4),      // seconds between pests in wave 1
  drain: knob('drain', 16),     // seconds until an unmatched cat is fully sleepy
  boss: knob('boss', 2),
  endless: knob('en', 1.16),    // endless mode: pest health multiplies by this every wave
};

// ---------- endless mode picks ----------
const PERKS = [
  { id: 'dmg',   img: 'fx_claw',  name: 'Sharp claws',   desc: 'All cats hit 20% harder.', fn: m => m.dmg *= 1.2 },
  { id: 'heart', img: 'i_life',   name: 'Extra heart',   desc: 'Get 1 heart back, up to 7.', fn: (m, S) => { S.hearts = Math.min(7, S.hearts + 1); S.maxHearts = Math.max(S.maxHearts, S.hearts); } },
  { id: 'awake', img: 'can',      name: 'Strong coffee', desc: 'Cats stay awake 35% longer.', fn: m => m.drain *= 1.35 },
  { id: 'yarn',  img: 'fx_yarn',  name: 'Heavy yarn',    desc: 'Yarn Balls hit 50% harder.', fn: m => m.yarn *= 1.5 },
  { id: 'nip',   img: 'nip',      name: 'Wild herd',     desc: 'The Stampede hits 50% harder.', fn: m => m.nip *= 1.5 },
  { id: 'paw',   img: 'tf_paw',   name: 'Bigger paw',    desc: 'Sky Paw hits 50% harder.', fn: m => m.paw *= 1.5 },
  { id: 'fast',  img: 'fx_glove', name: 'Quick paws',    desc: 'All cats attack 15% faster.', fn: m => m.speed *= 1.15 },
  { id: 'slow',  img: 'puddle',   name: 'Sticky floor',  desc: 'Pests walk 10% slower.', fn: m => m.slow *= .9 },
  { id: 'crit',  img: 'coin',     name: 'Lucky coin',    desc: '10% more chance to hit double.', fn: m => m.crit += .1 },
  { id: 'tools', img: 'i_claws',  name: 'Tool box',      desc: '2 more Claws and 1 more Shuffle.', fn: (m, S) => { S.claws += 2; S.shuffles += 1; } },
  { id: 'tuna',  img: 'i_nipjar', name: 'Tuna fan',      desc: 'Tuna Time fills 30% faster.', fn: m => m.tuna *= 1.3 },
];
