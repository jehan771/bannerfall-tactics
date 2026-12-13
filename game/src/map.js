// Map logic: terrain queries, Dijkstra movement range with terrain costs,
// attack-range tiles, and the combat forecast shown before you commit.
import { COLS, ROWS, MAP_ROWS, TERRAIN } from './config.js';
import { unitAt } from './units.js';

export const inBounds = (x, y) => x >= 0 && y >= 0 && x < COLS && y < ROWS;
export const terrainAt = (x, y) => TERRAIN[MAP_ROWS[y][x]];
export const terrainChar = (x, y) => MAP_ROWS[y][x];
export const manhattan = (ax, ay, bx, by) => Math.abs(ax - bx) + Math.abs(ay - by);

// Dijkstra from the unit's tile. Allies can be passed through, foes block,
// water is impassable, forest/hill cost 2. Returns Map key "x,y" -> {cost, prev}.
export function reachableTiles(units, unit) {
  const dist = new Map();
  const startKey = unit.x + ',' + unit.y;
  dist.set(startKey, { x: unit.x, y: unit.y, cost: 0, prev: null });
  const queue = [{ x: unit.x, y: unit.y, cost: 0 }];
  while (queue.length) {
    queue.sort((a, b) => a.cost - b.cost);
    const cur = queue.shift();
    const curEntry = dist.get(cur.x + ',' + cur.y);
    if (cur.cost > curEntry.cost) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cur.x + dx, ny = cur.y + dy;
      if (!inBounds(nx, ny)) continue;
      const step = terrainAt(nx, ny).cost;
      if (!isFinite(step)) continue;
      const occupant = unitAt(units, nx, ny);
      if (occupant && occupant.team !== unit.team) continue; // foes block the path
      const cost = cur.cost + step;
      if (cost > unit.mov) continue;
      const key = nx + ',' + ny;
      if (!dist.has(key) || cost < dist.get(key).cost) {
        dist.set(key, { x: nx, y: ny, cost, prev: cur.x + ',' + cur.y });
        queue.push({ x: nx, y: ny, cost });
      }
    }
  }
  // Cannot end a move on an occupied tile.
  for (const [key, t] of [...dist]) {
    const occ = unitAt(units, t.x, t.y);
    if (occ && occ !== unit) dist.delete(key);
  }
  return dist;
}

export function pathTo(reach, x, y) {
  const path = [];
  let key = x + ',' + y;
  while (key && reach.has(key)) {
    const t = reach.get(key);
    path.unshift({ x: t.x, y: t.y });
    key = t.prev;
  }
  return path;
}

// Every tile the unit could strike from where it stands (its weapon range ring).
export function attackTiles(unit, rangeOverride) {
  const [lo, hi] = rangeOverride || unit.range;
  const out = [];
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
    const d = manhattan(unit.x, unit.y, x, y);
    if (d >= lo && d <= hi) out.push({ x, y });
  }
  return out;
}

export const inRange = (unit, target, rangeOverride) => {
  const [lo, hi] = rangeOverride || unit.range;
  const d = manhattan(unit.x, unit.y, target.x, target.y);
  return d >= lo && d <= hi;
};

// Combat forecast: hit chance and damage after terrain, plus the counterattack
// the defender would answer with. opts: { bonusDmg, ignoreCover, noCounter }.
export function forecast(units, attacker, defender, opts = {}) {
  const defTerrain = terrainAt(defender.x, defender.y);
  const atkTerrain = terrainAt(attacker.x, attacker.y);
  const cover = opts.ignoreCover ? 0 : defTerrain.cover;
  const highGround = terrainChar(attacker.x, attacker.y) === 'H';
  const hit = Math.max(35, Math.min(98, 90 - cover + (highGround ? 10 : 0)));
  const dmg = Math.max(1, attacker.atk + (opts.bonusDmg || 0) + (highGround ? 1 : 0)
    - defender.def - defTerrain.def);
  let counter = null;
  if (!opts.noCounter && defender.alive && inRange(defender, attacker)) {
    const cCover = terrainAt(attacker.x, attacker.y).cover;
    counter = {
      hit: Math.max(35, Math.min(98, 90 - cCover)),
      dmg: Math.max(1, Math.ceil((defender.atk - attacker.def) / 2)),
    };
  }
  return { hit, dmg, cover, highGround, counter };
}
