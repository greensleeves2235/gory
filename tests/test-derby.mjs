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
  rows: game.ui.getGoalRows().map((r) => r.key),
  row: document.querySelector('#quest-list .quest[data-quest="derby"]')?.innerText.replace(/\n/g, ' | '),
  pitch: !!game.world.derbyPitch,
  pocket: game.world.pitchArea,
  total: game.totalDone(),
}));
check('fresh game: 40 daily goal units, derby pitch left of the House of Culture, new derby goal', s.count === '0 / 40' && s.rows.length === 13 && s.rows[s.rows.length - 1] === 'derby' && s.row.includes('Выиграть дерби у Бабурино') && s.row.includes('0/1') && s.pitch && s.pocket && s.pocket.minX < -30 && s.total === 0, JSON.stringify(s));

// walk to the pitch entrance on the left side of the forecourt
await page.evaluate(() => {
  const g = game;
  g.leader.pos.set(-8.55, 0, -83.2); g.leader.vx = g.leader.vz = 0; g.leader.yaw = -Math.PI / 2;
  g.resetTrailAt(g.leader.pos.x, g.leader.pos.z, g.leader.yaw); g.snapFollowers();
  g.cam.yaw = -Math.PI / 2 + 0.28; g.cam.dist = 8.4; g.cam.pitch = 0.3; g.snapCamera();
});
await page.waitForFunction(() => game.near?.id === 'derby', null, { timeout: 4000 });
await sleep(450);
s = await page.evaluate(() => ({ near: game.near?.id, prompt: document.getElementById('interact-prompt').innerText, leader: game.leader.pos.toArray().map((v) => +v.toFixed(2)) }));
check('derby prompt at the new pitch entrance, with Gory vs Baburino and 4×4 up to five goals', s.near === 'derby' && s.prompt.includes('Дерби: Горы — Бабурино') && s.prompt.includes('4 на 4 до 5 голов') && s.prompt.includes('Бабурино'), JSON.stringify(s));
await page.screenshot({ path: 'shots/derby-outside.png' });
await page.keyboard.press('KeyE');
await page.waitForFunction(() => game.mini?.name === 'derby', null, { timeout: 4000 });
await sleep(420);
await page.screenshot({ path: 'shots/derby-start.png' });
s = await page.evaluate(() => { const m = game.mini; return { phase: m.phase, scores: m.scores, names: m.players.map((p) => p.name), teams: m.players.map((p) => p.team), active: m.players[m.activeIdx].name, owner: m.ball.owner?.name || null, freeze: m.freeze, charsHidden: game.characters.every((c) => !c.root.visible), top: document.querySelector('.db-top').innerText.replace(/\n/g, ' | '), flash: document.getElementById('db-flash').textContent, feed: document.getElementById('db-feed').textContent, camY: +game.camera.position.y.toFixed(2), dbgt: document.querySelector('.db-help').textContent }; });
check('top-down 4×4 match starts: Gory (Вантей, Юрец, Тоха, Колян) vs Baburino (Кузя, Дёма, Прохор, Семён), 0:0, first to five', s.phase === 'play' && s.scores.join(',') === '0,0' && s.names.slice(0, 4).join(',') === 'Колян,Тоха,Юрец,Вантей' && s.names.slice(4).join(',') === 'Семён,Прохор,Дёма,Кузя' && s.teams.slice(0, 4).every((t) => t === 0) && s.teams.slice(4).every((t) => t === 1) && s.active === 'Вантей' && s.owner === 'Вантей' && s.charsHidden && s.top.includes('ГОРЫ') && s.top.includes('БАБУРИНО') && s.top.includes('ДО 5 ГОЛОВ') && s.feed.includes('Дерби Луговой') && s.dbgt.includes('жёсткий подкат') && s.camY > 15, JSON.stringify(s));

// wait out the kickoff freeze, then test movement (D = screen right = +X in landscape)
await page.waitForFunction(() => game.mini?.freeze <= 0, null, { timeout: 3000 });
const beforeMove = await page.evaluate(() => ({ x: game.mini.players[game.mini.activeIdx].x, name: game.mini.players[game.mini.activeIdx].name }));
await page.keyboard.down('KeyD');
await sleep(260);
await page.keyboard.up('KeyD');
const afterMove = await page.evaluate(() => ({ x: game.mini.players[game.mini.activeIdx].x, name: game.mini.players[game.mini.activeIdx].name }));
check('WASD movement works: holding D carries the active Gory player to the right', afterMove.x - beforeMove.x > 0.18 && afterMove.name === beforeMove.name, JSON.stringify({ beforeMove, afterMove }));

