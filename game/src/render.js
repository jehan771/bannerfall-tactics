// Rendering: the vale, its units, highlights, sidebar HUD and overlays.
// Pure drawing from state — all rules live in main.js / map.js / ai.js.
import { W, H, COLS, ROWS, TILE_W, TILE_H, BOARD_X, BOARD_Y, SIDE_X, SIDE_W, tileCenter } from './config.js';
import { terrainChar, terrainAt, attackTiles } from './map.js';
import { statusBadges, living } from './units.js';

const SERIF = 'Georgia, "Times New Roman", serif';
const SANS = '"Segoe UI", system-ui, sans-serif';
const hash = (x, y, i) => { let n = (x * 374761393 + y * 668265263 + i * 2246822519) >>> 0; n = (n ^ (n >> 13)) * 1274126177 >>> 0; return ((n ^ (n >> 16)) >>> 0) / 4294967295; };

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
function text(ctx, s, x, y, font, color, align = 'left') {
  ctx.font = font; ctx.fillStyle = color; ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.fillText(s, x, y);
}
function outlined(ctx, s, x, y, font, color, align = 'center') {
  ctx.font = font; ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(20,16,8,0.85)'; ctx.strokeText(s, x, y);
  ctx.fillStyle = color; ctx.fillText(s, x, y);
}

export function draw(ctx, s) {
  const t = s.time;
  ctx.save();
  if (s.shake > 0) ctx.translate((hash(t | 0, 3, 1) - 0.5) * s.shake, (hash(7, t | 0, 2) - 0.5) * s.shake);
  drawBackdrop(ctx);
  drawTopBar(ctx, s);
  drawBoard(ctx, s, t);
  drawSidebar(ctx, s, t);
  drawBottomBar(ctx, s);
  drawFloaters(ctx, s);
  if (s.banner) drawBanner(ctx, s);
  if (s.phase === 'over') { drawEndOverlay(ctx, s); drawParticles(ctx, s); }
  ctx.restore();
}

function drawBackdrop(ctx) {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#1c2438'); g.addColorStop(0.55, '#141b2c'); g.addColorStop(1, '#0d1220');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  for (let i = 0; i < 90; i++) { // faint stars / dust
    ctx.fillStyle = `rgba(255,240,200,${0.05 + hash(i, 9, 1) * 0.12})`;
    ctx.beginPath(); ctx.arc(hash(i, 1, 2) * W, hash(i, 2, 3) * 90, 1.3, 0, 7); ctx.fill();
  }
}

function drawTopBar(ctx, s) {
  // Banner flag glyph
  ctx.fillStyle = '#c9a24b'; ctx.fillRect(30, 18, 4, 52);
  ctx.beginPath(); ctx.moveTo(34, 20); ctx.lineTo(72, 28); ctx.lineTo(34, 38); ctx.closePath();
  ctx.fillStyle = '#b83a3a'; ctx.fill();
  text(ctx, 'BANNERFALL VALE', 86, 34, `bold 34px ${SERIF}`, '#f3d98b');
  text(ctx, 'Turn-based tactics · hold the bridges, break the raiders', 88, 62, `14px ${SANS}`, '#a9b6d3');
  const foesLeft = living(s.units, 'foe').length;
  // Objective pill
  rr(ctx, 560, 18, 430, 54, 12); ctx.fillStyle = 'rgba(184,58,58,0.18)'; ctx.fill();
  ctx.strokeStyle = '#b83a3a'; ctx.lineWidth = 1.5; ctx.stroke();
  text(ctx, 'OBJECTIVE', 578, 34, `bold 12px ${SANS}`, '#ff9d8a');
  text(ctx, `Defeat all foes — ${foesLeft} still standing`, 578, 56, `bold 19px ${SANS}`, '#ffe9e2');
  // Round pill
  rr(ctx, 1006, 18, 246, 54, 12); ctx.fillStyle = 'rgba(201,162,75,0.14)'; ctx.fill();
  ctx.strokeStyle = '#c9a24b'; ctx.stroke();
  text(ctx, `ROUND ${s.round}`, 1129, 36, `bold 22px ${SERIF}`, '#f3d98b', 'center');
  text(ctx, s.phase === 'enemy' ? 'Enemy phase' : s.phase === 'over' ? 'Battle over' : 'Your move', 1129, 59, `13px ${SANS}`, '#cdd8ee', 'center');
}

function drawBoard(ctx, s, t) {
  // Wooden frame
  rr(ctx, BOARD_X - 12, BOARD_Y - 12, COLS * TILE_W + 24, ROWS * TILE_H + 24, 14);
  ctx.fillStyle = '#4a3421'; ctx.fill(); ctx.strokeStyle = '#c9a24b'; ctx.lineWidth = 2; ctx.stroke();
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) drawTile(ctx, x, y, t);
  drawHighlights(ctx, s, t);
  // Units back-to-front
  const sorted = [...s.units].filter(u => u.alive).sort((a, b) => a.py - b.py);
  for (const u of sorted) drawUnit(ctx, u, s, t);
  drawProjectiles(ctx, s);
  drawParticles(ctx, s);
  // Cursor brackets
  if (s.cursor && s.phase === 'player') {
    const x = BOARD_X + s.cursor.x * TILE_W, y = BOARD_Y + s.cursor.y * TILE_H, L = 14;
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3;
    for (const [cx, cy, dx, dy] of [[x + 3, y + 3, 1, 1], [x + TILE_W - 3, y + 3, -1, 1], [x + 3, y + TILE_H - 3, 1, -1], [x + TILE_W - 3, y + TILE_H - 3, -1, -1]]) {
      ctx.beginPath(); ctx.moveTo(cx + dx * L, cy); ctx.lineTo(cx, cy); ctx.lineTo(cx, cy + dy * L); ctx.stroke();
    }
  }
}

