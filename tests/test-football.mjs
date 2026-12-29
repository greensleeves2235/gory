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
await page.waitForTimeout(1100);

await page.evaluate(() => {
  const g = window.game;
  g.leader.pos.set(7.15, 0, 56.8);
  g.leader.yaw = Math.PI;
  g.cam.yaw = 0;
  g.resetTrailAt(g.leader.pos.x, g.leader.pos.z, g.leader.yaw);
  g.snapFollowers();
  g.snapCamera();
});
await page.waitForTimeout(500);
console.log('near football:', await page.evaluate(() => ({ near: game.near?.id, prompt: document.getElementById('interact-prompt').innerText })));
await page.keyboard.press('KeyE');
await page.waitForFunction(() => window.game.mini?.name === 'football');
await page.waitForTimeout(1400);
await page.screenshot({ path: 'shots/football-aim.png' });
console.log('football open:', await page.evaluate(() => ({ mini: game.mini.name, phase: game.mini.phase, camera: game.camera.position.toArray(), fov: game.camera.fov })));

let shots = 0;
while (shots < 3) {
  await page.waitForFunction(() => (window.game.mini?.phase === 'aim' && window.game.mini?.cowMode === 'calm') || window.game.mini?.phase === 'done', null, { timeout: 10000 });
  const isDone = await page.evaluate(() => window.game.mini.phase === 'done');
  if (isDone) break;
  await page.keyboard.press('Space');
  await page.waitForFunction(() => window.game.mini?.phase === 'power');
  await page.evaluate(() => {
    const m = window.game.mini;
    m.keeperTarget = m.goalX + (m.aimX > m.goalX ? -1.48 : 1.48);
    m.keeperSide = Math.sign(m.keeperTarget - m.goalX);
    m.phaseT = 0.44;
  });
  await page.keyboard.press('Space');
  await page.waitForFunction(() => window.game.mini?.phase === 'result');
  shots++;
  await page.waitForTimeout(180);
  console.log('shot', shots, await page.evaluate(() => ({ outcome: game.mini.outcome, goals: game.mini.goals, shots: game.mini.shots, feedback: document.getElementById('fb-feedback').textContent, ball: game.world.football.ball.position.toArray() })));
  await page.screenshot({ path: `shots/football-result-${shots}.png` });
  if (shots === 1) {
    await page.waitForFunction(() => window.game.mini?.phase === 'aim' && window.game.mini?.cowMode === 'calm');
    await page.waitForTimeout(900);
  }
}
await page.waitForFunction(() => window.game.mini?.phase === 'done', null, { timeout: 8000 });
await page.waitForTimeout(500);
await page.screenshot({ path: 'shots/football-summary.png' });
console.log('summary:', await page.evaluate(() => ({ goals: game.mini.goals, shots: game.mini.shots, done: game.progress.football.done, vibe: game.progress.vibe, summary: document.getElementById('fb-summary').innerText })));
await page.click('[data-fb-done]');
await page.waitForTimeout(700);
console.log('after close:', await page.evaluate(() => ({ mini: game.mini?.name || null, progress: game.progress.football, near: game.near?.id || null })));
console.log('logs:', logs);
await browser.close();
