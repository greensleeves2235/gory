import { chromium } from 'playwright-core';
import fs from 'node:fs';
fs.mkdirSync('shots', { recursive: true });
const URL = process.env.GAME_URL || 'http://127.0.0.1:4173/';
const browser = await chromium.launch({
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  headless: true,
  args: ['--ignore-gpu-blocklist', '--enable-gpu', '--window-size=1440,900', '--autoplay-policy=no-user-gesture-required'],
});
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
const logs = [];
page.on('console', (m) => { if (m.type() === 'error') logs.push('[console.error] ' + m.text()); });
page.on('pageerror', (e) => logs.push('[PAGEERROR] ' + e.message + '\n' + e.stack));
const sleep = (ms) => page.waitForTimeout(ms);
const check = (label, ok, extra = '') => console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${extra ? ' — ' + extra : ''}`);
await page.goto(URL, { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => !!window.game);
await sleep(700);
await page.click('#start-btn');
await sleep(900);
await page.evaluate(() => { for (const el of [...game.ui.toastEls]) el.remove(); game.ui.toastEls.length = 0; });

// --- Зорька в мире: стоит у ворот, к ней можно подойти и погладить ---
const cowInfo = await page.evaluate(() => {
  const c = game.world.cow;
  return { x: c.group.position.x, z: c.group.position.z, yaw: c.group.rotation.y, mode: c.mode, hasHead: !!c.head, hasTail: !!c.tail, meshCount: 0 };
});
check('cow exists near the football goal', cowInfo.x > 9 && cowInfo.z > 46 && cowInfo.z < 48, JSON.stringify(cowInfo));
await page.evaluate(() => {
  const g = game;
  g.leader.pos.set(8.15, 0, 48.6);
  g.leader.yaw = Math.PI * 0.8;
  g.leader.vx = g.leader.vz = 0;
  g.resetTrailAt(g.leader.pos.x, g.leader.pos.z, g.leader.yaw);
  g.snapFollowers();
  g.cam.yaw = -0.55;
  g.cam.dist = 8.2;
  g.cam.pitch = 0.3;
  g.snapCamera();
});
await page.waitForFunction(() => game.near?.id === 'cow', null, { timeout: 4000 });
await sleep(600);
const prompt = await page.evaluate(() => document.getElementById('interact-prompt').innerText);
check('cow interaction prompt appears', prompt.includes('Зорька') && prompt.includes('Погладить'), JSON.stringify(prompt));
await page.screenshot({ path: 'shots/cow-explore.png' });
const vibeBeforePet = await page.evaluate(() => game.progress.vibe);
await page.keyboard.press('KeyE');
await sleep(450);
const pet = await page.evaluate(() => ({ petted: game.progress.cowPetted, happy: game.world.cow.happy, vibe: game.progress.vibe, toast: document.getElementById('toast-root').innerText, speaker: !!document.querySelector('.overlay-layer') }));
check('petting Zorka gives +20 vibe and happy animation', pet.petted && pet.happy > 0 && pet.vibe === vibeBeforePet + 20 && pet.toast.includes('Зорька'), JSON.stringify(pet));
await page.screenshot({ path: 'shots/cow-pet.png' });
await page.keyboard.press('KeyE');
await sleep(200);
const petAgain = await page.evaluate(() => ({ vibe: game.progress.vibe, toast: document.getElementById('toast-root').innerText }));
check('petting again does not farm vibe', petAgain.vibe === pet.vibe && petAgain.toast.includes('Зорька'), JSON.stringify(petAgain));

// --- футбол: Зорька мешает, если бить в «нервной» фазе ---
await page.evaluate(() => { const g = game; g.leader.pos.set(7.15, 0, 56.8); g.leader.vx = g.leader.vz = 0; });
await page.waitForFunction(() => game.near?.id === 'football', null, { timeout: 4000 });
await page.keyboard.press('KeyE');
await page.waitForFunction(() => game.mini?.name === 'football', null, { timeout: 4000 });
await sleep(500);
let st = await page.evaluate(() => ({ mode: game.mini.cowMode, pill: document.getElementById('fb-cow-pill').className, text: document.getElementById('fb-cow-text').textContent, cowMode: game.world.cow.mode, phase: game.mini.phase }));
check('football starts with calm Zorka pill', st.mode === 'calm' && st.pill.includes('calm') && st.text.includes('жуёт'), JSON.stringify(st));
await page.screenshot({ path: 'shots/cow-football-calm.png' });

await page.waitForFunction(() => game.mini.cowMode === 'warn', null, { timeout: 5000 });
await sleep(120);
st = await page.evaluate(() => ({ mode: game.mini.cowMode, pill: document.getElementById('fb-cow-pill').className, text: document.getElementById('fb-cow-text').textContent, cowMode: game.world.cow.mode }));
check('Zorka warns before blocking', st.mode === 'warn' && st.pill.includes('warn') && st.text.includes('хвост'), JSON.stringify(st));
await page.screenshot({ path: 'shots/cow-football-warn.png' });
await page.waitForFunction(() => game.mini.cowMode === 'armed', null, { timeout: 3000 });
await sleep(80);
st = await page.evaluate(() => ({ mode: game.mini.cowMode, text: document.getElementById('fb-cow-text').textContent, timer: +game.mini.cowTimer.toFixed(2) }));
check('Zorka reaches armed phase', st.mode === 'armed' && st.text.includes('ка-ак'), JSON.stringify(st));
// lock aim while she is nervous
await page.keyboard.press('Space');
await page.waitForFunction(() => game.mini.phase === 'power');
st = await page.evaluate(() => ({ willBlock: game.mini.cowWillBlock, cowMode: game.mini.cowMode }));
check('shot locked in danger is marked for cow block', st.willBlock === true, JSON.stringify(st));
await page.evaluate(() => {
  const m = game.mini;
  m.aimX = m.goalX - 1.7; // corner away from keeper
  m.keeperTarget = m.goalX + 1.48;
  m.keeperSide = 1;
  m.power = 0.8;
  m.kick();
});
await page.waitForFunction(() => game.mini.outcome === 'poop' && game.mini.phase === 'flight');
await page.waitForFunction(() => game.mini.phaseT > 0.14, null, { timeout: 1500 }).catch(() => {});
await page.screenshot({ path: 'shots/cow-block-flight.png' });
await page.waitForFunction(() => game.mini.phase === 'result' && game.mini.outcome === 'poop', null, { timeout: 4000 });
await sleep(200);
st = await page.evaluate(() => {
  const m = game.mini;
  return { goals: m.goals, shots: m.shots, cowBlocks: m.cowBlocks, outcome: m.outcome, feedback: document.getElementById('fb-feedback').innerText, feedbackClass: document.getElementById('fb-feedback').className, pill: document.getElementById('fb-cow-pill').className, pillText: document.getElementById('fb-cow-text').textContent, cowMode: game.world.cow.mode };
});
check('Zorka blocks a would-be goal with poop', st.outcome === 'poop' && st.goals === 0 && st.shots === 1 && st.cowBlocks === 1 && st.feedback.includes('ЗОРЬКА') && st.feedback.includes('быстрее мяча'), JSON.stringify(st));
await page.screenshot({ path: 'shots/cow-block-result.png' });

// --- следующий удар: бить спокойно — гол засчитан ---
await page.waitForFunction(() => game.mini.phase === 'aim', null, { timeout: 4000 });
st = await page.evaluate(() => ({ timer: game.mini.cowTimer, mode: game.mini.cowMode, text: document.getElementById('fb-cow-text').textContent }));
check('cow calms down for the next shot', st.mode === 'calm' && st.timer < 1.2 && st.text.includes('жуёт'), JSON.stringify(st));
async function scoreCalmShot() {
  await page.waitForFunction(() => game.mini.phase === 'aim' && game.mini.cowMode === 'calm', null, { timeout: 4000 });
  await sleep(100);
  await page.keyboard.press('Space');
  await page.waitForFunction(() => game.mini.phase === 'power');
  await page.evaluate(() => {
    const m = game.mini;
    m.aimX = m.goalX - 1.7;
    m.keeperTarget = m.goalX + 1.48;
    m.keeperSide = 1;
    m.power = 0.8;
    m.kick();
  });
  await page.waitForFunction(() => game.mini.phase === 'result', null, { timeout: 4000 });
  return await page.evaluate(() => ({ outcome: game.mini.outcome, goals: game.mini.goals, shots: game.mini.shots }));
}
st = await scoreCalmShot();
check('calm Zorka lets a good shot through (goal 1)', st.outcome === 'goal' && st.goals === 1 && st.shots === 2, JSON.stringify(st));
st = await scoreCalmShot();
check('second calm goal after a block (goal 2)', st.outcome === 'goal' && st.goals === 2 && st.shots === 3, JSON.stringify(st));
await page.waitForFunction(() => game.mini.phase === 'done', null, { timeout: 5000 });
await sleep(350);
st = await page.evaluate(() => ({ done: game.mini.finished, progress: game.progress.football.done, cowBlocks: game.mini.cowBlocks, cowMode: game.world.cow.mode, summary: document.getElementById('fb-summary').innerText }));
check('match won despite cow block; summary mentions Zorka', st.done && st.progress && st.cowBlocks === 1 && st.cowMode === 'idle' && st.summary.includes('Зорька'), JSON.stringify(st));
await page.screenshot({ path: 'shots/cow-summary.png' });
await page.click('[data-fb-done]');
await page.waitForFunction(() => !game.mini);
await sleep(250);
check('HUD restored after football', await page.evaluate(() => game.state === 'playing' && document.body.classList.contains('in-game') && document.querySelectorAll('.overlay-layer').length === 0));
console.log('LOGS', JSON.stringify(logs));
await browser.close();
