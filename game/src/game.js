// game.js — state, turn flow, combat resolution, input and screens for
// Cinderwatch Tactics. Painting lives in board.js, definitions in data.js,
// enemy brains in ai.js, sound in audio.js.

import { COLS, ROWS, TERRAIN, HEROES, ENEMIES, MISSIONS, SKIRMISH_POOLS, HOW_TO, enemyName } from './data.js';
import {
  VIEW_W, VIEW_H, TILE, BOARD_X, BOARD_Y, PANEL_X,
  tileCenter, tileAt, roundRect, drawPanel, drawButton,
  drawTerrainTile, drawUnitFigure, drawUnitChrome, drawPortrait,
} from './board.js';
import { planEnemyTurn } from './ai.js';
import { sfx, startMusic, toggleMute, isMuted } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
const SHOT = params.get('shot');

const G = {
  screen: 'title',        // title | brief | battle | victory | defeat
  missionIdx: 0,
  mode: 'campaign',       // campaign | skirmish | daily
  map: MISSIONS[0].map,
  units: [],
  order: [],
  turnIdx: 0,
  round: 1,
  active: null,
  inspect: null,
  phase: 'hero',          // hero (awaiting input) | anim | foe
  hasMoved: false,
  hasActed: false,
  undoPos: null,
  abilityMode: false,
  moveMap: new Map(),
  hover: null,
  cursor: { x: 1, y: 3 },
  log: [],
  floaters: [],
  particles: [],
  projectiles: [],
  banner: '',
  bannerUntil: 0,
  shake: 0,
  buttons: [],
  mouse: { x: -99, y: -99 },
  anim: null,
  stats: { kills: 0, damage: 0, healed: 0, rounds: 1 },
  unlocked: 1,
  seed: 1234567,
  rngState: 1234567,
  time: 0,
};

try {
  G.unlocked = Math.max(1, Math.min(6, Number(localStorage.getItem('cinderwatch-unlocked') || 1)));
} catch { /* private mode: progress simply does not persist */ }

// Seeded RNG so a daily skirmish is the same battle for everyone that day.
function rng() {
  G.rngState |= 0;
  G.rngState = (G.rngState + 0x6D2B79F5) | 0;
  let t = Math.imul(G.rngState ^ (G.rngState >>> 15), 1 | G.rngState);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
function randInt(lo, hi) { return lo + Math.floor(rng() * (hi - lo + 1)); }
function key(x, y) { return x + ',' + y; }
function dist(a, b) { return Math.abs(a.x - b.x) + Math.abs(a.y - b.y); }
function inBounds(x, y) { return x >= 0 && y >= 0 && x < COLS && y < ROWS; }
function terrainAt(x, y) { return TERRAIN[G.map[y][x]] || TERRAIN['.']; }
function unitAt(x, y) { return G.units.find((u) => u.hp > 0 && u.x === x && u.y === y) || null; }
function alive(side) { return G.units.filter((u) => u.side === side && u.hp > 0); }

// ---- battle setup -------------------------------------------------------

function makeHero(def, x, y) {
  return {
    side: 'hero', heroId: def.id, kind: def.id, name: def.name, cls: def.cls,
    color: def.color, dark: def.dark, x, y,
    hp: def.hp, maxHp: def.hp, atk: def.atk, def: def.def, move: def.move,
    range: def.range, minRange: def.minRange, speed: def.speed,
    mana: def.mana, maxMana: def.mana, ability: def.ability, blurb: def.blurb,
    shield: 0, poison: 0, cooldown: 0, done: false, boss: false, ai: null,
  };
}

function makeFoe(kind, x, y, index, scale = 0) {
  const def = ENEMIES[kind];
  const hp = def.hp + scale * 3;
  return {
    side: 'foe', heroId: null, kind, name: enemyName(kind, index), cls: def.cls,
    color: def.color, dark: def.dark, x, y,
    hp, maxHp: hp, atk: def.atk + (scale > 1 ? 1 : 0), def: def.def, move: def.move,
    range: def.range, minRange: def.minRange, speed: def.speed,
    mana: 0, maxMana: 0, ability: null, blurb: '',
    shield: 0, poison: 0, cooldown: 0, done: false,
    boss: Boolean(def.boss), ai: def.ai, curse: Boolean(def.curse),
  };
}

function startBattle(missionIdx, mode = 'campaign', seed = null) {
  G.missionIdx = missionIdx;
  G.mode = mode;
  G.seed = seed ?? (Date.now() % 2147483647);
  G.rngState = G.seed;
  const mission = MISSIONS[missionIdx];
  G.map = mission.map;
  G.units = HEROES.map((def, i) => makeHero(def, mission.heroes[i][0], mission.heroes[i][1]));
  if (mode === 'campaign') {
    mission.foes.forEach(([kind, x, y], i) => G.units.push(makeFoe(kind, x, y, i, missionIdx > 3 ? 1 : 0)));
  } else {
    const pool = SKIRMISH_POOLS[Math.min(2, Math.floor(rng() * 3))];
    const taken = new Set(G.units.map((u) => key(u.x, u.y)));
    pool.forEach((kind, i) => {
      for (let tries = 0; tries < 60; tries++) {
        const x = randInt(7, 11);
        const y = randInt(0, ROWS - 1);
        if (!terrainAt(x, y).passable || taken.has(key(x, y))) continue;
        taken.add(key(x, y));
        G.units.push(makeFoe(kind, x, y, i + randInt(0, 9), 1));
        break;
      }
    });
  }
  G.round = 1;
  G.stats = { kills: 0, damage: 0, healed: 0, rounds: 1 };
  G.log = [];
  G.floaters = [];
  G.particles = [];
  G.projectiles = [];
  G.abilityMode = false;
  G.screen = 'battle';
  buildOrder();
  logLine(mode === 'campaign' ? mission.objective : 'Skirmish: defeat every raider on the field.');
  beginActivation(0);
}

function buildOrder() {
  G.order = [...G.units].sort((a, b) => b.speed - a.speed || (a.side === 'hero' ? -1 : 1));
}

function logLine(text) {
  G.log.push(text);
  if (G.log.length > 30) G.log.shift();
}

function banner(text, ms = 1500) {
  G.banner = text;
  G.bannerUntil = G.time + ms;
}

// ---- movement & range rules --------------------------------------------

// Dijkstra over terrain costs; enemies block, allies can be passed through
// but not stopped on. Returns Map "x,y" -> {x, y, cost, path:[{x,y}...]}.
function reachable(unit) {
  const result = new Map();
  const best = new Map([[key(unit.x, unit.y), 0]]);
  const queue = [{ x: unit.x, y: unit.y, cost: 0, path: [] }];
  while (queue.length) {
    queue.sort((a, b) => a.cost - b.cost);
    const cur = queue.shift();
    if (cur.cost > (best.get(key(cur.x, cur.y)) ?? Infinity)) continue;
    if (!(cur.x === unit.x && cur.y === unit.y) && !unitAt(cur.x, cur.y)) {
      result.set(key(cur.x, cur.y), cur);
    }
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cur.x + dx;
      const ny = cur.y + dy;
      if (!inBounds(nx, ny)) continue;
      const terr = terrainAt(nx, ny);
      if (!terr.passable) continue;
      const occupant = unitAt(nx, ny);
      if (occupant && occupant.side !== unit.side) continue;
      const cost = cur.cost + terr.move;
      if (cost > unit.move) continue;
      if (cost >= (best.get(key(nx, ny)) ?? Infinity)) continue;
      best.set(key(nx, ny), cost);
      queue.push({ x: nx, y: ny, cost, path: [...cur.path, { x: nx, y: ny }] });
    }
  }
  return result;
}

function rangeOf(unit, at = unit) {
  return unit.range + terrainAt(at.x, at.y).rangeBonus;
}

function canAttackFrom(unit, target, at = unit) {
  const d = dist(at, target);
  return d >= unit.minRange && d <= rangeOf(unit, at);
}

function flankCount(attacker, defender) {
  return G.units.filter((u) =>
    u !== attacker && u.side === attacker.side && u.hp > 0 && dist(u, defender) === 1).length;
}