function drawTile(ctx, x, y, t) {
  const px = BOARD_X + x * TILE_W, py = BOARD_Y + y * TILE_H, ch = terrainChar(x, y);
  const checker = (x + y) % 2 === 0;
  if (ch === '~') {
    const g = ctx.createLinearGradient(px, py, px, py + TILE_H);
    g.addColorStop(0, '#2b6ea8'); g.addColorStop(1, '#1d4e7d');
    ctx.fillStyle = g; ctx.fillRect(px, py, TILE_W, TILE_H);
    ctx.strokeStyle = 'rgba(190,230,255,0.55)'; ctx.lineWidth = 2;
    for (let i = 0; i < 3; i++) {
      const wy = py + 14 + i * 18, off = Math.sin(t / 500 + x + i * 2) * 5;
      ctx.beginPath(); ctx.arc(px + 18 + off, wy, 8, Math.PI * 0.15, Math.PI * 0.85); ctx.stroke();
      ctx.beginPath(); ctx.arc(px + 50 - off, wy + 4, 8, Math.PI * 0.15, Math.PI * 0.85); ctx.stroke();
    }
  } else if (ch === '=') {
    ctx.fillStyle = '#2b6ea8'; ctx.fillRect(px, py, TILE_W, TILE_H);
    ctx.fillStyle = '#8a6238'; ctx.fillRect(px, py + 6, TILE_W, TILE_H - 12);
    ctx.fillStyle = '#a1763f';
    for (let i = 0; i < 5; i++) ctx.fillRect(px + 4 + i * 15, py + 9, 11, TILE_H - 18);
    ctx.fillStyle = '#5d3f22'; ctx.fillRect(px, py + 4, TILE_W, 5); ctx.fillRect(px, py + TILE_H - 9, TILE_W, 5);
  } else {
    ctx.fillStyle = checker ? '#5d9448' : '#548a41';
    if (ch === 'F') ctx.fillStyle = checker ? '#3f7038' : '#38652f';
    if (ch === 'H') ctx.fillStyle = checker ? '#8aa653' : '#7f9c4c';
    ctx.fillRect(px, py, TILE_W, TILE_H);
    // speckles + grass blades + flowers
    for (let i = 0; i < 7; i++) {
      const gx = px + 6 + hash(x, y, i) * (TILE_W - 12), gy = py + 6 + hash(y, x, i + 9) * (TILE_H - 12);
      ctx.strokeStyle = 'rgba(30,70,25,0.5)'; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(gx, gy); ctx.lineTo(gx - 2, gy - 6); ctx.moveTo(gx + 3, gy); ctx.lineTo(gx + 5, gy - 7); ctx.stroke();
      if (hash(x, y, i + 30) > 0.86) {
        ctx.fillStyle = ['#ffd94d', '#ff9db0', '#ffffff'][i % 3];
        ctx.beginPath(); ctx.arc(gx + 8, gy - 3, 2.4, 0, 7); ctx.fill();
      }
    }
    if (ch === 'H') {
      ctx.fillStyle = '#a98f57';
      ctx.beginPath(); ctx.ellipse(px + TILE_W / 2, py + TILE_H - 12, 30, 13, 0, Math.PI, 0); ctx.fill();
      ctx.fillStyle = '#bfa468';
      ctx.beginPath(); ctx.ellipse(px + TILE_W / 2, py + TILE_H - 18, 21, 10, 0, Math.PI, 0); ctx.fill();
      ctx.strokeStyle = 'rgba(255,244,200,0.9)'; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.moveTo(px + TILE_W / 2 - 8, py + 16); ctx.lineTo(px + TILE_W / 2, py + 9); ctx.lineTo(px + TILE_W / 2 + 8, py + 16); ctx.stroke();
    }
    if (ch === 'F') {
      for (const [ox, oy, sc] of [[16, 40, 0.8], [38, 30, 1.05], [58, 44, 0.85]]) {
        const tx = px + ox, ty = py + oy;
        ctx.fillStyle = '#5d3f22'; ctx.fillRect(tx - 2.5, ty, 5, 9);
        for (let k = 0; k < 3; k++) {
          ctx.fillStyle = ['#24512c', '#2c6234', '#357540'][k];
          const wdt = (15 - k * 3.5) * sc, top = ty - 6 - k * 10 * sc;
          ctx.beginPath(); ctx.moveTo(tx - wdt, top + 12 * sc); ctx.lineTo(tx, top - 8 * sc); ctx.lineTo(tx + wdt, top + 12 * sc); ctx.closePath(); ctx.fill();
        }
      }
    }
  }
  ctx.strokeStyle = 'rgba(20,40,18,0.28)'; ctx.lineWidth = 1;
  ctx.strokeRect(px + 0.5, py + 0.5, TILE_W - 1, TILE_H - 1);
}

