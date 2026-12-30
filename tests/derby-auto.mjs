import { chromium } from 'playwright-core';
const browser = await chromium.launch({
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  headless: true,
  args: ['--ignore-gpu-blocklist', '--enable-gpu', '--window-size=1440,900', '--autoplay-policy=no-user-gesture-required'],
});
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const logs = [];
page.on('pageerror', (e) => logs.push(e.message));
await page.goto('http://127.0.0.1:4173/', { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => !!window.game);
await page.waitForTimeout(700);
await page.click('#start-btn');
await page.waitForTimeout(800);
await page.evaluate(() => { const g = game; g.leader.pos.set(-8.55, 0, -83.2); g.leader.vx = g.leader.vz = 0; g.leader.yaw = -Math.PI / 2; g.cam.yaw = -Math.PI / 2; g.cam.dist = 8.4; g.cam.pitch = 0.3; g.snapCamera(); });
await page.waitForFunction(() => game.near?.id === 'derby', null, { timeout: 3000 });
await page.keyboard.press('KeyE');
await page.waitForFunction(() => game.mini?.name === 'derby', null, { timeout: 4000 });
const start = Date.now();
let last = null;
for (let i = 0; i < 1800; i++) {
  const st = await page.evaluate(() => {
    const m = game.mini;
    if (!m) return { gone: true };
    if (m.phase === 'done') return { done: true, scores: m.scores, won: m.won, elapsed: m.elapsed, stats: m.stats };
    if (m.celebration > 0 || m.freeze > 0) { m.keys.clear(); return { scores: m.scores, celebration: m.celebration, freeze: m.freeze }; }
    const a = m.players[m.activeIdx];
    const b = m.ball;
    const keys = m.keys;
    keys.clear();
    if (b.owner && b.owner.team === 0) {
      const own = b.owner;
      const dx = 10 - own.x;
      if (own.x > 3.1) { m.tryD(); }
      else {
        if (dx > 0.2) keys.add('ArrowRight');
        if (own.z < -0.3) keys.add('ArrowDown');
        if (own.z > 0.3) keys.add('ArrowUp');
        keys.add('KeyW');
      }
    } else if (b.owner && b.owner.team === 1) {
      const own = b.owner;
      const dx = own.x - a.x, dz = own.z - a.z;
      const d = Math.hypot(dx, dz);
      if (d < 1.6 && a.tackleCd <= 0) m.tryA();
      else {
        if (dx > 0.2) keys.add('ArrowRight'); else if (dx < -0.2) keys.add('ArrowLeft');
        if (dz > 0.2) keys.add('ArrowDown'); else if (dz < -0.2) keys.add('ArrowUp');
        keys.add('KeyW');
      }
    } else {
      const dx = b.x - a.x, dz = b.z - a.z;
      if (dx > 0.2) keys.add('ArrowRight'); else if (dx < -0.2) keys.add('ArrowLeft');
      if (dz > 0.2) keys.add('ArrowDown'); else if (dz < -0.2) keys.add('ArrowUp');
      if (Math.hypot(dx, dz) < 0.8) m.tryD();
    }
    return { scores: m.scores, elapsed: m.elapsed, active: a.name, owner: b.owner?.name || null, stats: m.stats };
  });
  if (st.last) last = st;
  if (st.done || st.gone) { last = st; break; }
  if (i % 30 === 0) console.log('t', i, JSON.stringify(st));
  await page.waitForTimeout(80);
}
console.log('RESULT', JSON.stringify(last), 'realMs', Date.now() - start, 'logs', logs);
await page.screenshot({ path: 'shots/derby-auto.png' });
await browser.close();
