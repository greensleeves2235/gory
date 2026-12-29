import { chromium } from 'playwright-core';
const browser = await chromium.launch({
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  headless: true,
  args: ['--ignore-gpu-blocklist', '--enable-gpu', '--window-size=390,844', '--autoplay-policy=no-user-gesture-required'],
});
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
const page = await ctx.newPage();
const logs = [];
page.on('console', (m) => { if (m.type() === 'error') logs.push('[console.error] ' + m.text()); });
page.on('pageerror', (e) => logs.push('[PAGEERROR] ' + e.message + '\n' + e.stack));
const sleep = (ms) => page.waitForTimeout(ms);
await page.goto('http://127.0.0.1:4173/', { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => !!window.game);
await sleep(700);
await page.tap('#start-btn');
await sleep(1000);
console.log('touch ui:', await page.evaluate(() => ({ cls: document.body.className, display: getComputedStyle(document.getElementById('touch-ui')).display, joy: document.getElementById('joystick').getBoundingClientRect().toJSON() })));

// synthetic joystick drag: push right
const before = await page.evaluate(() => game.leader.pos.toArray());
await page.evaluate(() => {
  const joy = document.getElementById('joystick');
  const r = joy.getBoundingClientRect();
  const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
  const mk = (type, x, y) => new PointerEvent(type, { bubbles: true, pointerId: 7, pointerType: 'touch', clientX: x, clientY: y, buttons: 1 });
  joy.dispatchEvent(mk('pointerdown', cx, cy));
  joy.dispatchEvent(mk('pointermove', cx + 40, cy));
});
await sleep(700);
const mid = await page.evaluate(() => ({ pos: game.leader.pos.toArray(), touch: { ...game.touch }, knob: document.getElementById('joystick-knob').style.transform }));
await page.evaluate(() => {
  const joy = document.getElementById('joystick');
  joy.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 7, pointerType: 'touch' }));
});
await sleep(200);
const after = await page.evaluate(() => ({ pos: game.leader.pos.toArray(), touch: { ...game.touch } }));
console.log('joystick move:', { before, mid, after, moved: Math.hypot(mid.pos[0] - before[0], mid.pos[2] - before[2]) });

// teleport next to a pickup and tap the E button
await page.evaluate(() => { const g = game; g.leader.pos.set(6.1 - 1.15, 0, 73.4); g.leader.vx = g.leader.vz = 0; });
await sleep(350);
console.log('near:', await page.evaluate(() => ({ near: game.near?.id, promptHidden: document.getElementById('interact-prompt').classList.contains('hidden') })));
await page.evaluate(() => {
  const b = document.getElementById('touch-e');
  b.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 8, pointerType: 'touch' }));
});
await sleep(350);
console.log('after touch E:', await page.evaluate(() => ({ dinos: game.progress.dinos, first: game.world.pickups[0].collected })));
// jump button
await page.evaluate(() => {
  const b = document.getElementById('touch-jump');
  b.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 9, pointerType: 'touch' }));
});
await sleep(160);
console.log('after touch jump:', await page.evaluate(() => ({ y: +game.leader.pos.y.toFixed(2), grounded: game.leader.grounded })));
console.log('logs:', logs);
await browser.close();