function drawHighlights(ctx, s, t) {
  const a = s.active;
  if (!a || !a.alive || s.phase !== 'player') return;
  const pulse = 0.75 + Math.sin(t / 280) * 0.25;
  if (!a.moved && s.reach) {
    for (const tile of s.reach.values()) {
      if (tile.x === a.x && tile.y === a.y) continue;
      const px = BOARD_X + tile.x * TILE_W, py = BOARD_Y + tile.y * TILE_H;
      ctx.fillStyle = `rgba(60,140,255,${0.44 * pulse})`; ctx.fillRect(px + 2, py + 2, TILE_W - 4, TILE_H - 4);
      ctx.fillStyle = 'rgba(220,240,255,0.85)'; ctx.beginPath(); ctx.arc(px + TILE_W / 2, py + TILE_H / 2, 3.5, 0, 7); ctx.fill();
      ctx.strokeStyle = 'rgba(150,205,255,0.85)'; ctx.lineWidth = 1.5; ctx.strokeRect(px + 2, py + 2, TILE_W - 4, TILE_H - 4);
    }
  }
  if (!a.acted) {
    const range = s.abilityArmed && a.cls === 'archer' ? [2, 4] : a.range;
    for (const tile of attackTiles(a, range)) {
      const px = BOARD_X + tile.x * TILE_W, py = BOARD_Y + tile.y * TILE_H;
      ctx.strokeStyle = `rgba(255,90,70,${0.45 * pulse})`; ctx.lineWidth = 2;
      ctx.strokeRect(px + 4, py + 4, TILE_W - 8, TILE_H - 8);
    }
    // Crosshairs on strikeable foes (or allies for the cleric's mend)
    for (const u of s.units) {
      if (!u.alive || u === a) continue;
      const d = Math.abs(u.x - a.x) + Math.abs(u.y - a.y);
      const foeOk = u.team === 'foe' && d >= range[0] && d <= range[1];
      const healOk = a.cls === 'cleric' && u.team === 'hero' && d <= 2;
      if (!foeOk && !healOk) continue;
      const c = tileCenter(u.x, u.y);
      ctx.strokeStyle = healOk && !foeOk ? '#8dff9a' : '#ff5340'; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.arc(c.x, c.y - 6, 25 + Math.sin(t / 200) * 2, 0, 7); ctx.stroke();
      for (const [dx, dy] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) {
        ctx.beginPath();
        ctx.moveTo(c.x + dx * 29, c.y - 6 + dy * 29); ctx.lineTo(c.x + dx * 36, c.y - 6 + dy * 36); ctx.stroke();
      }
    }
  }
  // Path preview dots to the hovered destination
  if (s.pathPreview && s.pathPreview.length > 1) {
    ctx.fillStyle = '#ffffff';
    for (const p of s.pathPreview.slice(1)) {
      const c = tileCenter(p.x, p.y);
      ctx.beginPath(); ctx.arc(c.x, c.y, 5, 0, 7); ctx.fill();
      ctx.strokeStyle = '#2b6ea8'; ctx.lineWidth = 2; ctx.stroke();
    }
  }
  // AoE footprint while an area ability is armed
  if (s.abilityArmed && (a.cls === 'mage' || a.cls === 'cleric') && s.cursor) {
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const x = s.cursor.x + dx, y = s.cursor.y + dy;
      if (x < 0 || y < 0 || x >= COLS || y >= ROWS) continue;
      const px = BOARD_X + x * TILE_W, py = BOARD_Y + y * TILE_H;
      ctx.fillStyle = a.cls === 'mage' ? 'rgba(255,120,40,0.38)' : 'rgba(255,220,90,0.34)';
      ctx.fillRect(px + 2, py + 2, TILE_W - 4, TILE_H - 4);
      ctx.strokeStyle = a.cls === 'mage' ? '#ff9a3c' : '#ffe27a'; ctx.lineWidth = 2;
      ctx.strokeRect(px + 2, py + 2, TILE_W - 4, TILE_H - 4);
    }
  }
}

const SKIN = { knight: '#f2c79b', archer: '#e8b088', mage: '#f6d3ae', cleric: '#c98d64',
  goblin: '#8fbf5a', slinger: '#9cc964', orc: '#6d9e57', shaman: '#7fae62', brute: '#a8a06a' };
const SCALE = { brute: 1.28, goblin: 0.86, slinger: 0.86 };

