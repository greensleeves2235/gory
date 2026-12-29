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
// collect two bottles on the go
for (let i = 0; i < 2; i++) {
  await page.evaluate((idx) => { const g = game; const b = g.world.bottles[idx]; g.leader.pos.set(b.x + (b.x > 0 ? -1.05 : 1.05), 0, b.z); g.leader.vx = g.leader.vz = 0; }, i);
  await page.waitForFunction((idx) => game.near?.id === `bottle-${idx}`, i, { timeout: 3000 });
  await page.keyboard.press('KeyE');
  await page.waitForFunction((idx) => game.world.bottles[idx].collected === true, i, { timeout: 3000 });
  await sleep(120);
}
await page.evaluate(() => { const g = game; g.leader.pos.set(6.9, 0, -68.3); g.leader.vx = g.leader.vz = 0; g.leader.yaw = -Math.PI / 2; g.cam.yaw = -Math.PI / 2 + 0.18; g.cam.dist = 6.2; g.cam.pitch = 0.16; g.snapCamera(); });
await page.waitForFunction(() => game.near?.id === 'vasya', null, { timeout: 3000 });
await page.waitForTimeout(400);
await page.screenshot({ path: 'shots/bottles-mobile-vasya.png' });
console.log('prompt:', await page.evaluate(() => document.getElementById('interact-prompt').innerText.replace(/\n/g, ' | ')));
await page.evaluate(() => game.interact(game.near));
await page.waitForFunction(() => game.mini?.name === 'vasya', null, { timeout: 4000 });
await sleep(450);
await page.screenshot({ path: 'shots/bottles-mobile-start.png' });
console.log('layout:', await page.evaluate(() => {
  const r = (sel) => { const e = document.querySelector(sel); if (!e) return null; const b = e.getBoundingClientRect(); return { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height), text: e.innerText.replace(/\n/g, ' | ').slice(0, 140) }; };
  return { vw: innerWidth, vh: innerHeight, scrollW: document.documentElement.scrollWidth, top: r('.vx-top'), speech: r('.vx-speech'), count: r('.vx-count'), bottom: r('.vx-bottom'), action: r('#vx-action'), close: r('.vasya-layer .fb-esc'), toDeliver: game.mini.toDeliver };
}));
await page.tap('#vx-action');
await sleep(320);
await page.screenshot({ path: 'shots/bottles-mobile-hand.png' });
await page.tap('#vx-action');
await page.waitForFunction(() => game.mini?.phase === 'closing' || game.mini?.phase === 'done', null, { timeout: 3000 });
await page.waitForFunction(() => game.mini?.phase === 'done', null, { timeout: 5000 });
await sleep(450);
await page.screenshot({ path: 'shots/bottles-mobile-summary.png' });
console.log('after taps:', await page.evaluate(() => ({ phase: game.mini?.phase, delivered: game.progress.bottles.delivered, gum: game.progress.bottles.gum, total: game.totalDone(), quest: document.getElementById('quest-count').textContent.trim(), summaryScrollW: document.getElementById('vx-summary').scrollWidth, cardW: Math.round(document.querySelector('#vx-summary .fb-summary-card').getBoundingClientRect().width), packs: document.querySelectorAll('#vx-summary .gum-pack').length })));
await page.tap('#vx-summary [data-vx-done]');
await page.waitForFunction(() => !game.mini);
await sleep(500);
await page.screenshot({ path: 'shots/bottles-mobile-after.png' });
console.log('after close:', await page.evaluate(() => ({ state: game.state, scrollW: document.documentElement.scrollWidth, gumHidden: document.getElementById('gum-pocket').classList.contains('hidden'), gum: document.getElementById('gum-count').textContent, pocketRect: (() => { const b = document.getElementById('gum-pocket').getBoundingClientRect(); return { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height) }; })(), prompt: document.getElementById('interact-prompt').innerText.replace(/\n/g, ' | ') })));
console.log('logs:', logs);
await browser.close();
