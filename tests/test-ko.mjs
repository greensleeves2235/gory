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
  const g = window.game;
  g.progress.health = 12;
  g.invuln = 0;
  g.leader.pos.set(5.7, 0, 67.2);
  g.leader.vx = g.leader.vz = 0;
  g.cam.yaw = 0;
  g.resetTrailAt(g.leader.pos.x, g.leader.pos.z, Math.PI);
  g.snapFollowers();
  g.snapCamera();
  g.ui.refresh();
});
await page.waitForFunction(() => document.querySelector('.ko-layer'), null, { timeout: 4000 });
await page.waitForTimeout(400);
console.log('KO open:', await page.evaluate(() => ({ health: game.progress.health, overlay: document.querySelector('.ko-layer .overlay-title')?.innerText })));
await page.screenshot({ path: 'shots/ko.png' });
await page.click('[data-ui="ko-go"]');
await page.waitForTimeout(500);
console.log('teleported:', await page.evaluate(() => ({ pos: game.leader.pos.toArray().map((v) => +v.toFixed(2)), health: game.progress.health, overlayCount: document.querySelectorAll('.overlay-layer').length, near: game.near?.id || null, prompt: document.getElementById('interact-prompt').innerText })));
await page.keyboard.press('KeyE');
await page.waitForFunction(() => game.mini?.name === 'rhythm', null, { timeout: 4000 });
await page.waitForTimeout(300);
console.log('healed at speaker:', await page.evaluate(() => ({ health: game.progress.health, baseHeal: game.mini.healedBase, speakers: game.progress.speakers })));
await page.click('#rhythm-skip');
await page.waitForFunction(() => game.mini?.finished === true);
await page.keyboard.press('Space');
await page.waitForFunction(() => !game.mini);
console.log('logs:', logs);
await browser.close();