// The exact numbers the preview panel shows — and combat then rolls.
function attackPreview(attacker, defender, at = attacker) {
  const d = dist(at, defender);
  const cover = d > 1 ? terrainAt(defender.x, defender.y).cover : 0;
  const flank = flankCount(attacker, defender);
  let hit = 86 - cover + flank * 7;
  if (terrainAt(at.x, at.y).rangeBonus > 0) hit += 6;
  hit = Math.max(35, Math.min(97, hit));
  const dmg = Math.max(1, attacker.atk - defender.def + flank * 2);
  const crit = attacker.heroId === 'rogue' ? 25 : 12;
  let counter = null;
  if (defender.hp > dmg && canAttackFrom(defender, attacker, defender)) {
    counter = Math.max(1, Math.round((defender.atk - attacker.def) * 0.6));
  }
  return { hit, dmg, crit, cover, flank, counter };
}

// ---- effects ------------------------------------------------------------

function floater(x, y, text, color = '#fff', size = 21) {
  const { px, py } = tileCenter(x, y);
  G.floaters.push({ px: px + randInt(-8, 8), py: py - 44, text, color, size, born: G.time, life: 1250 });
}

function burst(x, y, colors, count = 16, speed = 130) {
  const { px, py } = tileCenter(x, y);
  for (let i = 0; i < count; i++) {
    const a = rng() * Math.PI * 2;
    const v = speed * (0.35 + rng() * 0.85);
    G.particles.push({
      px, py: py - 14, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 70,
      size: 2 + rng() * 3.6, color: colors[i % colors.length],
      born: G.time, life: 520 + rng() * 480,
    });
  }
}

function applyDamage(target, amount, source, label = '') {
  let remaining = amount;
  if (target.shield > 0) {
    const absorbed = Math.min(target.shield, remaining);
    target.shield -= absorbed;
    remaining -= absorbed;
    if (absorbed > 0) floater(target.x, target.y, `shield -${absorbed}`, '#7ad4ff', 15);
  }
  target.hp -= remaining;
  if (source && source.side === 'hero') G.stats.damage += remaining;
  floater(target.x, target.y, `${label}${remaining}`, target.side === 'foe' ? '#ffd97a' : '#ff8a7a', 23);
  burst(target.x, target.y, ['#ff5a4c', '#ffd97a', '#fff3cf'], 13);
  if (target.hp <= 0) {
    target.hp = 0;
    burst(target.x, target.y, [target.color, '#3a3644', '#e8e0cc'], 30, 180);
    floater(target.x, target.y, 'FALLEN', '#ffffff', 19);
    logLine(`${target.name} the ${target.cls} falls.`);
    sfx.death();
    if (target.side === 'foe') G.stats.kills++;
  }
  return remaining;
}

function healUnit(target, amount) {
  const healed = Math.min(amount, target.maxHp - target.hp);
  target.hp += healed;
  target.poison = 0;
  floater(target.x, target.y, `+${healed} HP`, '#69d84f', 21);
  burst(target.x, target.y, ['#69d84f', '#fff3cf', '#7ad4ff'], 18, 90);
  return healed;
}

// ---- combat resolution --------------------------------------------------

function resolveAttack(attacker, defender, done, isCounter = false) {
  const prev = attackPreview(attacker, defender);
  const ranged = dist(attacker, defender) > 1;
  const finish = () => {
    const roll = rng() * 100;
    if (roll > prev.hit) {
      floater(defender.x, defender.y,
        prev.cover > 0 && ranged ? `MISS — cover ${prev.cover}%` : 'MISS', '#cfd6e4', 17);
      logLine(`${attacker.name} misses ${defender.name}` +
        (prev.cover > 0 && ranged ? ` (${terrainAt(defender.x, defender.y).name} cover).` : '.'));
      sfx.miss();
    } else {
      const crit = rng() * 100 < prev.crit;
      let dmg = Math.max(1, prev.dmg + randInt(-1, 2));
      if (isCounter) dmg = Math.max(1, Math.round(dmg * 0.6));
      if (crit) dmg = Math.round(dmg * 1.6);
      if (attacker.curse && rng() < 0.55 && defender.poison === 0) {
        defender.poison = 2;
        floater(defender.x, defender.y, 'CURSED', '#b48ce8', 16);
      }
      applyDamage(defender, dmg, attacker, crit ? 'CRIT ' : '');
      logLine(`${attacker.name} ${crit ? 'crits' : 'hits'} ${defender.name} for ${dmg}` +
        (prev.flank ? ` (flanked x${prev.flank})` : '') + '.');
      sfx.hit();
      G.shake = Math.max(G.shake, crit ? 7 : 3.5);
    }
    // counterattack, once, if the defender still stands and can reach
    if (!isCounter && defender.hp > 0 && attacker.hp > 0 && canAttackFrom(defender, attacker)) {
      setTimeout(() => resolveAttack(defender, attacker, done, true), 420);
    } else {
      setTimeout(done, 380);
    }
  };
  if (ranged) {
    const a = tileCenter(attacker.x, attacker.y);
    const b = tileCenter(defender.x, defender.y);
    G.projectiles.push({
      x0: a.px, y0: a.py - 26, x1: b.px, y1: b.py - 18,
      born: G.time, dur: 300, kind: attacker.heroId === 'mage' || attacker.kind === 'hexer' ? 'orb' : 'arrow',
      color: attacker.color,
    });
    if (attacker.heroId === 'mage' || attacker.kind === 'hexer') sfx.fire(); else sfx.bow();
    setTimeout(finish, 310);
  } else {
    G.anim = { type: 'lunge', unit: attacker, toward: defender, born: G.time, dur: 300 };
    sfx.sword();
    setTimeout(finish, 190);
  }
}

// ---- abilities ----------------------------------------------------------

function abilityReady(unit) {
  return unit.ability && unit.cooldown <= 0 && unit.mana >= unit.ability.cost;
}

function spendAbility(unit) {
  unit.mana -= unit.ability.cost;
  unit.cooldown = unit.ability.cooldown;
  G.hasActed = true;
  G.abilityMode = false;
}

function castAbilityAt(unit, tile) {
  const ab = unit.ability;
  const target = unitAt(tile.x, tile.y);
  if (ab.kind === 'shield') {
    unit.shield += 6;
    let helped = 0;
    for (const ally of alive('hero')) {
      if (ally !== unit && dist(ally, unit) === 1) { ally.shield += 4; helped++; }
    }
    floater(unit.x, unit.y, 'SHIELD WALL', '#7ad4ff', 19);
    burst(unit.x, unit.y, ['#7ad4ff', '#fff3cf'], 22, 110);
    logLine(`${unit.name} raises Shield Wall${helped ? `, covering ${helped} ally` : ''}.`);
    sfx.shield();
    spendAbility(unit);
    return true;
  }
  if (ab.kind === 'heal') {
    if (!target || target.side !== 'hero' || dist(unit, target) > ab.range) return false;
    const healed = healUnit(target, 12);
    G.stats.healed += healed;
    logLine(`${unit.name} mends ${target.name} for ${healed}.`);
    sfx.heal();
    spendAbility(unit);
    return true;
  }
  if (ab.kind === 'aoe') {
    if (dist(unit, tile) > ab.range || dist(unit, tile) < 1) return false;
    const dmg = unit.heroId === 'mage' ? 9 : 6;
    const victims = G.units.filter((u) => u.hp > 0 &&
      Math.abs(u.x - tile.x) <= 1 && Math.abs(u.y - tile.y) <= 1 &&
      (unit.heroId === 'mage' || u.side === 'foe'));
    burst(tile.x, tile.y, ['#ff7a3c', '#ffd97a', '#c83c3c'], 42, 230);
    floater(tile.x, tile.y, ab.name.toUpperCase(), '#ffb03c', 20);
    logLine(`${unit.name} unleashes ${ab.name} — ${victims.length} caught in the blast.`);
    sfx.fire();
    G.shake = Math.max(G.shake, 8);
    spendAbility(unit);
    victims.forEach((v, i) => setTimeout(() => applyDamage(v, dmg, unit), 90 * i));
    setTimeout(checkEnd, 90 * victims.length + 420);
    return true;
  }
  if (ab.kind === 'venom') {
    if (!target || target.side !== 'foe' || dist(unit, target) > ab.range) return false;
    const spots = [[1, 0], [-1, 0], [0, 1], [0, -1]]
      .map(([dx, dy]) => ({ x: target.x + dx, y: target.y + dy }))
      .filter((s) => inBounds(s.x, s.y) && terrainAt(s.x, s.y).passable && !unitAt(s.x, s.y))
      .sort((a, b) => dist(a, unit) - dist(b, unit));
    if (spots.length && dist(unit, target) > 1) { unit.x = spots[0].x; unit.y = spots[0].y; }
    burst(unit.x, unit.y, ['#b48ce8', '#69d84f'], 20, 120);
    target.poison = Math.max(target.poison, 2);
    applyDamage(target, 7, unit);
    floater(target.x, target.y, 'POISONED', '#69d84f', 16);
    logLine(`${unit.name} venom-steps behind ${target.name}.`);
    sfx.poison();
    spendAbility(unit);
    setTimeout(checkEnd, 420);
    return true;
  }
  if (ab.kind === 'line') {
    const dx = Math.sign(tile.x - unit.x);
    const dy = Math.sign(tile.y - unit.y);
    if ((dx === 0) === (dy === 0)) return false; // must be a straight row/column
    const victims = [];
    for (let step = 1; step <= ab.range; step++) {
      const x = unit.x + dx * step;
      const y = unit.y + dy * step;
      if (!inBounds(x, y) || !terrainAt(x, y).passable) break;
      burst(x, y, ['#4cc3e8', '#fff3cf'], 7, 80);
      const hitUnit = unitAt(x, y);
      if (hitUnit && hitUnit.side === 'foe') victims.push(hitUnit);
    }
    if (!victims.length) return false;
    logLine(`${unit.name} skewers ${victims.map((v) => v.name).join(' and ')} in one charge.`);
    sfx.sword();
    spendAbility(unit);
    victims.forEach((v, i) => setTimeout(() => applyDamage(v, 8, unit), 110 * i));
    setTimeout(checkEnd, 110 * victims.length + 420);
    return true;
  }
  return false;
}

