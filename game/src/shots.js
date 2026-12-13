// Deterministic screenshot staging (?shot=cover|move|battle|victory&seed=1).
// Each scene is a real mid-battle state: real units, real ranges, real forecast.
import { tileCenter } from './config.js';
import { initiativeOrder, living } from './units.js';
import { reachableTiles } from './map.js';

function place(s, name, x, y, hp) {
  const u = s.units.find(v => v.name === name);
  u.x = x; u.y = y;
  const c = tileCenter(x, y); u.px = c.x; u.py = c.y;
  if (hp !== undefined) u.hp = hp;
  u.alive = u.hp > 0;
  return u;
}
function activate(s, unit, round) {
  s.round = round;
  s.order = initiativeOrder(s.units);
  s.turnIdx = s.order.indexOf(unit);
  s.active = unit; unit.moved = false; unit.acted = false;
  s.phase = 'player'; s.inspect = unit;
  s.reach = reachableTiles(s.units, unit);
}
function baseBattle(s) {
  // A round-2 clash at the bridges: heroes west, raiders pressing east bank.
  place(s, 'Ser Brann', 4, 3, 29).shield = 8;
  place(s, 'Wren', 3, 2, 22);
  place(s, 'Ilsa', 2, 5, 17);
  place(s, 'Mother Odde', 1, 4, 24);
  place(s, 'Skrit', 5, 3, 11).poison = 2;      // on the bridge, poisoned
  place(s, 'Pik', 8, 6, 14);
  place(s, 'Ghorza', 7, 4, 19);
  place(s, 'Mog', 8, 1, 26);
  place(s, 'Vexka', 9, 2, 13);
  place(s, 'Ulg the Wall', 9, 5, 34);
  place(s, 'Nix', 6, 6, 9);
  s.stats = { dealt: 41, taken: 18, kills: 0 };
}

export function setupShot(s, name, api) {
  s.log = []; s.floaters = []; s.particles = []; s.projectiles = []; s.banner = null;
  if (name === 'cover') {
    baseBattle(s);
    const knight = s.units.find(u => u.name === 'Ser Brann');
    activate(s, knight, 2);
    s.cursor = { x: 5, y: 3 }; // Skrit on the bridge — forecast vs him
    s.hint = 'Strike Skrit on the bridge, or Shield Wall [Q].';
    api.log('Wren poisons Skrit on the bridge!');
    api.log('Ser Brann raises Shield Wall (+8 shield).');
    api.log('Ghorza lumbers toward the south bridge.');
    api.log('Round 2 — Ser Brann to act.');
    api.refreshPreview();
    s.inspect = knight;
  } else if (name === 'move') {
    baseBattle(s);
    place(s, 'Wren', 4, 2, 20);
    place(s, 'Ghorza', 7, 2, 21); // in the pinewood: cover in the forecast
    const wren = s.units.find(u => u.name === 'Wren');
    activate(s, wren, 2);
    s.cursor = { x: 7, y: 2 };
    s.hint = 'Blue = move · red = bow range 2-3 · Q = Piercing Shot';
    api.log('Skrit is poisoned (-3).');
    api.log('Mog splashes at the riverbank, blocked.');
    api.log('Wren draws on Ghorza in the pinewood…');
    api.refreshPreview();
    s.inspect = wren;
    // Show the path Wren would take onto the high ground instead.
    s.pathPreview = [{ x: 4, y: 2 }, { x: 4, y: 1 }];
  } else if (name === 'battle') {
    baseBattle(s);
    place(s, 'Ilsa', 6, 3, 15);           // crossed the bridge, east bank
    place(s, 'Skrit', 6, 1, 8);
    place(s, 'Ghorza', 7, 4, 12);
    place(s, 'Vexka', 8, 3, 9).stunned = true;
    place(s, 'Ulg the Wall', 9, 5, 27);
    place(s, 'Wren', 3, 3, 18);
    const ilsa = s.units.find(u => u.name === 'Ilsa');
    activate(s, ilsa, 3);
    ilsa.moved = true;
    s.abilityArmed = true;
    s.cursor = { x: 8, y: 4 };            // 3x3 blast over Ghorza/Vexka/Ulg
    s.hint = 'Ember Nova armed: the 3x3 blast catches three raiders!';
    api.log("Wren's arrow crits Nix for 11!");
    api.log('Vexka is stunned by Shield Wall.');
    api.log('Ulg the Wall roars from the pinewood.');
    api.log('Ilsa channels Ember Nova…');
    api.refreshPreview();
    s.inspect = ilsa;
    // Frozen action: fireball in flight, arrow mid-air, damage numbers up.
    const a = tileCenter(6, 3), b = tileCenter(8, 4);
    s.projectiles.push({ x1: a.x, y1: a.y - 40, x2: b.x, y2: b.y - 20, k: 0.62, kind: 'fire' });
    const w = tileCenter(3, 3), n = tileCenter(6, 6);
    s.projectiles.push({ x1: w.x, y1: w.y - 34, x2: n.x, y2: n.y - 30, k: 0.55, kind: 'arrow' });
    api.floater(tileCenter(7, 4).x + 6, tileCenter(7, 4).y - 96, 'CRIT -12', '#ffd94d', 29);
    api.floater(tileCenter(6, 6).x, tileCenter(6, 6).y - 58, '-11', '#ff8a75', 25);
    api.floater(tileCenter(8, 3).x, tileCenter(8, 3).y - 84, 'STUNNED!', '#ffd94d', 19);
    for (const f of s.floaters) f.age = 260;
    api.burst(b.x, b.y - 18, ['#ff9a3c', '#ffd94d', '#ff5340'], 30, 210);
    for (const p of s.particles) { p.age = 180; p.x += p.vx * 0.18; p.y += p.vy * 0.18; }
    s.banner = { text: 'EMBER NOVA!', sub: 'Three raiders in the blast', until: Infinity };
  } else if (name === 'victory') {
    baseBattle(s);
    place(s, 'Ser Brann', 2, 3, 21);
    place(s, 'Wren', 1, 2, 16);
    place(s, 'Ilsa', 2, 5, 12);
    place(s, 'Mother Odde', 1, 4, 19);
    for (const foe of living(s.units, 'foe')) { foe.hp = 0; foe.alive = false; }
    s.order = initiativeOrder(s.units);
    s.active = s.units.find(u => u.name === 'Ser Brann');
    s.turnIdx = 0; s.round = 6; s.phase = 'over'; s.result = 'victory';
    s.stats = { dealt: 148, taken: 57, kills: 7 };
    s.cursor = { x: 2, y: 3 }; s.inspect = s.active; s.reach = null;
    s.hint = '';
    api.log('Ulg the Wall is felled by Ser Brann!');
    api.log('The last raider breaks and runs.');
    api.log('Victory! The vale is safe.');
    api.burst(320, 200, ['#ffd94d', '#5ad66e', '#57b6ff'], 26, 190);
    api.burst(640, 160, ['#ff9db0', '#ffd94d', '#8dff9a'], 26, 190);
    api.burst(960, 210, ['#57b6ff', '#ffd94d', '#ff9a3c'], 26, 190);
    for (const p of s.particles) { p.age = 220; p.x += p.vx * 0.22; p.y += p.vy * 0.22; }
  }
}
