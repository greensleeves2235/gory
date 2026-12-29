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
await page.evaluate(() => { const g = game; g.leader.pos.set(-6.55, 0, -41.6); g.leader.vx = g.leader.vz = 0; g.leader.yaw = Math.PI / 2; g.cam.yaw = Math.PI / 2 - 0.15; g.cam.dist = 6.2; g.cam.pitch = 0.2; g.snapCamera(); });
await page.waitForFunction(() => game.near?.id === 'bugs', null, { timeout: 3000 });
await page.waitForTimeout(350);
await page.screenshot({ path: 'shots/bugs-mobile-outside.png' });
await page.evaluate(() => game.interact(game.near));
await page.waitForFunction(() => game.mini?.name === 'bugs', null, { timeout: 4000 });
await sleep(450);
await page.screenshot({ path: 'shots/bugs-mobile-start.png' });
console.log('layout:', await page.evaluate(() => {
  const r = (sel) => { const e = document.querySelector(sel); if (!e) return null; const b = e.getBoundingClientRect(); return { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height), text: e.innerText.replace(/\n/g, ' | ').slice(0, 130) }; };
  return { vw: innerWidth, vh: innerHeight, scrollW: document.documentElement.scrollWidth, top: r('.st-top'), tip: r('.st-tip'), timebar: r('.st-timebar'), bottom: r('.st-bottom'), button: r('#st-heat'), zone: r('.st-zone'), cam: game.camera.position.toArray().map((v) => +v.toFixed(2)), fov: +game.camera.fov.toFixed(1) };
}));
// touch-like hold on the big heat button
const btn = page.locator('#st-heat');
await btn.dispatchEvent('pointerdown', { pointerId: 41, pointerType: 'touch', button: 0, bubbles: true, clientX: 190, clientY: 790 });
await sleep(140);
let s = await page.evaluate(() => ({ btn: game.mini.input.button, held: document.getElementById('st-heat').classList.contains('held'), charBubbles: game.mini.elapsed > 0 }));
console.log('touch hold:', s);
await btn.dispatchEvent('pointerup', { pointerId: 41, pointerType: 'touch', button: 0, bubbles: true });
await sleep(100);
s = await page.evaluate(() => ({ btn: game.mini.input.button, held: document.getElementById('st-heat').classList.contains('held') }));
console.log('touch release:', s);
// burn all ten by steering the lens and holding the heat flag (as the touch button does)
let shot = false;
for (let guard = 0; guard < 340; guard++) {
  const st = await page.evaluate(() => { const m = game.mini; if (!m) return null; if (m.phase === 'hunt' && m.bugs.length) { const b = m.bugs.find((x) => x.heat > 0) || m.bugs[0]; m.setAim(b.x, b.z); m.input.button = true; } return { phase: m.phase, burned: m.burned }; });
  if (!st || st.phase === 'done' || st.burned >= 10) break;
  if (!shot && st.burned >= 4) { shot = true; await page.screenshot({ path: 'shots/bugs-mobile-mid.png' }); }
  await sleep(65);
}
await page.waitForFunction(() => game.mini?.phase === 'done', null, { timeout: 7000 });
await sleep(450);
await page.screenshot({ path: 'shots/bugs-mobile-summary.png' });
console.log('after:', await page.evaluate(() => ({ phase: game.mini?.phase, won: game.mini.won, burned: game.mini.burned, done: game.progress.bugHunt.done, total: game.totalDone(), quest: document.getElementById('quest-count').textContent.trim(), cardW: Math.round(document.querySelector('#st-summary .fb-summary-card').getBoundingClientRect().width), scrollW: document.documentElement.scrollWidth, summary: document.getElementById('st-summary').innerText.slice(0, 200) })));
await page.tap('#st-summary [data-st-done]');
await page.waitForFunction(() => !game.mini);
await sleep(450);
await page.screenshot({ path: 'shots/bugs-mobile-after.png' });
console.log('after close:', await page.evaluate(() => ({ state: game.state, scrollW: document.documentElement.scrollWidth, chars: game.characters.every((c) => c.root.visible), prompt: document.getElementById('interact-prompt').innerText.replace(/\n/g, ' | '), quest: document.getElementById('quest-count').textContent.trim() })));
console.log('logs:', logs);
await browser.close();
