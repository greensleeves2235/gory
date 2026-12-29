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
    '--use-gl=angle',
    '--use-angle=swiftshader',
    '--enable-unsafe-swiftshader',
    '--ignore-gpu-blocklist',
    `--window-size=${W},${H}`,
    '--disable-dev-shm-usage',
  ],
});
const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
const logs = [];
page.on('console', (msg) => logs.push(`[${msg.type()}] ${msg.text()}`));
page.on('pageerror', (err) => logs.push(`[PAGEERROR] ${err.message}\n${err.stack || ''}`));
page.on('requestfailed', (req) => logs.push(`[REQFAIL] ${req.url()} ${req.failure()?.errorText}`));

await page.goto(URL, { waitUntil: 'networkidle', timeout: 60000 });
await page.waitForTimeout(2500);
const info = await page.evaluate(() => {
  const g = window.game;
  return {
    hasGame: !!g,
    state: g?.state,
    loading: document.getElementById('loading-screen')?.className,
    title: document.getElementById('title-screen')?.className,
    hud: document.getElementById('hud')?.className,
    renderer: g
      ? {
          calls: g.renderer.info.render.calls,
          tris: g.renderer.info.render.triangles,
          geo: g.renderer.info.memory.geometries,
          tex: g.renderer.info.memory.textures,
        }
      : null,
  };
});
console.log(JSON.stringify({ info, logs }, null, 2));
await page.screenshot({ path: 'shots/title.png' });
await browser.close();
