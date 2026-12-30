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
  v: 3, health: 100, maxHealth: 100, vibe: 2838, active: 0,
  football: { done: true, wins: 1 }, speakers: [true, true, true], bike: { done: true, best: 42 },
  chess: true, domino: true, lego: true,
  dinos: ['dino-rex', 'dino-trike', 'dino-stego', 'dino-diplo', 'dino-ptero', 'dino-ankylo', 'dino-raptor', 'dino-spino'],
  bandanas: ['bandana-leo', 'bandana-raph', 'bandana-don', 'bandana-mikey'], hqSeen: true, cowPetted: true,
  windowGame: { done: true, wins: 1 }, gopnik: { done: true, wins: 1 },
  bottles: { collected: ['bottle-0', 'bottle-1', 'bottle-2', 'bottle-3', 'bottle-4', 'bottle-5'], delivered: 6, gum: 6 },
  seryozha: { met: true, parts: ['part-0', 'part-1', 'part-2', 'part-3'], codeGiven: true, safeOpen: true, rides: 1 },
  derby: { done: true, wins: 1 },
  contra: { done: true, wins: 1, best: 31 },
  sashaPeeked: true, sashaSoaked: true, sashaWashes: 1,
  finaleSeen: true, playTime: 900, pos: { x: 0, z: 78.7, yaw: Math.PI },
};
await page.addInitScript((save) => { if (!sessionStorage.getItem('seeded')) { localStorage.setItem('lugovaya-save-v3', JSON.stringify(save)); sessionStorage.setItem('seeded', '1'); } }, oldSave);
await page.goto('http://127.0.0.1:4173/', { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => !!window.game);
await page.waitForTimeout(600);
let s = await page.evaluate(() => ({ total: game.totalDone(), finaleSeen: game.progress.finaleSeen, quest: document.getElementById('quest-count').textContent.trim(), bugRow: document.querySelector('#quest-list .quest[data-quest="bugHunt"]').innerText.replace(/\n/g, ' | '), done: game.progress.bugHunt.done, saved: game.progress.bottles.delivered, stomp: !!game.world.bugStump }));
console.log('old save loaded:', s);
console.log('PASS previous save without the bug hunt opens as 31/41: old stump is waiting, finale is re-armed', s.total === 31 && s.finaleSeen === false && s.quest === '31 / 41' && s.bugRow.includes('0/10') && s.done === false && s.saved === 6 && s.stomp);
await page.click('#start-btn');
await page.waitForTimeout(900);
s = await page.evaluate(() => ({ state: game.state, finale: !!document.querySelector('.finale-layer') }));
console.log('PASS no premature finale before the bug hunt', s.state === 'playing' && s.finale === false);

await page.evaluate(() => { const g = game; g.leader.pos.set(-6.55, 0, -41.6); g.leader.vx = g.leader.vz = 0; });
await page.waitForFunction(() => game.near?.id === 'bugs', null, { timeout: 3000 });
await page.keyboard.press('KeyE');
await page.waitForFunction(() => game.mini?.name === 'bugs', null, { timeout: 4000 });
await page.waitForTimeout(250);
console.log('PASS bug hunt opens from the world save state', await page.evaluate(() => game.mini.phase === 'hunt' && game.mini.bugs.length === 6 && game.mini.timeLimit === 45));
for (let guard = 0; guard < 340; guard++) {
  const st = await page.evaluate(() => { const m = game.mini; if (!m) return null; if (m.phase === 'hunt' && m.bugs.length) { const b = m.bugs.find((x) => x.heat > 0) || m.bugs[0]; m.setAim(b.x, b.z); m.input.key = true; } return { phase: m.phase, burned: m.burned }; });
  if (!st || st.phase === 'done' || st.burned >= 10) break;
  await page.waitForTimeout(65);
}
await page.waitForFunction(() => game.mini?.phase === 'done', null, { timeout: 6000 });
await page.waitForTimeout(300);
s = await page.evaluate(() => ({ total: game.totalDone(), pending: game.pendingFinale, finaleOpen: !!document.querySelector('.finale-layer'), mini: game.mini?.name, burned: game.mini.burned, done: game.progress.bugHunt.done, wins: game.progress.bugHunt.wins, summary: document.getElementById('st-summary').innerText.includes('ДЕСЯТЬ ВЫЖЖЕНЫ') }));
console.log('41st goal unit just finished:', s);
console.log('PASS finale waits until the bug-hunt summary is closed', s.total === 41 && s.pending === true && s.finaleOpen === false && s.mini === 'bugs' && s.burned === 10 && s.done === true && s.wins === 1 && s.summary);
await page.keyboard.press('Space');
await page.waitForFunction(() => !game.mini);
await page.waitForFunction(() => Boolean(document.querySelector('.finale-layer')), null, { timeout: 4000 });
await page.waitForTimeout(700);
s = await page.evaluate(() => ({ total: game.totalDone(), stamp: document.querySelector('.finale-stamp').innerText.replace(/\s/g, ''), lead: document.querySelector('.finale-lead').innerText, finaleSeen: game.progress.finaleSeen, saved: JSON.parse(localStorage.getItem('lugovaya-save-v3')).bugHunt }));
console.log('new finale:', { total: s.total, stamp: s.stamp, finaleSeen: s.finaleSeen, saved: s.saved, mentionsBugs: s.lead.includes('жук'), mentionsLens: s.lead.includes('лупой') });
console.log('PASS bug-hunt victory opens the updated 41/41 finale', s.total === 41 && s.stamp === '41/41' && s.finaleSeen === true && s.saved?.done === true && s.saved?.best === 10 && s.lead.includes('жук') && s.lead.includes('лупой') && s.lead.includes('Жигул'));
await page.screenshot({ path: 'shots/finale-39-bugs.png' });
console.log('logs:', logs);
await browser.close();
