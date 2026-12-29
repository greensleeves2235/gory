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
  row: document.querySelector('#quest-list .quest[data-quest="gopnik"]')?.innerText.replace(/\n/g, ' | '),
  mode: game.world.gopnik.mode,
  names: game.world.gopnik.members.map((m) => m.name),
  originals: game.world.gopnik.members.map((m) => [m.slipperL.visible, m.slipperR.visible]),
  loose: game.world.gopnik.members.map((m) => m.loose.map((l) => l.visible)),
  total: game.totalDone(),
}));
check('daily plan now has 39 goals; gopnik crew of three is in the world with slippers on', s.count === '0 / 39' && s.row.includes('Навалять гопникам') && s.mode === 'idle' && s.names.join(',') === 'Витёк,Лёха,Толян' && s.originals.every((o) => o.every(Boolean)) && s.loose.every((l) => l.every((v) => !v)) && s.total === 0, JSON.stringify(s));

await page.evaluate(() => {
  const g = game;
  g.leader.pos.set(0, 0, -81.1);
  g.leader.yaw = Math.PI;
  g.leader.vx = g.leader.vz = 0;
  g.resetTrailAt(g.leader.pos.x, g.leader.pos.z, g.leader.yaw);
  g.snapFollowers();
  g.cam.yaw = 0;
  g.cam.dist = 7.4;
  g.cam.pitch = 0.22;
  g.snapCamera();
});
await page.waitForFunction(() => game.near?.id === 'gopnik', null, { timeout: 4000 });
await sleep(500);
s = await page.evaluate(() => ({ near: game.near?.id, prompt: document.getElementById('interact-prompt').innerText, marker: document.querySelector('.world-marker.kind-gopnik')?.innerText }));
check('gopnik prompt and marker at the House of Culture', s.near === 'gopnik' && s.prompt.includes('Гопники у ДК') && s.prompt.includes('тапки') && s.marker.includes('Гопники'), JSON.stringify(s));
await page.screenshot({ path: 'shots/gopnik-outside.png' });
await page.keyboard.press('KeyE');
await page.waitForFunction(() => game.mini?.name === 'gopnik', null, { timeout: 4000 });
await sleep(200);
await page.evaluate(() => { game.mini.attackWindow = 2.6; game.mini.openingWindow = 2.2; });
s = await page.evaluate(() => {
  const m = game.mini;
  return { phase: m.phase, active: m.active, name: document.getElementById('gp-name').textContent, hearts: m.hearts, pips: m.punchesLeft, charsHidden: game.characters.every((c) => !c.root.visible), fists: m.fistL.visible && m.fistR.visible, crewMode: game.world.gopnik.mode, callout: document.getElementById('gp-callout').innerText.replace(/\n/g, ' | '), punchDisabled: document.getElementById('gp-punch').disabled, dodgeDisabled: document.getElementById('gp-left').disabled };
});
check('fight starts: Витёк first, 3 hearts, 2 pips, fists shown', s.phase === 'attack' && s.active === 0 && s.name === 'Витёк' && s.hearts === 3 && s.pips === 2 && s.charsHidden && s.fists && s.crewMode === 'fight' && s.callout.includes('УКЛОНЯЙСЯ') && s.punchDisabled === true && s.dodgeDisabled === false, JSON.stringify(s));

