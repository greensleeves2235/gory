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
  g.leader.pos.set(-5.7, 0, 35.2);
  g.leader.yaw = Math.PI / 2;
  g.cam.yaw = Math.PI / 2;
  g.resetTrailAt(g.leader.pos.x, g.leader.pos.z, g.leader.yaw);
  g.snapFollowers();
  g.snapCamera();
});
await page.waitForTimeout(500);
console.log('near bike:', await page.evaluate(() => ({ near: game.near?.id, prompt: document.getElementById('interact-prompt').innerText })));
await page.keyboard.press('KeyE');
await page.waitForTimeout(900);
console.log('race start:', await page.evaluate(() => ({ biking: game.biking, race: game.race && { index: game.race.index, total: game.race.total, timeLeft: +game.race.timeLeft.toFixed(1) }, camYaw: game.cam.yaw, gates: game.raceGates.length, banner: !document.getElementById('race-banner').classList.contains('hidden'), bannerText: document.getElementById('race-banner').innerText })));
await page.screenshot({ path: 'shots/bike-start.png' });

// ride forward through the first gate with real input
await page.evaluate(() => {
  const g = window.game;
  const d = g.race.defs[0];
  g.leader.pos.set(d.x, 0, d.z + 4.0);
  g.leader.vx = 0;
  g.leader.vz = -8;
  g.cam.yaw = 0;
});
await page.waitForTimeout(350);
await page.keyboard.down('KeyW');
await page.waitForFunction(() => window.game.race?.index >= 1, null, { timeout: 8000 });
await page.keyboard.up('KeyW');
await page.waitForTimeout(300);
console.log('after first gate:', await page.evaluate(() => ({ pos: game.leader.pos.toArray().map((v) => +v.toFixed(2)), index: game.race?.index, timeLeft: +game.race.timeLeft.toFixed(1), vibe: game.progress.vibe })));
await page.screenshot({ path: 'shots/bike-after-gate.png' });

// jump through the remaining gates by moving the leader (keeps timer logic and gate detection intact)
const gateCount = await page.evaluate(() => game.race.total);
for (let i = 1; i < gateCount; i++) {
  await page.evaluate((idx) => {
    const g = window.game;
    const d = g.race.defs[idx];
    g.leader.pos.set(d.x, 0, d.z + 0.3);
    g.leader.vx = 0; g.leader.vz = -8;
  }, i);
  await page.waitForFunction((idx) => window.game.race === null || window.game.race.index > idx, i, { timeout: 5000 });
  await page.waitForTimeout(150);
}
await page.waitForFunction(() => window.game.race === null, null, { timeout: 5000 });
await page.waitForTimeout(300);
console.log('race finished:', await page.evaluate(() => ({ biking: game.biking, race: game.race, bike: game.progress.bike, vibe: game.progress.vibe, gatesVisible: game.raceGates.length, bannerHidden: document.getElementById('race-banner').classList.contains('hidden'), toast: document.getElementById('toast-root').innerText })));
await page.screenshot({ path: 'shots/bike-finished.png' });
await page.keyboard.press('KeyE');
await page.waitForTimeout(500);
console.log('after dismount:', await page.evaluate(() => ({ biking: game.biking, bikeVisible: game.activeBike.visible, near: game.near?.id || null, prompt: document.getElementById('interact-prompt').innerText })));
console.log('logs:', logs);
await browser.close();
