import { chromium } from 'playwright-core';
import fs from 'node:fs';
const OUT = 'screenshots';
fs.mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  headless: true,
  args: ['--ignore-gpu-blocklist', '--enable-gpu', '--window-size=1440,900', '--autoplay-policy=no-user-gesture-required'],
});
const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
const errors = [];
const sleep = (p, ms) => p.waitForTimeout(ms);
const wire = (page) => {
  page.on('console', (m) => { if (m.type() === 'error') errors.push('[console.error] ' + m.text()); });
  page.on('pageerror', (e) => errors.push('[PAGEERROR] ' + e.message + '\n' + e.stack));
};
const start = async (page) => {
  await page.goto('http://127.0.0.1:4173/', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!window.game);
  await sleep(page, 800);
  await page.click('#start-btn');
  await sleep(page, 950);
  await page.evaluate(() => {
    for (const el of [...game.ui.toastEls]) el.remove();
    game.ui.toastEls.length = 0;
  });
};

// ---------- Page 1: title, gameplay, pause, album ----------
const p1 = await context.newPage();
wire(p1);
await p1.goto('http://127.0.0.1:4173/', { waitUntil: 'domcontentloaded' });
await p1.waitForFunction(() => !!window.game);
await sleep(p1, 1900);
await p1.screenshot({ path: `${OUT}/01-title.png` });
await p1.click('#start-btn');
await sleep(p1, 900);
await p1.evaluate(() => { for (const el of [...game.ui.toastEls]) el.remove(); game.ui.toastEls.length = 0; });
await p1.keyboard.down('KeyW');
await sleep(p1, 2500);
await p1.keyboard.up('KeyW');
await sleep(p1, 800);
await p1.evaluate(() => { for (const el of [...game.ui.toastEls]) el.remove(); game.ui.toastEls.length = 0; });
await p1.screenshot({ path: `${OUT}/03-game.png` });

await p1.keyboard.press('Escape');
await p1.waitForFunction(() => document.querySelector('.pause-layer'));
await sleep(p1, 350);
await p1.screenshot({ path: `${OUT}/10-pause.png` });
await p1.click('.pause-card [data-ui="open-album"]');
await p1.waitForFunction(() => document.querySelector('.album-layer'));
await sleep(p1, 500);
await p1.evaluate(() => document.querySelector('.album-layer').scrollTo(0, 0));
await p1.screenshot({ path: `${OUT}/12-album.png` });
await p1.keyboard.press('Escape');
await sleep(p1, 180);
await p1.keyboard.press('Escape');
await sleep(p1, 250);

