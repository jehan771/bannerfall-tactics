// Units: construction from the roster, status effects, damage/healing bookkeeping.
import { HEROES, FOES, HERO_STARTS, FOE_STARTS, tileCenter } from './config.js';

let nextId = 1;
function makeUnit(def, team, x, y) {
  const c = tileCenter(x, y);
  return {
    id: nextId++, team, cls: def.cls, name: def.name, title: def.title,
    x, y, px: c.x, py: c.y, // px/py = animated pixel position
    hp: def.hp, maxHp: def.hp, mov: def.mov, atk: def.atk, def: def.def,
    spd: def.spd, range: [...def.range], color: def.color, accent: def.accent,
    ability: def.ability || null, abilityCd: def.abilityCd || 0,
    abilityText: def.abilityText || '', cdLeft: 0,
    shield: 0, poison: 0, stunned: false,
    moved: false, acted: false, alive: true, facing: team === 'hero' ? 1 : -1,
    flash: 0, bobSeed: (nextId * 37) % 100 / 100,
  };
}

export function buildRoster() {
  nextId = 1;
  const heroes = HEROES.map((d, i) => makeUnit(d, 'hero', HERO_STARTS[i][0], HERO_STARTS[i][1]));
  const foes = FOES.map((d, i) => makeUnit(d, 'foe', FOE_STARTS[i][0], FOE_STARTS[i][1]));
  return [...heroes, ...foes];
}

// Initiative: fastest first, heroes win ties so the player opens the battle.
export function initiativeOrder(units) {
  return units.filter(u => u.alive)
    .sort((a, b) => b.spd - a.spd || (a.team === b.team ? a.id - b.id : a.team === 'hero' ? -1 : 1));
}

export const living = (units, team) => units.filter(u => u.alive && (!team || u.team === team));
export const unitAt = (units, x, y) => units.find(u => u.alive && u.x === x && u.y === y) || null;

// Applies damage through shield first. Returns { dealt, absorbed, killed }.
export function applyDamage(u, amount) {
  const absorbed = Math.min(u.shield, amount);
  u.shield -= absorbed;
  const dealt = Math.max(0, amount - absorbed);
  u.hp = Math.max(0, u.hp - dealt);
  u.flash = 1;
  if (u.hp <= 0) u.alive = false;
  return { dealt, absorbed, killed: !u.alive };
}

export function applyHeal(u, amount) {
  const before = u.hp;
  u.hp = Math.min(u.maxHp, u.hp + amount);
  return u.hp - before;
}

// Start-of-activation status tick. Returns log lines + damage dealt by poison.
export function tickStatuses(u) {
  const events = [];
  if (u.poison > 0) {
    const r = applyDamage(u, 3);
    u.poison -= 1;
    events.push({ kind: 'poison', amount: r.dealt + r.absorbed, killed: r.killed });
  }
  if (u.cdLeft > 0) u.cdLeft -= 1;
  return events;
}

export function statusBadges(u) {
  const out = [];
  if (u.shield > 0) out.push({ label: 'SHIELD ' + u.shield, color: '#7fd4ff' });
  if (u.poison > 0) out.push({ label: 'POISON ' + u.poison, color: '#9be15d' });
  if (u.stunned) out.push({ label: 'STUNNED', color: '#ffd94d' });
  return out;
}
