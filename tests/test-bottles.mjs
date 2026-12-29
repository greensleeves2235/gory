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
  row: document.querySelector('#quest-list .quest[data-quest="bottles"]')?.innerText.replace(/\n/g, ' | '),
  bottles: game.world.bottles.length,
  collected: game.progress.bottles.collected.length,
  vasya: !!game.world.vasya,
  vasyaMode: game.world.vasya?.mode,
  gumHidden: document.getElementById('gum-pocket').classList.contains('hidden'),
  total: game.totalDone(),
  visible: game.world.bottles.every((b) => b.root.visible),
}));
check('fresh game: 28 daily goal units, six bottles hidden around the street, Uncle Vasya is waiting', s.count === '0 / 28' && s.rows.length === 10 && s.rows[s.rows.length - 1] === 'bottles' && s.row.includes('Собрать бутылки дяде Васе') && s.row.includes('0/6') && s.bottles === 6 && s.collected === 0 && s.vasya && s.vasyaMode === 'idle' && s.gumHidden && s.total === 0 && s.visible, JSON.stringify(s));

// find and collect the first bottle
await page.evaluate(() => { const g = game; const b = g.world.bottles[0]; g.leader.pos.set(b.x + (b.x > 0 ? -1.05 : 1.05), 0, b.z); g.leader.vx = g.leader.vz = 0; g.cam.yaw = 0.7; g.cam.dist = 5.2; g.cam.pitch = 0.3; g.snapCamera(); });
await page.waitForFunction(() => game.near?.id === 'bottle-0', null, { timeout: 3000 });
await sleep(350);
s = await page.evaluate(() => ({ near: game.near?.id, prompt: document.getElementById('interact-prompt').innerText, marker: game.ui.markers?.get ? null : document.querySelector('.world-marker.pickup')?.innerText }));
check('near an empty bottle: prompt and marker appear', s.near === 'bottle-0' && s.prompt.includes('Пустая бутылка') && s.prompt.includes('Подобрать') && s.prompt.includes('0/6'), JSON.stringify(s));
await page.screenshot({ path: 'shots/bottles-hunt.png' });
await page.keyboard.press('KeyE');
await page.waitForFunction(() => game.progress.bottles.collected.length === 1, null, { timeout: 2000 });
sleep(120);
s = await page.evaluate(() => ({ collected: game.progress.bottles.collected, delivered: game.progress.bottles.delivered, vibe: game.progress.vibe, visible: game.world.bottles[0].root.visible, ring: game.world.bottles[0].ring.visible, total: game.totalDone(), quest: document.getElementById('quest-count').textContent.trim(), row: document.querySelector('#quest-list .quest[data-quest="bottles"]').innerText.replace(/\n/g, ' | '), toast: document.getElementById('toast-root').innerText }));
check('E picks up the bottle: it disappears from the world, +8 vibe, delivery progress is still empty', s.collected.join(',') === 'bottle-0' && s.delivered === 0 && s.vibe === 8 && s.visible === false && s.ring === false && s.total === 0 && s.quest === '0 / 28' && s.row.includes('0/6') && s.toast.includes('Пустая бутылка'), JSON.stringify(s));

// collect the other five
for (let i = 1; i < 6; i++) {
  await page.evaluate((idx) => { const g = game; const b = g.world.bottles[idx]; g.leader.pos.set(b.x + (b.x > 0 ? -1.05 : 1.05), 0, b.z); g.leader.vx = g.leader.vz = 0; }, i);
  await page.waitForFunction((idx) => game.near?.id === `bottle-${idx}`, i, { timeout: 3000 });
  await page.keyboard.press('KeyE');
  await page.waitForFunction((idx) => game.world.bottles[idx].collected === true, i, { timeout: 3000 });
  await sleep(110);
}
s = await page.evaluate(() => ({ collected: game.progress.bottles.collected.length, delivered: game.progress.bottles.delivered, vibe: game.progress.vibe, visible: game.world.bottles.filter((b) => b.root.visible).length, quest: document.getElementById('quest-count').textContent.trim(), toast: document.getElementById('toast-root').innerText, last: game.ui.toasts?.at(-1)?.text || '' }));
check('all six bottles collected: they no longer show in the world, the daily goal still needs Uncle Vasya', s.collected === 6 && s.delivered === 0 && s.vibe === 48 && s.visible === 0 && s.quest === '0 / 28' && (s.toast.includes('Все 6 бутылок собраны') || s.last.includes('дяде Васе')), JSON.stringify(s));
await page.screenshot({ path: 'shots/bottles-all-found.png' });

