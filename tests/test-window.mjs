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
let s = await page.evaluate(() => ({ count: document.getElementById('quest-count').textContent, rows: [...document.querySelectorAll('#quest-list .quest')].map((e) => e.dataset.quest) }));
check('daily plan now has 21 goals including the window', s.count.trim() === '0 / 21' && s.rows.includes('window'), JSON.stringify(s));
await page.evaluate(() => {
  const g = game;
  g.leader.pos.set(-6.9, 0, 9.6);
  g.leader.yaw = -Math.PI / 2;
  g.leader.vx = g.leader.vz = 0;
  g.resetTrailAt(g.leader.pos.x, g.leader.pos.z, g.leader.yaw);
  g.snapFollowers();
  g.cam.yaw = 0;
  g.cam.dist = 7.2;
  g.cam.pitch = 0.22;
  g.snapCamera();
});
await page.waitForFunction(() => game.near?.id === 'window', null, { timeout: 4000 });
await sleep(350);
s = await page.evaluate(() => ({ prompt: document.getElementById('interact-prompt').innerText, marker: document.querySelector('.world-marker.kind-window')?.innerText }));
check('window station prompt and marker', s.prompt.includes('Окно у дома №7') && s.prompt.includes('6 стёкол'), JSON.stringify(s));
await page.evaluate(() => {
  const g = game;
  g.cam.yaw = -Math.PI / 2 + 0.12;
  g.cam.dist = 6.4;
  g.cam.pitch = 0.18;
  g.snapCamera();
});
await sleep(500);
await page.screenshot({ path: 'shots/window-explore.png' });

function alignScript() {
  const m = window.game.mini;
  const pane = m.panes.find((p) => p.intact);
  if (!pane) return { ok: false, reason: 'no intact panes' };
  let found = null;
  for (let t = m.aimClock; t < m.aimClock + 40; t += 0.004) {
    const x = Math.sin(t * 1.7) * 0.8;
    const y = 1.86 + Math.sin(t * 2.33 + 0.9) * 0.62;
    if (Math.abs(x - pane.x) < 0.07 && Math.abs(y - pane.y) < 0.07) { found = t; break; }
  }
  if (found === null) return { ok: false, reason: 'no moment found' };
  m.aimClock = found;
  return { ok: true, pane: pane.index, t: found };
}

await page.keyboard.press('KeyE');
await page.waitForFunction(() => game.mini?.name === 'window', null, { timeout: 4000 });
await sleep(750);
await page.evaluate(() => { for (const el of [...game.ui.toastEls]) el.remove(); game.ui.toastEls.length = 0; });
await page.screenshot({ path: 'shots/window-aim.png' });
s = await page.evaluate(() => {
  const m = game.mini;
  return { phase: m.phase, stones: m.stonesLeft, broken: m.broken, intact: m.panes.filter((p) => p.intact).length, reticle: m.reticle.visible, reticleColor: '#' + m.reticleMat.color.getHexString(), racket: m.racket.visible, racketKids: m.racket.children.length, racketStone: m.racketStone.visible, camera: game.camera.position.toArray().map((v) => +v.toFixed(2)), fov: +game.camera.fov.toFixed(1), summaryHidden: document.getElementById('wn-summary').hidden };
});
check('window mini starts: 6 panes, 7 stones, racket + reticle shown', s.phase === 'aim' && s.stones === 7 && s.intact === 6 && s.reticle && s.racket && s.racketKids >= 5 && s.racketStone && s.summaryHidden, JSON.stringify(s));
// aim actually sweeps and changes between panes/colors
const a1 = await page.evaluate(() => ({ t: game.mini.aimClock, x: game.mini.aimLocal.x, y: game.mini.aimLocal.y }));
await sleep(450);
const a2 = await page.evaluate(() => ({ t: game.mini.aimClock, x: game.mini.aimLocal.x, y: game.mini.aimLocal.y }));
check('reticle sweeps across the window', Math.abs(a2.x - a1.x) + Math.abs(a2.y - a1.y) > 0.2, JSON.stringify({ a1, a2 }));