// ---- turn flow ----------------------------------------------------------

function beginActivation(index) {
  // skip the fallen; wrap into a fresh round when everyone has acted
  let guard = 0;
  while (guard++ < 60) {
    if (index >= G.order.length) {
      G.round++;
      G.stats.rounds = G.round;
      for (const u of G.units) {
        u.done = false;
        if (u.side === 'hero' && u.hp > 0) {
          u.mana = Math.min(u.maxMana, u.mana + 2);
          u.cooldown = Math.max(0, u.cooldown - 1);
        }
      }
      banner(`ROUND ${G.round}`, 1100);
      logLine(`— Round ${G.round} —`);
      index = 0;
    }
    const unit = G.order[index];
    if (unit.hp > 0 && !unit.done) break;
    index++;
  }
  G.turnIdx = index;
  const unit = G.order[index];
  G.active = unit;
  G.inspect = unit;
  G.hasMoved = false;
  G.hasActed = false;
  G.undoPos = null;
  G.abilityMode = false;
  G.cursor = { x: unit.x, y: unit.y };

  if (unit.poison > 0) {
    unit.poison--;
    floater(unit.x, unit.y, 'poison -3', '#69d84f', 16);
    logLine(`Poison bites ${unit.name} for 3.`);
    unit.hp -= 3;
    if (unit.hp <= 0) {
      unit.hp = 0;
      logLine(`${unit.name} succumbs to poison.`);
      sfx.death();
      if (checkEnd()) return;
      unit.done = true;
      setTimeout(() => beginActivation(index + 1), 500);
      return;
    }
  }

  if (unit.side === 'hero') {
    G.phase = 'hero';
    G.moveMap = reachable(unit);
    sfx.turn();
  } else {
    G.phase = 'foe';
    G.moveMap = new Map();
    setTimeout(() => runEnemy(unit), SHOT ? 60000 : 520);
  }
}

function endActivation() {
  if (!G.active) return;
  G.active.done = true;
  G.abilityMode = false;
  if (checkEnd()) return;
  beginActivation(G.turnIdx + 1);
}

function checkEnd() {
  if (G.screen !== 'battle') return true;
  if (alive('foe').length === 0) {
    G.screen = 'victory';
    banner('VICTORY', 2200);
    sfx.victory();
    if (G.mode === 'campaign') {
      G.unlocked = Math.max(G.unlocked, Math.min(6, G.missionIdx + 2));
      try { localStorage.setItem('cinderwatch-unlocked', String(G.unlocked)); } catch { /* ignore */ }
    }
    return true;
  }
  if (alive('hero').length === 0) {
    G.screen = 'defeat';
    banner('THE FORD FALLS', 2200);
    sfx.defeat();
    return true;
  }
  return false;
}

function animateMove(unit, path, done) {
  if (!path || path.length === 0) { done(); return; }
  G.anim = { type: 'walk', unit, path, born: G.time, dur: 150 * path.length, from: { x: unit.x, y: unit.y } };
  const stepSfx = setInterval(() => sfx.step(), 150);
  setTimeout(() => {
    clearInterval(stepSfx);
    const last = path[path.length - 1];
    unit.x = last.x;
    unit.y = last.y;
    G.anim = null;
    done();
  }, 150 * path.length + 30);
}

function runEnemy(unit) {
  if (G.screen !== 'battle' || unit.hp <= 0) { endActivation(); return; }
  const plan = planEnemyTurn(unit, G.units, {
    reachable, rangeOf, units: G.units,
    coverAt: (x, y) => terrainAt(x, y).cover,
  });
  const path = plan.moveTo.path || [];
  animateMove(unit, path, () => {
    if (checkEnd()) return;
    const act = plan.action;
    if (act.type === 'attack' && act.target.hp > 0) {
      resolveAttack(unit, act.target, () => endActivation());
    } else if (act.type === 'heal' && act.target.hp > 0) {
      const healed = healUnit(act.target, 10);
      logLine(`${unit.name} the Shaman mends ${act.target.name} for ${healed}.`);
      sfx.heal();
      setTimeout(() => endActivation(), 620);
    } else {
      logLine(`${unit.name} the ${unit.cls} ${path.length ? 'advances' : 'holds position'}.`);
      setTimeout(() => endActivation(), 340);
    }
  });
}

// ---- rendering ----------------------------------------------------------

function addButton(id, x, y, w, h, label, opts = {}) {
  const b = { id, x, y, w, h, label, ...opts };
  G.buttons.push(b);
  const hovered = G.mouse.x >= x && G.mouse.x <= x + w && G.mouse.y >= y && G.mouse.y <= y + h;
  drawButton(ctx, b, hovered && !b.disabled);
  return b;
}

