// Bannerfall Vale — game state machine: initiative activations, move + action
// in any order, abilities with cooldowns, counterattacks, enemy phase, win/lose.
import { tileCenter, COLS, ROWS } from './config.js';
import { buildRoster, initiativeOrder, living, unitAt, applyDamage, applyHeal, tickStatuses } from './units.js';
import { reachableTiles, pathTo, forecast, inRange, manhattan, terrainAt } from './map.js';
import { planFoeTurn } from './ai.js';
import { draw } from './render.js';
import { attachInput } from './input.js';
import { sfx } from './audio.js';
import { setupShot } from './shots.js';

const params = new URLSearchParams(location.search);
const SHOT = params.get('shot');
let seed = parseInt(params.get('seed') || '7', 10) || 7;
function rng() { // mulberry32, seeded so a battle can be replayed
  seed |= 0; seed = seed + 0x6D2B79F5 | 0;
  let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
  t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
  return ((t ^ t >>> 14) >>> 0) / 4294967296;
}

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

const s = {
  units: [], order: [], turnIdx: 0, round: 1, active: null,
  phase: 'player', reach: null, cursor: { x: 2, y: 3 }, inspect: null,
  preview: null, hint: '', pathPreview: null, abilityArmed: false,
  log: [], floaters: [], particles: [], projectiles: [], buttons: [],
  banner: null, result: null, shake: 0, time: 0, muted: false,
  stats: { dealt: 0, taken: 0, kills: 0 }, busy: false,
};
let timers = [];
const after = (ms, fn) => timers.push({ at: performance.now() + ms, fn });
const log = (line) => { s.log.push(line); if (s.log.length > 30) s.log.shift(); };
function floater(x, y, textStr, color, size = 24) {
  s.floaters.push({ x, y, text: textStr, color, size, age: 0, life: 1300 });
}
function burst(x, y, colors, n = 16, speed = 130) {
  for (let i = 0; i < n; i++) {
    const a = rng() * Math.PI * 2, v = speed * (0.35 + rng() * 0.85);
    s.particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 55,
      r: 2.5 + rng() * 4, color: colors[i % colors.length], age: 0, life: 550 + rng() * 550 });
  }
}
const centerOf = (u) => tileCenter(u.x, u.y);

function reset(newSeed) {
  if (newSeed !== undefined) seed = newSeed;
  s.units = buildRoster();
  s.round = 1; s.result = null; s.phase = 'player'; s.busy = false;
  s.log = []; s.floaters = []; s.particles = []; s.projectiles = [];
  s.stats = { dealt: 0, taken: 0, kills: 0 }; timers = [];
  log('Raiders cross the river! Hold the bridges.');
  log('Defeat all 7 foes to save the vale.');
  startRound(true);
}

function startRound(first = false) {
  s.order = initiativeOrder(s.units);
  s.turnIdx = 0;
  if (!first) { s.banner = { text: `ROUND ${s.round}`, sub: 'The banner still flies', until: performance.now() + 1400 }; sfx.turn(); }
  beginActivation();
}

function beginActivation() {
  if (checkEnd()) return;
  while (s.turnIdx < s.order.length && !s.order[s.turnIdx].alive) s.turnIdx++;
  if (s.turnIdx >= s.order.length) { s.round++; startRound(); return; }
  const u = s.order[s.turnIdx];
  s.active = u; u.moved = false; u.acted = false; s.abilityArmed = false;
  s.cursor = { x: u.x, y: u.y }; s.inspect = u; s.preview = null; s.pathPreview = null;
  for (const ev of tickStatuses(u)) {
    if (ev.kind === 'poison') {
      const c = centerOf(u);
      floater(c.x, c.y - 56, `☠ -${ev.amount}`, '#9be15d', 22);
      log(`${u.name} suffers ${ev.amount} poison damage.`);
      if (ev.killed) { onDeath(u, null); after(700, advance); return; }
    }
  }
  if (u.stunned) {
    u.stunned = false;
    const c = centerOf(u);
    floater(c.x, c.y - 56, 'STUNNED!', '#ffd94d', 22);
    log(`${u.name} is stunned and loses the turn.`);
    s.phase = u.team === 'hero' ? 'player' : 'enemy';
    after(850, advance);
    return;
  }
  if (u.team === 'hero') {
    s.phase = 'player';
    s.reach = reachableTiles(s.units, u);
    s.hint = `${u.name}: click a blue tile to move, a ringed foe to strike.`;
    sfx.select();
  } else {
    s.phase = 'enemy'; s.reach = null;
    s.hint = `${u.name} is moving…`;
    after(620, () => foeAct(u));
  }
  refreshPreview();
}