// helper: deliberately take three hits to test defeat and retry
for (let hit = 0; hit < 3; hit++) {
  await page.waitForFunction(() => game.mini?.phase === 'attack' && game.mini.phaseT < 0.35, null, { timeout: 5000 });
  await page.evaluate(() => { const m = game.mini; m.tryDodge(-m.dodgeDir); });
  await page.waitForFunction(() => game.mini?.phase === 'hurt' || game.mini?.phase === 'done', null, { timeout: 2000 });
  if (hit < 2) await page.waitForFunction(() => game.mini?.phase === 'attack' && game.mini.phaseT < 0.35, null, { timeout: 5000 });
}
await page.waitForFunction(() => game.mini?.phase === 'done', null, { timeout: 5000 });
await sleep(350);
s = await page.evaluate(() => { const m = game.mini; return { hearts: m.hearts, done: m.progress.gopnik.done, wins: m.progress.gopnik.wins, total: game.totalDone(), summary: document.getElementById('gp-summary').innerText, layerDone: m.el.classList.contains('done'), fists: m.fistL.visible || m.fistR.visible, crewMode: game.world.gopnik.mode }; });
check('three missed dodges lose the fight without progress', s.hearts === 0 && s.done === false && s.wins === 0 && s.total === 0 && s.summary.includes('ПОЧТИ НАВАЛЯЛ') && !s.fists && s.layerDone, JSON.stringify(s));
await page.screenshot({ path: 'shots/gopnik-fail.png' });
await page.keyboard.press('KeyR');
await page.waitForFunction(() => game.mini?.phase === 'attack' && game.mini.active === 0, null, { timeout: 3000 });
await sleep(200);
await page.evaluate(() => { game.mini.attackWindow = 2.6; game.mini.openingWindow = 2.2; });
s = await page.evaluate(() => { const m = game.mini; return { hearts: m.hearts, pips: m.punchesLeft, active: m.active, name: document.getElementById('gp-name').textContent, summaryHidden: document.getElementById('gp-summary').hidden, doneClass: m.el.classList.contains('done'), crewMode: game.world.gopnik.mode, originals: m.members.map((x) => x.slipperL.visible && x.slipperR.visible), loose: m.members.every((x) => x.loose.every((l) => !l.visible)), fists: m.fistL.visible && m.fistR.visible }; });
check('R restarts the brawl with full hearts, slippers back on and a clean summary', s.hearts === 3 && s.pips === 2 && s.active === 0 && s.name === 'Витёк' && s.summaryHidden && !s.doneClass && s.crewMode === 'fight' && s.originals.every(Boolean) && s.loose && s.fists, JSON.stringify(s));

// --- real keyboard dodge and punch for the first exchange ------------------
await page.waitForFunction(() => game.mini?.phase === 'attack' && game.mini.phaseT < 0.4, null, { timeout: 5000 });
const dir = await page.evaluate(() => game.mini.dodgeDir);
await page.keyboard.press(dir < 0 ? 'KeyA' : 'KeyD');
await page.waitForFunction(() => game.mini?.phase === 'opening', null, { timeout: 2000 });
await sleep(150);
s = await page.evaluate(() => ({ phase: game.mini.phase, callout: document.getElementById('gp-callout').innerText.replace(/\n/g, ' | '), cls: document.getElementById('gp-callout').className, punchDisabled: document.getElementById('gp-punch').disabled, dodgeDisabled: document.getElementById('gp-left').disabled, hearts: game.mini.hearts }));
check('correct A/D dodge opens the gopnik for a counter-punch', s.phase === 'opening' && s.cls.includes('open') && s.callout.includes('ОН ОТКРЫЛСЯ') && s.punchDisabled === false && s.dodgeDisabled === true && s.hearts === 3, JSON.stringify(s));
await page.screenshot({ path: 'shots/gopnik-opening.png' });
await page.waitForFunction(() => game.mini?.phase === 'opening', null, { timeout: 1500 }).catch(() => {});
await page.keyboard.press('Space');
await page.waitForFunction(() => ['punch', 'defeatBeat'].includes(game.mini?.phase), null, { timeout: 2000 });
s = await page.evaluate(() => ({ phase: game.mini.phase, pips: game.mini.punchesLeft, name: document.getElementById('gp-name').textContent, hearts: game.mini.hearts }));
check('Space lands a counter-punch: one pip of наглость removed', s.pips === 1 && s.name === 'Витёк' && s.hearts === 3, JSON.stringify(s));