function drawUnit(ctx, u, s, t) {
  const sc = SCALE[u.cls] || 1;
  const bob = Math.sin(t / 420 + u.bobSeed * 9) * 1.6;
  const cx = u.px, baseY = u.py + 22;
  const done = u.team === 'hero' && u.acted && s.active !== u;
  ctx.save();
  if (done) ctx.globalAlpha = 0.62;
  // Team ring + active pulse
  ctx.beginPath(); ctx.ellipse(cx, baseY + 2, 27 * sc, 10 * sc, 0, 0, 7);
  ctx.fillStyle = 'rgba(0,0,0,0.28)'; ctx.fill();
  ctx.lineWidth = 3; ctx.strokeStyle = u.team === 'hero' ? '#57b6ff' : '#ff6a55'; ctx.stroke();
  if (s.active === u) {
    ctx.beginPath(); ctx.ellipse(cx, baseY + 2, 33 * sc + Math.sin(t / 220) * 3, 13 * sc, 0, 0, 7);
    ctx.strokeStyle = '#ffd94d'; ctx.lineWidth = 3.5; ctx.stroke();
    const ay = u.py - 52 * sc + Math.sin(t / 240) * 4;
    ctx.fillStyle = '#ffd94d';
    ctx.beginPath(); ctx.moveTo(cx - 9, ay); ctx.lineTo(cx + 9, ay); ctx.lineTo(cx, ay + 12); ctx.closePath(); ctx.fill();
  }
  ctx.translate(cx, baseY + bob); ctx.scale(sc * u.facing, sc);
  // Cloak / body
  ctx.fillStyle = u.color;
  ctx.beginPath();
  ctx.moveTo(-15, 0); ctx.quadraticCurveTo(-17, -26, -9, -34); ctx.lineTo(9, -34);
  ctx.quadraticCurveTo(17, -26, 15, 0); ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(0,0,0,0.22)'; ctx.fillRect(-15, -6, 30, 6);
  ctx.fillStyle = u.accent; ctx.fillRect(-9, -34, 18, 5); // collar / trim
  ctx.fillStyle = '#3a2a18'; ctx.fillRect(-11, -16, 22, 4); // belt
  ctx.fillStyle = '#c9a24b'; ctx.fillRect(-3, -16, 6, 4);
  if (u.cls === 'knight') { // breastplate + shield
    ctx.fillStyle = '#b9c8de'; rr(ctx, -8, -33, 16, 17, 5); ctx.fill();
    ctx.fillStyle = '#2c4a7d'; ctx.beginPath();
    ctx.moveTo(-24, -31); ctx.lineTo(-11, -31); ctx.lineTo(-11, -13); ctx.quadraticCurveTo(-17.5, -5, -24, -13); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#f3d98b'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = '#f3d98b'; ctx.fillRect(-18.5, -29, 2.6, 14); ctx.fillRect(-22, -24, 9.5, 2.6);
  }
  if (u.cls === 'brute') { ctx.fillStyle = '#cbb27f'; ctx.beginPath(); ctx.ellipse(0, -18, 11, 13, 0, 0, 7); ctx.fill(); }
  // Head
  const hy = -44;
  if (['goblin', 'slinger', 'orc', 'shaman'].includes(u.cls)) { // pointed ears
    ctx.fillStyle = SKIN[u.cls];
    for (const d of [-1, 1]) {
      ctx.beginPath(); ctx.moveTo(d * 9, hy - 2); ctx.lineTo(d * 20, hy - 9); ctx.lineTo(d * 10, hy + 5); ctx.closePath(); ctx.fill();
    }
  }
  ctx.fillStyle = SKIN[u.cls] || '#f2c79b';
  ctx.beginPath(); ctx.arc(0, hy, 11.5, 0, 7); ctx.fill();
  // Eyes + mouth / fangs
  ctx.fillStyle = '#20180e';
  ctx.beginPath(); ctx.arc(-4, hy - 1, 1.7, 0, 7); ctx.arc(4.5, hy - 1, 1.7, 0, 7); ctx.fill();
  if (u.team === 'foe') {
    ctx.fillStyle = '#fff8e8';
    for (const d of [-4, 4]) { ctx.beginPath(); ctx.moveTo(d - 2, hy + 6); ctx.lineTo(d, hy + 1.5); ctx.lineTo(d + 2, hy + 6); ctx.closePath(); ctx.fill(); }
  } else {
    ctx.strokeStyle = '#8a5a3b'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.arc(0.5, hy + 3.5, 3.6, Math.PI * 0.15, Math.PI * 0.85); ctx.stroke();
  }
  drawHeadgear(ctx, u, hy);
  drawWeapon(ctx, u, t);
  if (u.flash > 0) { ctx.globalAlpha = u.flash * 0.75; ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(0, -26, 26, 0, 7); ctx.fill(); ctx.globalAlpha = done ? 0.62 : 1; }
  ctx.restore();
  // Shield bubble
  if (u.shield > 0) {
    ctx.beginPath(); ctx.arc(cx, u.py - 12, 34 * sc, 0, 7);
    ctx.strokeStyle = 'rgba(127,212,255,0.85)'; ctx.lineWidth = 2.5; ctx.stroke();
    ctx.fillStyle = 'rgba(127,212,255,0.10)'; ctx.fill();
  }
  // HP bar + name
  const bw = 48, bx = cx - bw / 2, by = u.py - 66 * sc;
  rr(ctx, bx - 1.5, by - 1.5, bw + 3, 10, 4); ctx.fillStyle = 'rgba(12,14,20,0.82)'; ctx.fill();
  const frac = u.hp / u.maxHp;
  rr(ctx, bx, by, bw * frac, 7, 3);
  ctx.fillStyle = u.team === 'hero' ? (frac > 0.35 ? '#5ad66e' : '#ffb03a') : (frac > 0.35 ? '#ff7a5c' : '#ff3b30');
  ctx.fill();
  if (u.shield > 0) { rr(ctx, bx + bw * frac, by, Math.min(bw * (1 - frac), u.shield * 1.6), 7, 3); ctx.fillStyle = '#7fd4ff'; ctx.fill(); }
  outlined(ctx, `${u.name.split(' ')[0]} ${u.hp}`, cx, by - 9, `bold 11px ${SANS}`, u.team === 'hero' ? '#dff1ff' : '#ffe0d6');
  // Status pips
  let pipX = cx - 16;
  if (u.poison > 0) { ctx.fillStyle = '#9be15d'; ctx.beginPath(); ctx.arc(pipX, by + 16, 6, 0, 7); ctx.fill();
    text(ctx, 'P', pipX, by + 16.5, `bold 9px ${SANS}`, '#17300c', 'center'); pipX += 15; }
  if (u.stunned) { outlined(ctx, '✦✦', pipX + 6, by + 16, `bold 12px ${SANS}`, '#ffd94d'); }
}

