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

// LEGO
await page.evaluate(() => {
  const g = window.game;
  g.leader.pos.set(5.6, 0, -2.65);
  g.leader.yaw = -Math.PI / 2;
  g.cam.yaw = Math.PI / 2;
  g.resetTrailAt(g.leader.pos.x, g.leader.pos.z, g.leader.yaw);
  g.snapFollowers();
  g.snapCamera();
});
await page.waitForTimeout(500);
console.log('near lego:', await page.evaluate(() => ({ near: game.near?.id, prompt: document.getElementById('interact-prompt').innerText })));
await page.keyboard.press('KeyE');
await page.waitForFunction(() => window.game.mini?.name === 'lego');
await page.waitForTimeout(500);
await page.screenshot({ path: 'shots/lego-start.png' });

// test wrong option first
await page.evaluate(() => {
  const m = window.game.mini;
  const wrong = [...document.querySelectorAll('.lego-option')].findIndex((_, i) => i !== m.correctIndex);
  document.querySelectorAll('.lego-option')[wrong].click();
});
await page.waitForTimeout(220);
console.log('wrong feedback:', await page.evaluate(() => ({ step: game.mini.step, feedback: document.getElementById('lego-feedback').innerText, cls: document.getElementById('lego-feedback').className })));
for (let s = 0; s < 6; s++) {
  const idx = await page.evaluate(() => window.game.mini.correctIndex);
  await page.click(`.lego-option:nth-child(${idx + 1})`);
  await page.waitForTimeout(260);
  console.log('lego step', s + 1, await page.evaluate(() => ({ step: game.mini.step, completed: game.mini.completed, lego: game.progress.lego, ask: document.getElementById('lego-ask').textContent })));
}
await page.waitForTimeout(500);
await page.screenshot({ path: 'shots/lego-done.png' });
await page.click('[data-lego-close]');
await page.waitForTimeout(500);
console.log('lego closed:', await page.evaluate(() => ({ mini: game.mini?.name || null, lego: game.progress.lego, vibe: game.progress.vibe })));

// HQ
await page.evaluate(() => {
  const g = window.game;
  g.leader.pos.set(7.55, 0, 26.5);
  g.leader.yaw = -Math.PI / 2;
  g.cam.yaw = Math.PI / 2;
  g.resetTrailAt(g.leader.pos.x, g.leader.pos.z, g.leader.yaw);
  g.snapFollowers();
  g.snapCamera();
});
await page.waitForTimeout(500);
console.log('near hq:', await page.evaluate(() => ({ near: game.near?.id, prompt: document.getElementById('interact-prompt').innerText })));
await page.keyboard.press('KeyE');
await page.waitForFunction(() => window.game.mini?.name === 'hq');
await page.waitForTimeout(500);
console.log('hq:', await page.evaluate(() => ({ hqSeen: game.progress.hqSeen, vibe: game.progress.vibe, text: document.querySelector('.hq-card-main .mini-lead').innerText })));
await page.screenshot({ path: 'shots/hq.png' });
await page.keyboard.press('Escape');
await page.waitForTimeout(500);
console.log('hq closed:', await page.evaluate(() => ({ mini: game.mini?.name || null, hqSeen: game.progress.hqSeen })));
console.log('logs:', logs);
await browser.close();
