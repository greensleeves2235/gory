import { chromium } from 'playwright-core';
import fs from 'node:fs';
fs.mkdirSync('shots', { recursive: true });
const browser = await chromium.launch({
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  headless: true,
  args: ['--ignore-gpu-blocklist', '--enable-gpu', '--window-size=1440,900', '--autoplay-policy=no-user-gesture-required'],
});
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
const logs = [];
page.on('console', (m) => { if (m.type() === 'error') logs.push('[console.error] ' + m.text()); });
page.on('pageerror', (e) => logs.push('[PAGEERROR] ' + e.message + '\n' + e.stack));
await page.goto('http://127.0.0.1:4173/', { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => !!window.game);
await page.waitForTimeout(700);
await page.click('#start-btn');
await page.waitForTimeout(900);
await page.evaluate(() => {
  const g = game;
  g.leader.pos.set(-7.2, 0, 9.7);
  g.leader.yaw = -Math.PI / 2;
  g.leader.vx = g.leader.vz = 0;
  g.resetTrailAt(g.leader.pos.x, g.leader.pos.z, g.leader.yaw);
  g.snapFollowers();
  g.cam.yaw = -Math.PI / 2;
  g.cam.dist = 7.2;
  g.cam.pitch = 0.22;
  g.snapCamera();
  for (const el of [...g.ui.toastEls]) el.remove();
  g.ui.toastEls.length = 0;
});
await page.waitForFunction(() => game.near?.id === 'window', null, { timeout: 4000 });
await page.waitForTimeout(600);
console.log('near:', await page.evaluate(() => ({ near: game.near?.id, prompt: document.getElementById('interact-prompt').innerText, quest: document.getElementById('quest-count').textContent, goals: [...document.querySelectorAll('#quest-list .quest')].map((e) => e.innerText.replace(/\n/g, ' | ')) })));
await page.screenshot({ path: 'shots/window-explore.png' });
await page.keyboard.press('KeyE');
await page.waitForFunction(() => game.mini?.name === 'window', null, { timeout: 4000 });
await page.waitForTimeout(700);
await page.evaluate(() => { for (const el of [...game.ui.toastEls]) el.remove(); game.ui.toastEls.length = 0; });
await page.screenshot({ path: 'shots/window-open.png' });
console.log('mini:', await page.evaluate(() => {
  const m = game.mini;
  return { phase: m.phase, aimLocal: m.aimLocal, aimPane: m.aimPane, stones: m.stonesLeft, broken: m.broken, camera: game.camera.position.toArray().map((v) => +v.toFixed(2)), fov: game.camera.fov, panes: m.panes.map((p) => [p.index, p.intact, +p.x.toFixed(2), +p.y.toFixed(2)]), summaryHidden: document.getElementById('wn-summary').hidden };
}));
console.log('logs:', logs);
await browser.close();
