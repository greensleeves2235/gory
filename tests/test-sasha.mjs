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
let s = await page.evaluate(() => ({
  count: document.getElementById('quest-count').textContent.trim(),
  secretMarkers: document.querySelectorAll('.world-marker.kind-peek, .world-marker.kind-hose').length,
  sasha: { mode: game.world.sasha.mode, kind: game.world.sasha.root.name, chairKids: game.world.sasha.root.children.length },
  secretFlags: { peeked: game.progress.sashaPeeked, soaked: game.progress.sashaSoaked },
}));
check('Sasha sunbathing set exists at house #10 and is not spoiled by markers', s.sasha.mode === 'idle' && s.sasha.kind === 'sasha-lounger' && s.sasha.chairKids > 5 && s.secretMarkers === 0 && s.count === '0 / 41' && !s.secretFlags.peeked && !s.secretFlags.soaked, JSON.stringify(s));

// move to the peephole prompt (next to the fence of house #10)
await page.evaluate(() => {
  const g = game;
  g.leader.pos.set(8.9, 0, -21.3);
  g.leader.yaw = -Math.PI / 2;
  g.leader.vx = g.leader.vz = 0;
  g.resetTrailAt(g.leader.pos.x, g.leader.pos.z, g.leader.yaw);
  g.snapFollowers();
  g.cam.yaw = -Math.PI / 2 + 0.08;
  g.cam.dist = 6.6;
  g.cam.pitch = 0.15;
  g.snapCamera();
});
await page.waitForFunction(() => game.near?.id === 'sasha-peek', null, { timeout: 4000 });
await sleep(500);
s = await page.evaluate(() => ({ prompt: document.getElementById('interact-prompt').innerText, near: game.near?.id, reel: game.world.colliders.some((c) => Math.abs(c.x - 9.92) < 0.01 && Math.abs(c.z + 19.1) < 0.01) }));
check('secret peeking prompt appears at the fence and the hose reel is placed', s.near === 'sasha-peek' && s.prompt.includes('Щёлочка') && s.prompt.includes('Саша') && s.reel, JSON.stringify(s));
await page.screenshot({ path: 'shots/sasha-outside.png' });
await page.keyboard.press('KeyE');
await page.waitForFunction(() => game.mini?.name === 'sasha' && game.mini?.mode === 'peek', null, { timeout: 4000 });
await sleep(1100);
s = await page.evaluate(() => ({ phase: game.mini.phase, charsHidden: game.characters.every((c) => !c.root.visible), caption: document.getElementById('peek-caption').textContent, meter: document.getElementById('peek-meter-fill').style.width, caughtHidden: document.getElementById('peek-caught').hidden, cam: game.camera.position.toArray().map((v) => +v.toFixed(2)) }));
check('peek mode: camera at the fence, characters hidden, caption and meter shown', s.phase === 'peeking' && s.charsHidden && s.caption.includes('Саша загорает') && s.caughtHidden, JSON.stringify(s));
await page.screenshot({ path: 'shots/sasha-peek.png' });
await page.waitForFunction(() => game.mini?.phase === 'caught', null, { timeout: 7000 });
await sleep(450);
s = await page.evaluate(() => ({ phase: game.mini.phase, bubble: document.getElementById('peek-caught').innerText, caughtClass: game.mini.el.classList.contains('caught'), caughtShown: !document.getElementById('peek-caught').hidden, hudHidden: getComputedStyle(document.querySelector('.peek-hud')).visibility === 'hidden' }));
check('Sasha catches the peeper', s.phase === 'caught' && s.caughtClass && s.caughtShown && s.bubble.includes('Кто там подглядывает') && s.hudHidden, JSON.stringify(s));
await page.screenshot({ path: 'shots/sasha-caught.png' });
await page.waitForFunction(() => !game.mini, null, { timeout: 6000 });
await sleep(500);
s = await page.evaluate(() => ({ state: game.state, peeked: game.progress.sashaPeeked, vibe: game.progress.vibe, toast: document.getElementById('toast-root').innerText, charsVisible: game.characters.every((c) => c.root.visible), sashaMode: game.world.sasha.mode, summary: document.getElementById('interact-prompt').innerText }));
check('peeking is noticed, closes with +25 vibe and a toast', s.state === 'playing' && s.peeked && s.vibe === 25 && s.toast.includes('Саша заметила') && s.toast.includes('+25') && s.charsVisible && s.sashaMode === 'idle', JSON.stringify(s));
await page.waitForFunction(() => game.near?.id === 'sasha-peek' || game.near?.id === 'sasha-hose', null, { timeout: 4000 });
await sleep(250);
const promptAfter = await page.evaluate(() => document.getElementById('interact-prompt').innerText);
check('prompt remembers the peek', promptAfter.includes('Щёлочка') && promptAfter.includes('настороже'), JSON.stringify(promptAfter));

