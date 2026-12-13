// ai.js — enemy decision-making for Cinderwatch Tactics.
// planEnemyTurn() is pure: given the board helpers it returns where the
// unit should walk and whom it should strike, heal or curse. game.js
// animates and resolves the plan, so AI choices stay testable.

function dist(a, b) { return Math.abs(a.x - b.x) + Math.abs(a.y - b.y); }

// Score a hero as a target: prefer the wounded, the fragile and the close;
// healers and pyromancers draw extra attention, shielded knights less.
function targetScore(enemy, hero) {
  let score = 60 - hero.hp * 1.1 - dist(enemy, hero) * 2.2;
  if (hero.heroId === 'cleric') score += 14;
  if (hero.heroId === 'mage') score += 10;
  if (hero.heroId === 'archer') score += 6;
  if (hero.shield > 0) score -= 8;
  if (hero.hp <= enemy.atk) score += 26; // finish the job
  return score;
}

export function pickTarget(enemy, heroes) {
  let best = null;
  let bestScore = -Infinity;
  for (const hero of heroes) {
    if (hero.hp <= 0) continue;
    const s = targetScore(enemy, hero);
    if (s > bestScore) { bestScore = s; best = hero; }
  }
  return best;
}

// helpers: reachable(unit) -> Map "x,y" -> {x,y,cost,path}
//          rangeOf(unit, at) -> effective attack range from a tile
//          coverAt(x,y) -> cover value of a tile
export function planEnemyTurn(enemy, units, helpers) {
  const heroes = units.filter((u) => u.side === 'hero' && u.hp > 0);
  const allies = units.filter((u) => u.side === 'foe' && u.hp > 0 && u !== enemy);
  const spots = [...helpers.reachable(enemy).values()];
  spots.push({ x: enemy.x, y: enemy.y, cost: 0, path: [] });

  // Shamans mend first: heal the most wounded ally in reach, else retreat.
  if (enemy.ai === 'mend') {
    const wounded = allies
      .filter((a) => a.hp < a.maxHp * 0.75)
      .sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0];
    if (wounded) {
      const castSpots = spots.filter((s) => dist(s, wounded) <= 3);
      if (castSpots.length) {
        castSpots.sort((a, b) => a.cost - b.cost);
        return { moveTo: castSpots[0], action: { type: 'heal', target: wounded } };
      }
      spots.sort((a, b) => dist(a, wounded) - dist(b, wounded) || a.cost - b.cost);
      return { moveTo: spots[0], action: { type: 'wait' } };
    }
    // nobody hurt: hang back behind the line, lob a weak bolt if possible
    const bolt = bestAttackSpot(enemy, heroes, spots, helpers, true);
    if (bolt) return bolt;
    spots.sort((a, b) => nearestHeroDist(b, heroes) - nearestHeroDist(a, heroes));
    return { moveTo: spots[0], action: { type: 'wait' } };
  }

  // Bosses and rushers take the best attack they can reach this turn.
  const attack = bestAttackSpot(enemy, heroes, spots, helpers, false);
  if (attack) return attack;

  // No attack available: advance. Wargs swing wide for a flank, kiters
  // keep their distance, everyone else closes on the chosen victim.
  const victim = pickTarget(enemy, heroes);
  if (!victim) return { moveTo: spots[0], action: { type: 'wait' } };
  if (enemy.ai === 'kite') {
    spots.sort((a, b) => {
      const da = Math.abs(dist(a, victim) - enemy.range);
      const db = Math.abs(dist(b, victim) - enemy.range);
      return da - db || helpers.coverAt(b.x, b.y) - helpers.coverAt(a.x, a.y);
    });
  } else if (enemy.ai === 'flank') {
    spots.sort((a, b) => {
      const flankA = flankValue(a, victim, units);
      const flankB = flankValue(b, victim, units);
      return (dist(a, victim) - flankA * 2) - (dist(b, victim) - flankB * 2);
    });
  } else {
    spots.sort((a, b) => dist(a, victim) - dist(b, victim) || a.cost - b.cost);
  }
  return { moveTo: spots[0], action: { type: 'wait' } };
}

function nearestHeroDist(spot, heroes) {
  return Math.min(...heroes.map((h) => dist(spot, h)));
}

// How many of the victim's other neighbours are already held by foes:
// stepping in beside them earns the flanking damage bonus.
function flankValue(spot, victim, units) {
  if (dist(spot, victim) !== 1) return 0;
  return units.filter((u) => u.side === 'foe' && u.hp > 0 && dist(u, victim) === 1).length;
}

function bestAttackSpot(enemy, heroes, spots, helpers, cautious) {
  let best = null;
  let bestScore = -Infinity;
  for (const spot of spots) {
    const range = helpers.rangeOf(enemy, spot);
    for (const hero of heroes) {
      const d = dist(spot, hero);
      if (d < enemy.minRange || d > range) continue;
      let score = targetScore(enemy, hero) + helpers.coverAt(spot.x, spot.y) * 0.35;
      score += flankValue(spot, hero, helpers.units) * 9;
      if (cautious) score += nearestHeroDist(spot, heroes) * 2;
      if (enemy.ai === 'kite' && d === 1) score -= 18; // ranged units hate melee
      score -= spot.cost * 0.6;
      if (score > bestScore) {
        bestScore = score;
        best = { moveTo: spot, action: { type: 'attack', target: hero } };
      }
    }
  }
  return best;
}