// set up a clean pass: Вантей with the ball, Юрец ahead, all Baburino players down for a moment
await page.evaluate(() => {
  const m = game.mini;
  m.freeze = 0; m.celebration = 0; m.scores = [0, 0]; m.elapsed = 0;
  for (const p of m.players) { p.down = 0; p.slide = null; p.vx = 0; p.vz = 0; p.tackleCd = 0; p.kickCd = 0; p.aiTimer = 0; }
  const v = m.players.find((p) => p.name === 'Вантей'), yu = m.players.find((p) => p.name === 'Юрец');
  v.x = 1.0; v.z = 0; v.yaw = Math.PI / 2; yu.x = 5.0; yu.z = 0.8; yu.vx = 0; yu.vz = 0;
  for (const p of m.players) {
    if (p.team === 1) { p.down = 6; p.x = 7.5; p.z = p.z >= 0 ? 3.0 : -3.0; }
    if (p.team === 0 && p !== v && p !== yu) { p.x = -7.5; p.z = p.z >= 0 ? 2.6 : -2.6; }
  }
  m.ball.owner = v; m.ball.vx = 0; m.ball.vz = 0; m.ball.x = v.x + 0.43; m.ball.z = v.z; m.ball.pickupLock = 0;
  m.activeIdx = v.idx; m.animatePlayers(0); m.placeBall(); m.updateHud();
});
await sleep(60);
await page.keyboard.press('ShiftLeft');
await sleep(320);
s = await page.evaluate(() => { const m = game.mini; return { passes: m.stats.passes, owner: m.ball.owner?.name || null, ballSpeed: +Math.hypot(m.ball.vx, m.ball.vz).toFixed(1), feed: document.getElementById('db-feed').textContent }; });
check('Shift makes a pass from Вантей to a Gory teammate', s.passes === 1 && s.owner !== 'Вантей' && s.feed.includes('Пас: Вантей →'), JSON.stringify(s));

// force a clean shooting situation: Вантей one-on-one with the keeper gone, press Space
await page.evaluate(() => {
  const m = game.mini;
  m.freeze = 0; m.celebration = 0; m.scores = [0, 0]; m.elapsed = 0; m.stats.shots = 0;
  for (const p of m.players) { p.down = 0; p.slide = null; p.vx = 0; p.vz = 0; p.tackleCd = 6; p.kickCd = 0; p.aiTimer = 0; }
  const v = m.players.find((p) => p.name === 'Вантей');
  v.x = 8.2; v.z = 0.4; v.yaw = Math.PI / 2;
  for (const p of m.players) {
    if (p === v) continue;
    if (p.team === 1) { p.down = 6; p.x = p.isGK ? 9.1 : 4.4; p.z = p.isGK ? 1.55 : (p.z >= 0 ? 3.0 : -3.0); }
    else { p.x = -7.5; p.z = p.z >= 0 ? 2.5 : -2.5; }
  }
  m.ball.owner = v; m.ball.vx = 0; m.ball.vz = 0; m.ball.x = v.x + 0.43; m.ball.z = v.z; m.ball.pickupLock = 0;
  m.activeIdx = v.idx; m.animatePlayers(0); m.placeBall(); m.updateHud();
});
await sleep(90);
await page.keyboard.press('Space');
await page.waitForFunction(() => game.mini?.scores?.[0] === 1 && game.mini.celebration > 0, null, { timeout: 2500 });
await sleep(200);
await page.screenshot({ path: 'shots/derby-goal.png' });
s = await page.evaluate(() => { const m = game.mini; return { scores: m.scores, shots: m.stats.shots, celebration: m.celebration, flash: document.getElementById('db-flash').textContent, feed: document.getElementById('db-feed').textContent, sg: document.getElementById('db-sg').textContent, ballX: +m.ball.x.toFixed(2) }; });
check('Space shoots: the ball flies into the Baburino net, 1:0, big ГОЛ! ГОРЫ! and updated scoreboard', s.scores.join(',') === '1,0' && s.shots === 1 && s.celebration > 0 && s.flash.includes('ГОЛ') && s.flash.includes('ГОРЫ') && s.feed.includes('ГОЛ!') && s.sg === '1' && s.ballX > 10.2, JSON.stringify(s));

// wait for kickoff after the goal
await page.waitForFunction(() => game.mini?.celebration <= 0 && game.mini.freeze > 0, null, { timeout: 4000 });
await sleep(80);
s = await page.evaluate(() => { const m = game.mini; return { scores: m.scores, owner: m.ball.owner?.name || null, ownerTeam: m.ball.owner?.team ?? null, freeze: m.freeze }; });
check('after a goal the teams line up again and Baburino kicks off', s.scores.join(',') === '1,0' && s.owner === 'Кузя' && s.ownerTeam === 1 && s.freeze > 0, JSON.stringify(s));