function text(str, x, y, size = 16, color = '#f2ead8', align = 'left', weight = 400) {
  ctx.fillStyle = color;
  ctx.font = `${weight} ${size}px Georgia, serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
}

function wrapText(str, x, y, maxWidth, size, color, lineHeight = size * 1.35) {
  ctx.font = `${size}px Georgia, serif`;
  const words = str.split(' ');
  let line = '';
  let cy = y;
  for (const word of words) {
    const trial = line ? line + ' ' + word : word;
    if (ctx.measureText(trial).width > maxWidth && line) {
      text(line, x, cy, size, color);
      line = word;
      cy += lineHeight;
    } else line = trial;
  }
  if (line) text(line, x, cy, size, color);
  return cy + lineHeight;
}

function drawBackground() {
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  grad.addColorStop(0, '#2a2138');
  grad.addColorStop(0.55, '#1d1729');
  grad.addColorStop(1, '#120e1a');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  // distant burning ridge silhouette
  ctx.fillStyle = 'rgba(90,50,60,0.5)';
  ctx.beginPath();
  ctx.moveTo(0, 66);
  for (let x = 0; x <= VIEW_W; x += 80) {
    ctx.lineTo(x + 40, 26 + Math.sin(x * 0.011) * 16);
    ctx.lineTo(x + 80, 58);
  }
  ctx.lineTo(VIEW_W, 72); ctx.lineTo(0, 72); ctx.closePath(); ctx.fill();
  const glow = ctx.createRadialGradient(1080, 30, 10, 1080, 30, 340);
  glow.addColorStop(0, 'rgba(255,140,60,0.35)');
  glow.addColorStop(1, 'rgba(255,140,60,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(700, 0, 580, 300);
}

function drawTopBar() {
  drawPanel(ctx, 12, 8, VIEW_W - 24, 56, 'rgba(22,18,32,0.94)');
  text('CINDERWATCH', 26, 30, 19, '#ffd97a', 'left', 700);
  text('TACTICS', 26, 50, 12, '#cbbd97', 'left', 700);
  // turn order: every living unit in initiative order, active enlarged
  const living = G.order.filter((u) => u.hp > 0);
  const spacing = Math.min(52, 760 / Math.max(1, living.length));
  const startX = 640 - (living.length - 1) * spacing / 2;
  living.forEach((unit, i) => {
    const cx = startX + i * spacing;
    const isActive = unit === G.active && G.screen === 'battle';
    if (unit.done && !isActive) ctx.globalAlpha = 0.42;
    drawPortrait(ctx, unit, cx, 36, isActive ? 24 : 19);
    ctx.globalAlpha = 1;
    if (isActive) {
      ctx.fillStyle = '#ffd97a';
      ctx.beginPath();
      ctx.moveTo(cx - 7, 64); ctx.lineTo(cx + 7, 64); ctx.lineTo(cx, 57);
      ctx.closePath(); ctx.fill();
    }
    // mini hp under portrait
    ctx.fillStyle = 'rgba(0,0,0,0.7)';
    ctx.fillRect(cx - 15, 57, 30, 4);
    ctx.fillStyle = unit.side === 'hero' ? '#69d84f' : '#ff5a4c';
    ctx.fillRect(cx - 15, 57, 30 * Math.max(0, unit.hp / unit.maxHp), 4);
  });
  text(`ROUND ${G.round}`, 1152, 27, 17, '#f2ead8', 'center', 700);
  text(G.mode === 'campaign' ? `Mission ${G.missionIdx + 1} of 6` : 'Skirmish',
    1152, 48, 13, '#cbbd97', 'center');
  addButton('mute', 1216, 16, 40, 40, isMuted() ? '✕' : '♪', { fontSize: 19 });
}

function unitDrawPos(unit) {
  const { px, py } = tileCenter(unit.x, unit.y);
  if (G.anim && G.anim.unit === unit) {
    if (G.anim.type === 'walk') {
      const t = Math.min(1, (G.time - G.anim.born) / G.anim.dur);
      const steps = [{ x: G.anim.from.x, y: G.anim.from.y }, ...G.anim.path];
      const f = t * (steps.length - 1);
      const i = Math.min(steps.length - 2, Math.floor(f));
      const frac = f - i;
      const a = tileCenter(steps[i].x, steps[i].y);
      const b = tileCenter(steps[i + 1].x, steps[i + 1].y);
      return { px: a.px + (b.px - a.px) * frac, py: a.py + (b.py - a.py) * frac - Math.abs(Math.sin(f * Math.PI)) * 5 };
    }
    if (G.anim.type === 'lunge') {
      const t = Math.min(1, (G.time - G.anim.born) / G.anim.dur);
      const bump = Math.sin(t * Math.PI) * 20;
      const target = tileCenter(G.anim.toward.x, G.anim.toward.y);
      const dx = Math.sign(target.px - px);
      const dy = Math.sign(target.py - py);
      return { px: px + dx * bump, py: py + dy * bump * 0.6 };
    }
  }
  return { px, py };
}

function targetableFoes() {
  if (G.screen !== 'battle' || G.phase !== 'hero' || !G.active || G.hasActed) return [];
  if (G.active.side !== 'hero') return [];
  if (G.abilityMode) {
    const ab = G.active.ability;
    if (ab.kind === 'venom') return alive('foe').filter((f) => dist(G.active, f) <= ab.range);
    return [];
  }
  return alive('foe').filter((f) => canAttackFrom(G.active, f));
}

function drawBoard() {
  ctx.save();
  if (G.shake > 0.2) {
    ctx.translate((rng() - 0.5) * G.shake, (rng() - 0.5) * G.shake);
  }
  // board frame
  ctx.fillStyle = '#241c14';
  roundRect(ctx, BOARD_X - 7, BOARD_Y - 7, COLS * TILE + 14, ROWS * TILE + 14, 12);
  ctx.fill();
  ctx.strokeStyle = 'rgba(232,182,76,0.6)';
  ctx.lineWidth = 2;
  ctx.stroke();

  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) drawTerrainTile(ctx, G.map[y][x], x, y, G.time);
  }

  const heroTurn = G.screen === 'battle' && G.phase === 'hero' && G.active && G.active.side === 'hero';
  // movement overlay: translucent blue + step cost, board stays readable
  if (heroTurn && !G.hasMoved && !G.abilityMode) {
    for (const spot of G.moveMap.values()) {
      const px = BOARD_X + spot.x * TILE;
      const py = BOARD_Y + spot.y * TILE;
      ctx.fillStyle = 'rgba(64,150,255,0.34)';
      ctx.fillRect(px + 2, py + 2, TILE - 4, TILE - 4);
      ctx.strokeStyle = 'rgba(150,205,255,0.85)';
      ctx.lineWidth = 1.6;
      ctx.strokeRect(px + 2.5, py + 2.5, TILE - 5, TILE - 5);
      ctx.fillStyle = 'rgba(255,255,255,0.92)';
      ctx.beginPath(); ctx.arc(px + TILE / 2, py + TILE / 2, 3.4, 0, 7); ctx.fill();
    }
  }
  // ability range overlay
  if (heroTurn && G.abilityMode && G.active.ability) {
    const ab = G.active.ability;
    const range = ab.range || 0;
    for (let y = 0; y < ROWS; y++) {
      for (let x = 0; x < COLS; x++) {
        if (dist(G.active, { x, y }) <= range && dist(G.active, { x, y }) >= 1) {
          ctx.fillStyle = 'rgba(180,110,255,0.26)';
          ctx.fillRect(BOARD_X + x * TILE + 2, BOARD_Y + y * TILE + 2, TILE - 4, TILE - 4);
        }
      }
    }
    // AoE / line preview under the cursor
    const aim = G.hover || G.cursor;
    if (aim && ab.kind === 'aoe' && dist(G.active, aim) <= range) {
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const x = aim.x + dx, y = aim.y + dy;
          if (!inBounds(x, y)) continue;
          ctx.fillStyle = 'rgba(255,110,40,0.5)';
          ctx.fillRect(BOARD_X + x * TILE + 2, BOARD_Y + y * TILE + 2, TILE - 4, TILE - 4);
          ctx.strokeStyle = '#ffb03c';
          ctx.strokeRect(BOARD_X + x * TILE + 2.5, BOARD_Y + y * TILE + 2.5, TILE - 5, TILE - 5);
        }
      }
    }
    if (aim && ab.kind === 'line') {
      const dx = Math.sign(aim.x - G.active.x);
      const dy = Math.sign(aim.y - G.active.y);
      if ((dx === 0) !== (dy === 0)) {
        for (let step = 1; step <= ab.range; step++) {
          const x = G.active.x + dx * step, y = G.active.y + dy * step;
          if (!inBounds(x, y)) break;
          ctx.fillStyle = 'rgba(76,195,232,0.45)';
          ctx.fillRect(BOARD_X + x * TILE + 2, BOARD_Y + y * TILE + 2, TILE - 4, TILE - 4);
        }
      }
    }
  }
  // path preview to hovered move tile
  if (heroTurn && !G.hasMoved && !G.abilityMode && G.hover) {
    const spot = G.moveMap.get(key(G.hover.x, G.hover.y));
    if (spot) {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 3.4;
      ctx.setLineDash([2, 7]);
      ctx.lineCap = 'round';
      ctx.beginPath();
      const start = tileCenter(G.active.x, G.active.y);
      ctx.moveTo(start.px, start.py);
      for (const step of spot.path) {
        const c = tileCenter(step.x, step.y);
        ctx.lineTo(c.px, c.py);
      }
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }
  // hover / cursor outline
  const outline = G.hover || G.cursor;
  if (outline && G.screen === 'battle') {
    ctx.strokeStyle = 'rgba(255,255,255,0.95)';
    ctx.lineWidth = 2.6;
    ctx.strokeRect(BOARD_X + outline.x * TILE + 1.5, BOARD_Y + outline.y * TILE + 1.5, TILE - 3, TILE - 3);
  }

  // units, back row first so figures overlap naturally
  const targets = new Set(targetableFoes());
  const sorted = [...G.units].filter((u) => u.hp > 0).sort((a, b) => a.y - b.y);
  for (const unit of sorted) {
    const { px, py } = unitDrawPos(unit);
    const isActive = unit === G.active && G.screen === 'battle';
    const bob = isActive ? Math.sin(G.time / 280) * 2.2 : Math.sin(G.time / 600 + unit.x * 2 + unit.y) * 1.1;
    drawUnitFigure(ctx, unit, px, py + 6, 1, { bob });
    drawUnitChrome(ctx, unit, px, py + 6, isActive, targets.has(unit), G.time);
    if (isActive && G.screen === 'battle') {
      ctx.fillStyle = '#ffd97a';
      ctx.beginPath();
      const ay = py - 58 + Math.sin(G.time / 240) * 3;
      ctx.moveTo(px - 8, ay); ctx.lineTo(px + 8, ay); ctx.lineTo(px, ay + 10);
      ctx.closePath(); ctx.fill();
    }
  }

  // projectiles
  for (const p of G.projectiles) {
    const t = Math.min(1, (G.time - p.born) / p.dur);
    const px = p.x0 + (p.x1 - p.x0) * t;
    const py = p.y0 + (p.y1 - p.y0) * t - Math.sin(t * Math.PI) * 34;
    if (p.kind === 'orb') {
      const glow = ctx.createRadialGradient(px, py, 1, px, py, 17);
      glow.addColorStop(0, '#ffffff'); glow.addColorStop(0.4, p.color); glow.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = glow;
      ctx.beginPath(); ctx.arc(px, py, 17, 0, 7); ctx.fill();
    } else {
      const ang = Math.atan2(p.y1 - p.y0, p.x1 - p.x0);
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(ang);
      ctx.strokeStyle = '#e8dcc0'; ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.moveTo(-13, 0); ctx.lineTo(11, 0); ctx.stroke();
      ctx.fillStyle = '#dfe6ee';
      ctx.beginPath(); ctx.moveTo(15, 0); ctx.lineTo(8, -3.4); ctx.lineTo(8, 3.4); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#c83c3c';
      ctx.fillRect(-15, -3.4, 6, 6.8);
      ctx.restore();
    }
  }
  // particles
  for (const p of G.particles) {
    const age = (G.time - p.born) / 1000;
    const alpha = Math.max(0, 1 - (G.time - p.born) / p.life);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.px + p.vx * age, p.py + p.vy * age + 190 * age * age, p.size, 0, 7);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  // floating combat text
  for (const f of G.floaters) {
    const t = (G.time - f.born) / f.life;
    ctx.globalAlpha = Math.max(0, 1 - t * t);
    ctx.font = `900 ${f.size}px Georgia, serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(10,6,4,0.9)';
    const fy = f.py - t * 46;
    ctx.strokeText(f.text, f.px, fy);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.px, fy);
  }
  ctx.globalAlpha = 1;
  ctx.restore();
}