async function punchOnce() {
  await page.waitForFunction(() => game.mini?.phase === 'attack' && game.mini.phaseT < 0.4, null, { timeout: 6000 });
  await page.evaluate(() => { const m = game.mini; m.tryDodge(m.dodgeDir); if (m.phase === 'opening') m.tryPunch(); });
}
// second punch knocks Витёк's slippers off
await punchOnce();
await page.waitForFunction(() => game.mini?.phase === 'defeatBeat', null, { timeout: 3000 });
await sleep(260);
s = await page.evaluate(() => { const m = game.mini; return { phase: m.phase, active: m.active, callout: document.getElementById('gp-callout').innerText.replace(/\n/g, ' | '), originalsHidden: m.members[0].slipperL.visible === false && m.members[0].slipperR.visible === false, looseVisible: m.members[0].loose.every((l) => l.visible), flights: m.flights.length, hearts: m.hearts, defeated: m.members.map((x) => x.defeated) }; });
check('Витёк defeated: both blue slippers fly off, he is left in socks', s.phase === 'defeatBeat' && s.active === 0 && s.callout.includes('ТАПКИ СЛЕТЕЛИ') && s.callout.includes('Витёк') && s.originalsHidden && s.looseVisible && s.flights === 2 && s.defeated.join(',') === 'true,false,false', JSON.stringify(s));
await page.screenshot({ path: 'shots/gopnik-slippers.png' });
await page.waitForFunction(() => game.mini?.phase === 'attack' && game.mini.active === 1, null, { timeout: 5000 });
s = await page.evaluate(() => ({ active: game.mini.active, name: document.getElementById('gp-name').textContent, pips: game.mini.punchesLeft, hearts: game.mini.hearts, oldSlippersGone: game.mini.members[0].loose.every((l) => l.visible) }));
check('next opponent is Лёха; hearts and his 2 pips are ready', s.active === 1 && s.name === 'Лёха' && s.pips === 2 && s.hearts === 3 && s.oldSlippersGone, JSON.stringify(s));

// finish Лёха with two more punches
await punchOnce();
await page.waitForFunction(() => game.mini?.phase === 'attack' && game.mini.active === 1, null, { timeout: 5000 });
await punchOnce();
await page.waitForFunction(() => game.mini?.phase === 'defeatBeat' && game.mini.active === 1, null, { timeout: 3000 });
s = await page.evaluate(() => ({ callout: document.getElementById('gp-callout').innerText.replace(/\n/g, ' | '), loose: game.mini.members[1].loose.every((l) => l.visible), originalsHidden: !game.mini.members[1].slipperL.visible && !game.mini.members[1].slipperR.visible }));
check('Лёха follows Витёк: his slippers are off too', s.callout.includes('ТАПКИ СЛЕТЕЛИ') && s.callout.includes('Лёха') && s.loose && s.originalsHidden, JSON.stringify(s));
await sleep(350);
await page.screenshot({ path: 'shots/gopnik-slippers-2.png' });
await page.waitForFunction(() => game.mini?.phase === 'attack' && game.mini.active === 2, null, { timeout: 5000 });
s = await page.evaluate(() => ({ name: document.getElementById('gp-name').textContent, active: game.mini.active, hearts: game.mini.hearts, leaderRedSlippers: game.mini.members[2].slipperL.visible && game.mini.members[2].slipperR.visible }));
check('Толян — the leader in red slippers — steps up last', s.name === 'Толян' && s.active === 2 && s.hearts === 3 && s.leaderRedSlippers, JSON.stringify(s));
await page.screenshot({ path: 'shots/gopnik-tolyan.png' });

await punchOnce();
await page.waitForFunction(() => game.mini?.phase === 'attack' && game.mini.active === 2, null, { timeout: 5000 });
await punchOnce();
await page.waitForFunction(() => game.mini?.phase === 'defeatBeat' && game.mini.active === 2, null, { timeout: 3000 });
await sleep(300);
await page.screenshot({ path: 'shots/gopnik-tolyan-slippers.png' });
await page.waitForFunction(() => game.mini?.phase === 'done', null, { timeout: 6000 });
await sleep(450);
s = await page.evaluate(() => {
  const m = game.mini;
  return { phase: m.phase, done: game.progress.gopnik.done, wins: game.progress.gopnik.wins, vibe: game.progress.vibe, total: game.totalDone(), quest: document.getElementById('quest-count').textContent.trim(), rowClass: document.querySelector('#quest-list .quest[data-quest="gopnik"]')?.className, defeated: m.members.map((x) => x.defeated), originalsHidden: m.members.every((x) => !x.slipperL.visible && !x.slipperR.visible), looseVisible: m.members.every((x) => x.loose.every((l) => l.visible)), crewMode: game.world.gopnik.mode, summary: document.getElementById('gp-summary').innerText, summaryHidden: document.getElementById('gp-summary').hidden };
});
check('all three gopniks defeated: victory, all six slippers off, goal counted', s.phase === 'done' && s.done === true && s.wins === 1 && s.vibe === 220 && s.total === 1 && s.quest === '1 / 39' && s.rowClass.includes('done') && s.defeated.every(Boolean) && s.originalsHidden && s.looseVisible && s.crewMode === 'defeated' && s.summary.includes('ТАПКИ СЛЕТЕЛИ') && s.summaryHidden === false, JSON.stringify(s));
await page.screenshot({ path: 'shots/gopnik-summary.png' });

