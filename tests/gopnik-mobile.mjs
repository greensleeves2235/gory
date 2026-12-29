import { chromium } from 'playwright-core';
const browser = await chromium.launch({
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  headless: true,
  args: ['--ignore-gpu-blocklist', '--enable-gpu', '--window-size=390,844', '--autoplay-policy=no-user-gesture-required'],
});
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
const page = await ctx.newPage();
const logs = [];
page.on('console', (m) => { if (m.type() === 'error') logs.push(m.text()); });
page.on('pageerror', (e) => logs.push(e.message));
const sleep = (ms) => page.waitForTimeout(ms);
await page.goto('http://127.0.0.1:4173/', { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => !!window.game);
await sleep(700);
await page.tap('#start-btn');
await sleep(800);
await page.evaluate(() => { game.leader.pos.set(0, 0, -81.1); game.leader.vx = game.leader.vz = 0; game.cam.yaw = 0; game.cam.dist = 6.3; game.cam.pitch = 0.16; game.snapCamera(); });
await page.waitForFunction(() => game.near?.id === 'gopnik', null, { timeout: 3000 });
await sleep(300);
await page.screenshot({ path: 'shots/gopnik-mobile-outside.png' });
await page.evaluate(() => game.interact(game.near));
await page.waitForFunction(() => game.mini?.name === 'gopnik');
await sleep(350);
await page.screenshot({ path: 'shots/gopnik-mobile-start.png' });
console.log('layout:', await page.evaluate(() => {
  const r = (sel) => { const e = document.querySelector(sel); if (!e) return null; const b = e.getBoundingClientRect(); return { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height), text: e.innerText.replace(/\n/g, ' | ').slice(0, 120) }; };
  return { vw: innerWidth, vh: innerHeight, scrollW: document.documentElement.scrollWidth, top: r('.gp-top'), callout: r('.gp-callout'), bottom: r('.gp-bottom'), left: r('#gp-left'), right: r('#gp-right'), punch: r('#gp-punch'), cam: game.camera.position.toArray().map((v) => +v.toFixed(2)), fov: +game.camera.fov.toFixed(1) };
}));
// tap the correct dodge button on the touch screen, then punch
for (let i = 0; i < 2; i++) {
  await page.waitForFunction(() => game.mini?.phase === 'attack' && game.mini.phaseT < 0.85, null, { timeout: 5000 });
  const dir = await page.evaluate(() => game.mini.dodgeDir);
  await page.tap(dir < 0 ? '#gp-left' : '#gp-right');
  await page.waitForFunction(() => game.mini?.phase === 'opening' || game.mini?.phase === 'hurt', null, { timeout: 2000 });
  if (i === 0) await page.screenshot({ path: 'shots/gopnik-mobile-opening.png' });
  if ((await page.evaluate(() => game.mini.phase)) !== 'opening') { console.log('dodge tap missed window'); break; }
  await page.tap('#gp-punch');
  await page.waitForFunction(() => ['punch', 'defeatBeat', 'done'].includes(game.mini?.phase), null, { timeout: 2000 });
  if (i === 0) { await page.waitForFunction(() => game.mini?.phase === 'attack', null, { timeout: 3000 }); }
}
await page.waitForFunction(() => game.mini?.phase === 'defeatBeat' || game.mini?.phase === 'done', null, { timeout: 4000 });
await sleep(250);
await page.screenshot({ path: 'shots/gopnik-mobile-slippers.png' });
console.log('after taps:', await page.evaluate(() => ({ phase: game.mini?.phase, active: game.mini?.active, pips: game.mini?.punchesLeft, hearts: game.mini?.hearts, defeated: game.mini?.members[0].defeated, loose: game.mini?.members[0].loose.map((l) => l.visible), callout: document.getElementById('gp-callout').innerText.replace(/\n/g, ' | ') })));
// finish the brawl via controller for speed, then capture mobile summary
for (let guard = 0; guard < 200; guard++) {
  const ph = await page.evaluate(() => game.mini?.phase);
  if (ph === 'done' || ph === undefined) break;
  if (ph === 'attack') await page.evaluate(() => { const m = game.mini; m.tryDodge(m.dodgeDir); if (m.phase === 'opening') m.tryPunch(); });
  await sleep(100);
}
await page.waitForFunction(() => game.mini?.phase === 'done', null, { timeout: 6000 });
await sleep(400);
await page.screenshot({ path: 'shots/gopnik-mobile-summary.png' });
console.log('done:', await page.evaluate(() => ({ done: game.progress.gopnik.done, wins: game.progress.gopnik.wins, scrollW: document.documentElement.scrollWidth, card: Math.round(document.querySelector('#gp-summary .fb-summary-card').getBoundingClientRect().width) })));
console.log('logs:', logs);
await browser.close();
