// board.js — all canvas painting for Cinderwatch Tactics: the battlefield
// tiles and their decorations, unit figures with class silhouettes, range
// overlays, projectiles, particles and floating combat text.

import { COLS, ROWS } from './data.js';

export const VIEW_W = 1280;
export const VIEW_H = 720;
export const TILE = 70;
export const BOARD_X = 18;
export const BOARD_Y = 72;
export const PANEL_X = 874;

export function tileCenter(x, y) {
  return { px: BOARD_X + x * TILE + TILE / 2, py: BOARD_Y + y * TILE + TILE / 2 };
}
export function tileAt(px, py) {
  const x = Math.floor((px - BOARD_X) / TILE);
  const y = Math.floor((py - BOARD_Y) / TILE);
  if (x < 0 || y < 0 || x >= COLS || y >= ROWS) return null;
  return { x, y };
}

// Deterministic per-tile hash so decorations never flicker between frames.
function hash2(x, y, salt = 0) {
  let h = (x * 374761393 + y * 668265263 + salt * 2246822519) | 0;
  h = Math.imul(h ^ (h >> 13), 1274126177);
  return ((h ^ (h >> 16)) >>> 0) / 4294967295;
}

export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function drawPanel(ctx, x, y, w, h, fill = 'rgba(24,20,32,0.92)') {
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.55)';
  ctx.shadowBlur = 14;
  ctx.shadowOffsetY = 4;
  roundRect(ctx, x, y, w, h, 12);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = 'rgba(232,182,76,0.55)';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.restore();
}