function advance() {
  if (s.phase === 'over') return;
  s.turnIdx++;
  s.busy = false;
  beginActivation();
}

function maybeFinishActivation() {
  const u = s.active;
  if (u && u.moved && u.acted) after(420, advance);
  else if (u && u.team === 'hero') {
    s.hint = u.acted ? `${u.name} may still move — or Space to end turn.`
      : `${u.name}: strike a ringed foe, use [Q], or Space to end turn.`;
    if (!u.moved) s.reach = reachableTiles(s.units, u);
    refreshPreview();
  }
}

function moveAlong(u, path, done) {
  if (!path || path.length <= 1) { u.moved = true; done && done(); return; }
  s.busy = true; sfx.move();
  u.facing = path[path.length - 1].x >= u.x ? 1 : -1;
  u.animPath = path.slice(1).map(p => tileCenter(p.x, p.y));
  u.onArrive = () => { u.moved = true; s.busy = false; done && done(); };
  const dest = path[path.length - 1];
  u.x = dest.x; u.y = dest.y;
}

function onDeath(u, killer) {
  const c = centerOf(u);
  burst(c.x, c.y - 20, ['#ffffff', u.color, '#ffd94d'], 22, 160);
  floater(c.x, c.y - 60, 'FELLED!', '#ffd94d', 24);
  log(`${u.name} is felled${killer ? ' by ' + killer.name : ''}!`);
  sfx.death();
  if (u.team === 'foe') s.stats.kills++;
}

function checkEnd() {
  if (s.phase === 'over') return true;
  if (!living(s.units, 'foe').length) return endBattle('victory');
  if (!living(s.units, 'hero').length) return endBattle('defeat');
  return false;
}
function endBattle(result) {
  s.phase = 'over'; s.result = result; s.banner = null;
  log(result === 'victory' ? 'Victory! The vale is safe.' : 'Defeat — the banner falls.');
  if (result === 'victory') { sfx.victory(); for (let i = 0; i < 5; i++) burst(200 + i * 220, 180, ['#ffd94d', '#5ad66e', '#57b6ff', '#ff9db0'], 26, 200); }
  else sfx.defeat();
  return true;
}