// --- first stone, real Space press at a good moment --------------------------
let aligned = await page.evaluate(alignScript);
await sleep(45);
await page.keyboard.press('Space');
await page.waitForFunction(() => game.mini?.phase === 'swing' || game.mini?.phase === 'flight', null, { timeout: 2000 });
await page.waitForFunction(() => game.mini?.phase === 'flight', null, { timeout: 2000 });
await sleep(90);
await page.screenshot({ path: 'shots/window-flight.png' });
await page.waitForFunction(() => game.mini?.phase === 'result', null, { timeout: 3000 });
await sleep(160);
s = await page.evaluate(() => {
  const m = game.mini;
  return { broken: m.broken, stones: m.stonesLeft, intact: m.panes.filter((p) => p.intact).length, feedback: document.getElementById('wn-feedback').innerText, score: document.getElementById('wn-broken').textContent, ammo: document.getElementById('wn-stones').textContent, dots: [...document.querySelectorAll('#wn-dots i.goal')].length, pane0Visible: m.panes[0].mesh.visible };
});
check('racket swing launches a stone and breaks a glass pane', aligned.ok && s.broken === 1 && s.stones === 6 && s.intact === 5 && s.feedback.includes('СТЕКЛО ВДРЕБЕЗГИ') && s.score === '1' && s.ammo === '6' && s.dots === 1, JSON.stringify({ aligned, s }));
await page.screenshot({ path: 'shots/window-hit.png' });

// --- deliberately waste the remaining stones to see the losing card ---------
await page.waitForFunction(() => game.mini?.phase === 'aim', null, { timeout: 3000 });
for (let i = 0; i < 6; i++) {
  const state = await page.evaluate(() => {
    const m = game.mini;
    if (m.phase === 'done') return { done: true };
    // aim exactly at the centre mullion: a guaranteed miss
    m.phase = 'aim';
    m.aimLocal.x = 0;
    m.aimLocal.y = 1.86;
    m.aimPane = -1;
    m.fire();
    return { done: false, left: m.stonesLeft };
  });
  if (state.done) break;
  await page.waitForFunction(() => game.mini?.phase === 'result' || game.mini?.phase === 'done', null, { timeout: 4000 });
  if (i < 5) await page.waitForFunction(() => game.mini?.phase === 'aim' || game.mini?.phase === 'done', null, { timeout: 4000 });
}
await page.waitForFunction(() => game.mini?.phase === 'done', null, { timeout: 5000 });
await sleep(350);
s = await page.evaluate(() => {
  const m = game.mini;
  return { phase: m.phase, broken: m.broken, stones: m.stonesLeft, stonesText: document.getElementById('wn-stones').textContent, done: m.progress.windowGame.done, wins: m.progress.windowGame.wins, summary: document.getElementById('wn-summary').innerText, hidden: document.getElementById('wn-summary').hidden, doneClass: m.el.classList.contains('done'), feedback: document.getElementById('wn-feedback').innerText, reticle: m.reticle.visible, racket: m.racket.visible };
});
check('running out of stones ends in the losing summary (no progress yet)', s.phase === 'done' && s.broken === 1 && s.stones === 0 && s.done === false && s.wins === 0 && s.hidden === false && s.summary.includes('ПОЧТИ ПОЛУЧИЛОСЬ') && s.doneClass && !s.reticle && !s.racket, JSON.stringify(s));
await page.screenshot({ path: 'shots/window-fail.png' });

// --- retry, then break all six panes in a row --------------------------------
await page.keyboard.press('KeyR');
await page.waitForFunction(() => game.mini?.phase === 'aim');
await sleep(250);
s = await page.evaluate(() => { const m = game.mini; return { broken: m.broken, stones: m.stonesLeft, intact: m.panes.filter((p) => p.intact).length, doneClass: m.el.classList.contains('done'), summaryHidden: document.getElementById('wn-summary').hidden, racket: m.racket.visible }; });
check('R restarts the window with all panes restored', s.broken === 0 && s.stones === 7 && s.intact === 6 && !s.doneClass && s.summaryHidden && s.racket, JSON.stringify(s));