function drawHeadgear(ctx, u, hy) {
  if (u.cls === 'knight') {
    ctx.fillStyle = '#8fa3c0'; ctx.beginPath(); ctx.arc(0, hy - 2, 12.5, Math.PI, 0); ctx.fill();
    ctx.fillRect(-12.5, hy - 4, 25, 4);
    ctx.fillStyle = '#b83a3a'; ctx.beginPath();
    ctx.moveTo(-2, hy - 14); ctx.quadraticCurveTo(10, hy - 20, 13, hy - 10); ctx.quadraticCurveTo(5, hy - 12, -2, hy - 10); ctx.closePath(); ctx.fill();
  } else if (u.cls === 'archer') {
    ctx.fillStyle = '#1f6b46'; ctx.beginPath(); ctx.arc(0, hy - 1, 13, Math.PI * 0.95, Math.PI * 2.05); ctx.fill();
    ctx.beginPath(); ctx.moveTo(-13, hy - 1); ctx.lineTo(0, hy - 19); ctx.lineTo(13, hy - 1); ctx.closePath(); ctx.fill();
  } else if (u.cls === 'mage') {
    ctx.fillStyle = '#5b339e'; ctx.beginPath();
    ctx.moveTo(-13, hy - 6); ctx.lineTo(3, hy - 34); ctx.quadraticCurveTo(9, hy - 20, 13, hy - 6); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#4a2885'; ctx.beginPath(); ctx.ellipse(0, hy - 6, 15, 4, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#ffd94d'; text(ctx, '★', 1, hy - 18, '11px sans-serif', '#ffd94d', 'center');
  } else if (u.cls === 'cleric') {
    ctx.strokeStyle = '#c9a24b'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(0, hy - 7, 11, Math.PI * 1.05, Math.PI * 1.95); ctx.stroke();
    ctx.fillStyle = '#fff3cf'; ctx.beginPath(); ctx.arc(0, hy - 17, 3.4, 0, 7); ctx.fill();
    ctx.fillStyle = '#5a4632'; ctx.beginPath(); ctx.arc(-10, hy + 4, 4.5, 0, 7); ctx.arc(10, hy + 4, 4.5, 0, 7); ctx.fill();
  } else if (u.cls === 'shaman') {
    ctx.strokeStyle = '#e8dcc0'; ctx.lineWidth = 3.5;
    for (const d of [-1, 1]) { ctx.beginPath(); ctx.arc(d * 9, hy - 10, 7, d > 0 ? -0.4 : Math.PI - 1.2, d > 0 ? 1.6 : Math.PI + 0.8); ctx.stroke(); }
    ctx.fillStyle = '#7a2d4a'; ctx.fillRect(-11, hy - 13, 22, 6);
    ctx.fillStyle = '#ffd94d'; ctx.beginPath(); ctx.arc(0, hy - 10, 3, 0, 7); ctx.fill();
  } else if (u.cls === 'brute') {
    ctx.fillStyle = '#e8dcc0';
    for (const d of [-1, 1]) { ctx.beginPath(); ctx.moveTo(d * 10, hy - 6); ctx.lineTo(d * 19, hy - 16); ctx.lineTo(d * 13, hy - 2); ctx.closePath(); ctx.fill(); }
    ctx.fillStyle = '#3a2a18'; ctx.fillRect(-11, hy - 14, 22, 5);
  } else { // goblin / orc hair tuft + headband
    ctx.fillStyle = u.cls === 'orc' ? '#2c2c34' : '#6b4a2a';
    ctx.beginPath(); ctx.arc(0, hy - 8, 10, Math.PI, 0); ctx.fill();
    ctx.fillStyle = '#8a3324'; ctx.fillRect(-11, hy - 10, 22, 4);
  }
}

function drawWeapon(ctx, u, t) {
  ctx.save(); ctx.translate(15, -26);
  if (u.cls === 'knight' || u.cls === 'orc') {
    ctx.rotate(-0.38); ctx.fillStyle = '#c3d2e6'; ctx.fillRect(-2, -24, 4.5, 20);
    ctx.beginPath(); ctx.moveTo(-2, -24); ctx.lineTo(0.2, -30); ctx.lineTo(2.5, -24); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#c9a24b'; ctx.fillRect(-6, -5, 12, 3.5);
    ctx.fillStyle = '#5d3f22'; ctx.fillRect(-1.8, -2, 3.6, 8);
  } else if (u.cls === 'archer') {
    ctx.strokeStyle = '#7a4a26'; ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.arc(2, -8, 19, -1.25, 1.25); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(8, -26); ctx.lineTo(8, 10); ctx.stroke();
    ctx.strokeStyle = '#dfe7f2'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(-8, -8); ctx.lineTo(14, -8); ctx.stroke();
  } else if (u.cls === 'mage' || u.cls === 'shaman') {
    ctx.strokeStyle = '#5d3f22'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(0, 6); ctx.lineTo(3, -34); ctx.stroke();
    const glow = 0.75 + Math.sin(t / 300) * 0.25;
    ctx.fillStyle = u.cls === 'mage' ? `rgba(255,150,60,${glow})` : `rgba(220,90,200,${glow})`;
    ctx.beginPath(); ctx.arc(3.5, -39, 7, 0, 7); ctx.fill();
    ctx.fillStyle = '#fff2d8'; ctx.beginPath(); ctx.arc(3.5, -39, 3, 0, 7); ctx.fill();
  } else if (u.cls === 'cleric') {
    ctx.strokeStyle = '#8a6238'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(0, 6); ctx.lineTo(2, -22); ctx.stroke();
    ctx.fillStyle = '#e8b93c'; ctx.beginPath(); ctx.arc(2.5, -28, 7.5, 0, 7); ctx.fill();
    ctx.fillStyle = '#fff3cf'; ctx.fillRect(1, -33, 3, 10); ctx.fillRect(-2.5, -29.5, 10, 3);
  } else if (u.cls === 'brute') {
    ctx.rotate(0.5); ctx.fillStyle = '#7a4a26'; ctx.fillRect(-3, -34, 7, 36);
    ctx.fillStyle = '#96622f'; ctx.beginPath(); ctx.ellipse(0.5, -36, 8, 11, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#c9c9c9'; for (const yy of [-42, -34, -26]) { ctx.beginPath(); ctx.arc(7, yy, 2.2, 0, 7); ctx.fill(); }
  } else { // dagger / sling stones
    ctx.rotate(-0.9); ctx.fillStyle = '#dfe7f2'; ctx.fillRect(-1.8, -20, 3.6, 17);
    ctx.fillStyle = '#5d3f22'; ctx.fillRect(-1.6, -3, 3.2, 7);
  }
  ctx.restore();
}

function drawProjectiles(ctx, s) {
  for (const p of s.projectiles) {
    const x = p.x1 + (p.x2 - p.x1) * p.k, y = p.y1 + (p.y2 - p.y1) * p.k - Math.sin(p.k * Math.PI) * 34;
    if (p.kind === 'arrow') {
      const ang = Math.atan2(p.y2 - p.y1, p.x2 - p.x1);
      ctx.save(); ctx.translate(x, y); ctx.rotate(ang);
      ctx.strokeStyle = '#f2e2c4'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(-16, 0); ctx.lineTo(14, 0); ctx.stroke();
      ctx.fillStyle = '#dfe7f2'; ctx.beginPath(); ctx.moveTo(14, -4); ctx.lineTo(22, 0); ctx.lineTo(14, 4); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#ff6a55'; ctx.fillRect(-17, -4, 6, 8);
      ctx.restore();
    } else {
      const col = p.kind === 'heal' ? '120,255,150' : p.kind === 'hex' ? '230,110,220' : '255,150,60';
      const g = ctx.createRadialGradient(x, y, 1, x, y, 27);
      g.addColorStop(0, `rgba(255,255,240,0.95)`); g.addColorStop(0.4, `rgba(${col},0.85)`); g.addColorStop(1, `rgba(${col},0)`);
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, 27, 0, 7); ctx.fill();
    }
  }
}

