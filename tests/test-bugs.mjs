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
  row: document.querySelector('#quest-list .quest[data-quest="bugHunt"]')?.innerText.replace(/\n/g, ' | '),
  stump: !!game.world.bugStump,
  total: game.totalDone(),
  bugHunt: game.progress.bugHunt,
  charsVisible: game.characters.every((c) => c.root.visible),
}));
check('fresh game: 38 daily goal units, old bug stump waiting on the left shoulder', s.count === '0 / 38' && s.rows.length === 11 && s.rows[s.rows.length - 1] === 'bugHunt' && s.row.includes('Выжечь лупой 10 жуков') && s.row.includes('0/10') && s.stump && s.total === 0 && s.bugHunt.done === false && s.charsVisible, JSON.stringify(s));

await page.evaluate(() => {
  const g = game;
  g.leader.pos.set(-6.55, 0, -41.6); g.leader.vx = g.leader.vz = 0; g.leader.yaw = Math.PI / 2;
  g.resetTrailAt(g.leader.pos.x, g.leader.pos.z, g.leader.yaw); g.snapFollowers();
  g.cam.yaw = Math.PI / 2 - 0.15; g.cam.dist = 6.2; g.cam.pitch = 0.2; g.snapCamera();
});
await page.waitForFunction(() => game.near?.id === 'bugs', null, { timeout: 4000 });
await sleep(450);
s = await page.evaluate(() => ({ near: game.near?.id, prompt: document.getElementById('interact-prompt').innerText }));
check('near the old stump: prompt offers the magnifying-glass hunt', s.near === 'bugs' && s.prompt.includes('Старый пень') && s.prompt.includes('выжечь 10 муравьёв и жуков за 45 секунд'), JSON.stringify(s));
await page.screenshot({ path: 'shots/bugs-outside.png' });
await page.keyboard.press('KeyE');
await page.waitForFunction(() => game.mini?.name === 'bugs', null, { timeout: 4000 });
await sleep(220);
s = await page.evaluate(() => { const m = game.mini; return { phase: m.phase, burned: m.burned, timeLeft: m.timeLeft, timeLimit: m.timeLimit, bugs: m.bugs.map((b) => b.kind), lens: m.lens.visible, charsHidden: game.characters.every((c) => !c.root.visible), btn: !document.getElementById('st-heat').disabled, timeText: document.getElementById('st-time').textContent, zone: !!document.querySelector('.st-zone'), totalText: document.getElementById('st-burned').textContent }; });
check('hunt begins: 6 crawling bugs (ants + beetles), 45 seconds, lens and heat button ready', s.phase === 'hunt' && s.burned === 0 && s.timeLimit === 45 && s.timeLeft > 41 && s.bugs.length === 6 && s.bugs.includes('ant') && s.bugs.includes('beetle') && s.lens && s.charsHidden && s.btn && /^0:4[0-5]$/.test(s.timeText) && s.zone && s.totalText === '0', JSON.stringify(s));
await page.screenshot({ path: 'shots/bugs-start.png' });

// real mouse move: the lens should follow the pointer and land on a bug
const target = await page.evaluate(() => {
  const m = game.mini;
  const idx = m.bugs.findIndex((b) => b.kind === 'ant');
  const b = m.bugs[idx];
  const p = b.group.position.clone().project(game.camera);
  return { idx, x: (p.x + 1) / 2 * window.innerWidth, y: (1 - p.y) / 2 * window.innerHeight };
});
await page.mouse.move(target.x, target.y);
await sleep(120);
s = await page.evaluate((idx) => { const m = game.mini; const b = m.bugs[idx]; return { dist: Math.hypot(m.aim.x - b.x, m.aim.y - b.z), aim: [m.aim.x, m.aim.y], bug: [b.x, b.z] }; }, target.idx);
check('mouse pointer moves the magnifying glass onto a chosen bug', s.dist < 0.14, JSON.stringify(s));

// hold left mouse button on the stump: a beam starts heating the bug
await page.mouse.down();
await sleep(300);
s = await page.evaluate((idx) => { const m = game.mini; const b = m.bugs[idx]; return { drag: m.input.drag, heat: Math.max(...m.bugs.map((x) => x.heat)), hotClass: document.getElementById('st-heat').classList.contains('held'), burned: m.burned }; }, target.idx);
await page.mouse.up();
await sleep(120);
const afterUp = await page.evaluate(() => ({ drag: game.mini?.input.drag, btn: game.mini?.input.button }));
check('holding LMB focuses the sunbeam: bug heats up and glows; release stops the beam', s.drag === true && s.heat > 0.18 && s.hotClass === true && afterUp.drag === false && afterUp.btn === false, JSON.stringify({ ...s, afterUp }));