// clean hard slide-tackle setup: only Тоха and the Baburino carrier are active; all others are down
await page.evaluate(() => {
  const m = game.mini;
  m.celebration = 0; m.freeze = 0; m.elapsed = 0; m.stats.hardTackles = 0; m.scores = [1, 0]; m.updateHud();
  for (const p of m.players) { p.down = 0; p.slide = null; p.vx = 0; p.vz = 0; p.tackleCd = 0; p.kickCd = 0; p.aiTimer = 0; }
  const bab = m.players.find((p) => p.team === 1 && p.role === 'mid');
  const gory = m.players.find((p) => p.team === 0 && p.role === 'def');
  bab.x = 0; bab.z = 0; bab.yaw = -Math.PI / 2; bab.kickCd = 8; bab.down = 0;
  gory.x = 0.85; gory.z = 0; gory.yaw = -Math.PI / 2; gory.down = 0; gory.slide = null; gory.tackleCd = 0;
  for (const p of m.players) {
    if (p === bab || p === gory) continue;
    p.down = 8;
    p.x = p.team === 0 ? -7.6 : 7.6; p.z = p.z >= 0 ? 2.8 : -2.8;
  }
  m.ball.owner = bab; m.ball.vx = 0; m.ball.vz = 0; m.ball.x = -0.43; m.ball.z = 0; m.ball.pickupLock = 0;
  m.activeIdx = gory.idx; m.animatePlayers(0); m.placeBall(); m.updateHud();
});
await sleep(70);
await page.keyboard.press('KeyF');
await page.waitForFunction(() => game.mini?.stats?.hardTackles >= 1, null, { timeout: 2000 });
await sleep(90);
await page.screenshot({ path: 'shots/derby-tackle.png' });
s = await page.evaluate(() => { const m = game.mini; const bab = m.players.find((p) => p.team === 1 && p.role === 'mid'); const gory = m.players.find((p) => p.team === 0 && p.role === 'def'); return { hardTackles: m.stats.hardTackles, babDown: bab.down, gorySlide: !!gory.slide, owner: m.ball.owner?.name || null, flash: document.getElementById('db-flash').textContent, feed: document.getElementById('db-feed').textContent, shake: m.shake }; });
check('F launches a hard slide: the Baburino carrier is knocked down, ball pops loose, derby flash and comment', s.hardTackles === 1 && s.babDown > 0 && s.owner === null && s.flash.includes('ПОДКАТ') && s.feed.includes('подкат') && s.shake >= 0, JSON.stringify(s));

// lose the derby on purpose to check defeat and R-retry
await page.evaluate(() => {
  const m = game.mini;
  m.celebration = 0; m.freeze = 0; m.scores = [0, 4]; m.updateHud();
  for (const p of m.players) { p.down = 8; p.slide = null; p.vx = 0; p.vz = 0; p.x = p.team === 0 ? -5.5 : 5.5; p.z = p.z >= 0 ? 2.8 : -2.8; }
  m.ball.owner = null; m.ball.x = -9.8; m.ball.z = 0; m.ball.vx = -8; m.ball.vz = 0; m.ball.pickupLock = 2;
  m.placeBall();
});
await page.waitForFunction(() => game.mini?.scores?.[1] === 5 && game.mini.celebration > 0, null, { timeout: 2500 });
await sleep(150);
await page.waitForFunction(() => game.mini?.phase === 'done', null, { timeout: 4000 });
await sleep(300);
await page.screenshot({ path: 'shots/derby-fail.png' });
s = await page.evaluate(() => { const m = game.mini; const p = game.progress.derby; return { won: m.won, scores: m.scores, phase: m.phase, done: p.done, wins: p.wins, total: game.totalDone(), quest: document.getElementById('quest-count').textContent.trim(), summary: document.getElementById('db-summary').innerText, layerDone: m.el.classList.contains('done') }; });
check('Baburino reaches five first: derby lost, no daily progress, defeat summary', s.won === false && s.scores.join(',') === '0,5' && s.phase === 'done' && s.done === false && s.wins === 0 && s.total === 0 && s.quest === '0 / 40' && s.summary.includes('БАБУРИНО ОКАЗАЛОСЬ КРЕПЧЕ') && s.summary.includes('БАБУРИНО') && s.summary.includes('5') && s.layerDone, JSON.stringify({ ...s, summary: s.summary.slice(0, 200) }));
await page.keyboard.press('KeyR');
await page.waitForFunction(() => game.mini?.phase === 'play' && game.mini.scores.every((v) => v === 0), null, { timeout: 3000 });
await sleep(250);
s = await page.evaluate(() => ({ phase: game.mini.phase, scores: game.mini.scores, players: game.mini.players.length, summaryHidden: document.getElementById('db-summary').hidden, doneClass: game.mini.el.classList.contains('done') }));
check('R restarts the derby from 0:0 with the same eight players', s.phase === 'play' && s.scores.join(',') === '0,0' && s.players === 8 && s.summaryHidden && !s.doneClass, JSON.stringify(s));

