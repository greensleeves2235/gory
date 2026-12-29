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
await page.goto('http://127.0.0.1:4173/', { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => !!window.game);
await page.waitForTimeout(700);
await page.tap('#start-btn');
await page.waitForTimeout(800);
await page.evaluate(() => game.openFootball());
await page.waitForFunction(() => game.mini?.name === 'football');
await page.waitForTimeout(500);
console.log('pill rects:', await page.evaluate(() => {
  const r = (sel) => { const e = document.querySelector(sel); const b = e.getBoundingClientRect(); return { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height), text: e.innerText.replace(/\n/g, ' | ') }; };
  return { top: r('.fb-top'), pill: r('.fb-cow-pill'), bars: r('.fb-bars'), hint: r('.fb-hint'), vw: innerWidth, scrollW: document.documentElement.scrollWidth };
}));
await page.screenshot({ path: 'shots/cow-football-mobile.png' });
await page.waitForFunction(() => game.mini?.cowMode === 'warn', null, { timeout: 6000 });
await page.waitForTimeout(100);
await page.screenshot({ path: 'shots/cow-football-mobile-warn.png' });
// block on mobile, then screenshot result
await page.waitForFunction(() => game.mini?.cowMode === 'armed', null, { timeout: 3000 });
await page.keyboard.press('Space');
await page.waitForFunction(() => game.mini?.phase === 'power');
await page.evaluate(() => { const m = game.mini; m.aimX = m.goalX - 1.7; m.keeperTarget = m.goalX + 1.48; m.keeperSide = 1; m.power = 0.8; m.kick(); });
await page.waitForFunction(() => game.mini?.phase === 'result' && game.mini?.outcome === 'poop', null, { timeout: 5000 });
await page.waitForTimeout(250);
await page.screenshot({ path: 'shots/cow-football-mobile-block.png' });
console.log('result:', await page.evaluate(() => ({ outcome: game.mini.outcome, goals: game.mini.goals, cowBlocks: game.mini.cowBlocks, fb: document.getElementById('fb-feedback').getBoundingClientRect().toJSON(), pill: document.getElementById('fb-cow-pill').getBoundingClientRect().toJSON(), scrollW: document.documentElement.scrollWidth })));
console.log('logs:', logs);
await browser.close();
