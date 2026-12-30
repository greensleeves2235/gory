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
  v: 3, health: 100, maxHealth: 100, vibe: 3750, active: 0,
  football: { done: true, wins: 1 }, speakers: [true, true, true], bike: { done: true, best: 42 },
  chess: true, domino: true, lego: true,
  dinos: ['dino-rex', 'dino-trike', 'dino-stego', 'dino-diplo', 'dino-ptero', 'dino-ankylo', 'dino-raptor', 'dino-spino'],
  bandanas: ['bandana-leo', 'bandana-raph', 'bandana-don', 'bandana-mikey'], hqSeen: true, cowPetted: true,
  windowGame: { done: true, wins: 1 }, gopnik: { done: true, wins: 1 },
  bottles: { collected: ['bottle-0', 'bottle-1', 'bottle-2', 'bottle-3', 'bottle-4', 'bottle-5'], delivered: 6, gum: 6 },
  bugHunt: { done: true, wins: 1, best: 10 },
  seryozha: { met: true, parts: ['part-0', 'part-1', 'part-2', 'part-3'], codeGiven: true, safeOpen: true, rides: 1 },
  derby: { done: true, wins: 1 },
  sashaPeeked: true, sashaSoaked: true, sashaWashes: 1,
  finaleSeen: true, playTime: 1000, pos: { x: 0, z: 78.7, yaw: Math.PI },
};
await page.addInitScript((save) => { if (!sessionStorage.getItem('seeded')) { localStorage.setItem('lugovaya-save-v3', JSON.stringify(save)); sessionStorage.setItem('seeded', '1'); } }, oldSave);
await page.goto('http://127.0.0.1:4173/', { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => !!window.game);
await page.waitForTimeout(600);
let s = await page.evaluate(() => ({ total: game.totalDone(), finaleSeen: game.progress.finaleSeen, quest: document.getElementById('quest-count').textContent.trim(), row: document.querySelector('#quest-list .quest[data-quest="contra"]').innerText.replace(/\n/g, ' | '), done: game.progress.contra.done, wins: game.progress.contra.wins, gate: !!game.world.forestGate, near: game.near?.id || null }));
console.log('old save loaded:', s);
console.log('PASS previous 40/40 save opens as 40/41: the forest awaits at the start of the village, finale re-armed', s.total === 40 && s.finaleSeen === false && s.quest === '40 / 41' && s.row.includes('Пробиться сквозь чащу') && s.row.includes('0/1') && s.done === false && s.wins === 0 && s.gate, JSON.stringify(s));
await page.click('#start-btn');
await page.waitForTimeout(900);
s = await page.evaluate(() => ({ state: game.state, finale: !!document.querySelector('.finale-layer'), near: game.near?.id }));
console.log('PASS no premature finale before the forest run', s.state === 'playing' && s.finale === false && s.near === 'contra');
await page.keyboard.press('KeyE');
await page.waitForFunction(() => game.mini?.name === 'contra', null, { timeout: 4000 });
await page.waitForTimeout(250);
console.log('PASS Contra opens from the old save at the village entrance', await page.evaluate(() => game.mini.lives === 4 && game.mini.enemies.length === 16 && game.mini.squadOrder.map((h) => h.name).join(',') === 'Вантей,Юрец,Тоха,Колян'));
await page.evaluate(() => {
  const m = game.mini;
  m.invincible = 999; m.enemies.forEach((e) => { e.dead = true; });
  m.player.x = 2700; m.player.y = 236; m.player.vx = 0; m.player.vy = 0; m.player.onGround = true; m.player.facing = 1;
  m.cameraX = 2568; m.bullets.length = 0; m.ebullets.length = 0; m.bannerT = 0; m.bannerEl.classList.remove('show');
});
await page.waitForFunction(() => Boolean(game.mini?.boss) && !game.mini.bossbarEl.hidden, null, { timeout: 2500 });
await page.evaluate(() => { game.mini.boss.hp = 1; });
await page.keyboard.down('KeyJ');
await page.waitForFunction(() => game.mini?.boss?.dying > 0 || game.mini?.phase === 'done', null, { timeout: 2500 });
await page.keyboard.up('KeyJ');
await page.waitForFunction(() => game.mini?.phase === 'done', null, { timeout: 6000 });
await page.waitForTimeout(300);
s = await page.evaluate(() => ({ total: game.totalDone(), pending: game.pendingFinale, finaleOpen: !!document.querySelector('.finale-layer'), mini: game.mini?.name, won: game.mini.won, done: game.progress.contra.done, wins: game.progress.contra.wins, summary: document.getElementById('ct-summary').innerText.includes('ЧАЩА ПОКОРЕНА') }));
console.log('41st goal unit just finished:', s);
console.log('PASS forest run gives the 41st goal; finale waits for the summary to close', s.total === 41 && s.pending === true && s.finaleOpen === false && s.mini === 'contra' && s.won === true && s.done === true && s.wins === 1 && s.summary);
await page.keyboard.press('Space');
await page.waitForFunction(() => !game.mini);
await page.waitForFunction(() => Boolean(document.querySelector('.finale-layer')), null, { timeout: 4000 });
await page.waitForTimeout(700);
s = await page.evaluate(() => ({ total: game.totalDone(), stamp: document.querySelector('.finale-stamp').innerText.replace(/\s/g, ''), lead: document.querySelector('.finale-lead').innerText, finaleSeen: game.progress.finaleSeen, saved: JSON.parse(localStorage.getItem('lugovaya-save-v3')).contra }));
console.log('new finale:', { total: s.total, stamp: s.stamp, finaleSeen: s.finaleSeen, saved: s.saved, mentionsForest: s.lead.includes('чаще'), mentionsMushrooms: s.lead.includes('грибы'), mentionsBoss: s.lead.includes('крапиву') });
console.log('PASS forest victory opens the updated 41/41 finale', s.total === 41 && s.stamp === '41/41' && s.finaleSeen === true && s.saved?.done === true && s.saved?.wins === 1 && s.saved?.best > 0 && s.lead.includes('чаще') && s.lead.includes('грибы') && s.lead.includes('крапиву'));
await page.screenshot({ path: 'shots/finale-41.png' });
console.log('logs:', logs);
await browser.close();
