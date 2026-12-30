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
  windowGame: { done: true, wins: 1 }, gopnik: { done: true, wins: 1 },
  bugHunt: { done: true, wins: 1, best: 10 },
  derby: { done: true, wins: 1 },
  contra: { done: true, wins: 1, best: 31 },
  seryozha: { met: true, parts: ['part-0', 'part-1', 'part-2', 'part-3'], codeGiven: true, safeOpen: true, rides: 1 },
  sashaPeeked: true, sashaSoaked: true, sashaWashes: 1,
  finaleSeen: true, playTime: 900, pos: { x: 0, z: 78.7, yaw: Math.PI },
};
await page.addInitScript((save) => { if (!sessionStorage.getItem('seeded')) { localStorage.setItem('lugovaya-save-v3', JSON.stringify(save)); sessionStorage.setItem('seeded', '1'); } }, oldSave);
await page.goto('http://127.0.0.1:4173/', { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => !!window.game);
await page.waitForTimeout(600);
let s = await page.evaluate(() => ({ total: game.totalDone(), finaleSeen: game.progress.finaleSeen, quest: document.getElementById('quest-count').textContent.trim(), bottlesRow: document.querySelector('#quest-list .quest[data-quest="bottles"]').innerText.replace(/\n/g, ' | '), bottlesVisible: game.world.bottles.every((b) => b.root.visible), gumHidden: document.getElementById('gum-pocket').classList.contains('hidden'), gopnikMode: game.world.gopnik.mode, windowDone: game.progress.windowGame.done, flag: Boolean(game.progress.bottles.delivered) }));
console.log('old save loaded:', s);
console.log('PASS previous save without bottles opens as 35/41: bottles are waiting, finale is re-armed', s.total === 35 && s.finaleSeen === false && s.quest === '35 / 41' && s.bottlesRow.includes('0/6') && s.bottlesVisible && s.gumHidden && s.gopnikMode === 'defeated' && s.windowDone === true && s.flag === false);
await page.click('#start-btn');
await page.waitForTimeout(900);
s = await page.evaluate(() => ({ state: game.state, finale: !!document.querySelector('.finale-layer') }));
console.log('PASS no premature finale before the bottle hunt', s.state === 'playing' && s.finale === false);

for (let i = 0; i < 6; i++) {
  await page.evaluate((idx) => { const g = game; const b = g.world.bottles[idx]; g.leader.pos.set(b.x + (b.x > 0 ? -1.05 : 1.05), 0, b.z); g.leader.vx = g.leader.vz = 0; }, i);
  await page.waitForFunction((idx) => game.near?.id === `bottle-${idx}`, i, { timeout: 3000 });
  await page.keyboard.press('KeyE');
  await page.waitForFunction((idx) => game.world.bottles[idx].collected === true, i, { timeout: 3000 });
  await page.waitForTimeout(90);
}
s = await page.evaluate(() => ({ collected: game.progress.bottles.collected.length, delivered: game.progress.bottles.delivered, total: game.totalDone() }));
console.log('PASS six bottles found in the old save, daily count is still 35/41 until delivery', s.collected === 6 && s.delivered === 0 && s.total === 35);
await page.evaluate(() => { const g = game; g.leader.pos.set(6.9, 0, -68.3); g.leader.vx = g.leader.vz = 0; });
await page.waitForFunction(() => game.near?.id === 'vasya', null, { timeout: 3000 });
await page.keyboard.press('KeyE');
await page.waitForFunction(() => game.mini?.name === 'vasya', null, { timeout: 4000 });
for (let i = 0; i < 6; i++) {
  await page.keyboard.press('Space');
  await page.waitForTimeout(300);
}
await page.waitForFunction(() => game.mini?.phase === 'done', null, { timeout: 5000 });
await page.waitForTimeout(300);
s = await page.evaluate(() => ({ total: game.totalDone(), pending: game.pendingFinale, finaleOpen: !!document.querySelector('.finale-layer'), mini: game.mini?.name, delivered: game.progress.bottles.delivered, gum: game.progress.bottles.gum, summary: document.getElementById('vx-summary').innerText.includes('DUNKIN') }));
console.log('41st goal unit just finished:', s);
console.log('PASS finale waits until the Vasya summary is closed', s.total === 41 && s.pending === true && s.finaleOpen === false && s.mini === 'vasya' && s.delivered === 6 && s.gum === 6 && s.summary);
await page.keyboard.press('Space');
await page.waitForFunction(() => !game.mini);
await page.waitForFunction(() => Boolean(document.querySelector('.finale-layer')), null, { timeout: 4000 });
await page.waitForTimeout(700);
s = await page.evaluate(() => ({ total: game.totalDone(), stamp: document.querySelector('.finale-stamp').innerText.replace(/\s/g, ''), lead: document.querySelector('.finale-lead').innerText, finaleSeen: game.progress.finaleSeen, saved: JSON.parse(localStorage.getItem('lugovaya-save-v3')).bottles }));
console.log('new finale:', { total: s.total, stamp: s.stamp, finaleSeen: s.finaleSeen, saved: s.saved, mentionsBottles: s.lead.includes('бутылк'), mentionsDunkin: s.lead.includes('Dunkin') });
console.log('PASS final bottle delivery opens the updated 41/41 finale', s.total === 41 && s.stamp === '41/41' && s.finaleSeen === true && s.saved?.delivered === 6 && s.saved?.gum === 6 && s.lead.includes('бутылк') && s.lead.includes('Dunkin') && s.lead.includes('жук') && s.lead.includes('Жигул'));
await page.screenshot({ path: 'shots/finale-39-bottles.png' });
console.log('logs:', logs);
await browser.close();
