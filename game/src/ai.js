// Enemy AI: score every reachable tile by what it enables — a strike on the
// weakest hero it can reach, cover/high ground, and closing distance otherwise.
import { reachableTiles, forecast, inRange, terrainChar, manhattan } from './map.js';
import { living } from './units.js';

// Returns { moveTo:{x,y}, target:unit|null } for one foe activation.
export function planFoeTurn(units, foe) {
  const heroes = living(units, 'hero');
  if (!heroes.length) return { moveTo: { x: foe.x, y: foe.y }, target: null };
  const reach = reachableTiles(units, foe);
  let best = null;

  for (const tile of reach.values()) {
    const probe = { ...foe, x: tile.x, y: tile.y };
    let score = -tile.cost * 0.4;
    if (terrainChar(tile.x, tile.y) === 'F') score += 6;  // cover
    if (terrainChar(tile.x, tile.y) === 'H') score += 5;  // high ground
    let target = null, targetScore = -Infinity;
    for (const hero of heroes) {
      const d = manhattan(tile.x, tile.y, hero.x, hero.y);
      if (inRange(probe, hero)) {
        const f = forecast(units, probe, hero);
        let s = f.dmg * (f.hit / 100) * 4;
        if (f.dmg >= hero.hp + hero.shield) s += 60;          // secure the kill
        s += (1 - hero.hp / hero.maxHp) * 14;                  // focus the wounded
        if (hero.cls === 'cleric' || hero.cls === 'mage') s += 5; // hunt the soft targets
        if (f.counter) s -= f.counter.dmg * (f.counter.hit / 100) * 1.6;
        if (s > targetScore) { targetScore = s; target = hero; }
      }
    }
    if (target) score += 100 + targetScore;
    else {
      const nearest = Math.min(...heroes.map(h => manhattan(tile.x, tile.y, h.x, h.y)));
      score -= nearest * 7; // march on the heroes, bridges included via BFS costs
    }
    if (!best || score > best.score) best = { score, moveTo: { x: tile.x, y: tile.y }, target };
  }
  return { moveTo: best.moveTo, target: best.target };
}