// One strike with hit roll, crit, status riders and a possible counterattack.
function strike(attacker, defender, opts = {}, done) {
  const f = forecast(s.units, attacker, defender, opts);
  attacker.facing = defender.x >= attacker.x ? 1 : -1;
  const ranged = manhattan(attacker.x, attacker.y, defender.x, defender.y) > 1;
  if (ranged || attacker.cls === 'mage' || attacker.cls === 'shaman') {
    const a = centerOf(attacker), b = centerOf(defender);
    s.projectiles.push({ x1: a.x, y1: a.y - 34, x2: b.x, y2: b.y - 30, k: 0,
      kind: attacker.cls === 'mage' ? 'fire' : attacker.cls === 'shaman' ? 'hex' : 'arrow' });
    if (attacker.cls === 'archer' || attacker.cls === 'slinger') sfx.arrow();
  } else sfx.sword();
  s.busy = true;
  after(ranged ? 330 : 190, () => {
    const c = centerOf(defender);
    if (rng() * 100 >= f.hit) {
      floater(c.x, c.y - 58, 'MISS', '#cdd8ee', 22);
      log(`${attacker.name} misses ${defender.name} (${f.hit}% to hit).`);
      sfx.miss(); s.busy = false; done && done(false); return;
    }
    const crit = rng() < 0.1;
    let dmg = Math.max(1, f.dmg + Math.floor(rng() * 3) - 1);
    if (crit) dmg = Math.round(dmg * 1.5);
    const r = applyDamage(defender, dmg);
    if (attacker.team === 'hero') s.stats.dealt += r.dealt; else s.stats.taken += r.dealt;
    burst(c.x, c.y - 26, crit ? ['#ffd94d', '#ff9a3c', '#ffffff'] : ['#ff6a55', '#ffffff'], crit ? 24 : 14);
    floater(c.x, c.y - 58, (crit ? 'CRIT ' : '') + '-' + (r.dealt + r.absorbed), crit ? '#ffd94d' : '#ff8a75', crit ? 30 : 25);
    if (r.absorbed) floater(c.x, c.y - 84, `shield -${r.absorbed}`, '#7fd4ff', 16);
    log(`${attacker.name} hits ${defender.name} for ${r.dealt + r.absorbed}${crit ? ' (CRIT!)' : ''}.`);
    s.shake = crit ? 9 : 5; sfx.hurt();
    if (opts.poison && defender.alive) { defender.poison = Math.max(defender.poison, opts.poison); log(`${defender.name} is poisoned!`); }
    if (attacker.cls === 'shaman' && defender.alive && rng() < 0.3) { defender.stunned = true; floater(c.x, c.y - 84, 'HEXED!', '#e88ae0', 18); log(`${defender.name} is hexed and stunned!`); }
    if (attacker.cls === 'slinger' && defender.alive) defender.poison = Math.max(defender.poison, 2);
    if (r.killed) { onDeath(defender, attacker); s.busy = false; if (!checkEnd()) done && done(true); return; }
    // Counterattack
    if (f.counter && defender.alive && inRange(defender, attacker)) {
      after(480, () => {
        const ac = centerOf(attacker);
        if (rng() * 100 < f.counter.hit) {
          const cr = applyDamage(attacker, f.counter.dmg);
          if (attacker.team === 'hero') s.stats.taken += cr.dealt; else s.stats.dealt += cr.dealt;
          floater(ac.x, ac.y - 58, '-' + (cr.dealt + cr.absorbed), '#ffb03a', 21);
          log(`${defender.name} counterattacks for ${cr.dealt + cr.absorbed}.`);
          sfx.hurt();
          if (cr.killed) onDeath(attacker, defender);
        } else { floater(ac.x, ac.y - 58, 'MISS', '#cdd8ee', 19); log(`${defender.name}'s counterattack misses.`); }
        s.busy = false;
        if (!checkEnd()) done && done(true);
      });
    } else { s.busy = false; done && done(true); }
  });
}

// --- Abilities -------------------------------------------------------------
function useAbility() {
  const u = s.active;
  if (s.phase !== 'player' || s.busy || !u || u.team !== 'hero' || u.acted) return;
  if (u.cdLeft > 0) { s.hint = `${u.ability} is ready in ${u.cdLeft} turn(s).`; return; }
  if (u.cls === 'knight') { // Shield Wall: instant
    u.shield += 8; u.cdLeft = u.abilityCd; u.acted = true;
    const c = centerOf(u);
    burst(c.x, c.y - 24, ['#7fd4ff', '#ffffff'], 20, 110);
    floater(c.x, c.y - 62, '+8 SHIELD', '#7fd4ff', 22);
    let stunned = 0;
    for (const foe of living(s.units, 'foe')) {
      if (manhattan(u.x, u.y, foe.x, foe.y) === 1) {
        foe.stunned = true; stunned++;
        const fc = centerOf(foe); floater(fc.x, fc.y - 62, 'STUNNED!', '#ffd94d', 20);
      }
    }
    log(`Ser Brann raises Shield Wall${stunned ? ` — ${stunned} foe(s) stunned` : ''}.`);
    sfx.shield(); maybeFinishActivation(); return;
  }
  s.abilityArmed = !s.abilityArmed;
  s.hint = s.abilityArmed
    ? u.cls === 'archer' ? 'Piercing Shot: click a foe at range 2-4.'
      : u.cls === 'mage' ? 'Ember Nova: click a tile within 3 to blast its 3x3.'
      : 'Radiant Mend: click a tile within 3 to heal its 3x3.'
    : `${u.name}: click a blue tile to move, a ringed foe to strike.`;
  sfx.select(); refreshPreview();
}