for (let hit = 0; hit < 6; hit++) {
  await page.waitForFunction(() => game.mini?.phase === 'aim', null, { timeout: 4000 });
  // Line the reticle up with the next intact pane, then swing (same controller path as Space).
  aligned = await page.evaluate(() => {
    const m = game.mini;
    const pane = m.panes.find((p) => p.intact);
    if (!pane) return { ok: false };
    m.aimLocal.x = pane.x;
    m.aimLocal.y = pane.y;
    m.aimPane = pane.index;
    m.fire();
    return { ok: true, pane: pane.index };
  });
  await page.waitForFunction(() => game.mini?.phase === 'result' || game.mini?.phase === 'done', null, { timeout: 5000 });
  if (hit === 2) { await sleep(70); await page.screenshot({ path: 'shots/window-cracked.png' }); }
  if (hit === 5) await page.waitForFunction(() => game.mini?.phase === 'done', null, { timeout: 5000 });
}
await sleep(400);
s = await page.evaluate(() => {
  const m = game.mini;
  return { phase: m.phase, broken: m.broken, stones: m.stonesLeft, intact: m.panes.filter((p) => p.intact).length, visiblePanes: m.panes.filter((p) => p.mesh.visible).length, done: m.progress.windowGame.done, wins: m.progress.windowGame.wins, score: document.getElementById('wn-broken').textContent, summary: document.getElementById('wn-summary').innerText, quest: document.getElementById('quest-count').textContent, questRow: document.querySelector('#quest-list .quest[data-quest="window"]')?.className, total: game.totalDone(), vibe: game.progress.vibe };
});
check('all six panes broken: victory, progress, quest row and summary', s.phase === 'done' && s.broken === 6 && s.stones === 1 && s.intact === 0 && s.visiblePanes === 0 && s.done === true && s.wins === 1 && s.summary.includes('ВДРЕБЕЗГИ') && s.quest.trim() === '1 / 21' && s.questRow.includes('done') && s.total === 1, JSON.stringify(s));
await page.screenshot({ path: 'shots/window-summary.png' });

// Space closes the summary, the broken window stays as a trophy
await page.keyboard.press('Space');
await page.waitForFunction(() => !game.mini);
await sleep(900);
s = await page.evaluate(() => ({ mini: game.mini?.name || null, state: game.state, panesHidden: game.world.windowTarget.panes.every((p) => !p.mesh.visible && !p.intact), markerClass: document.querySelector('.world-marker.kind-window')?.className, prompt: document.getElementById('interact-prompt').innerText, toastCount: game.ui.toastEls.length }));
check('leaving after the win: broken window persists and prompt changes', s.mini === null && s.state === 'playing' && s.panesHidden && s.prompt.includes('вдребезги'), JSON.stringify(s));
await page.screenshot({ path: 'shots/window-after.png' });

// replay: panes are restored for the new attempt; leaving mid-replay restores the trophy state
await page.keyboard.press('KeyE');
await page.waitForFunction(() => game.mini?.name === 'window');
await sleep(500);
s = await page.evaluate(() => { const m = game.mini; return { intact: m.panes.filter((p) => p.intact).length, visible: m.panes.filter((p) => p.mesh.visible).length, wins: m.progress.windowGame.wins }; });
check('replay starts with fresh panes, win count kept', s.intact === 6 && s.visible === 6 && s.wins === 1, JSON.stringify(s));
await page.keyboard.press('Escape');
await page.waitForFunction(() => !game.mini);
await sleep(250);
s = await page.evaluate(() => ({ panesHidden: game.world.windowTarget.panes.every((p) => !p.mesh.visible && !p.intact), done: game.progress.windowGame.done, mini: game.mini }));
check('exiting mid-replay restores the won broken-window look', s.mini === null && s.done === true && s.panesHidden, JSON.stringify(s));

// reload & continue — save/load of the new goal
await page.reload({ waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => !!window.game);
await sleep(600);
await page.click('#start-btn');
await sleep(900);
s = await page.evaluate(() => ({ state: game.state, done: game.progress.windowGame.done, wins: game.progress.windowGame.wins, total: game.totalDone(), quest: document.getElementById('quest-count').textContent.trim(), panesHidden: game.world.windowTarget.panes.every((p) => !p.mesh.visible), saved: JSON.parse(localStorage.getItem('lugovaya-save-v3')).windowGame }));
check('window game saved and restored after reload', s.state === 'playing' && s.done === true && s.wins === 1 && s.total === 1 && s.quest === '1 / 21' && s.panesHidden && s.saved?.done === true, JSON.stringify(s));
console.log('LOGS', JSON.stringify(logs));
await browser.close();