function drawBar(x, y, w, frac, color, label) {
  ctx.fillStyle = 'rgba(0,0,0,0.65)';
  roundRect(ctx, x, y, w, 17, 6); ctx.fill();
  if (frac > 0) {
    ctx.fillStyle = color;
    roundRect(ctx, x + 1.5, y + 1.5, Math.max(8, (w - 3) * Math.min(1, frac)), 14, 5); ctx.fill();
  }
  text(label, x + w / 2, y + 9, 12.5, '#ffffff', 'center', 700);
}

function drawSidePanel() {
  const x = PANEL_X;
  const w = VIEW_W - PANEL_X - 14;
  drawPanel(ctx, x, 72, w, 562);
  const mission = MISSIONS[G.missionIdx];
  text(G.mode === 'campaign' ? mission.title.replace(/^Mission \d+ — /, '') : 'Skirmish at the Ford',
    x + 16, 94, 17, '#ffd97a', 'left', 700);
  const heroesLeft = alive('hero').length;
  const foesLeft = alive('foe').length;
  text(`Wardens ${heroesLeft}  ·  Raiders ${foesLeft}`, x + 16, 116, 14, '#cbbd97');

  const shown = (G.hover && unitAt(G.hover.x, G.hover.y)) || G.inspect || G.active;
  if (!shown) return;
  const isActiveHero = G.active && G.active.side === 'hero' && G.phase === 'hero';
  drawPortrait(ctx, shown, x + 52, 172, 38);
  text(shown.name, x + 104, 148, 21, '#ffffff', 'left', 700);
  text(`${shown.cls}${shown.boss ? ' · BOSS' : ''} · ${shown.side === 'hero' ? 'Cinderwatch' : 'Raider'}`,
    x + 104, 172, 14.5, shown.side === 'hero' ? '#ffd97a' : '#ff8a7a', 'left', 700);
  if (shown === G.active && G.screen === 'battle') {
    text(shown.side === 'hero' ? '▶ YOUR TURN' : '▶ ENEMY TURN', x + 104, 194, 13.5, '#69d84f', 'left', 700);
  } else if (shown.done) {
    text('acted this round ✓', x + 104, 194, 13, '#9a92ad');
  }
  drawBar(x + 16, 222, w - 32, shown.hp / shown.maxHp,
    shown.side === 'hero' ? '#4fae3a' : '#c83c3c', `HP ${Math.ceil(shown.hp)} / ${shown.maxHp}` +
    (shown.shield ? `  +${shown.shield} shield` : '') + (shown.poison ? '  · POISONED' : ''));
  if (shown.side === 'hero') {
    drawBar(x + 16, 246, w - 32, shown.mana / shown.maxMana, '#3a6fd8',
      `Mana ${shown.mana} / ${shown.maxMana}`);
  }
  // stat chips
  const stats = [
    ['MOVE', shown.move], ['RANGE', shown.minRange > 1 ? `${shown.minRange}-${shown.range}` : shown.range],
    ['ATK', shown.atk], ['DEF', shown.def], ['SPEED', shown.speed],
  ];
  stats.forEach(([label, value], i) => {
    const cx = x + 16 + i * ((w - 32) / 5);
    ctx.fillStyle = 'rgba(255,255,255,0.07)';
    roundRect(ctx, cx, 276, (w - 32) / 5 - 6, 46, 8); ctx.fill();
    text(label, cx + ((w - 32) / 5 - 6) / 2, 290, 11, '#cbbd97', 'center', 700);
    text(String(value), cx + ((w - 32) / 5 - 6) / 2, 310, 19, '#ffffff', 'center', 700);
  });
  if (shown.blurb) wrapText(shown.blurb, x + 16, 340, w - 32, 13.5, '#b8aec4');

  // combat preview when aiming at an enemy
  const aimUnit = G.hover ? unitAt(G.hover.x, G.hover.y) : null;
  let panelY = 372;
  if (isActiveHero && aimUnit && aimUnit.side === 'foe' && !G.hasActed && !G.abilityMode &&
      canAttackFrom(G.active, aimUnit)) {
    const prev = attackPreview(G.active, aimUnit);
    ctx.fillStyle = 'rgba(200,60,60,0.2)';
    roundRect(ctx, x + 14, panelY, w - 28, 74, 10); ctx.fill();
    ctx.strokeStyle = 'rgba(255,110,90,0.8)'; ctx.lineWidth = 1.6; ctx.stroke();
    text(`⚔ ${G.active.name} → ${aimUnit.name}`, x + 26, panelY + 17, 15, '#ffffff', 'left', 700);
    text(`Hit ${prev.hit}% · Damage ${prev.dmg - 1}–${prev.dmg + 2} · Crit ${prev.crit}%`,
      x + 26, panelY + 39, 14.5, '#ffd97a');
    const notes = [];
    if (prev.cover) notes.push(`cover -${prev.cover}%`);
    if (prev.flank) notes.push(`flank +${prev.flank * 2} dmg`);
    notes.push(prev.counter ? `counter ≈${prev.counter}` : 'no counter');
    text(notes.join(' · '), x + 26, panelY + 60, 13.5, '#e8c9c0');
    panelY += 86;
  } else if (isActiveHero && G.active.ability) {
    const ab = G.active.ability;
    ctx.fillStyle = G.abilityMode ? 'rgba(180,110,255,0.22)' : 'rgba(255,217,122,0.1)';
    roundRect(ctx, x + 14, panelY, w - 28, 74, 10); ctx.fill();
    ctx.strokeStyle = 'rgba(232,182,76,0.6)'; ctx.lineWidth = 1.4; ctx.stroke();
    text(`✦ ${ab.name}  (${ab.cost} mana${G.active.cooldown ? ` · ready in ${G.active.cooldown}` : ''})`,
      x + 26, panelY + 17, 15, '#ffd97a', 'left', 700);
    wrapText(ab.text, x + 26, panelY + 40, w - 52, 13.5, '#e8dfc8', 18);
    panelY += 86;
  }

  // action buttons
  const bw = (w - 44) / 2;
  if (G.screen === 'battle') {
    const ab = G.active && G.active.ability;
    addButton('ability', x + 14, 478, bw, 46,
      G.abilityMode ? '✦ Pick a target…' : `✦ Ability [1]`,
      { gold: Boolean(isActiveHero && ab && abilityReady(G.active)),
        disabled: !(isActiveHero && ab && abilityReady(G.active) && !G.hasActed), fontSize: 15 });
    addButton('undo', x + 30 + bw, 478, bw, 46, '↩ Undo move [U]',
      { disabled: !(isActiveHero && G.hasMoved && !G.hasActed && G.undoPos), fontSize: 15 });
    addButton('end', x + 14, 534, w - 28, 54,
      isActiveHero ? (G.hasActed || G.hasMoved ? 'End Turn  [Space]  ▶' : 'Wait / End Turn  [Space]  ▶')
        : 'Enemy is moving…',
      { gold: Boolean(isActiveHero), disabled: !isActiveHero, fontSize: 18 });
    addButton('menu', x + 14, 596, bw, 34, '☰ Menu', { fontSize: 14 });
    addButton('restart', x + 30 + bw, 596, bw, 34, '↻ Restart', { fontSize: 14 });
  }
}