export function drawButton(ctx, b, hovered) {
  ctx.save();
  roundRect(ctx, b.x, b.y, b.w, b.h, 9);
  const grad = ctx.createLinearGradient(b.x, b.y, b.x, b.y + b.h);
  if (b.disabled) { grad.addColorStop(0, '#3a3644'); grad.addColorStop(1, '#2a2733'); }
  else if (b.gold) { grad.addColorStop(0, hovered ? '#ffd97a' : '#e8b64c'); grad.addColorStop(1, '#b97f22'); }
  else { grad.addColorStop(0, hovered ? '#4a4360' : '#38334a'); grad.addColorStop(1, '#262233'); }
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.strokeStyle = b.disabled ? 'rgba(255,255,255,0.12)' : 'rgba(255,230,170,0.7)';
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.fillStyle = b.disabled ? '#8b8698' : (b.gold ? '#2a1c05' : '#f2ead8');
  ctx.font = `700 ${b.fontSize || 16}px Georgia, serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(b.label, b.x + b.w / 2, b.y + b.h / 2 + 1);
  ctx.restore();
}

const TILE_BASE = {
  '.': ['#5d7a3a', '#546f34'], ',': ['#6d8f42', '#62833a'], 'f': ['#44663a', '#3c5c33'],
  'h': ['#7d8a4a', '#718040'], 'r': ['#9a8560', '#8d7a56'], 'u': ['#6f6a5e', '#635e52'],
  '~': ['#2e6f8e', '#28637f'], 'b': ['#8a6a42', '#7d5f3a'], 's': ['#4a4038', '#423931'],
  'x': ['#55504e', '#4b4644'], 'g': ['#7a7264', '#6e6658'],
};

function drawPine(ctx, px, py, s, tone) {
  ctx.fillStyle = '#4a3421';
  ctx.fillRect(px - 2 * s, py + 8 * s, 4 * s, 7 * s);
  for (let i = 0; i < 3; i++) {
    const w = (15 - i * 3.6) * s;
    const top = py - (16 + i * 8) * s;
    ctx.fillStyle = i % 2 ? tone : '#2e5c33';
    ctx.beginPath();
    ctx.moveTo(px - w, top + 13 * s);
    ctx.lineTo(px, top);
    ctx.lineTo(px + w, top + 13 * s);
    ctx.closePath();
    ctx.fill();
  }
}

export function drawTerrainTile(ctx, ch, x, y, time) {
  const px = BOARD_X + x * TILE;
  const py = BOARD_Y + y * TILE;
  const [c1, c2] = TILE_BASE[ch] || TILE_BASE['.'];
  const checker = (x + y) % 2 === 0;
  ctx.fillStyle = checker ? c1 : c2;
  ctx.fillRect(px, py, TILE, TILE);
  // soft top light so the board reads as one lit field, not a spreadsheet
  const light = ctx.createLinearGradient(px, py, px, py + TILE);
  light.addColorStop(0, 'rgba(255,240,200,0.10)');
  light.addColorStop(1, 'rgba(0,0,0,0.13)');
  ctx.fillStyle = light;
  ctx.fillRect(px, py, TILE, TILE);

  const r1 = hash2(x, y, 1), r2 = hash2(x, y, 2), r3 = hash2(x, y, 3);
  ctx.save();
  ctx.beginPath();
  ctx.rect(px, py, TILE, TILE);
  ctx.clip();

  if (ch === '.' || ch === ',' || ch === 'h') {
    ctx.strokeStyle = 'rgba(30,50,20,0.5)';
    ctx.lineWidth = 1.6;
    for (let i = 0; i < 6; i++) {
      const gx = px + 8 + hash2(x, y, 10 + i) * 54;
      const gy = py + 12 + hash2(x, y, 20 + i) * 50;
      ctx.beginPath();
      ctx.moveTo(gx, gy);
      ctx.lineTo(gx - 2, gy - 6);
      ctx.moveTo(gx + 3, gy);
      ctx.lineTo(gx + 5, gy - 7);
      ctx.stroke();
    }
    if (ch === ',') {
      const cols = ['#f2d06b', '#e88bb0', '#f5f0e0'];
      for (let i = 0; i < 4; i++) {
        ctx.fillStyle = cols[i % 3];
        ctx.beginPath();
        ctx.arc(px + 10 + hash2(x, y, 30 + i) * 50, py + 10 + hash2(x, y, 40 + i) * 50, 2.6, 0, 7);
        ctx.fill();
      }
    }
  }
  if (ch === 'f') {
    drawPine(ctx, px + 20 + r1 * 8, py + 34, 1.05, '#356b3a');
    drawPine(ctx, px + 48 - r2 * 6, py + 44, 0.9, '#2b5a30');
    drawPine(ctx, px + 34 + r3 * 10, py + 22, 0.75, '#3d7540');
  }
  if (ch === 'h') {
    ctx.fillStyle = 'rgba(0,0,0,0.16)';
    ctx.beginPath(); ctx.ellipse(px + 35, py + 48, 27, 11, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#8b9757';
    ctx.beginPath(); ctx.ellipse(px + 35, py + 42, 26, 13, 0, Math.PI, 0); ctx.fill();
    ctx.fillStyle = '#a3b06a';
    ctx.beginPath(); ctx.ellipse(px + 35, py + 40, 17, 8, 0, Math.PI, 0); ctx.fill();
    ctx.fillStyle = '#6e6a5e';
    ctx.beginPath(); ctx.ellipse(px + 22 + r1 * 24, py + 34, 5, 3.4, 0, 0, 7); ctx.fill();
  }
  if (ch === 'r' || ch === 'g') {
    ctx.fillStyle = 'rgba(70,58,40,0.55)';
    for (let i = 0; i < 5; i++) {
      ctx.beginPath();
      ctx.ellipse(px + 9 + hash2(x, y, 50 + i) * 52, py + 9 + hash2(x, y, 60 + i) * 52,
        5 + hash2(x, y, 70 + i) * 5, 3.4, r1 * 3, 0, 7);
      ctx.fill();
    }
  }
  if (ch === 'g') {
    for (const sx of [px + 8, px + TILE - 16]) {
      ctx.fillStyle = '#8d8574';
      ctx.fillRect(sx, py + 10, 8, 46);
      ctx.fillStyle = '#a39a86';
      ctx.fillRect(sx, py + 10, 8, 7);
      ctx.fillStyle = '#e8b64c';
      ctx.beginPath(); ctx.arc(sx + 4, py + 8, 3.4, 0, 7); ctx.fill();
    }
  }
  if (ch === 'u') {
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.fillRect(px + 6, py + 46, 58, 8);
    const wallH = 26 + r1 * 14;
    ctx.fillStyle = '#8d8778';
    ctx.fillRect(px + 8, py + 52 - wallH, 54, wallH);
    ctx.fillStyle = '#7a7466';
    for (let i = 0; i < 4; i++) ctx.fillRect(px + 8 + i * 14, py + 52 - wallH - (i % 2 ? 5 : 0), 11, 6);
    ctx.strokeStyle = 'rgba(40,36,30,0.6)';
    ctx.lineWidth = 1.4;
    for (let i = 1; i < 3; i++) {
      ctx.beginPath(); ctx.moveTo(px + 8, py + 52 - wallH + i * 10); ctx.lineTo(px + 62, py + 52 - wallH + i * 10); ctx.stroke();
    }
    ctx.fillStyle = '#5d574c';
    ctx.beginPath(); ctx.ellipse(px + 18 + r2 * 34, py + 60, 7, 4, 0, 0, 7); ctx.fill();
  }
  if (ch === '~') {
    ctx.strokeStyle = 'rgba(190,235,255,0.65)';
    ctx.lineWidth = 2.2;
    for (let i = 0; i < 3; i++) {
      const wy = py + 16 + i * 18 + Math.sin(time / 700 + x + i * 2) * 2;
      ctx.beginPath();
      for (let wx = 0; wx <= TILE; wx += 7) {
        const yy = wy + Math.sin((wx + x * 30) / 11 + time / 500) * 2.4;
        if (wx === 0) ctx.moveTo(px + wx, yy); else ctx.lineTo(px + wx, yy);
      }
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.beginPath(); ctx.ellipse(px + 20 + r1 * 30, py + 24 + r2 * 26, 12, 3, 0, 0, 7); ctx.fill();
  }
  if (ch === 'b') {
    ctx.fillStyle = '#77572f';
    ctx.fillRect(px, py + 4, TILE, TILE - 8);
    for (let i = 0; i < 5; i++) {
      ctx.fillStyle = i % 2 ? '#966f3e' : '#87643a';
      ctx.fillRect(px + 2, py + 7 + i * 12, TILE - 4, 10);
    }
    ctx.fillStyle = '#5d4526';
    ctx.fillRect(px, py + 2, TILE, 5);
    ctx.fillRect(px, py + TILE - 7, TILE, 5);
  }
  if (ch === 's') {
    ctx.fillStyle = 'rgba(255,120,50,0.5)';
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.arc(px + 12 + hash2(x, y, 80 + i) * 46, py + 12 + hash2(x, y, 90 + i) * 46, 1.8, 0, 7);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.ellipse(px + 10 + hash2(x, y, 95 + i) * 50, py + 12 + hash2(x, y, 99 + i) * 46, 6, 3, r2 * 3, 0, 7);
      ctx.fill();
    }
  }
  if (ch === 'x') {
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath(); ctx.ellipse(px + 35, py + 54, 24, 8, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#6b6663';
    ctx.beginPath();
    ctx.moveTo(px + 14, py + 54); ctx.lineTo(px + 24, py + 22); ctx.lineTo(px + 38, py + 12);
    ctx.lineTo(px + 52, py + 28); ctx.lineTo(px + 57, py + 54); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#7e7873';
    ctx.beginPath();
    ctx.moveTo(px + 24, py + 22); ctx.lineTo(px + 38, py + 12); ctx.lineTo(px + 40, py + 54);
    ctx.lineTo(px + 26, py + 54); ctx.closePath(); ctx.fill();
  }
  ctx.restore();
  ctx.strokeStyle = 'rgba(20,26,16,0.35)';
  ctx.lineWidth = 1;
  ctx.strokeRect(px + 0.5, py + 0.5, TILE - 1, TILE - 1);
}

// ---- unit figures -------------------------------------------------------
// Each class is a distinct silhouette: shield, bow, pointed hat, halo,
// hood, lance pennant, horns, four-legged warg, horned warlord helm.

function bodyBase(ctx, cx, cy, s, color, dark) {
  ctx.fillStyle = 'rgba(0,0,0,0.38)';
  ctx.beginPath(); ctx.ellipse(cx, cy + 24 * s, 17 * s, 6 * s, 0, 0, 7); ctx.fill();
  // cloak / robe trapezoid
  ctx.fillStyle = dark;
  ctx.beginPath();
  ctx.moveTo(cx - 13 * s, cy + 23 * s);
  ctx.lineTo(cx - 8 * s, cy - 8 * s);
  ctx.lineTo(cx + 8 * s, cy - 8 * s);
  ctx.lineTo(cx + 13 * s, cy + 23 * s);
  ctx.closePath(); ctx.fill();
  // chest plate in class colour
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(cx - 9 * s, cy + 20 * s);
  ctx.lineTo(cx - 6.5 * s, cy - 6 * s);
  ctx.lineTo(cx + 6.5 * s, cy - 6 * s);
  ctx.lineTo(cx + 9 * s, cy + 20 * s);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.22)';
  ctx.fillRect(cx - 6.5 * s, cy - 6 * s, 4 * s, 24 * s);
  // belt
  ctx.fillStyle = 'rgba(30,20,10,0.75)';
  ctx.fillRect(cx - 8.4 * s, cy + 8 * s, 16.8 * s, 3.4 * s);
  // head
  ctx.fillStyle = '#e8b98d';
  ctx.beginPath(); ctx.arc(cx, cy - 14 * s, 7.4 * s, 0, 7); ctx.fill();
  ctx.fillStyle = '#2a2018';
  ctx.beginPath(); ctx.arc(cx - 2.6 * s, cy - 14 * s, 1.1 * s, 0, 7); ctx.fill();
  ctx.beginPath(); ctx.arc(cx + 2.6 * s, cy - 14 * s, 1.1 * s, 0, 7); ctx.fill();
}

function drawWarg(ctx, cx, cy, s, unit) {
  ctx.fillStyle = 'rgba(0,0,0,0.38)';
  ctx.beginPath(); ctx.ellipse(cx, cy + 22 * s, 22 * s, 6 * s, 0, 0, 7); ctx.fill();
  ctx.strokeStyle = unit.dark;
  ctx.lineWidth = 4.4 * s;
  ctx.lineCap = 'round';
  for (const [lx, ly] of [[-13, 12], [-6, 14], [10, 14], [16, 12]]) {
    ctx.beginPath(); ctx.moveTo(cx + lx * s, cy + 4 * s); ctx.lineTo(cx + lx * s, cy + (ly + 9) * s); ctx.stroke();
  }
  // tail
  ctx.beginPath(); ctx.moveTo(cx - 18 * s, cy - 4 * s);
  ctx.quadraticCurveTo(cx - 28 * s, cy - 12 * s, cx - 26 * s, cy - 20 * s); ctx.stroke();
  // body
  ctx.fillStyle = unit.color;
  ctx.beginPath(); ctx.ellipse(cx, cy, 20 * s, 11 * s, 0, 0, 7); ctx.fill();
  ctx.fillStyle = unit.dark;
  ctx.beginPath(); ctx.ellipse(cx - 2 * s, cy - 7 * s, 15 * s, 6 * s, 0, Math.PI, 0); ctx.fill();
  // head + snout + ears
  ctx.fillStyle = unit.color;
  ctx.beginPath(); ctx.arc(cx + 19 * s, cy - 8 * s, 8.6 * s, 0, 7); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(cx + 24 * s, cy - 11 * s); ctx.lineTo(cx + 34 * s, cy - 5 * s); ctx.lineTo(cx + 23 * s, cy - 2 * s);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = unit.dark;
  for (const ex of [13, 21]) {
    ctx.beginPath();
    ctx.moveTo(cx + ex * s, cy - 14 * s); ctx.lineTo(cx + (ex + 3) * s, cy - 23 * s); ctx.lineTo(cx + (ex + 6) * s, cy - 13 * s);
    ctx.closePath(); ctx.fill();
  }
  ctx.fillStyle = '#ffb03c';
  ctx.beginPath(); ctx.arc(cx + 21 * s, cy - 9 * s, 1.7 * s, 0, 7); ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.moveTo(cx + 29 * s, cy - 4 * s); ctx.lineTo(cx + 31 * s, cy); ctx.lineTo(cx + 27 * s, cy - 3 * s);
  ctx.closePath(); ctx.fill();
}

export function drawUnitFigure(ctx, unit, cx, cy, scale = 1, opts = {}) {
  const s = scale * (unit.boss ? 1.28 : unit.kind === 'brute' ? 1.14 : 1);
  const bob = opts.bob || 0;
  cy += bob;
  ctx.save();
  if (opts.flash) ctx.globalAlpha = 0.55 + 0.45 * Math.sin(opts.flash * 30);
  if (unit.kind === 'warg') { drawWarg(ctx, cx, cy, s, unit); ctx.restore(); return; }
  bodyBase(ctx, cx, cy, s, unit.color, unit.dark);
  const id = unit.heroId || unit.kind;
  ctx.lineCap = 'round';

  if (id === 'knight') {
    // helm + plume + tower shield with sun sigil + sword
    ctx.fillStyle = '#c9ccd4';
    ctx.beginPath(); ctx.arc(cx, cy - 15 * s, 8.4 * s, Math.PI, 0); ctx.fill();
    ctx.fillRect(cx - 8.4 * s, cy - 15 * s, 16.8 * s, 3 * s);
    ctx.fillStyle = '#c83c3c';
    ctx.beginPath();
    ctx.moveTo(cx, cy - 24 * s); ctx.quadraticCurveTo(cx + 12 * s, cy - 20 * s, cx + 11 * s, cy - 10 * s);
    ctx.quadraticCurveTo(cx + 4 * s, cy - 16 * s, cx, cy - 17 * s); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#7a4a1d';
    roundRect(ctx, cx - 21 * s, cy - 8 * s, 15 * s, 30 * s, 5 * s); ctx.fill();
    ctx.fillStyle = '#e8b64c';
    roundRect(ctx, cx - 19 * s, cy - 6 * s, 11 * s, 26 * s, 4 * s); ctx.fill();
    ctx.fillStyle = '#fff3cf';
    ctx.beginPath(); ctx.arc(cx - 13.5 * s, cy + 4 * s, 4.4 * s, 0, 7); ctx.fill();
    ctx.strokeStyle = '#dfe6ee'; ctx.lineWidth = 3.2 * s;
    ctx.beginPath(); ctx.moveTo(cx + 12 * s, cy + 10 * s); ctx.lineTo(cx + 22 * s, cy - 12 * s); ctx.stroke();
  } else if (id === 'archer') {
    ctx.fillStyle = unit.dark;
    ctx.beginPath(); ctx.arc(cx, cy - 15 * s, 9 * s, Math.PI * 0.95, Math.PI * 2.05); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(cx - 9 * s, cy - 15 * s); ctx.lineTo(cx + 9 * s, cy - 15 * s); ctx.lineTo(cx, cy - 26 * s);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#6e4a22'; ctx.lineWidth = 3.4 * s;
    ctx.beginPath(); ctx.arc(cx + 14 * s, cy, 17 * s, -1.25, 1.25); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 1.2 * s;
    const bx = cx + 14 * s + Math.cos(1.25) * 17 * s;
    ctx.beginPath(); ctx.moveTo(bx, cy - Math.sin(1.25) * 17 * s); ctx.lineTo(bx, cy + Math.sin(1.25) * 17 * s); ctx.stroke();
    ctx.strokeStyle = '#e8dcc0'; ctx.lineWidth = 2 * s;
    ctx.beginPath(); ctx.moveTo(cx - 12 * s, cy - 4 * s); ctx.lineTo(cx + 16 * s, cy - 1 * s); ctx.stroke();
    ctx.fillStyle = '#8a5a2a';
    ctx.fillRect(cx - 16 * s, cy - 12 * s, 6 * s, 16 * s);
  } else if (id === 'mage' || id === 'hexer') {
    ctx.fillStyle = unit.dark;
    ctx.beginPath();
    ctx.moveTo(cx - 11 * s, cy - 18 * s); ctx.lineTo(cx + 3 * s, cy - 40 * s); ctx.lineTo(cx + 11 * s, cy - 18 * s);
    ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.ellipse(cx, cy - 18 * s, 12.5 * s, 3.6 * s, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#ffd97a';
    ctx.beginPath(); ctx.arc(cx + 3 * s, cy - 40 * s, 2.6 * s, 0, 7); ctx.fill();
    ctx.strokeStyle = '#5d3a1a'; ctx.lineWidth = 3.4 * s;
    ctx.beginPath(); ctx.moveTo(cx + 14 * s, cy + 22 * s); ctx.lineTo(cx + 17 * s, cy - 24 * s); ctx.stroke();
    const orb = id === 'mage' ? '#ff9a3c' : '#b48ce8';
    const glow = ctx.createRadialGradient(cx + 17 * s, cy - 28 * s, 1, cx + 17 * s, cy - 28 * s, 11 * s);
    glow.addColorStop(0, '#ffffff'); glow.addColorStop(0.35, orb); glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(cx + 17 * s, cy - 28 * s, 11 * s, 0, 7); ctx.fill();
  } else if (id === 'cleric' || id === 'shaman') {
    if (id === 'cleric') {
      ctx.strokeStyle = '#ffd97a'; ctx.lineWidth = 2.6 * s;
      ctx.beginPath(); ctx.ellipse(cx, cy - 26 * s, 8 * s, 3 * s, 0, 0, 7); ctx.stroke();
      ctx.fillStyle = '#e8d9ae';
      ctx.beginPath(); ctx.arc(cx, cy - 16 * s, 8.6 * s, Math.PI, 0); ctx.fill();
    } else {
      ctx.fillStyle = '#e8e0cc';
      ctx.beginPath(); ctx.ellipse(cx, cy - 14 * s, 7.6 * s, 9 * s, 0, 0, 7); ctx.fill();
      ctx.fillStyle = '#2a2018';
      ctx.beginPath(); ctx.arc(cx - 2.8 * s, cy - 15 * s, 1.6 * s, 0, 7); ctx.fill();
      ctx.beginPath(); ctx.arc(cx + 2.8 * s, cy - 15 * s, 1.6 * s, 0, 7); ctx.fill();
      ctx.strokeStyle = '#e8e0cc'; ctx.lineWidth = 2.4 * s;
      for (const dir of [-1, 1]) {
        ctx.beginPath(); ctx.moveTo(cx + dir * 6 * s, cy - 20 * s);
        ctx.quadraticCurveTo(cx + dir * 14 * s, cy - 26 * s, cx + dir * 13 * s, cy - 33 * s); ctx.stroke();
      }
    }
    ctx.strokeStyle = '#7a5a2a'; ctx.lineWidth = 3.2 * s;
    ctx.beginPath(); ctx.moveTo(cx + 14 * s, cy + 22 * s); ctx.lineTo(cx + 15 * s, cy - 20 * s); ctx.stroke();
    ctx.strokeStyle = '#ffd97a'; ctx.lineWidth = 3 * s;
    ctx.beginPath();
    ctx.moveTo(cx + 15 * s, cy - 28 * s); ctx.lineTo(cx + 15 * s, cy - 16 * s);
    ctx.moveTo(cx + 9 * s, cy - 23 * s); ctx.lineTo(cx + 21 * s, cy - 23 * s);
    ctx.stroke();
  } else if (id === 'rogue') {
    ctx.fillStyle = unit.dark;
    ctx.beginPath(); ctx.arc(cx, cy - 14 * s, 9.4 * s, Math.PI * 0.9, Math.PI * 2.1); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(cx - 10 * s, cy - 14 * s); ctx.lineTo(cx + 10 * s, cy - 14 * s); ctx.lineTo(cx + 2 * s, cy - 28 * s);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#241a30';
    ctx.fillRect(cx - 7 * s, cy - 13 * s, 14 * s, 5 * s);
    ctx.fillStyle = '#c9a8ff';
    ctx.beginPath(); ctx.arc(cx - 2.6 * s, cy - 10.5 * s, 1.2 * s, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.arc(cx + 2.6 * s, cy - 10.5 * s, 1.2 * s, 0, 7); ctx.fill();
    ctx.strokeStyle = '#dfe6ee'; ctx.lineWidth = 2.8 * s;
    ctx.beginPath(); ctx.moveTo(cx - 11 * s, cy + 8 * s); ctx.lineTo(cx - 19 * s, cy - 4 * s); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx + 11 * s, cy + 8 * s); ctx.lineTo(cx + 20 * s, cy - 6 * s); ctx.stroke();
    ctx.fillStyle = '#7ec850';
    ctx.beginPath(); ctx.arc(cx + 20 * s, cy - 7 * s, 2.2 * s, 0, 7); ctx.fill();
  } else if (id === 'lancer') {
    ctx.fillStyle = '#c9ccd4';
    ctx.beginPath(); ctx.arc(cx, cy - 15 * s, 8.4 * s, Math.PI, 0); ctx.fill();
    ctx.fillStyle = '#4cc3e8';
    ctx.beginPath();
    ctx.moveTo(cx - 2 * s, cy - 24 * s); ctx.lineTo(cx + 2 * s, cy - 24 * s); ctx.lineTo(cx + 1 * s, cy - 15 * s);
    ctx.lineTo(cx - 1 * s, cy - 15 * s); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#6e4a22'; ctx.lineWidth = 3.4 * s;
    ctx.beginPath(); ctx.moveTo(cx + 10 * s, cy + 23 * s); ctx.lineTo(cx + 19 * s, cy - 30 * s); ctx.stroke();
    ctx.fillStyle = '#dfe6ee';
    ctx.beginPath();
    ctx.moveTo(cx + 19 * s, cy - 38 * s); ctx.lineTo(cx + 15.5 * s, cy - 27 * s); ctx.lineTo(cx + 22.5 * s, cy - 27 * s);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#4cc3e8';
    ctx.beginPath();
    ctx.moveTo(cx + 18 * s, cy - 27 * s); ctx.lineTo(cx + 31 * s, cy - 23 * s); ctx.lineTo(cx + 18 * s, cy - 18 * s);
    ctx.closePath(); ctx.fill();
  } else if (id === 'warlord' || id === 'brute') {
    ctx.strokeStyle = '#e8e0cc'; ctx.lineWidth = 3.6 * s;
    for (const dir of [-1, 1]) {
      ctx.beginPath(); ctx.moveTo(cx + dir * 7 * s, cy - 20 * s);
      ctx.quadraticCurveTo(cx + dir * 18 * s, cy - 26 * s, cx + dir * 17 * s, cy - 36 * s); ctx.stroke();
    }
    ctx.fillStyle = '#3a3f47';
    ctx.beginPath(); ctx.arc(cx, cy - 15 * s, 9 * s, Math.PI, 0); ctx.fill();
    ctx.fillRect(cx - 9 * s, cy - 15 * s, 18 * s, 4 * s);
    if (id === 'warlord') {
      ctx.fillStyle = '#8a1414';
      ctx.beginPath();
      ctx.moveTo(cx - 12 * s, cy - 6 * s); ctx.lineTo(cx - 22 * s, cy + 24 * s); ctx.lineTo(cx - 8 * s, cy + 24 * s);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#e8b64c'; ctx.lineWidth = 4.4 * s;
      ctx.beginPath(); ctx.moveTo(cx + 13 * s, cy + 12 * s); ctx.lineTo(cx + 25 * s, cy - 22 * s); ctx.stroke();
    } else {
      ctx.strokeStyle = '#5d4526'; ctx.lineWidth = 4.6 * s;
      ctx.beginPath(); ctx.moveTo(cx + 12 * s, cy + 14 * s); ctx.lineTo(cx + 21 * s, cy - 14 * s); ctx.stroke();
      ctx.fillStyle = '#6b6663';
      ctx.beginPath(); ctx.ellipse(cx + 22 * s, cy - 17 * s, 8 * s, 6.4 * s, 0.6, 0, 7); ctx.fill();
    }
  } else if (id === 'slinger') {
    ctx.fillStyle = '#5d4526';
    ctx.beginPath(); ctx.arc(cx, cy - 17 * s, 8.6 * s, Math.PI, 0); ctx.fill();
    ctx.strokeStyle = '#3a2a18'; ctx.lineWidth = 2.2 * s;
    ctx.beginPath(); ctx.arc(cx + 16 * s, cy - 14 * s, 10 * s, -0.6, 2.4); ctx.stroke();
    ctx.fillStyle = '#9a958c';
    ctx.beginPath(); ctx.arc(cx + 25 * s, cy - 8 * s, 3.4 * s, 0, 7); ctx.fill();
  } else { // raider
    ctx.fillStyle = '#4a3421';
    ctx.beginPath(); ctx.arc(cx, cy - 16 * s, 8.6 * s, Math.PI, 0); ctx.fill();
    ctx.fillRect(cx - 10 * s, cy - 16 * s, 20 * s, 3 * s);
    ctx.strokeStyle = '#5d4526'; ctx.lineWidth = 3.6 * s;
    ctx.beginPath(); ctx.moveTo(cx + 11 * s, cy + 12 * s); ctx.lineTo(cx + 19 * s, cy - 12 * s); ctx.stroke();
    ctx.fillStyle = '#c9ccd4';
    ctx.beginPath();
    ctx.moveTo(cx + 19 * s, cy - 18 * s); ctx.quadraticCurveTo(cx + 29 * s, cy - 10 * s, cx + 20 * s, cy - 1 * s);
    ctx.quadraticCurveTo(cx + 17 * s, cy - 9 * s, cx + 19 * s, cy - 18 * s); ctx.fill();
  }
  ctx.restore();
}

// HP bar + team ring + status pips drawn under/over a unit on the board.
export function drawUnitChrome(ctx, unit, cx, cy, isActive, isTargetable, time) {
  const ring = unit.side === 'hero' ? '#ffd97a' : '#ff5a4c';
  ctx.save();
  ctx.strokeStyle = ring;
  ctx.lineWidth = isActive ? 3.4 : 2;
  ctx.globalAlpha = isActive ? 0.75 + 0.25 * Math.sin(time / 220) : 0.75;
  ctx.beginPath(); ctx.ellipse(cx, cy + 25, isActive ? 24 : 20, 8, 0, 0, 7); ctx.stroke();
  ctx.globalAlpha = 1;
  if (isTargetable) {
    ctx.strokeStyle = '#ff3b30';
    ctx.lineWidth = 3;
    const r = 30 + Math.sin(time / 180) * 2.4;
    for (let i = 0; i < 4; i++) {
      const a = i * Math.PI / 2 + Math.PI / 4;
      ctx.beginPath();
      ctx.arc(cx, cy - 2, r, a - 0.42, a + 0.42);
      ctx.stroke();
    }
  }
  // hp bar
  const w = 46, x = cx - w / 2, y = cy - 46;
  ctx.fillStyle = 'rgba(10,8,14,0.82)';
  roundRect(ctx, x - 1.5, y - 1.5, w + 3, 9, 4); ctx.fill();
  const frac = Math.max(0, unit.hp / unit.maxHp);
  ctx.fillStyle = unit.side === 'hero' ? (frac > 0.35 ? '#69d84f' : '#ffb03c') : '#ff5a4c';
  if (frac > 0) { roundRect(ctx, x, y, w * frac, 6, 3); ctx.fill(); }
  if (unit.shield > 0) {
    ctx.fillStyle = '#7ad4ff';
    roundRect(ctx, x, y, Math.min(w, unit.shield * 3), 2.6, 1.4); ctx.fill();
  }
  ctx.fillStyle = '#fff';
  ctx.font = '700 10.5px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = 'rgba(0,0,0,0.9)'; ctx.shadowBlur = 3;
  ctx.fillText(`${Math.ceil(unit.hp)}`, cx, y + 3.4);
  ctx.shadowBlur = 0;
  if (unit.poison > 0) {
    ctx.fillStyle = '#69d84f';
    ctx.beginPath(); ctx.arc(cx + 26, y + 2, 5.4, 0, 7); ctx.fill();
    ctx.fillStyle = '#12300c';
    ctx.font = '900 8px Georgia, serif';
    ctx.fillText('P', cx + 26, y + 2.6);
  }
  if (unit.done && unit.side === 'hero') {
    ctx.fillStyle = 'rgba(255,217,122,0.95)';
    ctx.font = '900 13px Georgia, serif';
    ctx.fillText('✓', cx - 26, y + 3);
  }
  ctx.restore();
}

// Small bust portrait for the turn-order bar and unit panel.
export function drawPortrait(ctx, unit, cx, cy, r) {
  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.clip();
  const grad = ctx.createLinearGradient(cx, cy - r, cx, cy + r);
  grad.addColorStop(0, unit.color);
  grad.addColorStop(1, unit.dark);
  ctx.fillStyle = grad;
  ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
  drawUnitFigure(ctx, unit, cx, cy + r * 0.52, r / 34);
  ctx.restore();
  ctx.strokeStyle = unit.side === 'hero' ? '#ffd97a' : '#ff5a4c';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.stroke();
}
