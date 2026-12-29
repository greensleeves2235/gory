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
page.on('pageerror', (e) => logs.push('[PAGEERROR] ' + e.message + '\n' + e.stack));
await page.goto('http://127.0.0.1:4173/', { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => !!window.game);
await page.waitForTimeout(600);
await page.click('#start-btn');
await page.waitForTimeout(800);
await page.screenshot({ path: 'shots/title-new.png' });
// after start screenshot is too late for title; the capture above is gameplay, so reload for title later
await page.evaluate(() => {
  const g = window.game;
  document.getElementById('hud').classList.add('hidden');
  document.getElementById('title-screen').classList.add('hidden');
  document.getElementById('toast-root').classList.add('hidden');
  document.getElementById('world-markers').classList.add('hidden');
  g.state = 'photo';
  g.titlePose = false;
  g.mini = null;
  g.characters.forEach((c, i) => c.setActive(i === g.active));
  g.leader.pos.set(-1.25, 0, 76.0);
  g.leader.yaw = 0;
  const spots = [
    null,
    [1.15, 75.85],
    [0.0, 75.35],
    [2.1, 75.1],
  ];
  g.characters.forEach((c, i) => {
    if (i === g.active) { c.root.position.set(-1.25, 0, 76.0); c.root.rotation.y = 0; }
    else {
      const s = spots[i];
      c._fx = s[0]; c._fz = s[1]; c._fyaw = 0.02 * (i - 2); c._fspeed = 0;
      c.root.position.set(s[0], 0, s[1]);
      c.root.rotation.y = c._fyaw;
    }
  });
  g.updateCamera = function () {
    this.camera.position.set(0.45, 1.55, 81.8);
    this.camera.lookAt(0.45, 1.06, 75.8);
    this.camera.fov = 37;
    this.camera.updateProjectionMatrix();
  };
});
await page.waitForTimeout(700);
await page.screenshot({ path: 'shots/characters-lineup.png' });
console.log(JSON.stringify(await page.evaluate(() => ({ defs: game.characters.map((c) => ({ id: c.def.id, name: c.def.name, alias: c.def.alias, role: c.def.role })), errors: window.__errs || null }))));
console.log('logs:', logs);
await browser.close();
