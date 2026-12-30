import { chromium } from 'playwright-core';
import fs from 'node:fs';
fs.mkdirSync('shots', { recursive: true });
const browser = await chromium.launch({
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  headless: true,
  args: ['--ignore-gpu-blocklist', '--enable-gpu', '--window-size=1440,900', '--autoplay-policy=no-user-gesture-required'],
});
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
const logs = [];
page.on('console', (m) => { if (m.type() === 'error') logs.push('[console.error] ' + m.text()); });
page.on('pageerror', (e) => logs.push('[PAGEERROR] ' + e.message + '\n' + e.stack));
const check = (label, ok, extra = '') => console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${extra ? ' — ' + extra : ''}`);
const sleep = (ms) => page.waitForTimeout(ms);

await page.goto('http://127.0.0.1:4173/', { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => !!window.game);
await sleep(700);
await page.click('#start-btn');
await sleep(900);

// helper: teleport near an item and wait until it is the current "near" interaction
async function goTo(pick) {
  const ok = await page.evaluate((fn) => {
    const g = window.game;
    const pos = eval(`(${fn})(g)`);
    g.leader.pos.set(pos[0], 0, pos[1]);
    g.leader.vx = 0; g.leader.vz = 0; g.leader.grounded = true;
    return true;
  }, pick);
  await sleep(160);
}

// collect all dinos & bandanas
const pickups = await page.evaluate(() => game.world.pickups.map((p) => ({ id: p.id, kind: p.kind, x: p.x, z: p.z })));
for (const p of pickups) {
  const side = p.x > 0 ? -1 : 1;
  await page.evaluate(({ x, z, side }) => {
    const g = window.game;
    g.leader.pos.set(x + side * 1.25, 0, z);
    g.leader.vx = 0; g.leader.vz = 0;
  }, { ...p, side });
  await page.waitForFunction((id) => window.game.near?.id === id, p.id, { timeout: 3000 });
  await page.keyboard.press('KeyE');
  await page.waitForFunction((id) => window.game.world.pickups.find((q) => q.id === id)?.collected === true, p.id, { timeout: 3000 });
  await sleep(90);
}
let state = await page.evaluate(() => ({ dinos: game.progress.dinos.length, bandanas: game.progress.bandanas.length, vibe: game.progress.vibe, done: game.totalDone() }));
check('collectibles collected', state.dinos === 8 && state.bandanas === 4, JSON.stringify(state));

// pause -> diary -> album flow
await page.keyboard.press('Escape');
await page.waitForFunction(() => document.querySelector('.pause-layer'));
await sleep(250);
await page.screenshot({ path: 'shots/pause.png' });
await page.click('.pause-card [data-ui="open-diary"]');
await page.waitForFunction(() => document.querySelector('.diary-layer'));
await sleep(250);
await page.screenshot({ path: 'shots/diary-collection.png' });
state = await page.evaluate(() => ({ overlays: [...document.querySelectorAll('.overlay-layer')].map((e) => e.dataset.overlay), diaryDinoFound: document.querySelectorAll('.diary-dino.found').length, diaryBandanaFound: document.querySelectorAll('.diary-bandana.found').length }));
check('diary shows collected items', state.diaryDinoFound === 8 && state.diaryBandanaFound === 4, JSON.stringify(state));
await page.keyboard.press('Escape');
await sleep(200);
await page.click('.pause-card [data-ui="open-album"]');
await page.waitForFunction(() => document.querySelector('.album-layer'));
await sleep(350);
await page.screenshot({ path: 'shots/album.png' });
state = await page.evaluate(() => ({ photos: document.querySelectorAll('.album-photo img').length, allLoaded: [...document.querySelectorAll('.album-photo img')].every((i) => i.complete && i.naturalWidth > 0) }));
check('album opens with 4 photos', state.photos === 4 && state.allLoaded, JSON.stringify(state));
await page.keyboard.press('Escape');
await sleep(180);
await page.keyboard.press('Escape');
await sleep(250);
check('overlays closed', await page.evaluate(() => document.querySelectorAll('.overlay-layer').length === 0));

// board games
await page.evaluate(() => { const g = game; g.leader.pos.set(-5.75, 0, -36.5); g.leader.vx = g.leader.vz = 0; });
await page.waitForFunction(() => game.near?.id === 'board', null, { timeout: 3000 });
await page.keyboard.press('KeyE');
await page.waitForFunction(() => game.mini?.name === 'board');
await page.click('[data-sq="e7"]'); await sleep(100); await page.click('[data-sq="g7"]'); await sleep(200);
await page.click('[data-tab="domino"]'); await sleep(150);
await page.click('[data-domino-tile="d4"]'); await sleep(150);
await page.click('[data-domino-tile="d1"]'); await sleep(200);
state = await page.evaluate(() => ({ chess: game.progress.chess, domino: game.progress.domino, mini: game.mini.name }));
check('chess (Qxg7#) and domino solved', state.chess && state.domino, JSON.stringify(state));
await page.keyboard.press('Escape');
await page.waitForFunction(() => !game.mini);
await sleep(200);

// lego
await page.evaluate(() => { const g = game; g.leader.pos.set(5.6, 0, -2.65); g.leader.vx = g.leader.vz = 0; });
await page.waitForFunction(() => game.near?.id === 'lego', null, { timeout: 3000 });
await page.keyboard.press('KeyE');
await page.waitForFunction(() => game.mini?.name === 'lego');
for (let i = 0; i < 6; i++) {
  const idx = await page.evaluate(() => game.mini.correctIndex);
  await page.click(`.lego-option:nth-child(${idx + 1})`);
  await sleep(170);
}
check('lego completed', await page.evaluate(() => game.progress.lego === true));
await page.click('[data-lego-close]');
await page.waitForFunction(() => !game.mini);
await sleep(200);

// window: six stones, six panes — enter normally, then aim at each intact pane
await page.evaluate(() => { const g = game; g.leader.pos.set(-6.9, 0, 9.6); g.leader.vx = g.leader.vz = 0; });
await page.waitForFunction(() => game.near?.id === 'window', null, { timeout: 3000 });
await page.keyboard.press('KeyE');
await page.waitForFunction(() => game.mini?.name === 'window');
for (let i = 0; i < 6; i++) {
  await page.waitForFunction(() => game.mini?.phase === 'aim');
  await page.evaluate(() => {
    const m = game.mini;
    const pane = m.panes.find((p) => p.intact);
    m.aimLocal.x = pane.x;
    m.aimLocal.y = pane.y;
    m.aimPane = pane.index;
    m.fire();
  });
  await page.waitForFunction(() => game.mini?.phase === 'result' || game.mini?.phase === 'done');
}
await page.waitForFunction(() => game.mini?.phase === 'done', null, { timeout: 5000 });
await sleep(250);
let winState = await page.evaluate(() => ({ done: game.progress.windowGame.done, wins: game.progress.windowGame.wins, broken: game.mini.broken, vibe: game.progress.vibe }));
check('window game won: six panes broken, task marked done', winState.done && winState.wins === 1 && winState.broken === 6, JSON.stringify(winState));
await page.keyboard.press('Space');
await page.waitForFunction(() => !game.mini);
await sleep(250);

// gopnik brawl at the House of Culture
await page.evaluate(() => { const g = game; g.leader.pos.set(0, 0, -81.1); g.leader.vx = g.leader.vz = 0; });
await page.waitForFunction(() => game.near?.id === 'gopnik', null, { timeout: 3000 });
await page.keyboard.press('KeyE');
await page.waitForFunction(() => game.mini?.name === 'gopnik');
for (let member = 0; member < 3; member++) {
  for (let p = 0; p < 2; p++) {
    await page.waitForFunction(() => game.mini?.phase === 'attack' && game.mini.phaseT < 0.5, null, { timeout: 6000 });
    await page.evaluate(() => { const m = game.mini; m.tryDodge(m.dodgeDir); if (m.phase === 'opening') m.tryPunch(); });
    if (p === 0) await page.waitForFunction(() => game.mini?.phase === 'attack' || game.mini?.phase === 'done', null, { timeout: 5000 });
    else await page.waitForFunction(() => game.mini?.phase === 'defeatBeat' || game.mini?.phase === 'done', null, { timeout: 3000 });
  }
  if (member < 2) await page.waitForFunction((idx) => game.mini?.phase === 'attack' && game.mini.active === idx, member + 1, { timeout: 6000 });
}
await page.waitForFunction(() => game.mini?.phase === 'done', null, { timeout: 6000 });
await sleep(250);
winState = await page.evaluate(() => ({ done: game.progress.gopnik.done, wins: game.progress.gopnik.wins, defeated: game.mini.members.every((m) => m.defeated) }));
check('gopnik fight won: all three beaten, all slippers off, task marked done', winState.done && winState.wins === 1 && winState.defeated, JSON.stringify(winState));
await page.keyboard.press('Space');
await page.waitForFunction(() => !game.mini);
await sleep(250);

// empty bottles: find all six, then hand them to Uncle Vasya for Dunkin gum
for (let i = 0; i < 6; i++) {
  await page.evaluate((idx) => { const g = game; const b = g.world.bottles[idx]; g.leader.pos.set(b.x + (b.x > 0 ? -1.05 : 1.05), 0, b.z); g.leader.vx = g.leader.vz = 0; }, i);
  await page.waitForFunction((idx) => game.near?.id === `bottle-${idx}`, i, { timeout: 3000 });
  await page.keyboard.press('KeyE');
  await page.waitForFunction((idx) => game.world.bottles[idx].collected === true, i, { timeout: 3000 });
  await sleep(80);
}
winState = await page.evaluate(() => ({ collected: game.progress.bottles.collected.length, delivered: game.progress.bottles.delivered, hidden: game.world.bottles.every((b) => !b.root.visible), vibe: game.progress.vibe, done: game.totalDone() }));
check('all six empty bottles found, none delivered yet', winState.collected === 6 && winState.delivered === 0 && winState.hidden && winState.done === 17, JSON.stringify(winState));
await page.evaluate(() => { const g = game; g.leader.pos.set(6.9, 0, -68.3); g.leader.vx = g.leader.vz = 0; });
await page.waitForFunction(() => game.near?.id === 'vasya', null, { timeout: 3000 });
await page.keyboard.press('KeyE');
await page.waitForFunction(() => game.mini?.name === 'vasya');
check('Vasya counts six bottles in hand', await page.evaluate(() => game.mini.toDeliver === 6 && game.mini.left === 6 && document.getElementById('vx-total').textContent === '6'));
for (let i = 0; i < 6; i++) {
  await page.keyboard.press('Space');
  await sleep(230);
}
await page.waitForFunction(() => game.mini?.phase === 'done', null, { timeout: 5000 });
await sleep(250);
winState = await page.evaluate(() => ({ delivered: game.progress.bottles.delivered, gum: game.progress.bottles.gum, done: game.totalDone(), totalText: document.getElementById('vx-summary').innerText, gumPocket: document.getElementById('gum-pocket').innerText.replace(/\n/g, ' '), modal: game.mini ? true : false }));
check('bottles handed over: six Dunkin gums received, six daily goals closed', winState.delivered === 6 && winState.gum === 6 && winState.done === 23 && winState.totalText.includes('DUNKIN') && winState.totalText.includes('6 бутылок'), JSON.stringify({ ...winState, totalText: winState.totalText.slice(0, 80) }));
await page.keyboard.press('Space');
await page.waitForFunction(() => !game.mini);
await sleep(250);
check('Dunkin gum counter appears in HUD after the exchange', await page.evaluate(() => !document.getElementById('gum-pocket').classList.contains('hidden') && document.getElementById('gum-count').textContent === '6'));

// bug hunt under the magnifying glass on the old stump
await page.evaluate(() => { const g = game; g.leader.pos.set(-6.6, 0, -41.6); g.leader.vx = g.leader.vz = 0; });
await page.waitForFunction(() => game.near?.id === 'bugs', null, { timeout: 3000 });
await page.keyboard.press('KeyE');
await page.waitForFunction(() => game.mini?.name === 'bugs');
check('stump hunt starts with six crawling bugs and 45 seconds', await page.evaluate(() => game.mini.phase === 'hunt' && game.mini.bugs.length === 6 && game.mini.timeLimit === 45 && game.mini.bugs.some((b) => b.kind === 'ant') && game.mini.bugs.some((b) => b.kind === 'beetle')));
for (let guard = 0; guard < 320; guard++) {
  const st = await page.evaluate(() => { const m = game.mini; if (!m) return null; if (m.phase === 'hunt' && m.bugs.length) { const b = m.bugs.find((x) => x.heat > 0) || m.bugs[0]; m.setAim(b.x, b.z); m.input.key = true; } return { phase: m.phase, burned: m.burned }; });
  if (!st || st.phase === 'done' || st.burned >= 10) break;
  await sleep(65);
}
await page.waitForFunction(() => game.mini?.phase === 'done', null, { timeout: 6000 });
await sleep(250);
winState = await page.evaluate(() => ({ done: game.progress.bugHunt.done, wins: game.progress.bugHunt.wins, best: game.progress.bugHunt.best, burned: game.mini.burned, total: game.totalDone() }));
check('bug hunt won: ten ants and beetles burnt with the lens, ten daily units closed', winState.done && winState.wins === 1 && winState.best === 10 && winState.burned === 10 && winState.total === 33, JSON.stringify(winState));
await page.keyboard.press('Space');
await page.waitForFunction(() => !game.mini);
await sleep(250);

// Seryozha: get the task, find four moonshine-still parts, learn the safe code, open the safe, drive
await page.evaluate(() => { const g = game; g.leader.pos.set(-6.55, 0, 20.2); g.leader.vx = g.leader.vz = 0; g.leader.yaw = Math.PI / 2; g.cam.yaw = Math.PI / 2 - 0.05; g.cam.dist = 6.0; g.cam.pitch = 0.16; g.snapCamera(); });
await page.waitForFunction(() => game.near?.id === 'seryozha', null, { timeout: 3000 });
await page.keyboard.press('KeyE');
await page.waitForFunction(() => game.mini?.name === 'seryozha');
for (let i = 0; i < 10; i++) {
  if (!(await page.evaluate(() => !!game.mini))) break;
  await page.keyboard.press('Space');
  await sleep(230);
}
await page.waitForFunction(() => !game.mini);
await sleep(220);
winState = await page.evaluate(() => ({ met: game.progress.seryozha.met, active: game.world.parts.filter((p) => p.active).length, total: game.totalDone() }));
check('Seryozha gives the task: four moonshine-still parts appear in the world', winState.met && winState.active === 4 && winState.total === 33, JSON.stringify(winState));
for (let i = 0; i < 4; i++) {
  await page.evaluate((idx) => { const g = game; const p = g.world.parts[idx]; g.leader.pos.set(p.x + (p.x > 0 ? -1.05 : 1.05), 0, p.z); g.leader.vx = g.leader.vz = 0; }, i);
  await page.waitForFunction((idx) => game.near?.id === `part-${idx}`, i, { timeout: 3000 });
  await page.keyboard.press('KeyE');
  await page.waitForFunction((idx) => game.world.parts[idx].collected === true, i, { timeout: 3000 });
  await sleep(100);
}
await page.evaluate(() => { const g = game; g.leader.pos.set(-6.55, 0, 20.2); g.leader.vx = g.leader.vz = 0; });
await page.waitForFunction(() => game.near?.id === 'seryozha', null, { timeout: 3000 });
await page.keyboard.press('KeyE');
await page.waitForFunction(() => game.mini?.name === 'seryozha');
for (let i = 0; i < 10; i++) {
  if (!(await page.evaluate(() => !!game.mini))) break;
  await page.keyboard.press('Space');
  await sleep(230);
}
await page.waitForFunction(() => !game.mini);
await sleep(220);
winState = await page.evaluate(() => ({ parts: game.progress.seryozha.parts.length, codeGiven: game.progress.seryozha.codeGiven, total: game.totalDone() }));
check('four parts returned, Seryozha gives the safe code 1964 — the goal is still open', winState.parts === 4 && winState.codeGiven === true && winState.total === 33, JSON.stringify(winState));
await page.evaluate(() => { const g = game; g.leader.pos.set(7.0, 0, 58.6); g.leader.vx = g.leader.vz = 0; });
await page.waitForFunction(() => game.near?.id === 'safe', null, { timeout: 3000 });
await page.keyboard.press('KeyE');
await page.waitForFunction(() => game.mini?.name === 'safe');
for (const k of ['Digit1', 'Digit9', 'Digit6', 'Digit4']) { await page.keyboard.press(k); await sleep(70); }
await page.keyboard.press('Enter');
await page.waitForFunction(() => game.mini?.done === true, null, { timeout: 2500 });
winState = await page.evaluate(() => ({ safeOpen: game.progress.seryozha.safeOpen, total: game.totalDone(), row: document.querySelector('#quest-list .quest[data-quest="seryozha"]').className }));
check('safe code 1964 opens the safe and yields the car keys; daily goal is still pending', winState.safeOpen === true && winState.total === 33 && !winState.row.includes('done'), JSON.stringify(winState));
await page.keyboard.press('Space');
await page.waitForFunction(() => !game.mini);
await sleep(220);
await page.evaluate(() => { const g = game; g.leader.pos.set(-5.9, 0, 61.8); g.leader.vx = g.leader.vz = 0; });
await page.waitForFunction(() => game.near?.id === 'car', null, { timeout: 3000 });
await page.keyboard.press('KeyE');
await page.waitForFunction(() => game.mini?.name === 'car');
await page.keyboard.down('KeyW');
await page.waitForFunction(() => game.mini?.credited === true, null, { timeout: 8000 });
await page.keyboard.up('KeyW');
winState = await page.evaluate(() => ({ rides: game.progress.seryozha.rides, total: game.totalDone(), quest: document.getElementById('quest-count').textContent.trim(), row: document.querySelector('#quest-list .quest[data-quest="seryozha"]').className }));
check('riding the Zhiguli 30 metres completes the Seryozha goal (34/41)', winState.rides === 1 && winState.total === 34 && winState.quest === '34 / 41' && winState.row.includes('done'), JSON.stringify(winState));
await page.keyboard.press('Escape');
await page.waitForFunction(() => !game.mini);
await sleep(250);

// derby at the new pitch left of the House of Culture: 4×4 to five goals
await page.evaluate(() => { const g = game; g.leader.pos.set(-8.55, 0, -83.2); g.leader.vx = g.leader.vz = 0; g.leader.yaw = -Math.PI / 2; g.cam.yaw = -Math.PI / 2 + 0.28; g.cam.dist = 8.4; g.cam.pitch = 0.3; g.snapCamera(); });
await page.waitForFunction(() => game.near?.id === 'derby', null, { timeout: 3000 });
await page.keyboard.press('KeyE');
await page.waitForFunction(() => game.mini?.name === 'derby');
await sleep(200);
winState = await page.evaluate(() => { const m = game.mini; return { players: m.players.length, names: m.players.map((p) => p.name), scores: m.scores, total: m.totalDone ? null : game.totalDone() }; });
check('derby kickoff: 4×4 under a top-down camera — ГорЫ vs Бабурино, 0:0', winState.players === 8 && winState.names.includes('Вантей') && winState.names.includes('Кузя') && winState.scores.join(',') === '0,0' && winState.total === 34, JSON.stringify(winState));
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
await sleep(90);
await page.keyboard.press('KeyD');
await page.waitForFunction(() => game.mini?.phase === 'done', null, { timeout: 7000 });
await sleep(250);
winState = await page.evaluate(() => ({ done: game.progress.derby.done, wins: game.progress.derby.wins, scores: game.mini.scores, won: game.mini.won, total: game.totalDone(), quest: document.getElementById('quest-count').textContent.trim(), row: document.querySelector('#quest-list .quest[data-quest="derby"]').className }));
check('Gory wins the derby 5:0 — daily goal done, 35/41', winState.done && winState.wins === 1 && winState.scores.join(',') === '5,0' && winState.won && winState.total === 35 && winState.quest === '35 / 41' && winState.row.includes('done'), JSON.stringify(winState));
await page.keyboard.press('Space');
await page.waitForFunction(() => !game.mini);
await sleep(250);

// Contra in the forest at the very start of the village: run, shoot, beat the stump patriarch
await page.evaluate(() => { const g = game; g.leader.pos.set(0, 0, 79.6); g.leader.vx = g.leader.vz = 0; g.leader.yaw = Math.PI; g.cam.yaw = Math.PI; g.cam.dist = 11.5; g.cam.pitch = 0.3; g.snapCamera(); });
await page.waitForFunction(() => game.near?.id === 'contra', null, { timeout: 3000 });
await page.keyboard.press('KeyE');
await page.waitForFunction(() => game.mini?.name === 'contra');
await sleep(180);
winState = await page.evaluate(() => { const m = game.mini; return { squad: m.squadOrder.map((h) => h.name), lives: m.lives, enemies: m.enemies.length, types: [...new Set(m.enemies.map((e) => e.type))], total: game.totalDone() }; });
check('Contra in the forest: squad of four enters the thicket against mushrooms, stumps and nettles (35/41 before the run)', winState.squad.length === 4 && winState.lives === 4 && winState.enemies === 16 && winState.types.includes('mush') && winState.types.includes('stump') && winState.types.includes('nettle') && winState.total === 35, JSON.stringify(winState));
await page.evaluate(() => { const m = game.mini; m.invincible = 999; m.enemies.forEach((e) => { e.dead = true; }); m.player.x = 2700; m.player.y = 236; m.player.vx = 0; m.player.vy = 0; m.player.onGround = true; m.player.facing = 1; m.cameraX = 2568; m.bullets.length = 0; m.ebullets.length = 0; m.bannerT = 0; m.bannerEl.classList.remove('show'); });
await page.waitForFunction(() => Boolean(game.mini?.boss) && !game.mini.bossbarEl.hidden, null, { timeout: 2500 });
await page.evaluate(() => { game.mini.boss.hp = 1; });
await page.keyboard.down('KeyJ');
await page.waitForFunction(() => game.mini?.boss?.dying > 0 || game.mini?.phase === 'done', null, { timeout: 2500 });
await page.keyboard.up('KeyJ');
await page.waitForFunction(() => game.mini?.phase === 'done', null, { timeout: 6000 });
await sleep(250);
winState = await page.evaluate(() => ({ done: game.progress.contra.done, wins: game.progress.contra.wins, won: game.mini.won, lives: game.mini.lives, total: game.totalDone(), quest: document.getElementById('quest-count').textContent.trim(), row: document.querySelector('#quest-list .quest[data-quest="contra"]').className, summary: document.getElementById('ct-summary').innerText.includes('ЧАЩА ПОКОРЕНА') }));
check('the squad clears the thicket and defeats Пень-Патриарх — 36/41', winState.done && winState.wins === 1 && winState.won && winState.summary && winState.total === 36 && winState.quest === '36 / 41' && winState.row.includes('done'), JSON.stringify(winState));
await page.keyboard.press('Space');
await page.waitForFunction(() => !game.mini);
await sleep(250);

// football via direct calls to the mini controller after entering normally
await page.evaluate(() => { const g = game; g.leader.pos.set(7.15, 0, 56.8); g.leader.vx = g.leader.vz = 0; });
await page.waitForFunction(() => game.near?.id === 'football', null, { timeout: 3000 });
await page.keyboard.press('KeyE');
await page.waitForFunction(() => game.mini?.name === 'football');
let kicks = 0;
while (kicks < 3) {
  await page.waitForFunction(() => game.mini?.phase === 'aim' || game.mini?.phase === 'done', null, { timeout: 8000 });
  if (await page.evaluate(() => game.mini.phase === 'done')) break;
  await page.evaluate(() => {
    const m = game.mini;
    m.aimX = m.goalX - 1.55;
    m.aimNorm = -0.9;
    m.phase = 'power';
    m.phaseT = 0.44;
    m.power = 0.78;
    m.keeperTarget = m.goalX + 1.48;
    m.keeperSide = 1;
    m.kick();
  });
  await page.waitForFunction(() => game.mini?.phase === 'result');
  kicks++;
  if (kicks === 1) await page.waitForFunction(() => game.mini?.phase === 'aim');
}
await page.waitForFunction(() => game.mini?.phase === 'done', null, { timeout: 8000 });
check('football won', await page.evaluate(() => game.progress.football.done === true));
await page.click('[data-fb-done]');
await page.waitForFunction(() => !game.mini);
await sleep(200);

// bike race
await page.evaluate(() => { const g = game; g.leader.pos.set(-5.7, 0, 35.2); g.leader.vx = g.leader.vz = 0; });
await page.waitForFunction(() => game.near?.id === 'bike', null, { timeout: 3000 });
await page.keyboard.press('KeyE');
await page.waitForFunction(() => game.race !== null);
for (let i = 0; i < 6; i++) {
  await page.evaluate((idx) => {
    const g = game;
    const d = g.race.defs[idx];
    g.leader.pos.set(d.x, 0, d.z + 0.25);
    g.leader.vx = 0; g.leader.vz = -8;
  }, i);
  await page.waitForFunction((idx) => game.race === null || game.race.index > idx, i, { timeout: 5000 });
  await sleep(100);
}
await page.waitForFunction(() => game.race === null, null, { timeout: 5000 });
check('bike race done', await page.evaluate(() => game.progress.bike.done === true));
await page.keyboard.press('KeyE');
await sleep(250);
check('dismounted after race', await page.evaluate(() => game.biking === false));

// first two speakers — skip the rhythm (counts as activated)
const spTeleport = [-5.3, 45.0, 5.3, -43.5, -5.3, -58.5];
for (let s = 0; s < 2; s++) {
  await page.evaluate(([x, z]) => { const g = game; g.leader.pos.set(x, 0, z); g.leader.vx = g.leader.vz = 0; }, [spTeleport[s * 2], spTeleport[s * 2 + 1]]);
  await page.waitForFunction((idx) => game.near?.id === `speaker-${idx}`, s, { timeout: 3000 });
  await page.keyboard.press('KeyE');
  await page.waitForFunction(() => game.mini?.name === 'rhythm');
  await sleep(250);
  await page.click('#rhythm-skip');
  await page.waitForFunction(() => game.mini?.finished === true);
  await page.keyboard.press('Space');
  await page.waitForFunction(() => !game.mini);
  await sleep(250);
}
state = await page.evaluate(() => ({ done: game.totalDone(), speakers: game.progress.speakers, finale: Boolean(document.querySelector('.finale-layer')) }));
check('40 of 41 before final speaker, no premature finale', state.done === 40 && state.speakers.every(Boolean) === false && state.finale === false, JSON.stringify(state));

// final speaker triggers pending finale after the rhythm card closes
await page.evaluate(() => { const g = game; g.leader.pos.set(-5.3, 0, -58.5); g.leader.vx = g.leader.vz = 0; });
await page.waitForFunction(() => game.near?.id === 'speaker-2', null, { timeout: 3000 });
await page.keyboard.press('KeyE');
await page.waitForFunction(() => game.mini?.name === 'rhythm');
await sleep(250);
await page.click('#rhythm-skip');
await page.waitForFunction(() => game.mini?.finished === true);
state = await page.evaluate(() => ({ done: game.totalDone(), pending: game.pendingFinale, finale: Boolean(document.querySelector('.finale-layer')), mini: game.mini?.name }));
check('41 of 41 reached, finale deferred while mini is open', state.done === 41 && state.finale === false && state.pending === true, JSON.stringify(state));
await page.keyboard.press('Space');
await page.waitForFunction(() => !game.mini);
await page.waitForFunction(() => Boolean(document.querySelector('.finale-layer')), null, { timeout: 4000 });
await sleep(700);
await page.screenshot({ path: 'shots/finale.png' });
state = await page.evaluate(() => ({ finale: Boolean(document.querySelector('.finale-layer')), finaleSeen: game.progress.finaleSeen, title: document.querySelector('.finale-title')?.innerText, stats: document.querySelector('.finale-stats')?.innerText }));
check('finale opened with stats', state.finale && state.finaleSeen, JSON.stringify(state));

await page.click('[data-ui="finale-stay"]');
await sleep(350);
check('returned to Lugovaya after finale', await page.evaluate(() => document.querySelectorAll('.overlay-layer').length === 0 && game.state === 'playing'));
const vibeBefore = await page.evaluate(() => game.progress.vibe);

// reload and continue from save
await page.reload({ waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => !!window.game);
await sleep(700);
state = await page.evaluate(() => ({ startLabel: document.getElementById('start-btn-label').textContent, hasSave: game.hasSave, done: game.totalDone(), vibe: game.progress.vibe }));
check('save persisted across reload', state.done === 41 && state.hasSave === true && state.startLabel.includes('Продолжить'), JSON.stringify(state));
await page.screenshot({ path: 'shots/title-return.png' });
await page.click('#title-album-btn');
await page.waitForFunction(() => document.querySelector('.album-layer'));
await sleep(500);
await page.screenshot({ path: 'shots/title-album.png' });
await page.keyboard.press('Escape');
await sleep(250);
await page.click('#start-btn');
await sleep(900);
state = await page.evaluate(() => ({ state: game.state, active: game.active, done: game.totalDone(), dinos: game.progress.dinos.length, bandanas: game.progress.bandanas.length, pickupsVisible: game.world.pickups.filter((p) => !p.collected).length, windowDone: game.progress.windowGame.done, windowPanesHidden: game.world.windowTarget.panes.every((p) => !p.mesh.visible), gopnikDone: game.progress.gopnik.done, bottlesDelivered: game.progress.bottles.delivered, gum: game.progress.bottles.gum, bottlesHidden: game.world.bottles.every((b) => !b.root.visible), gumPocket: document.getElementById('gum-count').textContent, bugHuntDone: game.progress.bugHunt.done, bugHuntBest: game.progress.bugHunt.best, seryozha: game.progress.seryozha, derby: game.progress.derby, contra: game.progress.contra, mini: game.mini?.name || null, vibe: game.progress.vibe }));
check('continued game restored progress', state.state === 'playing' && state.done === 41 && state.pickupsVisible === 0 && state.windowDone === true && state.gopnikDone === true && state.bottlesDelivered === 6 && state.gum === 6 && state.bottlesHidden && state.gumPocket === '6' && state.bugHuntDone === true && state.bugHuntBest === 10 && state.seryozha.rides === 1 && state.seryozha.parts.length === 4 && state.seryozha.safeOpen === true && state.derby.done === true && state.derby.wins === 1 && state.contra.done === true && state.contra.wins === 1, JSON.stringify(state));
await page.screenshot({ path: 'shots/continue.png' });
console.log('VIBE', vibeBefore, '->', state.vibe);
console.log('LOGS', JSON.stringify(logs));
await browser.close();
