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
await page.evaluate(() => { for (const el of [...game.ui.toastEls]) el.remove(); game.ui.toastEls.length = 0; });
console.log('initial:', await page.evaluate(() => ({ count: document.getElementById('quest-count').textContent.trim(), lastRow: document.querySelector('#quest-list .quest:last-child').innerText.replace(/\n/g, ' | '), bottles: game.world.bottles.length, vasya: !!game.world.vasya, gumHidden: document.getElementById('gum-pocket').classList.contains('hidden') })));
// collect all six bottles
for (let i = 0; i < 6; i++) {
  await page.evaluate((i) => { const b = game.world.bottles[i]; const g = game; g.leader.pos.set(b.x + (b.x > 0 ? -1.05 : 1.05), 0, b.z); g.leader.vx = g.leader.vz = 0; g.cam.yaw = b.x > 0 ? -Math.PI / 2 : Math.PI / 2; g.cam.dist = 5; g.cam.pitch = 0.28; g.snapCamera(); }, i);
  await page.waitForFunction((i) => game.near?.id === `bottle-${i}`, i, { timeout: 3000 });
  if (i === 0) {
    await page.evaluate(() => { const g = game; const b = g.world.bottles[0]; g.leader.pos.set(b.x - 1.0, 0, b.z + 0.8); g.leader.vx = g.leader.vz = 0; g.leader.yaw = Math.PI; g.cam.yaw = 0.06; g.cam.dist = 4.4; g.cam.pitch = 0.36; g.snapCamera(); });
    await page.waitForFunction(() => game.near?.id === 'bottle-0', null, { timeout: 3000 });
    await page.waitForTimeout(450);
    await page.screenshot({ path: 'shots/bottle-pickup.png' });
  }
  await page.keyboard.press('KeyE');
  await page.waitForFunction((i) => game.world.bottles[i].collected === true, i, { timeout: 3000 });
  await page.waitForTimeout(90);
  if (i === 2) { await page.screenshot({ path: 'shots/bottle-after.png' }); }
}
console.log('after pickup:', await page.evaluate(() => ({ collected: game.progress.bottles.collected.length, delivered: game.progress.bottles.delivered, gum: game.progress.bottles.gum, vibe: game.progress.vibe, visible: game.world.bottles.filter((b) => b.root.visible).length })));
// go to Vasya
await page.evaluate(() => {
  const g = game;
  g.leader.pos.set(6.9, 0, -68.3); g.leader.vx = g.leader.vz = 0; g.leader.yaw = -Math.PI / 2;
  g.resetTrailAt(g.leader.pos.x, g.leader.pos.z, g.leader.yaw); g.snapFollowers();
  g.cam.yaw = -Math.PI / 2 + 0.18; g.cam.dist = 6.2; g.cam.pitch = 0.16; g.snapCamera();
  for (const el of [...g.ui.toastEls]) el.remove(); g.ui.toastEls.length = 0;
});
await page.waitForFunction(() => game.near?.id === 'vasya', null, { timeout: 3000 });
await page.waitForTimeout(650);
await page.screenshot({ path: 'shots/vasya-outside.png' });
console.log('vasya prompt:', await page.evaluate(() => document.getElementById('interact-prompt').innerText));
await page.keyboard.press('KeyE');
await page.waitForFunction(() => game.mini?.name === 'vasya', null, { timeout: 4000 });
await page.waitForTimeout(700);
await page.screenshot({ path: 'shots/vasya-start.png' });
console.log('vasya mini:', await page.evaluate(() => { const m = game.mini; return { phase: m.phase, toDeliver: m.toDeliver, left: m.left, cam: game.camera.position.toArray().map((v) => +v.toFixed(2)), fov: +game.camera.fov.toFixed(1), speech: document.getElementById('vx-speech-text').textContent, inbox: document.getElementById('vx-inbox').textContent, vasyaMode: game.world.vasya.mode }; }));
for (let i = 0; i < 6; i++) {
  await page.keyboard.press('Space');
  await page.waitForTimeout(230);
  if (i === 1) await page.screenshot({ path: 'shots/vasya-flying.png' });
}
await page.waitForFunction(() => game.mini?.phase === 'done', null, { timeout: 5000 });
await page.waitForTimeout(450);
await page.screenshot({ path: 'shots/vasya-summary.png' });
console.log('after delivery:', await page.evaluate(() => ({ phase: game.mini.phase, delivered: game.progress.bottles.delivered, gum: game.progress.bottles.gum, vibe: game.progress.vibe, total: game.totalDone(), quest: document.getElementById('quest-count').textContent.trim(), summary: document.getElementById('vx-summary').innerText.slice(0, 420) })));
await page.keyboard.press('Space');
await page.waitForFunction(() => !game.mini);
await page.waitForTimeout(500);
await page.screenshot({ path: 'shots/vasya-after.png' });
console.log('after close:', await page.evaluate(() => ({ gumPocket: document.getElementById('gum-pocket').innerText.replace(/\n/g, ' | '), gumHidden: document.getElementById('gum-pocket').classList.contains('hidden'), prompt: document.getElementById('interact-prompt').innerText, toast: document.getElementById('toast-root').innerText })));
console.log('logs:', logs);
await browser.close();
