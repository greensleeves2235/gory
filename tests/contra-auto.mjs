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
await page.waitForTimeout(900);
await page.keyboard.press('KeyE');
await page.waitForFunction(() => game.mini?.name === 'contra', null, { timeout: 4000 });
let last = null;
let lastLives = 4;
const start = Date.now();
for (let i = 0; i < 2600; i++) {
  const st = await page.evaluate(() => {
    const m = game.mini;
    if (!m) return { gone: true };
    if (m.phase === 'done') return { done: true, won: m.won, lives: m.lives, elapsed: m.elapsed, defeated: m.defeated, x: m.player.x, boss: m.boss?.hp ?? null };
    const p = m.player;
    const k = m.keys;
    k.clear();
    k.add('KeyJ');
    const bossActive = m.boss && !m.boss.dead && m.boss.dying <= 0;
    let dir = 1;
    if (bossActive) {
      if (p.x > 2680) dir = 0;
      if (p.x < 2640) dir = 1;
      if (p.x > 2720) dir = -1;
    }
    if (dir > 0) k.add('KeyD');
    if (dir < 0) k.add('KeyA');
    // jump when an enemy/body or a projectile is dangerously close
    let danger = false;
    for (const e of m.enemies) {
      if (e.dead || !e.awake) continue;
      const dx = e.x - p.x;
      if (dx > -6 && dx < 48) danger = true;
    }
    for (const b of m.ebullets) {
      const dx = b.x - p.x;
      const dy = b.y - (p.y - 14);
      if (Math.abs(dx) < 64 && Math.abs(dy) < 34) danger = true;
      if (b.type === 'bark' && Math.abs(dx) < 62) danger = true;
    }
    if (bossActive && m.boss.charge > 0) danger = true;
    if (danger && p.onGround) m.jumpBuffer = 0.14;
    // while airborne over a threat let the jump finish; add occasional jump on the boss
    if (bossActive && p.onGround && Math.floor(m.elapsed * 18) % 30 === 0) m.jumpBuffer = 0.14;
    return { lives: m.lives, hero: m.heroIdx, x: Math.round(p.x), y: Math.round(p.y), hp: m.boss?.hp ?? null, elapsed: +m.elapsed.toFixed(1), defeated: m.defeated, weapon: m.weapon, enemyBullets: m.ebullets.length };
  });
  if (st.lives !== undefined && st.lives !== lastLives) {
    console.log('life lost at', st);
    lastLives = st.lives;
  }
  if (st.done || st.gone) { last = st; break; }
  if (i % 100 === 0) console.log('t', i, st);
  last = st;
  if (st.elapsed > 150) break;
  await page.waitForTimeout(55);
}
console.log('RESULT', JSON.stringify(last), 'realMs', Date.now() - start, 'logs', logs);
await page.waitForTimeout(600);
await page.screenshot({ path: 'shots/contra-auto.png' });
await browser.close();
