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
  g.leader.pos.set(-6.55, 0, -41.6); g.leader.vx = g.leader.vz = 0; g.leader.yaw = Math.PI / 2;
  g.resetTrailAt(g.leader.pos.x, g.leader.pos.z, g.leader.yaw); g.snapFollowers();
  g.cam.yaw = Math.PI / 2 - 0.15; g.cam.dist = 6.2; g.cam.pitch = 0.2; g.snapCamera();
  for (const el of [...g.ui.toastEls]) el.remove(); g.ui.toastEls.length = 0;
});
await page.waitForFunction(() => game.near?.id === 'bugs', null, { timeout: 4000 });
await page.waitForTimeout(500);
console.log('outside:', await page.evaluate(() => ({ near: game.near?.id, prompt: document.getElementById('interact-prompt').innerText, count: document.getElementById('quest-count').textContent.trim(), lastRows: [...document.querySelectorAll('#quest-list .quest')].slice(-2).map((e) => e.innerText.replace(/\n/g, ' | ')), stump: game.world.bugStump ? { x: game.world.bugStump.centerX, z: game.world.bugStump.centerZ, topY: game.world.bugStump.topY } : null })));
await page.screenshot({ path: 'shots/bugs-outside.png' });
await page.keyboard.press('KeyE');
await page.waitForFunction(() => game.mini?.name === 'bugs', null, { timeout: 4000 });
await page.waitForTimeout(650);
await page.screenshot({ path: 'shots/bugs-start.png' });
console.log('mini:', await page.evaluate(() => { const m = game.mini; return { phase: m.phase, timeLeft: +m.timeLeft.toFixed(1), burned: m.burned, bugs: m.bugs.map((b) => ({ k: b.kind, x: +b.x.toFixed(2), z: +b.z.toFixed(2), speed: +b.speed.toFixed(2) })), cam: game.camera.position.toArray().map((v) => +v.toFixed(2)), fov: +game.camera.fov.toFixed(1), lensVisible: m.lens.visible, aim: [m.aim.x, m.aim.y], charsHidden: game.characters.every((c) => !c.root.visible) }; }));
// heat the first bug with keyboard hold and re-aim until something burns
let shotHeating = false;
for (let i = 0; i < 220; i++) {
  const st = await page.evaluate(() => { const m = game.mini; if (!m) return null; if (m.phase === 'hunt' && m.bugs.length) { const b = m.bugs.find((x) => x.heat > 0) || m.bugs[0]; m.setAim(b.x, b.z); m.input.key = true; } return { phase: m.phase, burned: m.burned, heat: m.bugs[0]?.heat || 0, hasHot: m.bugs.some((b) => b.heat > 0.45) }; });
  if (!st) break;
  if (!shotHeating && st.hasHot) { shotHeating = true; await page.evaluate(() => { const m = game.mini; m.input.key = true; }); await page.screenshot({ path: 'shots/bugs-heating.png' }); }
  if (st.phase === 'done' || st.burned >= 10) break;
  if (st.burned >= 4 && !fs.existsSync('shots/bugs-mid.png')) { await page.screenshot({ path: 'shots/bugs-mid.png' }); }
  await page.waitForTimeout(70);
}
await page.waitForFunction(() => game.mini?.phase === 'done', null, { timeout: 6000 });
await page.waitForTimeout(450);
await page.screenshot({ path: 'shots/bugs-summary.png' });
console.log('after:', await page.evaluate(() => { const m = game.mini; return { phase: m.phase, burned: m.burned, win: m.won, timeLeft: +m.timeLeft.toFixed(1), done: game.progress.bugHunt.done, wins: game.progress.bugHunt.wins, best: game.progress.bugHunt.best, total: game.totalDone(), quest: document.getElementById('quest-count').textContent.trim(), summary: document.getElementById('st-summary').innerText.slice(0, 360), row: document.querySelector('#quest-list .quest[data-quest="bugHunt"]')?.innerText.replace(/\n/g, ' | '), vibe: game.progress.vibe }; }));
console.log('logs:', logs);
await browser.close();
