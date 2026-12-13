// Cinderwatch Tactics — hand-in program (Node 22, standard library only).
// The playable game lives in game/ as plain static files (index.html plus ES
// modules, canvas art and WebAudio sound, no network). This program copies
// game/ and screenshots/ next to itself into the output folder and writes
// dossier.json there with the vendored make.fun dossier builder, so the
// judge reads exactly the screenshots and source outline we shipped.
//
// Local check:  mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// Play locally: python3 -m http.server 8080 --directory game

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const rootDir = fileURLToPath(new URL('.', import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// Caps mirror the scorer: dossier text budget, at most four screenshots of
// 256 KiB each, and the game tree limits (files, total bytes, path bytes).
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function copyEntryTree(): void {
  mkdirSync(outputDir, { recursive: true });
  cpSync(join(rootDir, 'game'), join(outputDir, 'game'), { recursive: true });
  mkdirSync(join(outputDir, 'screenshots'), { recursive: true });
  const shots = join(rootDir, 'screenshots');
  if (existsSync(shots)) {
    cpSync(shots, join(outputDir, 'screenshots'), { recursive: true });
  }
}

copyEntryTree();

// A short manifest in the log makes local hand-in checks easy to eyeball:
// the six wardens, six missions and four screenshots should all be present.
const expectedShots = ['1-cover.jpg', '2-battle.jpg', '3-ability.jpg', '4-victory.jpg'];
for (const shot of expectedShots) {
  if (!existsSync(join(rootDir, 'screenshots', shot))) {
    console.warn(`cinderwatch: warning — screenshots/${shot} is missing`);
  }
}

try {
  const dossier = buildDossier(outputDir, caps);
  writeFileSync(join(outputDir, 'dossier.json'), dossier);
  console.log(`cinderwatch: dossier.json written (${dossier.length} bytes) to ${outputDir}`);
  console.log('cinderwatch: game/ + screenshots/ copied; the ford is ready to judge');
} catch (err) {
  if (err instanceof DossierError) {
    console.error(`cinderwatch: dossier refused — ${err.message}`);
    console.error('check screenshot count/size and game/ file limits, then rerun');
    process.exitCode = 1;
  } else {
    throw err;
  }
}