function castArea(u, tx, ty) {
  const c = tileCenter(tx, ty);
  u.cdLeft = u.abilityCd; u.acted = true; s.abilityArmed = false; s.busy = true;
  const inBlast = (t) => Math.abs(t.x - tx) <= 1 && Math.abs(t.y - ty) <= 1;
  if (u.cls === 'mage') {
    s.projectiles.push({ x1: u.px, y1: u.py - 40, x2: c.x, y2: c.y - 20, k: 0, kind: 'fire' });
    after(330, () => {
      s.shake = 11; sfx.fire();
      burst(c.x, c.y - 18, ['#ff9a3c', '#ffd94d', '#ff5340'], 42, 230);
      let hit = 0;
      for (const foe of living(s.units, 'foe').filter(inBlast)) {
        const r = applyDamage(foe, 7); s.stats.dealt += r.dealt; hit++;
        const fc = centerOf(foe);
        floater(fc.x, fc.y - 58, '-' + (r.dealt + r.absorbed), '#ffb03a', 25);
        if (r.killed) onDeath(foe, u);
      }
      log(`Ilsa's Ember Nova scorches ${hit} foe(s) for 7.`);
      s.busy = false;
      if (!checkEnd()) maybeFinishActivation();
    });
  } else { // cleric Radiant Mend
    sfx.heal();
    burst(c.x, c.y - 24, ['#ffe27a', '#8dff9a', '#ffffff'], 34, 150);
    let healed = 0;
    for (const ally of living(s.units, 'hero').filter(inBlast)) {
      const got = applyHeal(ally, 9);
      if (got > 0) { healed++; const ac = centerOf(ally); floater(ac.x, ac.y - 58, '+' + got, '#8dff9a', 23); }
    }
    for (const foe of living(s.units, 'foe').filter(inBlast)) {
      const r = applyDamage(foe, 4); s.stats.dealt += r.dealt;
      const fc = centerOf(foe); floater(fc.x, fc.y - 58, '-' + (r.dealt + r.absorbed), '#ffe27a', 21);
      if (r.killed) onDeath(foe, u);
    }
    log(`Mother Odde's Radiant Mend restores ${healed} hero(es).`);
    after(450, () => { s.busy = false; if (!checkEnd()) maybeFinishActivation(); });
  }
}

// --- Enemy phase -------------------------------------------------------------
function foeAct(foe) {
  if (s.phase === 'over' || !foe.alive) return;
  const plan = planFoeTurn(s.units, foe);
  const reach = reachableTiles(s.units, foe);
  const path = pathTo(reach, plan.moveTo.x, plan.moveTo.y);
  moveAlong(foe, path, () => {
    after(280, () => {
      if (plan.target && plan.target.alive && inRange(foe, plan.target)) {
        strike(foe, plan.target, {}, () => after(380, advance));
      } else {
        if (plan.moveTo.x !== foe.x || plan.moveTo.y !== foe.y) log(`${foe.name} advances.`);
        after(320, advance);
      }
    });
  });
}

