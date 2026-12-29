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
await page.evaluate(() => { game.leader.pos.set(8.9, 0, -21.3); game.leader.vx = game.leader.vz = 0; });
await page.waitForFunction(() => game.near?.id === 'sasha-peek', null, { timeout: 3000 });
await page.evaluate(() => game.interact(game.near));
await page.waitForFunction(() => game.mini?.name === 'sasha' && game.mini?.mode === 'peek');
await sleep(900);
await page.screenshot({ path: 'shots/sasha-mobile-peek.png' });
console.log('peek mobile:', await page.evaluate(() => {
  const r = (sel) => { const e = document.querySelector(sel); if (!e) return null; const b = e.getBoundingClientRect(); return { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height) }; };
  return { vw: innerWidth, vh: innerHeight, scrollW: document.documentElement.scrollWidth, caption: r('.peek-caption'), leave: r('.peek-leave'), hud: r('.peek-hud') };
}));
await page.waitForFunction(() => game.mini?.phase === 'caught', null, { timeout: 7000 });
await sleep(350);
await page.screenshot({ path: 'shots/sasha-mobile-caught.png' });
await page.waitForFunction(() => !game.mini, null, { timeout: 6000 });
await sleep(350);
await page.evaluate(() => { game.leader.pos.set(9.1, 0, -19.0); game.leader.vx = game.leader.vz = 0; });
await page.waitForFunction(() => game.near?.id === 'sasha-hose', null, { timeout: 3000 });
await page.evaluate(() => game.interact(game.near));
await page.waitForFunction(() => game.mini?.name === 'sasha' && game.mini?.mode === 'hose');
await sleep(600);
await page.screenshot({ path: 'shots/sasha-mobile-hose.png' });
console.log('hose mobile:', await page.evaluate(() => {
  const r = (sel) => { const e = document.querySelector(sel); if (!e) return null; const b = e.getBoundingClientRect(); return { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height), text: e.innerText.replace(/\n/g, ' | ').slice(0, 90) }; };
  return { vw: innerWidth, vh: innerHeight, scrollW: document.documentElement.scrollWidth, top: r('.hose-top'), bottom: r('.hose-bottom'), action: r('#hose-action'), meter: r('.hose-meter') };
}));
// synthetic touch-hold on the button -> pointer capture path
await page.evaluate(() => {
  const b = document.getElementById('hose-action');
  b.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 21, pointerType: 'touch', clientX: 280, clientY: 810 }));
});
await sleep(450);
await page.screenshot({ path: 'shots/sasha-mobile-spray.png' });
let s = await page.evaluate(() => ({ spraying: game.mini.spraying, wet: +game.mini.wet.toFixed(2), water: game.mini.water.visible, label: document.getElementById('hose-wet-label').textContent }));
console.log('mobile holding button:', s);
await page.evaluate(() => {
  const b = document.getElementById('hose-action');
  b.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 21, pointerType: 'touch' }));
});
await sleep(200);
s = await page.evaluate(() => ({ spraying: game.mini.spraying, water: game.mini.water.visible }));
console.log('mobile released button stops water:', s);
await page.evaluate(() => {
  const b = document.getElementById('hose-action');
  b.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 22, pointerType: 'touch' }));
});
await page.waitForFunction(() => game.mini?.phase === 'soaked', null, { timeout: 6000 });
await page.evaluate(() => {
  const b = document.getElementById('hose-action');
  b.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 22, pointerType: 'touch' }));
});
await sleep(300);
await page.screenshot({ path: 'shots/sasha-mobile-soaked.png' });
await page.waitForFunction(() => game.mini?.phase === 'done', null, { timeout: 5000 });
await sleep(350);
await page.screenshot({ path: 'shots/sasha-mobile-summary.png' });
console.log('mobile summary:', await page.evaluate(() => ({ soaked: game.progress.sashaSoaked, washes: game.progress.sashaWashes, scrollW: document.documentElement.scrollWidth, card: Math.round(document.querySelector('#hose-summary .fb-summary-card').getBoundingClientRect().width) })));
console.log('logs:', logs);
await browser.close();