function drawBottomStrip() {
  drawPanel(ctx, 12, 642, 848, 68, 'rgba(22,18,32,0.94)');
  const lines = G.log.slice(-2);
  lines.forEach((line, i) => {
    text((i === lines.length - 1 ? '▸ ' : '  ') + line, 28, 662 + i * 24, 15.5,
      i === lines.length - 1 ? '#f2ead8' : '#a99fba');
  });
  drawPanel(ctx, PANEL_X, 642, VIEW_W - PANEL_X - 14, 68, 'rgba(22,18,32,0.94)');
  const terr = G.hover ? terrainAt(G.hover.x, G.hover.y) : null;
  if (terr) {
    text(`${terr.name}`, PANEL_X + 16, 662, 15, '#ffd97a', 'left', 700);
    const bits = [];
    if (!terr.passable) bits.push('impassable');
    else bits.push(`move cost ${terr.move}`);
    if (terr.cover) bits.push(`cover ${terr.cover}%`);
    if (terr.rangeBonus) bits.push('+1 range');
    text(bits.join(' · '), PANEL_X + 16, 686, 13.5, '#cbbd97');
  } else {
    text('Blue = move · Red ring = attack', PANEL_X + 16, 662, 14, '#cbbd97');
    text('Arrows+Enter aim · 1 ability · Space end', PANEL_X + 16, 686, 13.5, '#a99fba');
  }
}

function drawBanner() {
  if (!G.banner || G.time > G.bannerUntil) return;
  const remain = G.bannerUntil - G.time;
  ctx.save();
  ctx.globalAlpha = Math.min(1, remain / 350);
  ctx.fillStyle = 'rgba(14,10,20,0.72)';
  ctx.fillRect(0, 316, VIEW_W, 84);
  ctx.fillStyle = '#ffd97a';
  ctx.fillRect(0, 316, VIEW_W, 2.4);
  ctx.fillRect(0, 397.6, VIEW_W, 2.4);
  text(G.banner, VIEW_W / 2, 359, 44, '#ffd97a', 'center', 700);
  ctx.restore();
}

function drawTitle() {
  drawBoard();
  drawSidePanel();
  drawBottomStrip();
  G.buttons = [];
  // dusk veil + title plate over the live battlefield
  ctx.fillStyle = 'rgba(12,8,20,0.58)';
  ctx.fillRect(0, 64, VIEW_W, VIEW_H - 64);
  drawPanel(ctx, 300, 92, 680, 548, 'rgba(24,19,36,0.96)');
  text('CINDERWATCH TACTICS', 640, 142, 46, '#ffd97a', 'center', 700);
  text('— Hold the Ashen Ford —', 640, 182, 21, '#f2ead8', 'center', 400);
  wrapText('Six wardens. Six missions. One burning river crossing. ' +
    'Out-position raiders, wargs and the Ashen Warlord on a grid where ' +
    'forest cover, watch hills and flanking decide who walks home.',
    368, 216, 544, 15.5, '#d8cdb2', 22);
  // hero roster strip
  HEROES.forEach((def, i) => {
    const cx = 404 + i * 94;
    const fake = { ...makeHero(def, 0, 0) };
    drawPortrait(ctx, fake, cx, 292, 30);
    text(def.cls, cx, 334, 12.5, '#cbbd97', 'center', 700);
  });
  addButton('campaign', 430, 362, 420, 54,
    G.unlocked > 1 ? `▶  Continue — Mission ${Math.min(6, G.unlocked)}` : '▶  Begin the Campaign',
    { gold: true, fontSize: 19 });
  // mission select chips
  MISSIONS.forEach((m, i) => {
    const locked = i + 1 > G.unlocked;
    addButton('mission-' + i, 404 + i * 80, 430, 70, 42, locked ? `🔒 ${i + 1}` : `⚔ ${i + 1}`,
      { disabled: locked, fontSize: 16 });
  });
  text('campaign missions', 640, 488, 12.5, '#9a92ad', 'center');
  addButton('skirmish', 404, 508, 224, 48, '⚄ Random Skirmish', { fontSize: 16 });
  addButton('daily', 652, 508, 224, 48, '☀ Daily Battle', { fontSize: 16 });
  HOW_TO.slice(0, 2).forEach((line, i) => text(line, 640, 580 + i * 21, 13.5, '#a99fba', 'center'));
}

function drawBrief() {
  drawBoard();
  drawSidePanel();
  drawBottomStrip();
  G.buttons = [];
  ctx.fillStyle = 'rgba(12,8,20,0.55)';
  ctx.fillRect(0, 64, VIEW_W, VIEW_H - 64);
  const mission = MISSIONS[G.missionIdx];
  drawPanel(ctx, 290, 128, 700, 452, 'rgba(24,19,36,0.97)');
  text(mission.title, 640, 176, 30, '#ffd97a', 'center', 700);
  wrapText(mission.brief, 352, 222, 576, 16.5, '#e8dfc8', 24);
  ctx.fillStyle = 'rgba(255,217,122,0.12)';
  roundRect(ctx, 340, 318, 600, 66, 10); ctx.fill();
  text('OBJECTIVE', 640, 338, 13, '#ffd97a', 'center', 700);
  wrapText(mission.objective, 366, 362, 548, 15, '#ffffff', 21);
  HEROES.forEach((def, i) => {
    const cx = 404 + i * 94;
    drawPortrait(ctx, makeHero(def, 0, 0), cx, 434, 28);
    text(def.name.split(' ')[0] === 'Ser' || def.name.split(' ')[0] === 'Mother'
      ? def.name.split(' ')[1] : def.name.split(' ')[0], cx, 474, 12, '#cbbd97', 'center', 700);
  });
  addButton('deploy', 460, 500, 360, 56, '⚔  Deploy the Wardens', { gold: true, fontSize: 19 });
  addButton('back', 352, 512, 92, 36, '← Back', { fontSize: 14 });
}