// keyboard D steers the lens
const aimBefore = await page.evaluate(() => ({ x: game.mini.aim.x, y: game.mini.aim.y }));
await page.keyboard.down('KeyD');
await sleep(260);
await page.keyboard.up('KeyD');
s = await page.evaluate((a) => ({ dx: game.mini.aim.x - a.x, dy: game.mini.aim.y - a.y, moved: Math.hypot(game.mini.aim.x - a.x, game.mini.aim.y - a.y) }), aimBefore);
check('keyboard D steers the lens across the stump', s.moved > 0.1, JSON.stringify(s));

// hold the on-screen heat button without burning anything
const heatBox = await page.locator('#st-heat').boundingBox();
await page.mouse.move(heatBox.x + heatBox.width / 2, heatBox.y + heatBox.height / 2);
await page.mouse.down();
await sleep(130);
s = await page.evaluate(() => ({ btn: game.mini.input.button, drag: game.mini.input.drag, held: document.getElementById('st-heat').classList.contains('held') }));
await page.mouse.up();
await sleep(120);
const buttonUp = await page.evaluate(() => ({ btn: game.mini.input.button, held: document.getElementById('st-heat').classList.contains('held') }));
check('holding the big button heats, releasing cools', s.btn === true && s.drag === false && s.held === true && buttonUp.btn === false && buttonUp.held === false, JSON.stringify({ ...s, buttonUp }));

// lose on the clock, then retry with R
await page.evaluate(() => { game.mini.timeLeft = 0.12; });
await page.waitForFunction(() => game.mini?.phase === 'done', null, { timeout: 3000 });
await sleep(350);
s = await page.evaluate(() => ({ won: game.mini.won, burned: game.mini.burned, done: game.progress.bugHunt.done, total: game.totalDone(), quest: document.getElementById('quest-count').textContent.trim(), summary: document.getElementById('st-summary').innerText, layerDone: game.mini.el.classList.contains('done'), lens: game.mini.lens.visible }));
check('time runs out: defeat, no daily progress, lens hidden', s.won === false && s.done === false && s.total === 0 && s.quest === '0 / 38' && s.summary.includes('СОЛНЦЕ СПРЯТАЛОСЬ') && s.layerDone && !s.lens, JSON.stringify({ ...s, summary: s.summary.slice(0, 160) }));
await page.screenshot({ path: 'shots/bugs-fail.png' });
await page.keyboard.press('KeyR');
await page.waitForFunction(() => game.mini?.phase === 'hunt' && game.mini.burned === 0, null, { timeout: 3000 });
await sleep(250);
s = await page.evaluate(() => ({ phase: game.mini.phase, burned: game.mini.burned, timeLeft: game.mini.timeLeft, bugs: game.mini.bugs.length, summaryHidden: document.getElementById('st-summary').hidden, doneClass: game.mini.el.classList.contains('done'), lens: game.mini.lens.visible, input: game.mini.input }));
check('R retries instantly: fresh timer, zero burned, six bugs and the lens back', s.phase === 'hunt' && s.burned === 0 && s.timeLeft > 42 && s.bugs === 6 && s.summaryHidden && !s.doneClass && s.lens && !s.input.key && !s.input.drag && !s.input.button, JSON.stringify(s));