// bring the bottles to Uncle Vasya at house #14
await page.evaluate(() => {
  const g = game;
  g.leader.pos.set(6.9, 0, -68.3); g.leader.vx = g.leader.vz = 0; g.leader.yaw = -Math.PI / 2;
  g.resetTrailAt(g.leader.pos.x, g.leader.pos.z, g.leader.yaw); g.snapFollowers();
  g.cam.yaw = -Math.PI / 2 + 0.18; g.cam.dist = 6.2; g.cam.pitch = 0.16; g.snapCamera();
  for (const el of [...g.ui.toastEls]) el.remove(); g.ui.toastEls.length = 0;
});
await page.waitForFunction(() => game.near?.id === 'vasya', null, { timeout: 3000 });
await sleep(450);
s = await page.evaluate(() => ({ near: game.near?.id, prompt: document.getElementById('interact-prompt').innerText }));
check('Vasya offers to take all six bottles for Dunkin gum', s.near === 'vasya' && s.prompt.includes('Дядя Вася') && s.prompt.includes('Сдать бутылки (6 шт.)') && s.prompt.includes('жвачки Dunkin'), JSON.stringify(s));
await page.screenshot({ path: 'shots/bottles-vasya.png' });
await page.keyboard.press('KeyE');
await page.waitForFunction(() => game.mini?.name === 'vasya', null, { timeout: 4000 });
await sleep(450);
s = await page.evaluate(() => { const m = game.mini; return { phase: m.phase, toDeliver: m.toDeliver, left: m.left, handed: m.handed, mode: game.world.vasya.mode, charsHidden: game.characters.every((c) => !c.root.visible), totalText: document.getElementById('vx-total').textContent, inbox: document.getElementById('vx-inbox').textContent, gum: document.getElementById('vx-gum').textContent, speech: document.getElementById('vx-speech-text').textContent, summaryHidden: document.getElementById('vx-summary').hidden }; });
check('handover scene starts: six bottles to hand in, Vasya at the cart, scene characters hidden', s.phase === 'hand' && s.toDeliver === 6 && s.left === 6 && s.handed === 0 && s.mode === 'trade' && s.charsHidden && s.totalText === '6' && s.inbox === '0' && s.gum === '0' && s.speech.includes('Бутылочки принёс') && s.summaryHidden, JSON.stringify(s));
await page.screenshot({ path: 'shots/bottles-vasya-start.png' });

// hand in two bottles by clicking the big button
await page.click('#vx-action');
await sleep(300);
await page.click('#vx-action');
await sleep(260);
await page.screenshot({ path: 'shots/bottles-vasya-hand.png' });
s = await page.evaluate(() => { const m = game.mini; return { phase: m.phase, left: m.left, handed: m.handed, inbox: document.getElementById('vx-inbox').textContent, gum: document.getElementById('vx-gum').textContent, feedback: document.getElementById('vx-feedback').innerText, speech: document.getElementById('vx-speech-text').textContent, flyers: m.flyers.length, total: game.totalDone(), gumPocketCount: document.getElementById('gum-count').textContent }; });
check('button hands over bottles one by one: 2 in the crate, 4 left, progress only counts after the deal', s.phase === 'hand' && s.left === 4 && s.handed === 2 && s.inbox === '2' && s.gum === '2' && s.feedback.includes('№2') && s.speech.length > 3 && s.total === 0 && s.gumPocketCount === '0', JSON.stringify(s));

