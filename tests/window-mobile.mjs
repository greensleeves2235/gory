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
await page.evaluate(() => { game.leader.pos.set(-6.9, 0, 9.6); game.leader.vx = game.leader.vz = 0; });
await page.waitForFunction(() => game.near?.id === 'window', null, { timeout: 3000 });
await page.evaluate(() => game.interact(game.near));
await page.waitForFunction(() => game.mini?.name === 'window');
await page.waitForTimeout(650);
await page.screenshot({ path: 'shots/window-mobile-aim.png' });
console.log('layout:', await page.evaluate(() => {
  const r = (sel) => { const e = document.querySelector(sel); const b = e.getBoundingClientRect(); return { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height), text: e.innerText.replace(/\n/g, ' | ').slice(0, 140) }; };
  return { vw: innerWidth, vh: innerHeight, scrollW: document.documentElement.scrollWidth, top: r('.fb-top'), bottom: r('.wn-bottom'), action: r('#wn-action'), ammo: r('.wn-ammo'), hint: r('.fb-hint') };
}));
// wait until the reticle is over an intact pane, then tap the mobile action button
await page.waitForFunction(() => { const m = game.mini; if (m.phase !== 'aim' || m.aimPane < 0) return false; const p = m.panes[m.aimPane]; return Math.abs(m.aimLocal.x - p.x) < 0.26 && Math.abs(m.aimLocal.y - p.y) < 0.12; }, null, { timeout: 12000 });
await page.tap('#wn-action');
await page.waitForFunction(() => game.mini?.phase === 'result' || game.mini?.phase === 'done', null, { timeout: 4000 });
await page.waitForTimeout(150);
await page.screenshot({ path: 'shots/window-mobile-hit.png' });
console.log('after tap:', await page.evaluate(() => ({ phase: game.mini?.phase, broken: game.mini?.broken, stones: game.mini?.stonesLeft, feedback: document.getElementById('wn-feedback').innerText })));
console.log('logs:', logs);
await browser.close();
