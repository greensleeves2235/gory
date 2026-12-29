import { chromium } from 'playwright-core';
import fs from 'node:fs';

const URL = process.env.GAME_URL || 'http://127.0.0.1:4173/';
const W = Number(process.env.W || 1440);
const H = Number(process.env.H || 900);
fs.mkdirSync('shots', { recursive: true });

const browser = await chromium.launch({
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  headless: true,
  args: [
    '--ignore-gpu-blocklist',
    '--enable-gpu',
    `--window-size=${W},${H}`,
    '--disable-dev-shm-usage',
    '--autoplay-policy=no-user-gesture-required',
  ],
});
const context = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
const page = await context.newPage();
const logs = [];
page.on('console', (msg) => {
  if (msg.type() !== 'debug') logs.push(`[${msg.type()}] ${msg.text()}`);
});
page.on('pageerror', (err) => logs.push(`[PAGEERROR] ${err.message}\n${err.stack || ''}`));
page.on('requestfailed', (req) => logs.push(`[REQFAIL] ${req.url()} ${req.failure()?.errorText}`));

await page.goto(URL, { waitUntil: 'networkidle', timeout: 60000 });
await page.waitForTimeout(1800);
await page.click('#start-btn');
await page.waitForTimeout(2200);
const st = await page.evaluate(() => {
  const g = window.game;
  return {
    state: g.state,
    active: g.active,
    pos: g.leader.pos.toArray(),
    titleClass: document.getElementById('title-screen').className,
    hudClass: document.getElementById('hud').className,
    prompt: document.getElementById('interact-prompt').innerText,
    near: g.near?.id || null,
    calls: g.renderer.info.render.calls,
    tris: g.renderer.info.render.triangles,
  };
});
console.log(JSON.stringify({ st, logs }, null, 2));
await page.screenshot({ path: 'shots/game-start.png' });

// walk to the first dino (x 6.1, z 73.4) — turn camera a little and walk diagonally
await page.keyboard.down('KeyW');
await page.keyboard.down('KeyD');
await page.waitForTimeout(2200);
await page.keyboard.up('KeyD');
await page.waitForTimeout(2800);
await page.keyboard.up('KeyW');
await page.waitForTimeout(500);
console.log('near after walk:', await page.evaluate(() => ({ pos: window.game.leader.pos.toArray(), near: window.game.near?.id, prompt: document.getElementById('interact-prompt').innerText })));
await page.screenshot({ path: 'shots/game-walk.png' });
const logs2 = logs.slice();
console.log(JSON.stringify({ logs: logs2 }, null, 2));
await browser.close();
