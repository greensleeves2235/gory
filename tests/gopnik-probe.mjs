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
  g.leader.pos.set(0, 0, -81.1);
  g.leader.yaw = Math.PI;
  g.leader.vx = g.leader.vz = 0;
  g.resetTrailAt(g.leader.pos.x, g.leader.pos.z, g.leader.yaw);
  g.snapFollowers();
  g.cam.yaw = 0;
  g.cam.dist = 7.4;
  g.cam.pitch = 0.22;
  g.snapCamera();
  for (const el of [...g.ui.toastEls]) el.remove();
  g.ui.toastEls.length = 0;
});
await page.waitForFunction(() => game.near?.id === 'gopnik', null, { timeout: 4000 });
await page.waitForTimeout(650);
console.log('near:', await page.evaluate(() => ({ prompt: document.getElementById('interact-prompt').innerText, near: game.near?.id, count: document.getElementById('quest-count').textContent.trim(), crewMode: game.world.gopnik.mode, names: game.world.gopnik.members.map((m) => m.name), pos: game.world.gopnik.members.map((m) => [+m.root.position.x.toFixed(2), +m.root.position.z.toFixed(2)]) })));
await page.screenshot({ path: 'shots/gopnik-outside.png' });
await page.keyboard.press('KeyE');
await page.waitForFunction(() => game.mini?.name === 'gopnik', null, { timeout: 4000 });
await page.evaluate(() => { game.mini.attackWindow = 2.8; game.mini.openingWindow = 2.2; });
await page.waitForTimeout(650);
await page.screenshot({ path: 'shots/gopnik-start.png' });
console.log('mini:', await page.evaluate(() => { const m = game.mini; return { phase: m.phase, active: m.active, name: document.getElementById('gp-name').textContent, hearts: m.hearts, pips: m.punchesLeft, dodgeDir: m.dodgeDir, cam: game.camera.position.toArray().map((v) => +v.toFixed(2)), fov: +game.camera.fov.toFixed(1), charsHidden: game.characters.every((c) => !c.root.visible), slipperVisible: m.members.map((x) => [x.slipperL.visible, x.slipperR.visible]), loose: m.members.map((x) => x.loose.map((l) => l.visible)) }; }));
await page.waitForFunction(() => game.mini?.phase === 'attack' && game.mini?.phaseT < 0.35, null, { timeout: 5000 });
await page.evaluate(() => game.mini.tryDodge(game.mini.dodgeDir));
await page.waitForFunction(() => game.mini?.phase === 'opening', null, { timeout: 2000 });
await page.waitForTimeout(170);
await page.screenshot({ path: 'shots/gopnik-opening.png' });
await page.waitForFunction(() => game.mini?.phase === 'opening', null, { timeout: 2000 }).catch(() => {});
await page.evaluate(() => game.mini.tryPunch());
await page.waitForTimeout(140);
await page.screenshot({ path: 'shots/gopnik-punch.png' });
console.log('after punch:', await page.evaluate(() => ({ phase: game.mini.phase, pips: game.mini.punchesLeft, feedback: document.getElementById('gp-feedback').innerText, callout: document.getElementById('gp-callout').innerText.replace(/\n/g, ' | ') })));
await page.waitForFunction(() => game.mini?.phase === 'attack' && game.mini?.phaseT < 0.35, null, { timeout: 5000 });
await page.evaluate(() => { const m = game.mini; m.tryDodge(m.dodgeDir); m.tryPunch(); });
await page.waitForFunction(() => game.mini?.phase === 'defeatBeat', null, { timeout: 3000 });
await page.waitForTimeout(330);
await page.screenshot({ path: 'shots/gopnik-slippers.png' });
console.log('slippers:', await page.evaluate(() => { const m = game.mini; return { phase: m.phase, active: m.active, defeated: m.members.map((x) => x.defeated), flights: m.flights.map((f) => ({ p: f.mesh.position.toArray().map((v) => +v.toFixed(2)), landed: f.landed, visible: f.mesh.visible })), callout: document.getElementById('gp-callout').innerText.replace(/\n/g, ' | ') }; }));
console.log('logs:', logs);
await browser.close();