function drawParticles(ctx, s) {
  for (const p of s.particles) {
    ctx.globalAlpha = Math.max(0, 1 - p.age / p.life);
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 7); ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawFloaters(ctx, s) {
  for (const f of s.floaters) {
    const k = f.age / f.life;
    ctx.globalAlpha = k < 0.75 ? 1 : 1 - (k - 0.75) / 0.25;
    outlined(ctx, f.text, f.x, f.y - k * 44, `bold ${f.size || 24}px ${SANS}`, f.color);
  }
  ctx.globalAlpha = 1;
}

function panel(ctx, x, y, w, h, title) {
  rr(ctx, x, y, w, h, 12); ctx.fillStyle = 'rgba(24,32,52,0.92)'; ctx.fill();
  ctx.strokeStyle = 'rgba(201,162,75,0.55)'; ctx.lineWidth = 1.5; ctx.stroke();
  if (title) text(ctx, title, x + 14, y + 16, `bold 12px ${SANS}`, '#c9a24b');
}

function drawSidebar(ctx, s, t) {
  s.buttons = [];
  panel(ctx, SIDE_X, BOARD_Y - 12, SIDE_W, ROWS * TILE_H + 24, null);
  const X = SIDE_X + 16, Wd = SIDE_W - 32;
  // --- Turn order chips (initiative, active highlighted) ---
  text(ctx, 'TURN ORDER  ·  fastest first', X, BOARD_Y + 4, `bold 12px ${SANS}`, '#c9a24b');
  const order = s.order.filter(u => u.alive);
  const chipW = Math.min(40, (Wd - (order.length - 1) * 4) / Math.max(1, order.length));
  order.forEach((u, i) => {
    const cx = X + i * (chipW + 4), cy = BOARD_Y + 16;
    const isActive = u === s.active, isDone = s.order.indexOf(u) < s.turnIdx;
    rr(ctx, cx, cy, chipW, 52, 8);
    ctx.fillStyle = isActive ? 'rgba(255,217,77,0.25)' : 'rgba(255,255,255,0.06)'; ctx.fill();
    ctx.strokeStyle = isActive ? '#ffd94d' : u.team === 'hero' ? '#57b6ff' : '#ff6a55';
    ctx.lineWidth = isActive ? 3 : 1.8; ctx.stroke();
    if (isDone) ctx.globalAlpha = 0.45;
    ctx.fillStyle = u.color; ctx.beginPath(); ctx.arc(cx + chipW / 2, cy + 17, 11, 0, 7); ctx.fill();
    ctx.fillStyle = SKIN[u.cls] || '#f2c79b'; ctx.beginPath(); ctx.arc(cx + chipW / 2, cy + 15, 7, 0, 7); ctx.fill();
    text(ctx, u.name[0], cx + chipW / 2, cy + 15.5, `bold 10px ${SANS}`, '#20180e', 'center');
    rr(ctx, cx + 4, cy + 36, chipW - 8, 6, 3); ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fill();
    rr(ctx, cx + 4, cy + 36, (chipW - 8) * (u.hp / u.maxHp), 6, 3);
    ctx.fillStyle = u.team === 'hero' ? '#5ad66e' : '#ff7a5c'; ctx.fill();
    if (isActive) text(ctx, '▼', cx + chipW / 2, cy - 4 + Math.sin(t / 240) * 2, '12px sans-serif', '#ffd94d', 'center');
    ctx.globalAlpha = 1;
  });
  const nextUp = order[s.turnIdx + 1];
  text(ctx, s.active ? `Now: ${s.active.name} (${s.active.title})` + (nextUp ? `   ·   Next: ${nextUp.name}` : '') : '',
    X, BOARD_Y + 82, `13px ${SANS}`, '#cdd8ee');

  // --- Focus unit card (hovered/inspected, else the active hero) ---
  const focus = s.inspect || s.active;
  const cardY = BOARD_Y + 96;
  panel(ctx, X, cardY, Wd, 128, null);
  if (focus) {
    ctx.fillStyle = focus.color; ctx.beginPath(); ctx.arc(X + 40, cardY + 44, 27, 0, 7); ctx.fill();
    ctx.strokeStyle = focus.team === 'hero' ? '#57b6ff' : '#ff6a55'; ctx.lineWidth = 3; ctx.stroke();
    ctx.fillStyle = SKIN[focus.cls] || '#f2c79b'; ctx.beginPath(); ctx.arc(X + 40, cardY + 40, 16, 0, 7); ctx.fill();
    text(ctx, focus.name[0], X + 40, cardY + 41, `bold 18px ${SERIF}`, '#20180e', 'center');
    text(ctx, focus.name, X + 78, cardY + 26, `bold 21px ${SERIF}`, '#ffffff');
    text(ctx, `${focus.title} · ${focus.team === 'hero' ? 'Bannerfall' : 'Raider'}`, X + 78, cardY + 48, `13px ${SANS}`, '#a9b6d3');
    // HP bar
    rr(ctx, X + 78, cardY + 60, 330, 16, 8); ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fill();
    rr(ctx, X + 78, cardY + 60, 330 * (focus.hp / focus.maxHp), 16, 8);
    ctx.fillStyle = focus.team === 'hero' ? '#5ad66e' : '#ff7a5c'; ctx.fill();
    if (focus.shield > 0) { rr(ctx, X + 78 + 330 * (focus.hp / focus.maxHp), cardY + 60, Math.min(70, focus.shield * 5), 16, 8); ctx.fillStyle = '#7fd4ff'; ctx.fill(); }
    outlined(ctx, `HP ${focus.hp}/${focus.maxHp}${focus.shield ? '  +' + focus.shield + ' shield' : ''}`, X + 243, cardY + 68.5, `bold 13px ${SANS}`, '#ffffff');
    const stats = [['MOV', focus.mov], ['ATK', focus.atk], ['DEF', focus.def],
      ['RNG', focus.range[0] === focus.range[1] ? focus.range[0] : focus.range[0] + '-' + focus.range[1]], ['SPD', focus.spd]];
    stats.forEach(([k, v], i) => {
      const sx = X + 16 + i * 82;
      rr(ctx, sx, cardY + 86, 74, 32, 8); ctx.fillStyle = 'rgba(255,255,255,0.07)'; ctx.fill();
      text(ctx, k, sx + 37, cardY + 96, `bold 10px ${SANS}`, '#8fa3c8', 'center');
      text(ctx, String(v), sx + 37, cardY + 111, `bold 16px ${SANS}`, '#ffffff', 'center');
    });
    statusBadges(focus).forEach((b, i) => {
      text(ctx, b.label, X + Wd - 12, cardY + 20 + i * 17, `bold 11px ${SANS}`, b.color, 'right');
    });
  }

  // --- Forecast / terrain / hint panel ---
  const fcY = cardY + 140;
  panel(ctx, X, fcY, Wd, 118, null);
  if (s.preview) {
    const p = s.preview;
    text(ctx, p.title, X + 14, fcY + 20, `bold 15px ${SANS}`, '#ffd94d');
    p.lines.forEach((ln, i) => text(ctx, ln, X + 14, fcY + 44 + i * 21, `15px ${SANS}`, i === 0 ? '#ffffff' : '#cdd8ee'));
    if (s.hint) wrapText(ctx, s.hint, X + 14, fcY + 44 + p.lines.length * 21 + 2, Wd - 28, 19, `bold 13.5px ${SANS}`, '#8dff9a');
  } else if (s.cursor) {
    const terr = terrainAt(s.cursor.x, s.cursor.y);
    text(ctx, `Terrain: ${terr.name}`, X + 14, fcY + 20, `bold 15px ${SANS}`, '#ffd94d');
    const notes = {
      'Meadow': 'Open ground. Move cost 1.',
      'Pinewood': 'Cover: attackers suffer -20% hit. Move cost 2.',
      'High ground': '+1 DEF here; attacking from here: +10% hit, +1 dmg. Cost 2.',
      'River': 'Impassable. Cross at the bridges.',
      'Old bridge': 'A chokepoint — hold it and the raiders funnel to you.',
    };
    wrapText(ctx, notes[terr.name] || '', X + 14, fcY + 46, Wd - 28, 20, `14px ${SANS}`, '#cdd8ee');
    wrapText(ctx, s.hint || '', X + 14, fcY + 88, Wd - 28, 20, `bold 14px ${SANS}`, '#8dff9a');
  }

  // --- Battle log ---
  const logY = fcY + 130;
  panel(ctx, X, logY, Wd, 104, 'BATTLE LOG');
  s.log.slice(-4).forEach((ln, i) => {
    text(ctx, '• ' + ln, X + 14, logY + 36 + i * 19, `13.5px ${SANS}`, i === 3 ? '#ffffff' : '#9fb0d0');
  });

  // --- Action buttons ---
  const btnY = logY + 116;
  const a = s.active;
  const canAct = s.phase === 'player' && a && a.team === 'hero' && !a.acted;
  const abilityReady = canAct && a.ability && a.cdLeft <= 0;
  drawButton(ctx, s, 'ability', X, btnY, 204, 48,
    a && a.ability ? `${a.ability}  [Q]` : 'Ability  [Q]',
    a && a.cdLeft > 0 ? `ready in ${a.cdLeft} turn${a.cdLeft > 1 ? 's' : ''}` : (a ? a.abilityText : ''),
    abilityReady, s.abilityArmed);
  drawButton(ctx, s, 'end', X + 212, btnY, 204, 48, 'End Turn  [Space]',
    canAct || (s.phase === 'player' && a) ? 'finish this hero' : '', s.phase === 'player', false);
}

function wrapText(ctx, str, x, y, maxW, lh, font, color) {
  ctx.font = font; ctx.fillStyle = color; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  const words = str.split(' '); let line = '', yy = y;
  for (const w of words) {
    if (ctx.measureText(line + w).width > maxW && line) { ctx.fillText(line, x, yy); yy += lh; line = ''; }
    line += w + ' ';
  }
  if (line) ctx.fillText(line, x, yy);
  return yy;
}

function drawButton(ctx, s, id, x, y, w, h, label, sub, enabled, armed) {
  rr(ctx, x, y, w, h, 10);
  ctx.fillStyle = armed ? '#8a5a12' : enabled ? '#2c4a7d' : 'rgba(255,255,255,0.05)'; ctx.fill();
  ctx.strokeStyle = armed ? '#ffd94d' : enabled ? '#7fb6ff' : 'rgba(255,255,255,0.18)';
  ctx.lineWidth = armed ? 3 : 1.8; ctx.stroke();
  text(ctx, label, x + w / 2, y + (sub ? 16 : h / 2), `bold 15px ${SANS}`, enabled ? '#ffffff' : '#7c8aa8', 'center');
  if (sub) {
    ctx.font = `11px ${SANS}`;
    const shown = ctx.measureText(sub).width > w - 16 ? sub.slice(0, 34) + '…' : sub;
    text(ctx, shown, x + w / 2, y + 35, `11px ${SANS}`, enabled ? '#cdd8ee' : '#66738f', 'center');
  }
  if (enabled) s.buttons.push({ id, x, y, w, h });
}

function drawBottomBar(ctx, s) {
  const y = BOARD_Y + ROWS * TILE_H + 24;
  rr(ctx, 16, y, W - 32, H - y - 14, 12);
  ctx.fillStyle = 'rgba(24,32,52,0.92)'; ctx.fill();
  ctx.strokeStyle = 'rgba(201,162,75,0.4)'; ctx.lineWidth = 1.5; ctx.stroke();
  text(ctx, 'Click a blue tile to move · click a ringed foe to strike · Arrows + Enter also play · Esc cancels · Q ability · Space ends turn · M mute · R restart',
    32, y + 22, `14.5px ${SANS}`, '#cdd8ee');
  const legend = [['#6aa8ff', 'move range'], ['#ff6a55', 'attack range'], ['#2c6234', 'pinewood = cover'],
    ['#a98f57', 'hill = +DEF'], ['#2b6ea8', 'river blocks'], ['#8a6238', 'bridge']];
  let lx = 32;
  for (const [col, label] of legend) {
    ctx.fillStyle = col; rr(ctx, lx, y + 38, 16, 16, 4); ctx.fill();
    text(ctx, label, lx + 22, y + 46, `13px ${SANS}`, '#9fb0d0');
    lx += 30 + ctx.measureText(label).width + 26;
  }
  text(ctx, s.muted ? 'Sound: OFF [M]' : 'Sound: ON [M]', W - 32, y + 22, `13px ${SANS}`, '#8fa3c8', 'right');
}

function drawBanner(ctx, s) {
  const cx = BOARD_X + COLS * TILE_W / 2, cy = BOARD_Y + 74;
  rr(ctx, cx - 195, cy - 36, 390, 72, 16);
  ctx.fillStyle = 'rgba(16,20,34,0.84)'; ctx.fill();
  ctx.strokeStyle = '#c9a24b'; ctx.lineWidth = 2.5; ctx.stroke();
  text(ctx, s.banner.text, cx, cy - 11, `bold 32px ${SERIF}`, '#f3d98b', 'center');
  if (s.banner.sub) text(ctx, s.banner.sub, cx, cy + 19, `15px ${SANS}`, '#cdd8ee', 'center');
}

function drawEndOverlay(ctx, s) {
  ctx.fillStyle = 'rgba(8,10,18,0.62)'; ctx.fillRect(0, 0, W, H);
  const won = s.result === 'victory';
  const px = W / 2 - 300, py = H / 2 - 190;
  rr(ctx, px, py, 600, 380, 20);
  ctx.fillStyle = 'rgba(22,30,50,0.97)'; ctx.fill();
  ctx.strokeStyle = won ? '#ffd94d' : '#ff6a55'; ctx.lineWidth = 3; ctx.stroke();
  text(ctx, won ? '⚑  VICTORY' : 'THE BANNER FALLS', W / 2, py + 62, `bold 52px ${SERIF}`, won ? '#ffd94d' : '#ff8a75', 'center');
  text(ctx, won ? 'The vale is quiet again. Every raider is broken.'
    : 'The raiders take the bridges… this time.', W / 2, py + 108, `17px ${SANS}`, '#cdd8ee', 'center');
  const heroesUp = living(s.units, 'hero').length;
  const rows = [
    ['Rounds fought', s.round],
    ['Heroes standing', `${heroesUp} / 4`],
    ['Damage dealt', s.stats.dealt],
    ['Damage taken', s.stats.taken],
    ['Foes felled', `${s.stats.kills} / 7`],
  ];
  rows.forEach(([k, v], i) => {
    const ry = py + 152 + i * 32;
    text(ctx, k, W / 2 - 170, ry, `16px ${SANS}`, '#9fb0d0');
    text(ctx, String(v), W / 2 + 170, ry, `bold 18px ${SANS}`, '#ffffff', 'right');
  });
  drawButton(ctx, s, 'restart', W / 2 - 130, py + 316, 260, 48, 'Play Again  [R]', '', true, false);
}