// --- Preview / inspection ----------------------------------------------------
function refreshPreview() {
  s.preview = null;
  const u = s.active, cur = s.cursor;
  s.inspect = (cur && unitAt(s.units, cur.x, cur.y)) || u;
  s.pathPreview = null;
  if (s.phase !== 'player' || !u || u.team !== 'hero' || !cur) return;
  if (!u.moved && s.reach && s.reach.has(cur.x + ',' + cur.y) && !(cur.x === u.x && cur.y === u.y)) {
    s.pathPreview = pathTo(s.reach, cur.x, cur.y);
  }
  const target = unitAt(s.units, cur.x, cur.y);
  if (s.abilityArmed && (u.cls === 'mage' || u.cls === 'cleric')) {
    const inBlast = (t) => Math.abs(t.x - cur.x) <= 1 && Math.abs(t.y - cur.y) <= 1;
    const foes = living(s.units, 'foe').filter(inBlast).length;
    const allies = living(s.units, 'hero').filter(inBlast).length;
    s.preview = u.cls === 'mage'
      ? { title: `EMBER NOVA → ${foes} foe(s) in blast`, lines: ['7 fire damage to every foe in the 3x3.', 'No hit roll. No counterattack.', manhattan(u.x, u.y, cur.x, cur.y) <= 3 ? 'Click to unleash it.' : 'Too far — cast range is 3.'] }
      : { title: `RADIANT MEND → ${allies} hero(es), ${foes} foe(s)`, lines: ['Heal allies in the 3x3 for 9.', 'Smite foes in the 3x3 for 4.', manhattan(u.x, u.y, cur.x, cur.y) <= 3 ? 'Click to cast.' : 'Too far — cast range is 3.'] };
    return;
  }
  if (!target || u.acted) return;
  if (target.team === 'foe') {
    const range = s.abilityArmed && u.cls === 'archer' ? [2, 4] : u.range;
    const d = manhattan(u.x, u.y, target.x, target.y);
    if (d < range[0] || d > range[1]) {
      s.preview = { title: `${target.name} — out of range`, lines: [`${u.name} strikes at range ${range[0]}-${range[1]}; distance is ${d}.`, 'Move closer (blue tiles) or pick another foe.'] };
      return;
    }
    const opts = s.abilityArmed && u.cls === 'archer' ? { bonusDmg: 3, ignoreCover: true } : {};
    const f = forecast(s.units, u, target, opts);
    const lines = [
      `Damage ${f.dmg}   ·   Hit ${f.hit}%${f.cover ? `  (pinewood cover -${f.cover}%)` : ''}${f.highGround ? '  (high ground +1)' : ''}`,
      f.dmg >= target.hp + target.shield ? 'This strike would FELL them!' : `${target.name} would be left at ~${Math.max(0, target.hp - f.dmg)} HP.`,
      f.counter ? `Counterattack: ${f.counter.dmg} dmg at ${f.counter.hit}% hit.` : 'No counterattack — they cannot reach back.',
    ];
    if (s.abilityArmed) lines.push('Piercing Shot: ignores cover, poisons for 2 turns.');
    s.preview = { title: `${u.name}  →  ${target.name} (${target.title})`, lines };
  } else if (u.cls === 'cleric' && target !== u && manhattan(u.x, u.y, target.x, target.y) <= 2) {
    s.preview = { title: `Heal ${target.name}`, lines: [`Restore 8 HP (${target.hp} → ${Math.min(target.maxHp, target.hp + 8)}).`, 'Or press Q for Radiant Mend (area heal).'] };
  }
}

// --- Player actions ------------------------------------------------------------
function clickTile(tile) {
  if (s.phase !== 'player' || s.busy || !tile) return;
  const u = s.active;
  if (!u || u.team !== 'hero') return;
  s.cursor = tile;
  const target = unitAt(s.units, tile.x, tile.y);
  if (s.abilityArmed) {
    if (u.cls === 'archer' && target && target.team === 'foe' && inRange(u, target, [2, 4])) {
      u.cdLeft = u.abilityCd; u.acted = true; s.abilityArmed = false;
      strike(u, target, { bonusDmg: 3, ignoreCover: true, poison: 2 }, () => maybeFinishActivation());
      return;
    }
    if ((u.cls === 'mage' || u.cls === 'cleric') && manhattan(u.x, u.y, tile.x, tile.y) <= 3) {
      castArea(u, tile.x, tile.y); return;
    }
    s.hint = 'That target is not valid for ' + u.ability + '. Esc to cancel.';
    refreshPreview(); return;
  }
  if (target && target.team === 'foe' && !u.acted && inRange(u, target)) {
    u.acted = true;
    strike(u, target, {}, () => maybeFinishActivation());
    return;
  }
  if (target && target.team === 'hero' && u.cls === 'cleric' && target !== u && !u.acted
      && manhattan(u.x, u.y, target.x, target.y) <= 2) {
    u.acted = true; s.busy = true; sfx.heal();
    const got = applyHeal(target, 8);
    const c = centerOf(target);
    burst(c.x, c.y - 26, ['#8dff9a', '#ffffff'], 16, 90);
    floater(c.x, c.y - 58, '+' + got, '#8dff9a', 24);
    log(`Mother Odde heals ${target.name} for ${got}.`);
    after(500, () => { s.busy = false; maybeFinishActivation(); });
    return;
  }
  if (!u.moved && s.reach && s.reach.has(tile.x + ',' + tile.y) && !(tile.x === u.x && tile.y === u.y)) {
    const path = pathTo(s.reach, tile.x, tile.y);
    const terr = terrainAt(tile.x, tile.y);
    moveAlong(u, path, () => {
      log(`${u.name} moves to the ${terr.name.toLowerCase()}.`);
      s.cursor = { x: u.x, y: u.y };
      maybeFinishActivation();
    });
    return;
  }
  if (target && target.team === 'hero' && target !== u) {
    s.hint = `Initiative: it is ${u.name}'s turn — ${target.name} acts later in the order.`;
  } else if (target && target.team === 'foe') {
    s.hint = `${target.name} is out of ${u.name}'s range (${u.range[0]}-${u.range[1]}). Move first!`;
  }
  refreshPreview();
}

