import { chromium } from 'playwright-core';
const browser = await chromium.launch({
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  headless: true,
  args: ['--ignore-gpu-blocklist', '--enable-gpu', '--window-size=1440,900', '--autoplay-policy=no-user-gesture-required'],
});
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
const logs = [];
page.on('console', (m) => { if (m.type() === 'error') logs.push(m.text()); });
page.on('pageerror', (e) => logs.push(e.message));
const oldSave = {
  v: 3, health: 100, maxHealth: 100, vibe: 3500, active: 0,
  football: { done: true, wins: 1 }, speakers: [true, true, true], bike: { done: true, best: 42 },
  chess: true, domino: true, lego: true,
  dinos: ['dino-rex', 'dino-trike', 'dino-stego', 'dino-diplo', 'dino-ptero', 'dino-ankylo', 'dino-raptor', 'dino-spino'],
  bandanas: ['bandana-leo', 'bandana-raph', 'bandana-don', 'bandana-mikey'], hqSeen: true, cowPetted: true,
  windowGame: { done: true, wins: 1 }, gopnik: { done: true, wins: 1 },
  bottles: { collected: ['bottle-0', 'bottle-1', 'bottle-2', 'bottle-3', 'bottle-4', 'bottle-5'], delivered: 6, gum: 6 },
  bugHunt: { done: true, wins: 1, best: 10 },
  seryozha: { met: true, parts: ['part-0', 'part-1', 'part-2', 'part-3'], codeGiven: true, safeOpen: true, rides: 1 },
  contra: { done: true, wins: 1, best: 31 },
  sashaPeeked: true, sashaSoaked: true, sashaWashes: 1,
  finaleSeen: true, playTime: 900, pos: { x: 0, z: 78.7, yaw: Math.PI },
};
await page.addInitScript((save) => { if (!sessionStorage.getItem('seeded')) { localStorage.setItem('lugovaya-save-v3', JSON.stringify(save)); sessionStorage.setItem('seeded', '1'); } }, oldSave);
await page.goto('http://127.0.0.1:4173/', { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => !!window.game);
await page.waitForTimeout(600);
let s = await page.evaluate(() => ({ total: game.totalDone(), finaleSeen: game.progress.finaleSeen, quest: document.getElementById('quest-count').textContent.trim(), row: document.querySelector('#quest-list .quest[data-quest="derby"]').innerText.replace(/\n/g, ' | '), done: game.progress.derby.done, wins: game.progress.derby.wins, pitch: !!game.world.derbyPitch }));
console.log('old save loaded:', s);
console.log('PASS previous 39/39 save opens as 40/41: derby awaits at the new pitch, finale re-armed', s.total === 40 && s.finaleSeen === false && s.quest === '40 / 41' && s.row.includes('Выиграть дерби у Бабурино') && s.row.includes('0/1') && s.done === false && s.wins === 0 && s.pitch);
await page.click('#start-btn');
await page.waitForTimeout(900);
s = await page.evaluate(() => ({ state: game.state, finale: !!document.querySelector('.finale-layer') }));
console.log('PASS no premature finale before the derby', s.state === 'playing' && s.finale === false);
await page.evaluate(() => {
  const g = game;
  g.leader.pos.set(-8.55, 0, -83.2); g.leader.vx = g.leader.vz = 0; g.leader.yaw = -Math.PI / 2;
  g.cam.yaw = -Math.PI / 2 + 0.28; g.cam.dist = 8.4; g.cam.pitch = 0.3; g.snapCamera();
});
await page.waitForFunction(() => game.near?.id === 'derby', null, { timeout: 3000 });
await page.keyboard.press('KeyE');
await page.waitForFunction(() => game.mini?.name === 'derby', null, { timeout: 4000 });
await page.waitForTimeout(250);
console.log('PASS derby opens from the old save at the new pitch', await page.evaluate(() => game.mini.players.length === 8 && game.mini.scores.join(',') === '0,0' && game.mini.players.some((p) => p.name === 'Вантей') && game.mini.players.some((p) => p.name === 'Кузя')));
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
await page.waitForTimeout(90);
await page.keyboard.press('KeyD');
await page.waitForFunction(() => game.mini?.phase === 'done', null, { timeout: 7000 });
await page.waitForTimeout(300);
s = await page.evaluate(() => ({ total: game.totalDone(), pending: game.pendingFinale, finaleOpen: !!document.querySelector('.finale-layer'), mini: game.mini?.name, scores: game.mini.scores, done: game.progress.derby.done, wins: game.progress.derby.wins, summary: document.getElementById('db-summary').innerText.includes('ДЕРБИ ЗА НАМИ') }));
console.log('41st goal unit just finished:', s);
console.log('PASS fifth goal gives the derby win; finale waits for the summary to close', s.total === 41 && s.pending === true && s.finaleOpen === false && s.mini === 'derby' && s.scores.join(',') === '5,0' && s.done === true && s.wins === 1 && s.summary);
await page.keyboard.press('Space');
await page.waitForFunction(() => !game.mini);
await page.waitForFunction(() => Boolean(document.querySelector('.finale-layer')), null, { timeout: 4000 });
await page.waitForTimeout(700);
s = await page.evaluate(() => ({ total: game.totalDone(), stamp: document.querySelector('.finale-stamp').innerText.replace(/\s/g, ''), lead: document.querySelector('.finale-lead').innerText, finaleSeen: game.progress.finaleSeen, saved: JSON.parse(localStorage.getItem('lugovaya-save-v3')).derby }));
console.log('new finale:', { total: s.total, stamp: s.stamp, finaleSeen: s.finaleSeen, saved: s.saved, mentionsDerby: s.lead.includes('дерби'), mentionsBaburino: s.lead.includes('Бабурино'), mentionsGory: s.lead.includes('Горы') });
console.log('PASS derby victory opens the updated 41/41 finale', s.total === 41 && s.stamp === '41/41' && s.finaleSeen === true && s.saved?.done === true && s.saved?.wins === 1 && s.lead.includes('дерби') && s.lead.includes('Бабурино'));
await page.screenshot({ path: 'shots/finale-40.png' });
console.log('logs:', logs);
await browser.close();