function drawEndOverlay() {
  drawBoard();
  drawSidePanel();
  drawBottomStrip();
  G.buttons = []; // panel buttons sit under the veil; only overlay buttons count
  ctx.fillStyle = 'rgba(12,8,20,0.6)';
  ctx.fillRect(0, 64, VIEW_W, VIEW_H - 64);
  const won = G.screen === 'victory';
  drawPanel(ctx, 340, 118, 600, 492, 'rgba(24,19,36,0.97)');
  text(won ? '★ VICTORY ★' : 'THE FORD FALLS', 640, 168, 44, won ? '#ffd97a' : '#ff8a7a', 'center', 700);
  text(won
    ? (G.mode === 'campaign' && G.missionIdx === 5
      ? 'Vargath is ash. The bell rings over a quiet ford.'
      : 'The raiders break and run for the far bank.')
    : 'The wardens fall, but the ford remembers. Try again.',
    640, 208, 16.5, '#e8dfc8', 'center');
  const survivors = alive('hero');
  survivors.forEach((unit, i) => {
    const cx = 640 + (i - (survivors.length - 1) / 2) * 86;
    drawPortrait(ctx, unit, cx, 266, 32);
    text(unit.cls, cx, 310, 12, '#cbbd97', 'center', 700);
  });
  const rows = [
    ['Rounds fought', G.round],
    ['Raiders defeated', G.stats.kills],
    ['Damage dealt', G.stats.damage],
    ['Healing done', G.stats.healed],
    ['Wardens standing', `${survivors.length} / 6`],
  ];
  rows.forEach(([label, value], i) => {
    const y = 348 + i * 27;
    text(label, 470, y, 15.5, '#cbbd97');
    text(String(value), 810, y, 15.5, '#ffffff', 'right', 700);
  });
  if (won && G.mode === 'campaign' && G.missionIdx < 5) {
    addButton('next', 372, 520, 252, 54, '▶ Next Mission', { gold: true, fontSize: 17 });
    addButton('menu', 648, 520, 252, 54, '☰ Title Screen', { fontSize: 17 });
  } else {
    addButton('again', 372, 520, 252, 54, won ? '↻ Play Again' : '↻ Retry Mission',
      { gold: true, fontSize: 17 });
    addButton('menu', 648, 520, 252, 54, '☰ Title Screen', { fontSize: 17 });
  }
}

// Cover-shot ribbon: the live battle plus the game's name, so the first
// screenshot reads as a complete tactics game at thumbnail size.
function drawCoverRibbon() {
  ctx.save();
  const grad = ctx.createLinearGradient(0, 560, 0, 720);
  grad.addColorStop(0, 'rgba(12,8,20,0)');
  grad.addColorStop(0.45, 'rgba(12,8,20,0.88)');
  grad.addColorStop(1, 'rgba(12,8,20,0.97)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 540, VIEW_W, 180);
  ctx.shadowColor = 'rgba(0,0,0,0.9)';
  ctx.shadowBlur = 10;
  text('CINDERWATCH TACTICS', 640, 632, 54, '#ffd97a', 'center', 700);
  ctx.shadowBlur = 6;
  text('Hold the Ashen Ford · 6 wardens · 6 missions · cover, hills & flanking decide the fight',
    640, 676, 19, '#f2ead8', 'center', 700);
  ctx.restore();
}

// ---- input --------------------------------------------------------------

function canvasPos(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (event.clientX - rect.left) * VIEW_W / rect.width,
    y: (event.clientY - rect.top) * VIEW_H / rect.height,
  };
}

function heroCanAct() {
  return G.screen === 'battle' && G.phase === 'hero' && G.active && G.active.side === 'hero';
}

function tryTileAction(tile) {
  if (!heroCanAct() || !tile) return;
  const unit = G.active;
  const clicked = unitAt(tile.x, tile.y);
  if (G.abilityMode) {
    if (castAbilityAt(unit, tile)) {
      G.moveMap = reachable(unit);
      if (unit.ability.kind === 'shield' || unit.ability.kind === 'heal') { /* may still move */ }
    } else {
      logLine('That target is out of reach for ' + unit.ability.name + '.');
      sfx.click();
    }
    return;
  }
  if (clicked && clicked.side === 'foe' && !G.hasActed && canAttackFrom(unit, clicked)) {
    G.hasActed = true;
    G.phase = 'anim';
    resolveAttack(unit, clicked, () => {
      if (checkEnd()) return;
      G.phase = 'hero';
      G.moveMap = G.hasMoved ? new Map() : reachable(unit);
      logLine(`${unit.name} can still move, or end the turn.`);
    });
    return;
  }
  if (!G.hasMoved && G.moveMap.has(key(tile.x, tile.y))) {
    const spot = G.moveMap.get(key(tile.x, tile.y));
    G.undoPos = { x: unit.x, y: unit.y };
    G.hasMoved = true;
    G.phase = 'anim';
    animateMove(unit, spot.path, () => {
      G.phase = 'hero';
      G.moveMap = new Map();
      const terr = terrainAt(unit.x, unit.y);
      logLine(`${unit.name} moves to ${terr.name}` +
        (terr.cover ? ` (cover ${terr.cover}%)` : '') +
        (terr.rangeBonus ? ' (+1 range)' : '') + '.');
    });
    return;
  }
  if (clicked) {
    G.inspect = clicked;
    sfx.select();
  }
}

function pressButton(id) {
  sfx.unlock();
  if (id === 'mute') { toggleMute(); return; }
  if (id === 'campaign') {
    const idx = Math.min(5, G.unlocked - 1);
    startBattle(idx); G.screen = 'brief'; sfx.click(); return;
  }
  if (id.startsWith('mission-')) {
    const idx = Number(id.slice(8));
    startBattle(idx); G.screen = 'brief'; sfx.click(); return;
  }
  if (id === 'skirmish') { startBattle(randInt(0, 5), 'skirmish'); banner('SKIRMISH', 1200); return; }
  if (id === 'daily') {
    const today = new Date();
    const seed = today.getFullYear() * 10000 + (today.getMonth() + 1) * 100 + today.getDate();
    G.rngState = seed;
    startBattle(seed % 6, 'daily', seed);
    banner('DAILY BATTLE', 1200);
    return;
  }
  if (id === 'deploy') { startBattle(G.missionIdx); banner('ROUND 1', 1100); startMusic(); return; }
  if (id === 'back' || id === 'menu') {
    startBattle(G.missionIdx); G.screen = 'title'; return;
  }
  if (id === 'next') {
    startBattle(Math.min(5, G.missionIdx + 1)); G.screen = 'brief'; return;
  }
  if (id === 'again') { startBattle(G.missionIdx, G.mode); banner('ROUND 1', 1100); return; }
  if (id === 'restart') { startBattle(G.missionIdx, G.mode); banner('ROUND 1', 1100); return; }
  if (!heroCanAct()) return;
  if (id === 'ability') {
    const ab = G.active.ability;
    if (ab.kind === 'shield') { castAbilityAt(G.active, G.active); G.moveMap = reachable(G.active); }
    else { G.abilityMode = !G.abilityMode; sfx.select(); }
    return;
  }
  if (id === 'undo' && G.undoPos && !G.hasActed) {
    G.active.x = G.undoPos.x;
    G.active.y = G.undoPos.y;
    G.hasMoved = false;
    G.undoPos = null;
    G.moveMap = reachable(G.active);
    logLine(`${G.active.name} steps back.`);
    sfx.click();
    return;
  }
  if (id === 'end') { sfx.click(); endActivation(); }
}

canvas.addEventListener('pointermove', (event) => {
  const pos = canvasPos(event);
  G.mouse = pos;
  G.hover = tileAt(pos.x, pos.y);
});
canvas.addEventListener('pointerdown', (event) => {
  sfx.unlock();
  startMusic();
  const pos = canvasPos(event);
  G.mouse = pos;
  for (const b of [...G.buttons].reverse()) {
    if (!b.disabled && pos.x >= b.x && pos.x <= b.x + b.w && pos.y >= b.y && pos.y <= b.y + b.h) {
      pressButton(b.id);
      return;
    }
  }
  const tile = tileAt(pos.x, pos.y);
  if (tile) { G.cursor = tile; tryTileAction(tile); }
});
canvas.addEventListener('contextmenu', (event) => {
  event.preventDefault();
  G.abilityMode = false;
});

