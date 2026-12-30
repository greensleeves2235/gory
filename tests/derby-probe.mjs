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
  g.leader.pos.set(-8.7, 0, -83.2); g.leader.vx = g.leader.vz = 0; g.leader.yaw = -Math.PI / 2;
  g.resetTrailAt(g.leader.pos.x, g.leader.pos.z, g.leader.yaw); g.snapFollowers();
  g.cam.yaw = -Math.PI / 2; g.cam.dist = 6.6; g.cam.pitch = 0.2; g.snapCamera();
  for (const el of [...g.ui.toastEls]) el.remove(); g.ui.toastEls.length = 0;
});
await page.waitForFunction(() => game.near?.id === 'derby', null, { timeout: 4000 });
await page.waitForTimeout(400);
console.log('outside:', await page.evaluate(() => ({ near: game.near?.id, prompt: document.getElementById('interact-prompt').innerText, count: document.getElementById('quest-count').textContent.trim(), rows: game.ui.getGoalRows().length, last: document.querySelector('#quest-list .quest:last-child').innerText.replace(/\n/g, ' | '), player: game.leader.pos.toArray().map((v) => +v.toFixed(2)) })));
await page.screenshot({ path: 'shots/derby-outside.png' });
await page.keyboard.press('KeyE');
await page.waitForFunction(() => game.mini?.name === 'derby', null, { timeout: 4000 });
await page.waitForTimeout(1100);
await page.screenshot({ path: 'shots/derby-start.png' });
console.log('mini:', await page.evaluate(() => { const m = game.mini; return { phase: m.phase, freeze: +m.freeze.toFixed(2), scores: m.scores, ball: { x: +m.ball.x.toFixed(2), z: +m.ball.z.toFixed(2), owner: m.ball.owner?.name }, players: m.players.map((p) => ({ n: p.name, t: p.team, x: +p.x.toFixed(1), z: +p.z.toFixed(1) })), active: m.players[m.activeIdx].name, cam: game.camera.position.toArray().map((v) => +v.toFixed(2)), fov: +game.camera.fov.toFixed(1), charsHidden: game.characters.every((c) => !c.root.visible), feed: document.getElementById('db-feed').textContent, help: document.querySelector('.db-help').textContent.slice(0, 80) }; }));
// put the Gory forward near the Baburino goal and shoot
await page.evaluate(() => {
  const m = game.mini;
  m.celebration = 0; m.freeze = 0; m.scores = [0, 0]; m.updateHud();
  const p = m.players.find((q) => q.team === 0 && q.role === 'fwd');
  p.x = 8.2; p.z = 0.4; p.vx = 0; p.vz = 0; p.yaw = Math.PI / 2;
  m.ball.owner = p; m.ball.x = p.x + 0.43; m.ball.z = p.z; m.ball.vx = 0; m.ball.vz = 0; m.ball.pickupLock = 0;
  m.freeze = 0;
  const gk = m.players.find((q) => q.team === 1 && q.isGK); gk.down = 2.5; gk.x = 9.1; gk.z = 1.5;
  for (const q of m.players) { if (q.team === 1 && !q.isGK) { q.x = 4.5; q.z = Math.sign(q.z || 1) * 3.0; } }
  m.activeIdx = p.idx; m.animatePlayers(0); m.placeBall();
});
await page.waitForTimeout(180);
console.log('before shoot:', await page.evaluate(() => { const m = game.mini; return { active: m.players[m.activeIdx].name, owner: m.ball.owner?.name, freeze: m.freeze, celebration: m.celebration }; }));
await page.keyboard.press('Space');
await page.waitForTimeout(500);
await page.screenshot({ path: 'shots/derby-goal.png' });
console.log('after shoot:', await page.evaluate(() => { const m = game.mini; return { scores: m.scores, celebration: +m.celebration.toFixed(2), owner: m.ball.owner?.name || null, ball: [+m.ball.x.toFixed(2), +m.ball.z.toFixed(2)], flash: document.getElementById('db-flash').textContent, feed: document.getElementById('db-feed').textContent, shots: m.stats.shots, sg: document.getElementById('db-sg').textContent }; }));
await page.waitForTimeout(2500);
console.log('after kickoff:', await page.evaluate(() => { const m = game.mini; return { scores: m.scores, freeze: +m.freeze.toFixed(2), ballOwner: m.ball.owner?.name, ball: [+m.ball.x.toFixed(2), +m.ball.z.toFixed(2)], celebration: m.celebration }; }));
// set up a hard slide tackle on a Baburino ball carrier
await page.evaluate(() => {
  const m = game.mini;
  m.freeze = 0; m.celebration = 0;
  const bab = m.players.find((q) => q.team === 1 && q.role === 'mid');
  const gory = m.players.find((q) => q.team === 0 && q.role === 'def');
  bab.x = 0; bab.z = 0; bab.vx = 0; bab.vz = 0; bab.yaw = -Math.PI / 2;
  gory.x = 0.85; gory.z = 0; gory.vx = 0; gory.vz = 0; gory.yaw = -Math.PI / 2; gory.down = 0; gory.slide = null; gory.tackleCd = 0;
  m.ball.owner = bab; m.ball.x = -0.43; m.ball.z = 0; m.ball.vx = 0; m.ball.vz = 0;
  for (const q of m.players) { if (q !== bab && q !== gory && q.team === 0) { q.x = -7; q.z = Math.sign(q.z || 1) * 2.4; q.down = 0; } if (q.team === 1 && q !== bab) { q.x = 7; q.z = Math.sign(q.z || 1) * 2.4; } }
  m.activeIdx = gory.idx; m.animatePlayers(0);
});
await page.waitForTimeout(150);
console.log('before slide:', await page.evaluate(() => { const m = game.mini; return { active: m.players[m.activeIdx].name, owner: m.ball.owner?.name, activeTackleCd: m.players[m.activeIdx].tackleCd }; }));
await page.keyboard.press('KeyF');
await page.waitForTimeout(320);
await page.screenshot({ path: 'shots/derby-tackle.png' });
console.log('after slide:', await page.evaluate(() => { const m = game.mini; const bab = m.players.find((q) => q.team === 1 && q.role === 'mid'); return { hardTackles: m.stats.hardTackles, babDown: +bab.down.toFixed(2), owner: m.ball.owner?.name || null, ball: [+m.ball.x.toFixed(2), +m.ball.z.toFixed(2)], flash: document.getElementById('db-flash').textContent, feed: document.getElementById('db-feed').textContent, gorySlide: !!m.players.find((q) => q.team === 0 && q.role === 'def').slide }; }));
console.log('logs:', logs);
await browser.close();
