import { chromium } from 'playwright-core';
import fs from 'node:fs';
const W = Number(process.env.W || 1280);
const H = Number(process.env.H || 720);
const TAG = process.env.TAG || `${W}x${H}`;
const MOBILE = process.env.MOBILE === '1';
fs.mkdirSync('shots', { recursive: true });
const browser = await chromium.launch({
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  headless: true,
  args: ['--ignore-gpu-blocklist', '--enable-gpu', `--window-size=${W},${H}`, '--autoplay-policy=no-user-gesture-required'],
});
const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1, isMobile: MOBILE, hasTouch: MOBILE });
const page = await ctx.newPage();
const logs = [];
page.on('console', (m) => { if (m.type() === 'error') logs.push('[console.error] ' + m.text()); });
page.on('pageerror', (e) => logs.push('[PAGEERROR] ' + e.message + '\n' + e.stack));
const sleep = (ms) => page.waitForTimeout(ms);
await page.goto('http://127.0.0.1:4173/', { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => !!window.game);
await sleep(800);
await page.screenshot({ path: `shots/${TAG}-title.png` });
await page.click('#start-btn');
await sleep(1500);
await page.screenshot({ path: `shots/${TAG}-game.png` });
const out = {};
out.game = await page.evaluate(() => {
  const bad = [];
  for (const id of ['hud-left', 'hud-right', 'squad', 'cassette', 'quest-list']) {
    const e = document.getElementById(id);
    if (e) { const r = e.getBoundingClientRect(); bad.push([id, Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)]); }
  }
  return { vw: innerWidth, vh: innerHeight, scrollW: document.documentElement.scrollWidth, rects: bad };
});
if (!MOBILE) {
  await page.keyboard.press('Escape'); await sleep(300);
  await page.screenshot({ path: `shots/${TAG}-pause.png` });
  await page.keyboard.press('Escape'); await sleep(200);
  await page.keyboard.press('KeyJ'); await sleep(350);
  await page.screenshot({ path: `shots/${TAG}-diary.png` });
  await page.keyboard.press('Escape'); await sleep(200);
} else {
  await page.evaluate(() => { const g = game; g.leader.pos.set(-5.75, 0, -36.5); g.leader.vx = g.leader.vz = 0; });
  await sleep(400);
  await page.screenshot({ path: `shots/${TAG}-game-prompt.png` });
}
// board
await page.evaluate(() => { const g = game; g.leader.pos.set(-5.75, 0, -36.5); g.leader.vx = g.leader.vz = 0; });
await page.waitForFunction(() => game.near?.id === 'board', null, { timeout: 4000 });
await page.keyboard.press('KeyE');
await page.waitForFunction(() => game.mini?.name === 'board');
await sleep(400);
await page.screenshot({ path: `shots/${TAG}-board.png` });
out.board = await page.evaluate(() => { const e = document.querySelector('.board-card'); const r = e.getBoundingClientRect(); return { w: Math.round(r.width), h: Math.round(r.height), top: Math.round(r.top), bottom: Math.round(r.bottom) }; });
await page.keyboard.press('Escape'); await page.waitForFunction(() => !game.mini); await sleep(200);
// lego
await page.evaluate(() => { const g = game; g.leader.pos.set(5.6, 0, -2.65); g.leader.vx = g.leader.vz = 0; });
await page.waitForFunction(() => game.near?.id === 'lego', null, { timeout: 4000 });
await page.keyboard.press('KeyE');
await page.waitForFunction(() => game.mini?.name === 'lego');
await sleep(400);
await page.screenshot({ path: `shots/${TAG}-lego.png` });
out.lego = await page.evaluate(() => { const e = document.querySelector('.lego-card'); const r = e.getBoundingClientRect(); return { w: Math.round(r.width), h: Math.round(r.height), top: Math.round(r.top), bottom: Math.round(r.bottom) }; });
await page.keyboard.press('Escape'); await page.waitForFunction(() => !game.mini); await sleep(200);
// rhythm
await page.evaluate(() => { const g = game; g.leader.pos.set(-5.3, 0, 45.0); g.leader.vx = g.leader.vz = 0; });
await page.waitForFunction(() => game.near?.id === 'speaker-0', null, { timeout: 4000 });
await page.keyboard.press('KeyE');
await page.waitForFunction(() => game.mini?.name === 'rhythm');
await sleep(800);
await page.screenshot({ path: `shots/${TAG}-rhythm.png` });
out.rhythm = await page.evaluate(() => { const e = document.querySelector('.rhythm-card'); const r = e.getBoundingClientRect(); return { w: Math.round(r.width), h: Math.round(r.height), top: Math.round(r.top), bottom: Math.round(r.bottom) }; });
await page.click('#rhythm-skip'); await page.waitForFunction(() => game.mini?.finished === true); await sleep(200);
await page.keyboard.press('Space'); await page.waitForFunction(() => !game.mini); await sleep(200);
console.log(TAG, JSON.stringify(out));
console.log('logs', JSON.stringify(logs));
await browser.close();