// crew close-up (same page, after hiding HUD)
await p1.evaluate(() => {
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
  const spots = [null, [1.15, 75.85], [0.0, 75.35], [2.1, 75.1]];
  g.characters.forEach((c, i) => {
    if (i === g.active) {
      c.root.position.set(-1.25, 0, 76.0);
      c.root.rotation.y = 0;
    } else {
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
await sleep(p1, 800);
await p1.screenshot({ path: `${OUT}/02-crew.png` });
await p1.close();

// ---------- Page 2: every mini-game + finale ----------
const p2 = await context.newPage();
wire(p2);
await start(p2);

// rhythm
await p2.evaluate(() => {
  const g = game;
  g.progress.health = 62;
  g.leader.pos.set(-5.3, 0, 45.0);
  g.leader.vx = g.leader.vz = 0;
});
await p2.waitForFunction(() => game.near?.id === 'speaker-0');
await p2.keyboard.press('KeyE');
await p2.waitForFunction(() => game.mini?.name === 'rhythm');
await p2.waitForFunction(() => game.mini.elapsed > 1.55, null, { timeout: 6000 });
await p2.screenshot({ path: `${OUT}/04-rhythm.png` });
await p2.click('#rhythm-skip');
await p2.waitForFunction(() => game.mini?.finished === true);
await p2.keyboard.press('Space');
await p2.waitForFunction(() => !game.mini);
await sleep(p2, 250);

// football
await p2.evaluate(() => { const g = game; g.leader.pos.set(7.15, 0, 56.8); g.leader.vx = g.leader.vz = 0; });
await p2.waitForFunction(() => game.near?.id === 'football');
await p2.keyboard.press('KeyE');
await p2.waitForFunction(() => game.mini?.name === 'football');
await sleep(p2, 1500);
await p2.screenshot({ path: `${OUT}/05-football.png` });
await p2.keyboard.press('Escape');
await p2.waitForFunction(() => !game.mini);
await sleep(p2, 300);

// board: chess selected, then domino solved
await p2.evaluate(() => { const g = game; g.leader.pos.set(-5.75, 0, -36.5); g.leader.vx = g.leader.vz = 0; });
await p2.waitForFunction(() => game.near?.id === 'board');
await p2.keyboard.press('KeyE');
await p2.waitForFunction(() => game.mini?.name === 'board');
await p2.click('[data-sq="e7"]');
await sleep(p2, 250);
await p2.screenshot({ path: `${OUT}/06-chess.png` });
await p2.click('[data-sq="e8"]');
await sleep(p2, 250);
await p2.click('[data-tab="domino"]');
await sleep(p2, 200);
await p2.click('[data-domino-tile="d1"]');
await sleep(p2, 200);
await p2.click('[data-domino-tile="d2"]');
await sleep(p2, 350);
await p2.screenshot({ path: `${OUT}/07-domino.png` });
await p2.keyboard.press('Escape');
await p2.waitForFunction(() => !game.mini);
await sleep(p2, 250);

// lego complete
await p2.evaluate(() => { const g = game; g.leader.pos.set(5.6, 0, -2.65); g.leader.vx = g.leader.vz = 0; });
await p2.waitForFunction(() => game.near?.id === 'lego');
await p2.keyboard.press('KeyE');
await p2.waitForFunction(() => game.mini?.name === 'lego');
for (let i = 0; i < 6; i++) {
  const idx = await p2.evaluate(() => game.mini.correctIndex);
  await p2.click(`.lego-option:nth-child(${idx + 1})`);
  await sleep(p2, 260);
}
await sleep(p2, 500);
await p2.screenshot({ path: `${OUT}/08-lego.png` });
await p2.click('[data-lego-close]');
await p2.waitForFunction(() => !game.mini);
await sleep(p2, 250);

// finale (showcase state)
await p2.evaluate(() => {
  const g = game;
  g.progress.vibe = 2230;
  g.playTime = 754;
  g.progress.finaleSeen = false;
  g.ui.openFinale();
});
await p2.waitForFunction(() => document.querySelector('.finale-layer'));
await sleep(p2, 900);
await p2.screenshot({ path: `${OUT}/09-finale.png` });
await p2.click('[data-ui="finale-stay"]');
await sleep(p2, 300);

// bike
await p2.evaluate(() => { const g = game; g.leader.pos.set(-5.7, 0, 35.2); g.leader.vx = g.leader.vz = 0; });
await p2.waitForFunction(() => game.near?.id === 'bike');
await p2.keyboard.press('KeyE');
await p2.waitForFunction(() => game.race !== null);
await p2.evaluate(() => {
  const g = game;
  const d = g.race.defs[0];
  g.leader.pos.set(d.x, 0, d.z + 5.4);
  g.leader.vx = 0; g.leader.vz = -8; g.leader.yaw = Math.PI;
  g.cam.yaw = 0;
  g.cam.pitch = 0.27;
  g.snapCamera();
  for (const el of [...g.ui.toastEls]) el.remove();
  g.ui.toastEls.length = 0;
});
await sleep(p2, 450);
await p2.keyboard.down('KeyW');
await sleep(p2, 620);
await p2.keyboard.up('KeyW');
await sleep(p2, 250);
await p2.screenshot({ path: `${OUT}/13-bike.png` });
await p2.close();

console.log('gallery done. errors:', JSON.stringify(errors));
await browser.close();