window.addEventListener('keydown', (event) => {
  const k = event.key;
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' ', 'Tab'].includes(k)) event.preventDefault();
  sfx.unlock();
  if (k === 'm' || k === 'M') { toggleMute(); return; }
  if (G.screen === 'title' && (k === 'Enter' || k === ' ')) { pressButton('campaign'); return; }
  if (G.screen === 'brief' && k === 'Enter') { pressButton('deploy'); return; }
  if (!heroCanAct()) return;
  if (k === 'ArrowLeft') G.cursor.x = Math.max(0, G.cursor.x - 1);
  else if (k === 'ArrowRight') G.cursor.x = Math.min(COLS - 1, G.cursor.x + 1);
  else if (k === 'ArrowUp') G.cursor.y = Math.max(0, G.cursor.y - 1);
  else if (k === 'ArrowDown') G.cursor.y = Math.min(ROWS - 1, G.cursor.y + 1);
  else if (k === 'Enter') { G.hover = { ...G.cursor }; tryTileAction({ ...G.cursor }); }
  else if (k === 'Tab') {
    const heroes = alive('hero');
    const next = heroes[(heroes.indexOf(G.inspect) + 1) % heroes.length];
    G.inspect = next;
    G.cursor = { x: next.x, y: next.y };
  }
  else if (k === '1') pressButton('ability');
  else if (k === 'u' || k === 'U') pressButton('undo');
  else if (k === ' ') pressButton('end');
  else if (k === 'Escape') G.abilityMode = false;
  G.hover = { ...G.cursor };
});

// ---- screenshot scenes --------------------------------------------------
// ?shot=cover|battle|ability|victory stages a rich, honest mid-battle
// moment with the real rules and renderer, for the dossier screenshots.

function stageUnits(placements) {
  for (const [name, x, y, hp] of placements) {
    const unit = G.units.find((u) => u.name === name);
    if (!unit) continue;
    unit.x = x; unit.y = y;
    if (hp) unit.hp = Math.min(unit.maxHp, hp);
  }
}

function setupShot(kind) {
  if (kind === 'victory') {
    startBattle(5, 'campaign', 424242);
    stageUnits([
      ['Ser Brannock', 6, 3, 26], ['Wren Halloway', 5, 1, 18], ['Odessa Pyre', 5, 5, 15],
      ['Mother Sella', 4, 4, 21], ['Kett Vane', 7, 4, 19], ['Tomas Rook', 6, 6, 24],
    ]);
    for (const foe of alive('foe')) foe.hp = 0;
    G.round = 7;
    G.stats = { kills: 9, damage: 214, healed: 36, rounds: 7 };
    G.screen = 'victory';
    G.banner = '';
    logLine('Vargath the Ashen falls. The ford is free.');
    return;
  }
  const mission = kind === 'cover' ? 5 : 2;
  startBattle(mission, 'campaign', 987654);
  if (kind === 'cover') {
    stageUnits([
      ['Ser Brannock', 5, 3, 29], ['Wren Halloway', 4, 1, 22], ['Odessa Pyre', 4, 5, 20],
      ['Mother Sella', 3, 4, 24], ['Kett Vane', 6, 5, 21], ['Tomas Rook', 5, 6, 28],
    ]);
    const foes = alive('foe');
    const spots = [[8, 3], [8, 5], [10, 1], [10, 6], [7, 1], [7, 7], [10, 3], [7, 4], [9, 6]];
    foes.forEach((foe, i) => { foe.x = spots[i][0]; foe.y = spots[i][1]; foe.hp = Math.max(6, foe.maxHp - i * 3); });
  } else {
    stageUnits([
      ['Ser Brannock', 5, 3, 27], ['Wren Halloway', 4, 2, 19], ['Odessa Pyre', 4, 5, 17],
      ['Mother Sella', 3, 4, 24], ['Kett Vane', 6, 6, 22], ['Tomas Rook', 5, 5, 25],
    ]);
    const foes = alive('foe');
    const spots = [[6, 2], [7, 3], [8, 4], [10, 2], [7, 6], [10, 6], [9, 5], [10, 7]];
    foes.forEach((foe, i) => { foe.x = spots[i][0]; foe.y = spots[i][1]; foe.hp = Math.max(5, foe.maxHp - i * 2); });
  }
  G.round = 3;
  buildOrder();
  const heroName = kind === 'ability' ? 'Odessa Pyre' : 'Wren Halloway';
  const hero = G.units.find((u) => u.name === heroName);
  // mark earlier initiative units as already acted this round
  for (const u of G.order) {
    if (u === hero) break;
    u.done = true;
  }
  G.turnIdx = G.order.indexOf(hero);
  G.active = hero;
  G.inspect = hero;
  G.phase = 'hero';
  G.hasMoved = false;
  G.hasActed = false;
  G.moveMap = reachable(hero);
  G.screen = 'battle';
  G.banner = '';
  if (kind === 'ability') {
    G.abilityMode = true;
    G.hover = { x: 7, y: 4 };
    G.cursor = { x: 7, y: 4 };
    // cluster foes inside the blast so the preview tells the story
    const foes = alive('foe');
    foes[1].x = 7; foes[1].y = 3;
    foes[2].x = 8; foes[2].y = 4;
    foes[6].x = 7; foes[6].y = 5;
    hero.x = 4; hero.y = 4;
    G.moveMap = reachable(hero);
  } else {
    // aim at a raider inside bow range so the preview panel shows
    const target = alive('foe').find((f) => canAttackFrom(hero, f)) || alive('foe')[0];
    G.hover = { x: target.x, y: target.y };
    G.cursor = { x: target.x, y: target.y };
  }
  logLine('Kett Vane crits a raider for 13 (flanked x1).');
  logLine(`${hero.name} to act — blue tiles move, red rings can be struck.`);
  // a few frozen-in-flight effects so the still frame feels alive
  G.floaters.push({ px: tileCenter(7, 3).px, py: tileCenter(7, 3).py - 52, text: 'CRIT 13', color: '#ffd97a', size: 24, born: 1000, life: 60000 });
  G.time = 1000;
  burst(7, 3, ['#ff7a3c', '#ffd97a', '#fff3cf'], 18, 120);
  for (const p of G.particles) { p.life = 60000; p.born = 1000; }
}

// ---- main loop ----------------------------------------------------------

function frame(now) {
  // screenshot scenes hold a frozen, composed instant
  G.time = SHOT ? 1400 : now;
  if (SHOT) now = 1400;
  G.buttons = [];
  G.floaters = G.floaters.filter((f) => now - f.born < f.life);
  G.particles = G.particles.filter((p) => now - p.born < p.life);
  G.projectiles = G.projectiles.filter((p) => now - p.born < p.dur + 40);
  G.shake *= 0.88;
  if (!SHOT && rng() < 0.12) {
    G.particles.push({
      px: rng() * VIEW_W, py: VIEW_H + 6, vx: -12 - rng() * 22, vy: -46 - rng() * 40,
      size: 1.4 + rng() * 2, color: '#ff9a3c', born: now, life: 2600,
    });
  }
  drawBackground();
  drawTopBar();
  if (G.screen === 'title') {
    drawTitle();
  } else if (G.screen === 'brief') {
    drawBrief();
  } else if (G.screen === 'victory' || G.screen === 'defeat') {
    drawEndOverlay();
  } else {
    drawBoard();
    drawSidePanel();
    drawBottomStrip();
    if (SHOT === 'cover') drawCoverRibbon();
  }
  drawBanner();
  requestAnimationFrame(frame);
}

// Boot: a posed battlefield behind the title, or a staged screenshot scene.
if (SHOT) {
  setupShot(SHOT);
} else {
  startBattle(0, 'campaign', 20261213);
  G.screen = 'title';
  G.banner = '';
}
requestAnimationFrame(frame);
