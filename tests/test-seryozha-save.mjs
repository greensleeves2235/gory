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
  bugHunt: { done: true, wins: 1, best: 10 },
  derby: { done: true, wins: 1 },
  contra: { done: true, wins: 1, best: 31 },
  sashaPeeked: true, sashaSoaked: true, sashaWashes: 1,
  finaleSeen: true, playTime: 900, pos: { x: 0, z: 78.7, yaw: Math.PI },
};
await page.addInitScript((save) => { if (!sessionStorage.getItem('seeded')) { localStorage.setItem('lugovaya-save-v3', JSON.stringify(save)); sessionStorage.setItem('seeded', '1'); } }, oldSave);
await page.goto('http://127.0.0.1:4173/', { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => !!window.game);
await page.waitForTimeout(600);
let s = await page.evaluate(() => ({ total: game.totalDone(), finaleSeen: game.progress.finaleSeen, quest: document.getElementById('quest-count').textContent.trim(), row: document.querySelector('#quest-list .quest[data-quest="seryozha"]').innerText.replace(/\n/g, ' | '), sr: game.progress.seryozha, partsActive: game.world.parts.some((p) => p.active), safeOpen: game.world.safe.open }));
console.log('old save loaded:', s);
console.log('PASS previous 38/38 save opens as 40/41: Seryozha quest awaits, finale is re-armed', s.total === 40 && s.finaleSeen === false && s.quest === '40 / 41' && s.row.includes('0/1') && s.sr.met === false && s.sr.parts.length === 0 && s.partsActive === false && s.safeOpen === false);
await page.click('#start-btn');
await page.waitForTimeout(900);
s = await page.evaluate(() => ({ state: game.state, finale: !!document.querySelector('.finale-layer') }));
console.log('PASS no premature finale before the Seryozha chain', s.state === 'playing' && s.finale === false);

async function teleport(x, z, yaw, dist = 5.6, pitch = 0.2) {
  await page.evaluate(([x, z, yaw, dist, pitch]) => { const g = game; g.leader.pos.set(x, 0, z); g.leader.vx = g.leader.vz = 0; g.leader.yaw = yaw; g.cam.yaw = yaw; g.cam.dist = dist; g.cam.pitch = pitch; g.snapCamera(); }, [x, z, yaw, dist, pitch]);
}
async function advanceDialog(max = 12) {
  for (let i = 0; i < max; i++) {
    if (!(await page.evaluate(() => !!game.mini))) break;
    await page.keyboard.press('Space');
    await page.waitForTimeout(240);
  }
}
// talk and accept the task
await teleport(-6.55, 20.2, Math.PI / 2 - 0.05, 6.0, 0.16);
await page.waitForFunction(() => game.near?.id === 'seryozha', null, { timeout: 3000 });
await page.keyboard.press('KeyE');
await page.waitForFunction(() => game.mini?.name === 'seryozha');
await advanceDialog();
await page.waitForFunction(() => !game.mini);
await page.waitForTimeout(250);
// collect the four details
for (let i = 0; i < 4; i++) {
  await page.evaluate((idx) => { const g = game; const p = g.world.parts[idx]; g.leader.pos.set(p.x + (p.x > 0 ? -1.05 : 1.05), 0, p.z); g.leader.vx = g.leader.vz = 0; }, i);
  await page.waitForFunction((idx) => game.near?.id === `part-${idx}`, i, { timeout: 3000 });
  await page.keyboard.press('KeyE');
  await page.waitForFunction((idx) => game.world.parts[idx].collected === true, i, { timeout: 3000 });
  await page.waitForTimeout(90);
}
s = await page.evaluate(() => ({ met: game.progress.seryozha.met, parts: game.progress.seryozha.parts.length, codeGiven: game.progress.seryozha.codeGiven, total: game.totalDone() }));
console.log('PASS four parts collected after the task; count remains 40/41', s.met === true && s.parts === 4 && s.codeGiven === false && s.total === 40);
// return for the code
await teleport(-6.55, 20.2, Math.PI / 2 - 0.05, 6.0, 0.16);
await page.waitForFunction(() => game.near?.id === 'seryozha', null, { timeout: 3000 });
await page.keyboard.press('KeyE');
await page.waitForFunction(() => game.mini?.name === 'seryozha');
await advanceDialog();
await page.waitForFunction(() => !game.mini);
await page.waitForTimeout(250);
s = await page.evaluate(() => ({ codeGiven: game.progress.seryozha.codeGiven, toast: document.getElementById('toast-root').innerText }));
console.log('PASS Seryozha has revealed the code 1964', s.codeGiven === true && s.toast.includes('1964'));
// open the safe
await teleport(7.0, 58.6, -Math.PI / 2 - 0.05, 5.2, 0.15);
await page.waitForFunction(() => game.near?.id === 'safe', null, { timeout: 3000 });
await page.keyboard.press('KeyE');
await page.waitForFunction(() => game.mini?.name === 'safe');
for (const k of ['Digit1', 'Digit9', 'Digit6', 'Digit4']) { await page.keyboard.press(k); await page.waitForTimeout(70); }
await page.keyboard.press('Enter');
await page.waitForFunction(() => game.mini?.done === true, null, { timeout: 2500 });
await page.keyboard.press('Space');
await page.waitForFunction(() => !game.mini);
await page.waitForTimeout(250);
s = await page.evaluate(() => ({ safeOpen: game.progress.seryozha.safeOpen, total: game.totalDone(), finale: !!document.querySelector('.finale-layer') }));
console.log('PASS safe opened with the code; keys obtained, goal not yet counted', s.safeOpen === true && s.total === 40 && s.finale === false);
// take the car for a drive
await teleport(-5.9, 61.8, Math.PI / 2, 5.8, 0.16);
await page.waitForFunction(() => game.near?.id === 'car', null, { timeout: 3000 });
await page.keyboard.press('KeyE');
await page.waitForFunction(() => game.mini?.name === 'car', null, { timeout: 4000 });
await page.waitForTimeout(250);
await page.keyboard.down('KeyW');
await page.waitForFunction(() => game.mini?.credited === true, null, { timeout: 8000 });
await page.waitForTimeout(100);
await page.keyboard.up('KeyW');
s = await page.evaluate(() => ({ total: game.totalDone(), rides: game.progress.seryozha.rides, pending: game.pendingFinale, finale: !!document.querySelector('.finale-layer'), mini: game.mini?.name }));
console.log('PASS ride counted as the 40th unit; finale awaits closing the drive', s.total === 41 && s.rides === 1 && s.pending === true && s.finale === false && s.mini === 'car');
await page.keyboard.press('Escape');
await page.waitForFunction(() => !game.mini);
await page.waitForFunction(() => Boolean(document.querySelector('.finale-layer')), null, { timeout: 4000 });
await page.waitForTimeout(700);
s = await page.evaluate(() => ({ total: game.totalDone(), stamp: document.querySelector('.finale-stamp').innerText.replace(/\s/g, ''), lead: document.querySelector('.finale-lead').innerText, finaleSeen: game.progress.finaleSeen, saved: JSON.parse(localStorage.getItem('lugovaya-save-v3')).seryozha }));
console.log('new finale:', { total: s.total, stamp: s.stamp, finaleSeen: s.finaleSeen, saved: s.saved, mentionsSeryozha: s.lead.includes('Сереж'), mentionsZhiguli: s.lead.includes('Жигул') });
console.log('PASS the ride opens the updated 41/41 finale', s.total === 41 && s.stamp === '41/41' && s.finaleSeen === true && s.saved?.rides === 1 && s.saved?.safeOpen === true && s.lead.includes('Сереж') && s.lead.includes('Жигул'));
await page.screenshot({ path: 'shots/finale-39.png' });
console.log('logs:', logs);
await browser.close();