function endTurn() {
  if (s.phase !== 'player' || s.busy || !s.active) return;
  log(`${s.active.name} ends their turn.`);
  s.abilityArmed = false;
  advance();
}

attachInput(canvas, {
  onHover(tile) { if (tile && !SHOT) { s.cursor = tile; refreshPreview(); } },
  onClick(tile, px, py) {
    if (SHOT) return;
    for (const b of s.buttons) {
      if (px >= b.x && px <= b.x + b.w && py >= b.y && py <= b.y + b.h) {
        if (b.id === 'ability') useAbility();
        else if (b.id === 'end') endTurn();
        else if (b.id === 'restart') reset((Math.random() * 1e9) | 0);
        return;
      }
    }
    clickTile(tile);
  },
  onCursor(dx, dy) {
    if (!s.cursor) s.cursor = { x: 0, y: 0 };
    s.cursor = { x: Math.max(0, Math.min(COLS - 1, s.cursor.x + dx)),
                 y: Math.max(0, Math.min(ROWS - 1, s.cursor.y + dy)) };
    refreshPreview();
  },
  onConfirm() { clickTile(s.cursor); },
  onCancel() { s.abilityArmed = false; refreshPreview(); },
  onEndTurn: endTurn,
  onAbility: useAbility,
  onMute() { s.muted = sfx.toggleMute(); },
  onRestart() { if (!SHOT) reset((Math.random() * 1e9) | 0); },
});

// --- Main loop -----------------------------------------------------------------
let last = performance.now();
function frame(now) {
  const dt = Math.min(50, now - last); last = now;
  s.time = now;
  const due = timers.filter(t => now >= t.at);
  timers = timers.filter(t => now < t.at);
  for (const t of due) t.fn(); // callbacks may schedule new timers safely
  for (const u of s.units) {
    if (u.flash > 0) u.flash = Math.max(0, u.flash - dt / 260);
    if (u.animPath && u.animPath.length) {
      const goal = u.animPath[0];
      const dx = goal.x - u.px, dy = goal.y - u.py, dist = Math.hypot(dx, dy);
      const step = 430 * dt / 1000;
      if (dist <= step) { u.px = goal.x; u.py = goal.y; u.animPath.shift();
        if (!u.animPath.length && u.onArrive) { const f = u.onArrive; u.onArrive = null; f(); } }
      else { u.px += dx / dist * step; u.py += dy / dist * step; }
    }
  }
  for (const f of s.floaters) f.age += dt;
  s.floaters = s.floaters.filter(f => f.age < f.life);
  for (const p of s.particles) { p.age += dt; p.x += p.vx * dt / 1000; p.y += p.vy * dt / 1000; p.vy += 260 * dt / 1000; }
  s.particles = s.particles.filter(p => p.age < p.life);
  for (const p of s.projectiles) p.k += dt / 330;
  s.projectiles = s.projectiles.filter(p => p.k < 1);
  if (s.shake > 0) s.shake = Math.max(0, s.shake - dt / 28);
  if (s.banner && now > s.banner.until) s.banner = null;
  draw(ctx, s);
  requestAnimationFrame(frame);
}

reset(seed);
if (SHOT) {
  timers = [];
  setupShot(s, SHOT, { log, floater, burst, refreshPreview });
  s.time = 1400;
  draw(ctx, s);
} else {
  requestAnimationFrame(frame);
}
window.__bannerfall = s;