// burn all ten: the lens tracks the nearest bug and Space holds the beam
let midShot = false;
for (let guard = 0; guard < 340; guard++) {
  const st = await page.evaluate(() => { const m = game.mini; if (!m) return null; if (m.phase === 'hunt' && m.bugs.length) { const b = m.bugs.find((x) => x.heat > 0) || m.bugs[0]; m.setAim(b.x, b.z); m.input.key = true; } return { phase: m.phase, burned: m.burned }; });
  if (!st || st.phase === 'done' || st.burned >= 10) break;
  if (!midShot && st.burned >= 4) { midShot = true; await page.screenshot({ path: 'shots/bugs-mid.png' }); }
  await sleep(65);
}
await page.waitForFunction(() => game.mini?.phase === 'done', null, { timeout: 7000 });
await sleep(450);
s = await page.evaluate(() => { const m = game.mini; const p = game.progress.bugHunt; return { phase: m.phase, won: m.won, burned: m.burned, timeLeft: m.timeLeft, done: p.done, wins: p.wins, best: p.best, total: game.totalDone(), quest: document.getElementById('quest-count').textContent.trim(), rowClass: document.querySelector('#quest-list .quest[data-quest="bugHunt"]').className, row: document.querySelector('#quest-list .quest[data-quest="bugHunt"]').innerText.replace(/\n/g, ' | '), summary: document.getElementById('st-summary').innerText, summaryHidden: document.getElementById('st-summary').hidden, vibe: game.progress.vibe, toast: document.getElementById('toast-root').innerText, lens: m.lens.visible }; });
check('ten bugs burnt: victory, +200 vibe, ten daily units closed, summary and toast', s.phase === 'done' && s.won === true && s.burned === 10 && s.timeLeft > 0 && s.done === true && s.wins === 1 && s.best === 10 && s.total === 10 && s.quest === '10 / 38' && s.rowClass.includes('done') && s.row.includes('10/10') && s.summary.includes('ДЕСЯТЬ ВЫЖЖЕНЫ') && s.summaryHidden === false && s.vibe === 200 && s.toast.includes('Десять жуков — дымок') && !s.lens, JSON.stringify({ ...s, summary: s.summary.slice(0, 180) }));
await page.screenshot({ path: 'shots/bugs-summary.png' });

// close the summary and inspect the world
await page.keyboard.press('Space');
await page.waitForFunction(() => !game.mini);
await sleep(500);
s = await page.evaluate(() => ({ state: game.state, chars: game.characters.every((c) => c.root.visible), prompt: document.getElementById('interact-prompt').innerText, rowClass: document.querySelector('#quest-list .quest[data-quest="bugHunt"]').className, quest: document.getElementById('quest-count').textContent.trim(), toast: document.getElementById('toast-root').innerText }));
check('back on Lugovaya: characters restored, prompt and daily row show the hunt is done', s.state === 'playing' && s.chars && s.prompt.includes('Жуки уже выжжены') && s.rowClass.includes('done') && s.quest === '10 / 38' && s.toast.includes('Десять жуков — дымок'), JSON.stringify(s));
await page.screenshot({ path: 'shots/bugs-after.png' });

// replay works, Esc leaves without losing progress
await page.keyboard.press('KeyE');
await page.waitForFunction(() => game.mini?.name === 'bugs');
await sleep(250);
s = await page.evaluate(() => ({ burned: game.mini.burned, phase: game.mini.phase, bugs: game.mini.bugs.length, lens: game.mini.lens.visible }));
check('second hunt starts fresh after victory', s.phase === 'hunt' && s.burned === 0 && s.bugs === 6 && s.lens, JSON.stringify(s));
await page.keyboard.press('Escape');
await page.waitForFunction(() => !game.mini);
await sleep(250);
s = await page.evaluate(() => ({ state: game.state, chars: game.characters.every((c) => c.root.visible), done: game.progress.bugHunt.done, wins: game.progress.bugHunt.wins }));
check('Esc leaves the replay; progress is intact and characters are back', s.state === 'playing' && s.chars && s.done === true && s.wins === 1, JSON.stringify(s));

// reload: saved bug-hunt progress comes back
await page.reload({ waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => !!window.game);
await sleep(700);
await page.click('#start-btn');
await sleep(900);
s = await page.evaluate(() => ({ state: game.state, done: game.progress.bugHunt.done, wins: game.progress.bugHunt.wins, best: game.progress.bugHunt.best, total: game.totalDone(), quest: document.getElementById('quest-count').textContent.trim(), rowClass: document.querySelector('#quest-list .quest[data-quest="bugHunt"]').className, saved: JSON.parse(localStorage.getItem('lugovaya-save-v3')).bugHunt }));
check('bug-hunt victory, best score and daily goals survive reload', s.state === 'playing' && s.done === true && s.wins === 1 && s.best === 10 && s.total === 10 && s.quest === '10 / 38' && s.rowClass.includes('done') && s.saved?.done === true && s.saved?.best === 10, JSON.stringify(s));
console.log('LOGS', JSON.stringify(logs));
await browser.close();
