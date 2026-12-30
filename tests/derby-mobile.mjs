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
await page.evaluate(() => { const g = game; g.leader.pos.set(-8.55, 0, -83.2); g.leader.vx = g.leader.vz = 0; g.leader.yaw = -Math.PI / 2; g.cam.yaw = -Math.PI / 2 + 0.28; g.cam.dist = 8.4; g.cam.pitch = 0.3; g.snapCamera(); });
await page.waitForFunction(() => game.near?.id === 'derby', null, { timeout: 3000 });
await sleep(300);
await page.screenshot({ path: 'shots/derby-mobile-outside.png' });
await page.evaluate(() => game.interact(game.near));
await page.waitForFunction(() => game.mini?.name === 'derby', null, { timeout: 4000 });
await sleep(450);
await page.screenshot({ path: 'shots/derby-mobile-start.png' });
console.log('layout:', await page.evaluate(() => {
  const r = (sel) => { const e = document.querySelector(sel); if (!e) return null; const b = e.getBoundingClientRect(); return { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height), text: e.innerText.replace(/\n/g, ' | ').slice(0, 110) }; };
  return { vw: innerWidth, vh: innerHeight, scrollW: document.documentElement.scrollWidth, top: r('.db-top'), sub: r('.db-sub'), feed: r('.db-feed'), close: r('.db-close'), dpad: r('.db-dpad'), pass: r('[data-db-act="pass"]'), sprint: r('[data-db-act="sprint"]'), a: r('[data-db-act="a"]'), d: r('[data-db-act="d"]'), helpDisplay: getComputedStyle(document.querySelector('.db-help')).display, touchDisplay: getComputedStyle(document.querySelector('.db-touch')).display, fov: +game.camera.fov.toFixed(1), camY: +game.camera.position.y.toFixed(1), portrait: game.mini.portrait };
}));
await page.waitForFunction(() => game.mini?.freeze <= 0, null, { timeout: 3000 });
const before = await page.evaluate(() => ({ x: game.mini.players[game.mini.activeIdx].x, z: game.mini.players[game.mini.activeIdx].z, name: game.mini.players[game.mini.activeIdx].name }));
const rightBtn = page.locator('[data-db-dir="right"]');
await rightBtn.dispatchEvent('pointerdown', { pointerId: 51, pointerType: 'touch', button: 0, bubbles: true });
await sleep(240);
await rightBtn.dispatchEvent('pointerup', { pointerId: 51, pointerType: 'touch', button: 0, bubbles: true });
const after = await page.evaluate(() => ({ x: game.mini.players[game.mini.activeIdx].x, z: game.mini.players[game.mini.activeIdx].z, name: game.mini.players[game.mini.activeIdx].name }));
console.log('touch move:', before, after);
// hold the on-screen БЕГ button together with a direction: sprint speed and stamina drain
await page.evaluate(() => {
  const m = game.mini;
  m.celebration = 0; m.freeze = 0; m.scores = [0, 0]; m.sprintRest = false;
  for (const p of m.players) { p.down = 0; p.slide = null; p.vx = 0; p.vz = 0; p.tackleCd = 6; p.kickCd = 0; p.aiTimer = 0; p.defendCd = 0; p.stamina = 100; }
  const v = m.players.find((p) => p.name === 'Вантей');
  v.x = -2; v.z = 0; v.yaw = Math.PI / 2;
  for (const p of m.players) {
    if (p.team === 1) { p.down = 8; p.x = 7.5; p.z = p.z >= 0 ? 3.0 : -3.0; }
    if (p.team === 0 && p !== v) { p.down = 8; p.x = -7.5; p.z = p.z >= 0 ? 2.6 : -2.6; }
  }
  m.ball.owner = v; m.ball.vx = 0; m.ball.vz = 0; m.ball.x = v.x + 0.43; m.ball.z = v.z; m.ball.pickupLock = 0; m.ball.h = 0; m.ball.loftDur = 0;
  m.activeIdx = v.idx; m.animatePlayers(0); m.placeBall(); m.updateHud();
});
await sleep(60);
await page.locator('[data-db-dir="right"]').dispatchEvent('pointerdown', { pointerId: 54, pointerType: 'touch', button: 0, bubbles: true });
await page.locator('[data-db-act="sprint"]').dispatchEvent('pointerdown', { pointerId: 55, pointerType: 'touch', button: 0, bubbles: true });
await sleep(170);
const mobileSprint = await page.evaluate(() => { const m = game.mini, p = m.players[m.activeIdx]; return { speed: +Math.hypot(p.vx, p.vz).toFixed(2), stamina: +p.stamina.toFixed(1), touchSprint: m.touchSprint }; });
await page.locator('[data-db-act="sprint"]').dispatchEvent('pointerup', { pointerId: 55, pointerType: 'touch', button: 0, bubbles: true });
await page.locator('[data-db-dir="right"]').dispatchEvent('pointerup', { pointerId: 54, pointerType: 'touch', button: 0, bubbles: true });
await sleep(50);
console.log('touch sprint:', mobileSprint, 'released:', await page.evaluate(() => game.mini.touchSprint));
// mobile shot via the on-screen УДАР button
await page.evaluate(() => {
  const m = game.mini;
  m.celebration = 0; m.freeze = 0; m.scores = [0, 0]; m.elapsed = 0; m.updateHud();
  for (const p of m.players) { p.down = 0; p.slide = null; p.vx = 0; p.vz = 0; p.tackleCd = 6; p.kickCd = 0; p.aiTimer = 0; p.defendCd = 0; }
  const v = m.players.find((p) => p.name === 'Вантей');
  v.x = 8.2; v.z = 0.4; v.yaw = Math.PI / 2;
  for (const p of m.players) {
    if (p === v) continue;
    if (p.team === 1) { p.down = 6; p.x = p.isGK ? 9.1 : 4.4; p.z = p.isGK ? 1.55 : (p.z >= 0 ? 3.0 : -3.0); }
    else { p.x = -7.5; p.z = p.z >= 0 ? 2.5 : -2.5; }
  }
  m.ball.owner = v; m.ball.vx = 0; m.ball.vz = 0; m.ball.x = v.x + 0.43; m.ball.z = v.z; m.ball.pickupLock = 0; m.ball.h = 0; m.ball.loftDur = 0; m.ball.loftT = 0;
  m.activeIdx = v.idx; m.animatePlayers(0); m.placeBall(); m.updateHud();
});
await sleep(80);
console.log('context button while Gory has the ball:', await page.evaluate(() => document.querySelector('[data-db-act="d"]').innerText));
await page.locator('[data-db-act="d"]').dispatchEvent('pointerdown', { pointerId: 52, pointerType: 'touch', button: 0, bubbles: true });
await page.locator('[data-db-act="d"]').dispatchEvent('pointerup', { pointerId: 52, pointerType: 'touch', button: 0, bubbles: true });
await page.waitForFunction(() => game.mini?.scores?.[0] === 1 && game.mini.celebration > 0, null, { timeout: 2500 });
await sleep(180);
await page.screenshot({ path: 'shots/derby-mobile-goal.png' });
console.log('touch shot:', await page.evaluate(() => ({ scores: game.mini.scores, flash: document.getElementById('db-flash').textContent, feed: document.getElementById('db-feed').textContent, sg: document.getElementById('db-sg').textContent })));
// mobile slide via the on-screen ПОДКАТ button
await page.evaluate(() => {
  const m = game.mini;
  m.celebration = 0; m.freeze = 0; m.elapsed = 0; m.scores = [1, 0]; m.stats.hardTackles = 0; m.updateHud();
  for (const p of m.players) { p.down = 0; p.slide = null; p.vx = 0; p.vz = 0; p.tackleCd = 0; p.kickCd = 0; p.aiTimer = 0; }
  const bab = m.players.find((p) => p.team === 1 && p.role === 'mid');
  const gory = m.players.find((p) => p.team === 0 && p.role === 'def');
  bab.x = 0; bab.z = 0; bab.yaw = -Math.PI / 2; bab.kickCd = 8;
  gory.x = 0.85; gory.z = 0; gory.yaw = -Math.PI / 2;
  for (const p of m.players) {
    if (p === bab || p === gory) continue;
    p.down = 8; p.x = p.team === 0 ? -7.6 : 7.6; p.z = p.z >= 0 ? 2.8 : -2.8;
  }
  m.ball.owner = bab; m.ball.vx = 0; m.ball.vz = 0; m.ball.x = -0.43; m.ball.z = 0; m.ball.pickupLock = 0;
  m.activeIdx = gory.idx; m.animatePlayers(0); m.placeBall(); m.updateHud();
});
await sleep(70);
console.log('context buttons while Baburino has the ball:', await page.evaluate(() => [document.querySelector('[data-db-act="a"]').innerText, document.querySelector('[data-db-act="d"]').innerText]));
await page.locator('[data-db-act="a"]').dispatchEvent('pointerdown', { pointerId: 53, pointerType: 'touch', button: 0, bubbles: true });
await page.locator('[data-db-act="a"]').dispatchEvent('pointerup', { pointerId: 53, pointerType: 'touch', button: 0, bubbles: true });
await page.waitForFunction(() => game.mini?.stats?.hardTackles >= 1, null, { timeout: 2000 });
await sleep(100);
await page.screenshot({ path: 'shots/derby-mobile-tackle.png' });
console.log('touch slide:', await page.evaluate(() => ({ hardTackles: game.mini.stats.hardTackles, flash: document.getElementById('db-flash').textContent, feed: document.getElementById('db-feed').textContent })));
await page.tap('[data-db-close]');
await page.waitForFunction(() => !game.mini);
await sleep(350);
await page.screenshot({ path: 'shots/derby-mobile-after.png' });
console.log('after close:', await page.evaluate(() => ({ state: game.state, scrollW: document.documentElement.scrollWidth, chars: game.characters.every((c) => c.root.visible), prompt: document.getElementById('interact-prompt').innerText.replace(/\n/g, ' | '), quest: document.getElementById('quest-count').textContent.trim() })));
console.log('logs:', logs);
await browser.close();