// Space closes the summary; defeated crew with slippers on the asphalt remains
await page.keyboard.press('Space');
await page.waitForFunction(() => !game.mini);
await sleep(500);
s = await page.evaluate(() => ({ state: game.state, mode: game.world.gopnik.mode, originalsHidden: game.world.gopnik.members.every((x) => !x.slipperL.visible && !x.slipperR.visible), looseVisible: game.world.gopnik.members.every((x) => x.loose.every((l) => l.visible)), prompt: document.getElementById('interact-prompt').innerText, tox: document.getElementById('toast-root').innerText }));
check('after closing the summary the crew stays defeated and prompts a rematch', s.state === 'playing' && s.mode === 'defeated' && s.originalsHidden && s.looseVisible && s.prompt.includes('Тапки уже слетели'), JSON.stringify(s));
await page.screenshot({ path: 'shots/gopnik-after.png' });

await page.keyboard.press('KeyE');
await page.waitForFunction(() => game.mini?.name === 'gopnik');
await sleep(250);
s = await page.evaluate(() => { const m = game.mini; return { mode: game.world.gopnik.mode, active: m.active, hearts: m.hearts, name: document.getElementById('gp-name').textContent, originals: m.members.every((x) => x.slipperL.visible && x.slipperR.visible), loose: m.members.every((x) => x.loose.every((l) => !l.visible)), wins: game.progress.gopnik.wins }; });
check('rematch restores slippers and starts a fresh brawl', s.mode === 'fight' && s.active === 0 && s.hearts === 3 && s.name === 'Витёк' && s.originals && s.loose && s.wins === 1, JSON.stringify(s));
await page.keyboard.press('Escape');
await page.waitForFunction(() => !game.mini);
await sleep(300);
s = await page.evaluate(() => ({ mode: game.world.gopnik.mode, originalsHidden: game.world.gopnik.members.every((x) => !x.slipperL.visible && !x.slipperR.visible), looseVisible: game.world.gopnik.members.every((x) => x.loose.every((l) => l.visible)), state: game.state }));
check('leaving mid-rematch returns the won defeated-crew view', s.state === 'playing' && s.mode === 'defeated' && s.originalsHidden && s.looseVisible, JSON.stringify(s));

// save / reload
await page.reload({ waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => !!window.game);
await sleep(600);
await page.click('#start-btn');
await sleep(900);
s = await page.evaluate(() => ({ state: game.state, done: game.progress.gopnik.done, wins: game.progress.gopnik.wins, total: game.totalDone(), quest: document.getElementById('quest-count').textContent.trim(), mode: game.world.gopnik.mode, originalsHidden: game.world.gopnik.members.every((x) => !x.slipperL.visible && !x.slipperR.visible), looseVisible: game.world.gopnik.members.every((x) => x.loose.every((l) => l.visible)), saved: JSON.parse(localStorage.getItem('lugovaya-save-v3')).gopnik }));
check('gopnik fight and defeated crew are saved and restored after reload', s.state === 'playing' && s.done === true && s.wins === 1 && s.total === 1 && s.quest === '1 / 39' && s.mode === 'defeated' && s.originalsHidden && s.looseVisible && s.saved?.done === true, JSON.stringify(s));
console.log('LOGS', JSON.stringify(logs));
await browser.close();
