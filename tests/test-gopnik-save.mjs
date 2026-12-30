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
  v: 3, health: 100, maxHealth: 100, vibe: 2610, active: 0,
  football: { done: true, wins: 1 }, speakers: [true, true, true], bike: { done: true, best: 42 },
  chess: true, domino: true, lego: true,
  dinos: ['dino-rex', 'dino-trike', 'dino-stego', 'dino-diplo', 'dino-ptero', 'dino-ankylo', 'dino-raptor', 'dino-spino'],
  bandanas: ['bandana-leo', 'bandana-raph', 'bandana-don', 'bandana-mikey'], hqSeen: true, cowPetted: true,
  windowGame: { done: true, wins: 1 }, sashaPeeked: true, sashaSoaked: true, sashaWashes: 1,
  bottles: { collected: ['bottle-0', 'bottle-1', 'bottle-2', 'bottle-3', 'bottle-4', 'bottle-5'], delivered: 6, gum: 6 },
  bugHunt: { done: true, wins: 1, best: 10 },
  derby: { done: true, wins: 1 },
  contra: { done: true, wins: 1, best: 31 },
  seryozha: { met: true, parts: ['part-0', 'part-1', 'part-2', 'part-3'], codeGiven: true, safeOpen: true, rides: 1 },
  finaleSeen: true, playTime: 900, pos: { x: 0, z: 78.7, yaw: Math.PI },
};
await page.addInitScript((save) => { if (!sessionStorage.getItem('seeded')) { localStorage.setItem('lugovaya-save-v3', JSON.stringify(save)); sessionStorage.setItem('seeded', '1'); } }, oldSave);
await page.goto('http://127.0.0.1:4173/', { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => !!window.game);
await page.waitForTimeout(600);
let s = await page.evaluate(() => ({ total: game.totalDone(), gopnikDone: game.progress.gopnik.done, finaleSeen: game.progress.finaleSeen, quest: document.getElementById('quest-count').textContent.trim(), lastRow: document.querySelector('#quest-list .quest[data-quest="gopnik"]').innerText.replace(/\n/g, ' | '), crewMode: game.world.gopnik.mode }));
console.log('old save:', s);
console.log('PASS previous save without the brawl opens as 40/41, finale is re-armed and gopnik crew is waiting', s.total === 40 && s.gopnikDone === false && s.finaleSeen === false && s.quest === '40 / 41' && s.lastRow.includes('0/1') && s.crewMode === 'idle');
await page.click('#start-btn');
await page.waitForTimeout(900);
s = await page.evaluate(() => ({ state: game.state, count: document.getElementById('quest-count').textContent.trim(), finale: !!document.querySelector('.finale-layer') }));
console.log('PASS no premature finale before the brawl', s.state === 'playing' && s.count === '40 / 41' && s.finale === false);
await page.evaluate(() => { game.leader.pos.set(0, 0, -81.1); game.leader.vx = game.leader.vz = 0; });
await page.waitForFunction(() => game.near?.id === 'gopnik', null, { timeout: 3000 });
await page.keyboard.press('KeyE');
await page.waitForFunction(() => game.mini?.name === 'gopnik', null, { timeout: 4000 });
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
await page.waitForTimeout(300);
s = await page.evaluate(() => ({ total: game.totalDone(), pending: game.pendingFinale, finaleOpen: !!document.querySelector('.finale-layer'), mini: game.mini?.name, summary: document.getElementById('gp-summary').innerText.includes('ТАПКИ СЛЕТЕЛИ') }));
console.log('41st goal unit just finished:', s);
console.log('PASS finale waits until the gopnik summary is closed', s.total === 41 && s.pending === true && s.finaleOpen === false && s.mini === 'gopnik' && s.summary);
await page.keyboard.press('Space');
await page.waitForFunction(() => !game.mini);
await page.waitForFunction(() => Boolean(document.querySelector('.finale-layer')), null, { timeout: 4000 });
await page.waitForTimeout(700);
s = await page.evaluate(() => ({ total: game.totalDone(), stamp: document.querySelector('.finale-stamp').innerText.replace(/\s/g, ''), lead: document.querySelector('.finale-lead').innerText, finaleSeen: game.progress.finaleSeen, saved: JSON.parse(localStorage.getItem('lugovaya-save-v3')).gopnik }));
console.log('new finale:', { total: s.total, stamp: s.stamp, finaleSeen: s.finaleSeen, saved: s.saved, mentionsGopnik: s.lead.includes('гопник') });
console.log('PASS completing the brawl opens the updated 41/41 finale', s.total === 41 && s.stamp === '41/41' && s.finaleSeen === true && s.saved?.done === true && s.lead.includes('гопник') && s.lead.includes('Жигул'));
await page.screenshot({ path: 'shots/finale-22.png' });
console.log('logs:', logs);
await browser.close();
