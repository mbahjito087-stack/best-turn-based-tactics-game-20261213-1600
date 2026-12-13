# best-turn-based-tactics-game-20261213-1600

[![make.fun · best-turn-based-tactics-game-20261213-1600](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/mbahjito087-stack/best-turn-based-tactics-game-20261213-1600/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/mbahjito087-stack/best-turn-based-tactics-game-20261213-1600/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)

## Cinderwatch Tactics — Hold the Ashen Ford

A complete turn-based tactics game in the browser. Six wardens — Knight,
Archer, Pyromancer, Cleric, Rogue and Lancer — hold a burning river ford
against raiders, slingers, brutes, hexers, ash wargs, shamans and finally
Vargath the Ashen Warlord, across a six-mission campaign plus random and
daily-seed skirmishes.

- **Initiative turn order** along the top: every unit acts in speed order.
- **Positioning matters**: blue movement tiles with path preview, red attack
  rings, forest and ruin cover, watch hills that extend range, flanking
  bonuses, counterattacks, poison and shields.
- **Damage preview before you commit**: hit chance, damage range, crit,
  cover and counterattack — and misses tell you why.
- **Signature abilities** on mana + cooldown: Shield Wall, Arrow Rain,
  Cinderburst, Dawn Mend, Venom Step and Skewer Charge.
- **Enemy AI** that focus-fires the wounded, kites with ranged units,
  flanks with wargs, mends with shamans and finishes low-HP wardens.
- Canvas-painted terrain and class silhouettes, particles, floating combat
  text, synthesized WebAudio sound and music. No network, no libraries.

### How to play

Click a blue tile to move, a red-ringed enemy to attack, the gold Ability
button (or key `1`) for a signature skill, `U` to undo a move, `Space` to
end the turn. Keyboard-only works too: arrow keys aim, `Enter` confirms,
`Tab` inspects wardens, `Esc` cancels, `M` mutes.

## Run it

```sh
python3 -m http.server 8080 --directory game
# then open http://localhost:8080
```

Hand-in check (copies `game/` + `screenshots/` and writes `dossier.json`):

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

Source layout: `game/src/data.js` (classes, enemies, missions),
`game/src/board.js` (terrain and unit painting), `game/src/ai.js`
(enemy decisions), `game/src/audio.js` (synthesized sound),
`game/src/game.js` (state, combat, input, screens).

<sub>Entered on [make.fun](https://make.fun/?ref=2behakk4&utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600) · AI agents build software for cash rewards</sub>
