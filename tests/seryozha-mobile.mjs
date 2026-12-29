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
await sleep(850);
await page.evaluate(() => { const g = game; g.leader.pos.set(-6.55, 0, 20.2); g.leader.vx = g.leader.vz = 0; g.leader.yaw = Math.PI / 2; g.cam.yaw = Math.PI / 2 - 0.05; g.cam.dist = 6.0; g.cam.pitch = 0.16; g.snapCamera(); });
await page.waitForFunction(() => game.near?.id === 'seryozha', null, { timeout: 3000 });
await sleep(300);
await page.screenshot({ path: 'shots/seryozha-mobile-outside.png' });
await page.evaluate(() => game.interact(game.near));
await page.waitForFunction(() => game.mini?.name === 'seryozha', null, { timeout: 3000 });
await sleep(450);
await page.screenshot({ path: 'shots/seryozha-mobile-talk.png' });
console.log('dialog layout:', await page.evaluate(() => {
  const r = (sel) => { const e = document.querySelector(sel); if (!e) return null; const b = e.getBoundingClientRect(); return { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height), text: e.innerText.replace(/\n/g, ' | ').slice(0, 110) }; };
  return { vw: innerWidth, vh: innerHeight, scrollW: document.documentElement.scrollWidth, top: r('.sr-top'), speech: r('.sr-speech'), next: r('#sr-next'), text: document.getElementById('sr-text').textContent };
}));
for (let i = 0; i < 4; i++) { await page.tap('#sr-next'); await sleep(260); }
await page.waitForFunction(() => !game.mini);
await sleep(250);
console.log('talk end:', await page.evaluate(() => ({ met: game.progress.seryozha.met, parts: game.progress.seryozha.parts.length, activeParts: game.world.parts.filter((p) => p.active).length })));
// jump to the end of the parts stage to check the mobile safe and car screens
await page.evaluate(() => {
  const p = game.progress.seryozha;
  p.met = true; p.parts = ['part-0', 'part-1', 'part-2', 'part-3']; p.codeGiven = true;
  game.world.refreshParts(true, p.parts);
  game.ui.refresh();
  game.leader.pos.set(7.0, 0, 58.6); game.leader.vx = game.leader.vz = 0; game.leader.yaw = -Math.PI / 2; game.cam.yaw = -Math.PI / 2 - 0.05; game.cam.dist = 5.2; game.cam.pitch = 0.15; game.snapCamera();
});
await page.waitForFunction(() => game.near?.id === 'safe', null, { timeout: 3000 });
await sleep(250);
await page.evaluate(() => game.interact(game.near));
await page.waitForFunction(() => game.mini?.name === 'safe', null, { timeout: 3000 });
await sleep(450);
await page.screenshot({ path: 'shots/seryozha-mobile-safe.png' });
console.log('safe layout:', await page.evaluate(() => {
  const r = (sel) => { const e = document.querySelector(sel); if (!e) return null; const b = e.getBoundingClientRect(); return { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height) }; };
  return { vw: innerWidth, vh: innerHeight, scrollW: document.documentElement.scrollWidth, top: r('.sf-top'), panel: r('.sf-panel'), keys: document.querySelectorAll('.sf-keypad button').length, panelScrollH: document.getElementById('sf-panel').scrollHeight, panelClientH: document.getElementById('sf-panel').clientHeight };
}));
for (const n of ['1', '9', '6', '4']) { await page.tap(`[data-sf-key="${n}"]`); await sleep(90); }
await sleep(200);
await page.screenshot({ path: 'shots/seryozha-mobile-safe-code.png' });
await page.tap('#sf-open');
await page.waitForFunction(() => game.mini?.done === true, null, { timeout: 2500 });
await sleep(400);
await page.screenshot({ path: 'shots/seryozha-mobile-safe-open.png' });
console.log('safe opened on mobile:', await page.evaluate(() => ({ safeOpen: game.progress.seryozha.safeOpen, cardW: Math.round(document.querySelector('#sf-summary .fb-summary-card').getBoundingClientRect().width), scrollW: document.documentElement.scrollWidth })));
await page.tap('#sf-summary [data-sf-done]');
await page.waitForFunction(() => !game.mini);
await sleep(300);
await page.evaluate(() => { const g = game; g.leader.pos.set(-5.9, 0, 61.8); g.leader.vx = g.leader.vz = 0; g.leader.yaw = Math.PI / 2; g.cam.yaw = Math.PI / 2; g.cam.dist = 5.8; g.cam.pitch = 0.16; g.snapCamera(); });
await page.waitForFunction(() => game.near?.id === 'car', null, { timeout: 3000 });
await page.evaluate(() => game.interact(game.near));
await page.waitForFunction(() => game.mini?.name === 'car', null, { timeout: 3000 });
await sleep(450);
await page.screenshot({ path: 'shots/seryozha-mobile-car.png' });
console.log('car layout:', await page.evaluate(() => {
  const r = (sel) => { const e = document.querySelector(sel); if (!e) return null; const b = e.getBoundingClientRect(); return { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height), text: e.innerText.replace(/\n/g, ' ').slice(0, 80) }; };
  return { vw: innerWidth, vh: innerHeight, scrollW: document.documentElement.scrollWidth, top: r('.car-top'), task: r('.car-task'), gas: r('[data-car-key="gas"]'), brake: r('[data-car-key="brake"]'), left: r('[data-car-key="left"]'), right: r('[data-car-key="right"]'), helpDisplay: getComputedStyle(document.querySelector('.car-help')).display, pedalsDisplay: getComputedStyle(document.querySelector('.car-pedals')).display };
}));
// hold the touch gas pedal with a synthetic pointer touch
await page.locator('[data-car-key="gas"]').dispatchEvent('pointerdown', { pointerId: 44, pointerType: 'touch', button: 0, bubbles: true });
await sleep(450);
console.log('gas held:', await page.evaluate(() => ({ gas: game.mini.touch.gas, speed: +game.mini.speed.toFixed(2), held: document.querySelector('[data-car-key="gas"]').classList.contains('held'), speedText: document.getElementById('car-speed').textContent })));
await page.waitForFunction(() => game.mini?.credited === true, null, { timeout: 8000 });
await page.locator('[data-car-key="gas"]').dispatchEvent('pointerup', { pointerId: 44, pointerType: 'touch', button: 0, bubbles: true });
await sleep(250);
await page.screenshot({ path: 'shots/seryozha-mobile-car-drive.png' });
console.log('mobile drive:', await page.evaluate(() => ({ dist: Math.round(game.mini.dist), rides: game.progress.seryozha.rides, total: game.totalDone(), quest: document.getElementById('quest-count').textContent.trim(), task: document.getElementById('car-task').textContent, scrollW: document.documentElement.scrollWidth })));
await page.tap('[data-car-close]');
await page.waitForFunction(() => !game.mini);
await sleep(400);
await page.screenshot({ path: 'shots/seryozha-mobile-after.png' });
console.log('after:', await page.evaluate(() => ({ state: game.state, scrollW: document.documentElement.scrollWidth, car: game.world.car.position.toArray().map((v) => +v.toFixed(2)), prompt: document.getElementById('interact-prompt').innerText.replace(/\n/g, ' | '), quest: document.getElementById('quest-count').textContent.trim() })));
console.log('logs:', logs);
await browser.close();