// now win the derby: set up 4:0 and score the fifth with a real Space shot
await page.evaluate(() => {
  const m = game.mini;
  m.celebration = 0; m.freeze = 0; m.scores = [4, 0]; m.elapsed = 0; m.updateHud();
  for (const p of m.players) { p.down = 0; p.slide = null; p.vx = 0; p.vz = 0; p.tackleCd = 6; p.kickCd = 0; p.aiTimer = 0; }
  const v = m.players.find((p) => p.name === 'Вантей');
  v.x = 8.2; v.z = 0.4; v.yaw = Math.PI / 2;
  for (const p of m.players) {
    if (p === v) continue;
    if (p.team === 1) { p.down = 6; p.x = p.isGK ? 9.1 : 4.4; p.z = p.isGK ? 1.55 : (p.z >= 0 ? 3.0 : -3.0); }
    else { p.x = -7.5; p.z = p.z >= 0 ? 2.5 : -2.5; }
  }
  m.ball.owner = v; m.ball.vx = 0; m.ball.vz = 0; m.ball.x = v.x + 0.43; m.ball.z = v.z; m.ball.pickupLock = 0;
  m.activeIdx = v.idx; m.animatePlayers(0); m.placeBall(); m.updateHud();
});
await sleep(80);
await page.keyboard.press('Space');
await page.waitForFunction(() => game.mini?.phase === 'done', null, { timeout: 6000 });
await sleep(400);
await page.screenshot({ path: 'shots/derby-summary.png' });
s = await page.evaluate(() => { const m = game.mini; const p = game.progress.derby; return { won: m.won, scores: m.scores, done: p.done, wins: p.wins, total: game.totalDone(), quest: document.getElementById('quest-count').textContent.trim(), rowClass: document.querySelector('#quest-list .quest[data-quest="derby"]').className, row: document.querySelector('#quest-list .quest[data-quest="derby"]').innerText.replace(/\n/g, ' | '), summary: document.getElementById('db-summary').innerText, summaryHidden: document.getElementById('db-summary').hidden, vibe: game.progress.vibe, toast: document.getElementById('toast-root').innerText }; });
check('fifth goal wins the derby: «ДЕРБИ ЗА НАМИ!», 5:0, +250 vibe, daily goal done', s.won === true && s.scores.join(',') === '5,0' && s.done === true && s.wins === 1 && s.total === 1 && s.quest === '1 / 40' && s.rowClass.includes('done') && s.row.includes('1/1') && s.summary.includes('ДЕРБИ ЗА НАМИ') && s.summary.includes('5') && s.summaryHidden === false && s.vibe === 250 && s.toast.includes('Дерби за нами'), JSON.stringify({ ...s, summary: s.summary.slice(0, 240) }));

// close summary, check the world prompt; reload to confirm persistence
await page.keyboard.press('Space');
await page.waitForFunction(() => !game.mini);
await sleep(450);
s = await page.evaluate(() => ({ state: game.state, chars: game.characters.every((c) => c.root.visible), prompt: document.getElementById('interact-prompt').innerText, rowClass: document.querySelector('#quest-list .quest[data-quest="derby"]').className, quest: document.getElementById('quest-count').textContent.trim() }));
check('closing the summary returns to Lugovaya; the derby prompt now offers a rematch', s.state === 'playing' && s.chars && s.prompt.includes('Горы уже обыграли Бабурино') && s.prompt.includes('сыграть ещё раз') && s.rowClass.includes('done') && s.quest === '1 / 40', JSON.stringify(s));
await page.screenshot({ path: 'shots/derby-after.png' });
await page.reload({ waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => !!window.game);
await sleep(700);
await page.click('#start-btn');
await sleep(900);
s = await page.evaluate(() => ({ state: game.state, done: game.progress.derby.done, wins: game.progress.derby.wins, total: game.totalDone(), quest: document.getElementById('quest-count').textContent.trim(), rowClass: document.querySelector('#quest-list .quest[data-quest="derby"]').className, saved: JSON.parse(localStorage.getItem('lugovaya-save-v3')).derby }));
check('derby victory and daily goal survive reload from the save', s.state === 'playing' && s.done === true && s.wins === 1 && s.total === 1 && s.quest === '1 / 40' && s.rowClass.includes('done') && s.saved?.done === true && s.saved?.wins === 1, JSON.stringify(s));
console.log('LOGS', JSON.stringify(logs));
await browser.close();