// --- garden hose --------------------------------------------------------
await page.evaluate(() => { const g = game; g.leader.pos.set(9.1, 0, -19.0); g.leader.vx = g.leader.vz = 0; });
await page.waitForFunction(() => game.near?.id === 'sasha-hose', null, { timeout: 4000 });
await sleep(250);
s = await page.evaluate(() => ({ prompt: document.getElementById('interact-prompt').innerText, near: game.near?.id }));
check('hose prompt appears at the reel', s.near === 'sasha-hose' && s.prompt.includes('Шланг') && s.prompt.includes('полить'), JSON.stringify(s));
await page.keyboard.press('KeyE');
await page.waitForFunction(() => game.mini?.name === 'sasha' && game.mini?.mode === 'hose', null, { timeout: 4000 });
await sleep(650);
s = await page.evaluate(() => { const m = game.mini; return { phase: m.phase, wet: m.wet, spraying: m.spraying, nozzle: !!m.nozzleRig && m.nozzleRig.visible, water: m.water.visible, label: document.getElementById('hose-wet-label').textContent, summaryHidden: document.getElementById('hose-summary').hidden, charsHidden: game.characters.every((c) => !c.root.visible), cam: game.camera.position.toArray().map((v) => +v.toFixed(2)) }; });
check('hose mode starts dry: nozzle in hand, water off', s.phase === 'spray' && s.wet === 0 && !s.spraying && s.nozzle && !s.water && s.label === '0%' && s.summaryHidden && s.charsHidden, JSON.stringify(s));
await page.screenshot({ path: 'shots/sasha-hose.png' });
await page.keyboard.down('Space');
await sleep(380);
s = await page.evaluate(() => ({ spraying: game.mini.spraying, wet: +game.mini.wet.toFixed(2), water: game.mini.water.visible, label: document.getElementById('hose-wet-label').textContent, status: document.getElementById('hose-status').textContent, btn: document.getElementById('hose-action').className }));
check('holding Space sprays a visible water stream and wets Sasha', s.spraying && s.wet > 0.08 && s.wet < 0.9 && s.water && s.btn.includes('spraying') && s.label.endsWith('%'), JSON.stringify(s));
await page.screenshot({ path: 'shots/sasha-spray.png' });
await page.keyboard.up('Space');
await sleep(200);
const wetAfterRelease = await page.evaluate(() => ({ wet: game.mini.wet, spraying: game.mini.spraying, water: game.mini.water.visible }));
await sleep(250);
s = await page.evaluate(() => ({ wet: game.mini.wet, spraying: game.mini.spraying, water: game.mini.water.visible }));
check('releasing Space stops the stream; no more water is added', !wetAfterRelease.spraying && !wetAfterRelease.water && !s.spraying && !s.water && s.wet === wetAfterRelease.wet, JSON.stringify({ wetAfterRelease, s }));
await page.keyboard.down('Space');
await page.waitForFunction(() => game.mini?.phase === 'soaked', null, { timeout: 6000 });
await page.keyboard.up('Space');
await sleep(300);
s = await page.evaluate(() => ({ phase: game.mini.phase, wet: game.mini.wet, bubble: document.getElementById('hose-bubble').innerText, bubbleShown: document.getElementById('hose-bubble').classList.contains('show'), sashaMode: game.world.sasha.mode, label: document.getElementById('hose-wet-label').textContent, btnDisabled: document.getElementById('hose-action').disabled }));
check('soaking Sasha triggers her reaction bubble', s.phase === 'soaked' && s.wet === 1 && s.bubbleShown && s.bubble.toLowerCase().includes('холодно') && s.bubble.includes('ребята') && s.sashaMode === 'soaked' && s.label === '100%' && s.btnDisabled, JSON.stringify(s));
await page.screenshot({ path: 'shots/sasha-soaked.png' });
await page.waitForFunction(() => game.mini?.phase === 'done', null, { timeout: 5000 });
await sleep(350);
s = await page.evaluate(() => { const m = game.mini; return { phase: m.phase, soaked: game.progress.sashaSoaked, washes: game.progress.sashaWashes, vibe: game.progress.vibe, summary: document.getElementById('hose-summary').innerText, summaryHidden: document.getElementById('hose-summary').hidden, doneClass: m.el.classList.contains('done'), total: game.totalDone(), quest: document.getElementById('quest-count').textContent.trim() }; });
check('first soak gives +140 vibe, saves the easter egg and does not count as a daily goal', s.phase === 'done' && s.soaked && s.washes === 1 && s.vibe === 165 && s.summaryHidden === false && s.summary.includes('ОСВЕЖАЮЩИЙ ДУШ') && s.summary.includes('1') && s.doneClass && s.total === 0 && s.quest === '0 / 41', JSON.stringify(s));
await page.screenshot({ path: 'shots/sasha-summary.png' });
await page.keyboard.press('KeyR');
await page.waitForFunction(() => game.mini?.phase === 'spray');
await sleep(300);
s = await page.evaluate(() => ({ phase: game.mini.phase, wet: game.mini.wet, summaryHidden: document.getElementById('hose-summary').hidden, btnDisabled: document.getElementById('hose-action').disabled, water: game.mini.water.visible, washes: game.progress.sashaWashes, sashaMode: game.world.sasha.mode }));
check('R restarts the hose game: Sasha is dry again, progress kept', s.phase === 'spray' && s.wet === 0 && s.summaryHidden && !s.btnDisabled && !s.water && s.washes === 1 && s.sashaMode === 'idle', JSON.stringify(s));
await page.keyboard.press('Escape');
await page.waitForFunction(() => !game.mini);
await sleep(350);
s = await page.evaluate(() => ({ soaking: game.mini?.spraying ?? false, sashaMode: game.world.sasha.mode, state: game.state, sashaVisible: game.world.sasha.root.visible, charsVisible: game.characters.every((c) => c.root.visible), prompt: document.getElementById('interact-prompt').innerText, markers: document.querySelectorAll('.world-marker.kind-peek, .world-marker.kind-hose').length }));
check('leaving mid-replay restores the world and hides the secrets from the map', s.state === 'playing' && s.sashaMode === 'idle' && s.sashaVisible && s.charsVisible && s.markers === 0, JSON.stringify(s));

// --- save / reload ------------------------------------------------------
await page.reload({ waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => !!window.game);
await sleep(600);
await page.click('#start-btn');
await sleep(800);
s = await page.evaluate(() => ({ state: game.state, peeked: game.progress.sashaPeeked, soaked: game.progress.sashaSoaked, washes: game.progress.sashaWashes, vibe: game.progress.vibe, saved: JSON.parse(localStorage.getItem('lugovaya-save-v3')), total: game.totalDone() }));
check('Sasha easter egg flags survive reload', s.state === 'playing' && s.peeked && s.soaked && s.washes === 1 && s.vibe === 165 && s.saved.sashaSoaked === true && s.saved.sashaPeeked === true && s.total === 0, JSON.stringify({ state: s.state, peeked: s.peeked, soaked: s.soaked, washes: s.washes, vibe: s.vibe, total: s.total }));
console.log('LOGS', JSON.stringify(logs));
await browser.close();