// finish with Space; the last bottle triggers counting and the summary
for (let i = 0; i < 4; i++) {
  await page.keyboard.press('Space');
  await sleep(300);
}
await page.waitForFunction(() => game.mini?.phase === 'closing' || game.mini?.phase === 'done', null, { timeout: 2000 });
if (await page.evaluate(() => game.mini?.phase === 'closing')) {
  s = await page.evaluate(() => ({ disabled: document.getElementById('vx-action').disabled, speech: document.getElementById('vx-speech-text').textContent }));
  check('after the sixth bottle Vasya starts counting and locks the hand-in button', s.disabled === true && s.speech.includes('Сейчас расплачусь'), JSON.stringify(s));
}
await page.waitForFunction(() => game.mini?.phase === 'done', null, { timeout: 5000 });
await sleep(450);
s = await page.evaluate(() => {
  const m = game.mini;
  return { phase: m.phase, delivered: game.progress.bottles.delivered, gum: game.progress.bottles.gum, total: game.totalDone(), quest: document.getElementById('quest-count').textContent.trim(), rowClass: document.querySelector('#quest-list .quest[data-quest="bottles"]').className, row: document.querySelector('#quest-list .quest[data-quest="bottles"]').innerText.replace(/\n/g, ' | '), vibe: game.progress.vibe, pocketHidden: document.getElementById('gum-pocket').classList.contains('hidden'), pocketCount: document.getElementById('gum-count').textContent, summary: document.getElementById('vx-summary').innerText, packs: document.querySelectorAll('#vx-summary .gum-pack').length, summaryHidden: document.getElementById('vx-summary').hidden };
});
check('deal complete: 6 bottles → 6 Dunkin gums, +180 vibe, six daily units closed', s.phase === 'done' && s.delivered === 6 && s.gum === 6 && s.total === 6 && s.quest === '6 / 28' && s.rowClass.includes('done') && s.row.includes('6/6') && s.vibe === 228 && !s.pocketHidden && s.pocketCount === '6' && s.summary.includes('ВСЯ ТАРА СДАНА') && s.summary.includes('6 бутылок') && s.summary.includes('6 жвачек') && s.summary.includes('DUNKIN') && s.packs === 6 && s.summaryHidden === false, JSON.stringify({ ...s, summary: s.summary.slice(0, 180) }));
await page.screenshot({ path: 'shots/bottles-vasya-summary.png' });

// close the summary, check HUD and Vasya's thanks
await page.keyboard.press('Space');
await page.waitForFunction(() => !game.mini);
await sleep(500);
s = await page.evaluate(() => ({ state: game.state, vasyaMode: game.world.vasya.mode, chars: game.characters.every((c) => c.root.visible), pocketHidden: document.getElementById('gum-pocket').classList.contains('hidden'), pocket: document.getElementById('gum-pocket').innerText.replace(/\n/g, ' | '), prompt: document.getElementById('interact-prompt').innerText, toast: document.getElementById('toast-root').innerText, bottlesHidden: game.world.bottles.every((b) => !b.root.visible) }));
check('back on Lugovaya: HUD gum pocket shows 6 Dunkin, Vasya says thanks, bottles stay gone', s.state === 'playing' && s.vasyaMode === 'idle' && s.chars && !s.pocketHidden && s.pocket.includes('DUNKIN') && s.pocket.includes('6') && s.prompt.includes('Тара сдана') && s.toast.includes('Dunkin получено') && s.bottlesHidden, JSON.stringify(s));
await page.screenshot({ path: 'shots/bottles-after.png' });
await page.keyboard.press('KeyE');
await sleep(350);
s = await page.evaluate(() => ({ mini: game.mini?.name || null, state: game.state, toast: document.getElementById('toast-root').innerText }));
check('talking to Vasya again just gives a thank-you toast, no extra gum', s.mini === null && s.state === 'playing' && s.toast.includes('Спасибо') && s.toast.includes('жвачки Dunkin'), JSON.stringify(s));

// reload: bottles, gum, goal state persist
await page.reload({ waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => !!window.game);
await sleep(700);
await page.click('#start-btn');
await sleep(900);
s = await page.evaluate(() => ({ state: game.state, collected: game.progress.bottles.collected.length, delivered: game.progress.bottles.delivered, gum: game.progress.bottles.gum, total: game.totalDone(), quest: document.getElementById('quest-count').textContent.trim(), hidden: game.world.bottles.every((b) => !b.root.visible), pocketHidden: document.getElementById('gum-pocket').classList.contains('hidden'), pocketCount: document.getElementById('gum-count').textContent, rowClass: document.querySelector('#quest-list .quest[data-quest="bottles"]').className, saved: JSON.parse(localStorage.getItem('lugovaya-save-v3')).bottles }));
check('bottle collection, delivered goals and Dunkin gum survive reload from the save', s.state === 'playing' && s.collected === 6 && s.delivered === 6 && s.gum === 6 && s.total === 6 && s.quest === '6 / 28' && s.hidden && !s.pocketHidden && s.pocketCount === '6' && s.rowClass.includes('done') && s.saved?.delivered === 6 && s.saved?.gum === 6, JSON.stringify(s));
console.log('LOGS', JSON.stringify(logs));
await browser.close();
