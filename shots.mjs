// shots.mjs — render the four dossier screenshots from the real game.
// Serves game/ on a local port, drives headless Chromium to each staged
// ?shot= scene, then crops the capture to exactly 1280x720 JPEG.
// Usage: node shots.mjs

import { createServer } from 'node:http';
import { readFileSync, existsSync, mkdirSync } from 'node:fs';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const run = promisify(execFile);
import { join, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { homedir } from 'node:os';

const here = fileURLToPath(new URL('.', import.meta.url));
const gameDir = join(here, 'game');
const shotsDir = join(here, 'screenshots');
mkdirSync(shotsDir, { recursive: true });

const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
const server = createServer((req, res) => {
  const path = req.url.split('?')[0];
  const file = join(gameDir, path === '/' ? 'index.html' : path);
  if (!existsSync(file)) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'Content-Type': MIME[extname(file)] || 'application/octet-stream' });
  res.end(readFileSync(file));
});

const chrome = join(homedir(), '.cache/ms-playwright/chromium-1187/chrome-linux/chrome');
const scenes = [
  ['cover', '1-cover.jpg'],
  ['battle', '2-battle.jpg'],
  ['ability', '3-ability.jpg'],
  ['victory', '4-victory.jpg'],
];

await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const port = server.address().port;
try {
  for (const [scene, out] of scenes) {
    const raw = join(shotsDir, `raw-${scene}.png`);
    // async exec: the static server above lives in this same process,
    // so a synchronous spawn would starve it and hang the browser
    await run(chrome, [
      '--headless=new', '--disable-gpu', '--no-sandbox', '--hide-scrollbars',
      '--window-size=1280,807', '--virtual-time-budget=2600',
      `--screenshot=${raw}`,
      `http://127.0.0.1:${port}/index.html?shot=${scene}&seed=7`,
    ]);
    await run('ffmpeg', [
      '-y', '-loglevel', 'error', '-i', raw,
      '-vf', 'crop=1280:720:0:0', '-q:v', '4', join(shotsDir, out),
    ]);
    await run('rm', [raw]);
    console.log('shot', scene, '->', out);
  }
} finally {
  server.close();
}
