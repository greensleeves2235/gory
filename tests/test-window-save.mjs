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
  v: 3, health: 100, maxHealth: 100, vibe: 2230, active: 0,
  football: { done: true, wins: 1 }, speakers: [true, true, true], bike: { done: true, best: 42 },
  chess: true, domino: true, lego: true, dinos: ['dino-rex', 'dino-trike', 'dino-stego', 'dino-diplo', 'dino-ptero', 'dino-ankylo', 'dino-raptor', 'dino-spino'],
  bandanas: ['bandana-leo', 'bandana-raph', 'bandana-don', 'bandana-mikey'], hqSeen: true, cowPetted: true,
  gopnik: { done: true, wins: 1 },
  bottles: { collected: ['bottle-0', 'bottle-1', 'bottle-2', 'bottle-3', 'bottle-4', 'bottle-5'], delivered: 6, gum: 6 },
  bugHunt: { done: true, wins: 1, best: 10 },
  derby: { done: true, wins: 1 },
  contra: { done: true, wins: 1, best: 31 },
  seryozha: { met: true, parts: ['part-0', 'part-1', 'part-2', 'part-3'], codeGiven: true, safeOpen: true, rides: 1 },
  finaleSeen: true, playTime: 720, pos: { x: 0, z: 78.7, yaw: Math.PI },
};
await page.addInitScript((save) => { if (!sessionStorage.getItem('seeded')) { localStorage.setItem('lugovaya-save-v3', JSON.stringify(save)); sessionStorage.setItem('seeded', '1'); } }, oldSave);
await page.goto('http://127.0.0.1:4173/', { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => !!window.game);
await page.waitForTimeout(600);
let s = await page.evaluate(() => ({ hasSave: game.hasSave, startLabel: document.getElementById('start-btn-label').textContent.trim(), total: game.totalDone(), windowDone: game.progress.windowGame.done, finaleSeen: game.progress.finaleSeen, quest: document.getElementById('quest-count').textContent.trim(), lastRow: document.querySelector('#quest-list .quest:last-child').innerText.replace(/\n/g, ' | ') }));
console.log('old save loaded:', s);
console.log('PASS previous save without the window loads as 40/41 and final is re-armed', s.hasSave && s.total === 40 && s.windowDone === false && s.finaleSeen === false && s.quest === '40 / 41' && s.startLabel.includes('Продолжить'));
await page.click('#start-btn');
await page.waitForTimeout(900);
s = await page.evaluate(() => ({ state: game.state, count: document.getElementById('quest-count').textContent.trim(), windowRow: document.querySelector('#quest-list .quest[data-quest="window"]').innerText.replace(/\n/g, ' | '), finale: !!document.querySelector('.finale-layer') }));
console.log('playing old save:', s);
console.log('PASS no premature finale before the new goal', s.state === 'playing' && s.count === '40 / 41' && s.finale === false && s.windowRow.includes('0/1'));
// actually play the missing window mini-game
await page.evaluate(() => { game.leader.pos.set(-6.9, 0, 9.6); game.leader.vx = game.leader.vz = 0; });
await page.waitForFunction(() => game.near?.id === 'window', null, { timeout: 3000 });
await page.keyboard.press('KeyE');
await page.waitForFunction(() => game.mini?.name === 'window', null, { timeout: 4000 });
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
await page.waitForTimeout(300);
s = await page.evaluate(() => ({ total: game.totalDone(), pending: game.pendingFinale, finaleOpen: !!document.querySelector('.finale-layer'), mini: game.mini?.name, feedback: document.getElementById('wn-summary').innerText.includes('ВДРЕБЕЗГИ') }));
console.log('41st goal unit just finished:', s);
console.log('PASS finale waits until the window summary is closed', s.total === 41 && s.pending === true && s.finaleOpen === false && s.mini === 'window' && s.feedback);
await page.keyboard.press('Space');
await page.waitForFunction(() => !game.mini);
await page.waitForFunction(() => Boolean(document.querySelector('.finale-layer')), null, { timeout: 4000 });
await page.waitForTimeout(700);
s = await page.evaluate(() => ({ total: game.totalDone(), stamp: document.querySelector('.finale-stamp').innerText, lead: document.querySelector('.finale-lead').innerText, finaleSeen: game.progress.finaleSeen, saved: JSON.parse(localStorage.getItem('lugovaya-save-v3')).windowGame }));
console.log('new finale:', { total: s.total, stamp: s.stamp, finaleSeen: s.finaleSeen, saved: s.saved, mentionsWindow: s.lead.includes('окно') });
console.log('PASS completing the new goal opens the updated 41/41 finale', s.total === 41 && s.stamp.replace(/\s/g, '') === '41/41' && s.finaleSeen === true && s.saved?.done === true && s.lead.includes('окно') && s.lead.includes('гопник') && s.lead.includes('бутылк') && s.lead.includes('жук') && s.lead.includes('Жигул'));
await page.screenshot({ path: 'shots/finale-21.png' });
console.log('logs:', logs);
await browser.close();
