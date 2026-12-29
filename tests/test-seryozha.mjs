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
async function teleport(x, z, yaw = 0, dist = 5.8, pitch = 0.2) {
  await page.evaluate(([x, z, yaw, dist, pitch]) => { const g = game; g.leader.pos.set(x, 0, z); g.leader.vx = g.leader.vz = 0; g.leader.yaw = yaw; g.cam.yaw = yaw; g.cam.dist = dist; g.cam.pitch = pitch; g.snapCamera(); }, [x, z, yaw, dist, pitch]);
}
async function clearToasts() {
  await page.evaluate(() => { for (const el of [...game.ui.toastEls]) el.remove(); game.ui.toastEls.length = 0; });
}
async function readDialog() {
  const lines = [];
  for (let i = 0; i < 12; i++) {
    const info = await page.evaluate(() => ({ text: document.getElementById('sr-text')?.textContent || '', mini: game.mini?.name || null }));
    if (!info.mini) break;
    lines.push(info.text);
    await page.keyboard.press('Space');
    await sleep(240);
    if (!(await page.evaluate(() => !!game.mini))) break;
  }
  return lines;
}
await page.goto(URL, { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => !!window.game);
await sleep(700);
await page.click('#start-btn');
await sleep(900);
await clearToasts();
let s = await page.evaluate(() => ({
  count: document.getElementById('quest-count').textContent.trim(),
  rows: game.ui.getGoalRows().map((r) => r.key),
  row: document.querySelector('#quest-list .quest[data-quest="seryozha"]')?.innerText.replace(/\n/g, ' | '),
  sr: game.progress.seryozha,
  parts: game.world.parts.map((p) => ({ active: p.active, visible: p.root.visible })),
  safeOpen: game.world.safe.open,
  carPos: game.world.car.position.toArray().map((v) => +v.toFixed(2)),
  total: game.totalDone(),
}));
check('fresh game: 39 daily goal units, Seryozha, safe, hidden parts and parked car exist', s.count === '0 / 39' && s.rows.length === 12 && s.rows[s.rows.length - 1] === 'seryozha' && s.row.includes('Прокатиться на «Жигулях»') && s.row.includes('0/1') && s.sr.met === false && s.sr.parts.length === 0 && s.parts.every((p) => !p.active && !p.visible) && s.safeOpen === false && s.carPos.join(',') === '-8.05,0,61.8' && s.total === 0, JSON.stringify(s));

// before getting the task, the parts cannot be picked up
await teleport(-8.6, 50.9, Math.PI / 2 - 0.2, 5.2, 0.22);
await sleep(350);
s = await page.evaluate(() => ({ near: game.near?.id || null, prompt: document.getElementById('interact-prompt').innerText }));
check('before talking to Seryozha the hidden still part is not interactable', s.near !== 'part-0' && !s.prompt.includes('Крышка'), JSON.stringify(s));

// locked safe and locked car give explanatory toasts
await teleport(7.0, 58.6, -Math.PI / 2 - 0.05, 5.2, 0.15);
await page.waitForFunction(() => game.near?.id === 'safe', null, { timeout: 3000 });
s = await page.evaluate(() => ({ prompt: document.getElementById('interact-prompt').innerText }));
check('locked safe explains where the code comes from', s.prompt.includes('Сейф дяди Сережи') && s.prompt.includes('код даст дядя Сережа'), JSON.stringify(s));
await clearToasts();
await page.keyboard.press('KeyE');
await sleep(250);
s = await page.evaluate(() => ({ mini: game.mini?.name || null, toast: document.getElementById('toast-root').innerText }));
check('safe does not open before all parts and the code', s.mini === null && s.toast.includes('Сейф заперт'), JSON.stringify(s));
await teleport(-5.9, 61.8, Math.PI, 5.8, 0.16);
await page.waitForFunction(() => game.near?.id === 'car', null, { timeout: 3000 });
s = await page.evaluate(() => ({ prompt: document.getElementById('interact-prompt').innerText }));
check('locked car says keys are in the safe', s.prompt.includes('Машина дяди Сережи') && s.prompt.includes('ключи') && s.prompt.includes('сейфе'), JSON.stringify(s));
await clearToasts();
await page.keyboard.press('KeyE');
await sleep(250);
s = await page.evaluate(() => ({ mini: game.mini?.name || null, toast: document.getElementById('toast-root').innerText }));
check('car cannot be driven without keys', s.mini === null && s.toast.includes('Машина заперта'), JSON.stringify(s));

// first conversation with Seryozha: receive the task, hear all four catchphrases
await teleport(-6.55, 20.2, Math.PI / 2 - 0.05, 6.0, 0.16);
await page.waitForFunction(() => game.near?.id === 'seryozha', null, { timeout: 3000 });
await sleep(350);
s = await page.evaluate(() => ({ prompt: document.getElementById('interact-prompt').innerText }));
check('Seryozha is waiting at the bench and offers a task', s.prompt.includes('Дядя Сережа') && s.prompt.includes('у дяди Сережи есть задание'), JSON.stringify(s));
await page.screenshot({ path: 'shots/seryozha-outside.png' });
await page.keyboard.press('KeyE');
await page.waitForFunction(() => game.mini?.name === 'seryozha', null, { timeout: 4000 });
await sleep(300);
await page.screenshot({ path: 'shots/seryozha-talk.png' });
const meetLines = await readDialog();
const meetText = meetLines.join(' ');
check('first talk contains all of Seryozha’s phrases: Ох!!, Уникально!!, Загогулина!, Хехехе, ну ты!!! Понимаешь!!', meetLines.length === 4 && meetText.includes('Ох!!') && meetText.includes('Уникально!!') && meetText.includes('Загогулина!') && meetText.includes('Хехехе, ну ты!!! Понимаешь!!'), JSON.stringify(meetLines));
await page.waitForFunction(() => !game.mini);
await sleep(300);
s = await page.evaluate(() => ({ met: game.progress.seryozha.met, parts: game.world.parts.map((p) => p.active && p.root.visible), codeGiven: game.progress.seryozha.codeGiven, toast: document.getElementById('toast-root').innerText, prompt: document.getElementById('interact-prompt').innerText }));
check('after the first talk the task is accepted and four parts appear in the world', s.met === true && s.parts.length === 4 && s.parts.every(Boolean) && s.codeGiven === false && s.toast.includes('Найди 4 детали') && s.prompt.includes('собрано 0/4'), JSON.stringify(s));
await page.screenshot({ path: 'shots/seryozha-after-talk.png' });

// collect all four parts with E
for (let i = 0; i < 4; i++) {
  await page.evaluate((idx) => { const g = game; const p = g.world.parts[idx]; g.leader.pos.set(p.x + (p.x > 0 ? -1.05 : 1.05), 0, p.z); g.leader.vx = g.leader.vz = 0; g.cam.dist = 5.0; g.cam.pitch = 0.3; g.cam.yaw = p.x > 0 ? -Math.PI / 2 + 0.35 : Math.PI / 2 - 0.35; g.snapCamera(); }, i);
  await page.waitForFunction((idx) => game.near?.id === `part-${idx}`, i, { timeout: 3000 });
  if (i === 0) { await clearToasts(); await sleep(250); await page.screenshot({ path: 'shots/seryozha-part.png' }); }
  const before = await page.evaluate(() => ({ prompt: document.getElementById('interact-prompt').innerText, parts: game.progress.seryozha.parts.length }));
  await page.keyboard.press('KeyE');
  await page.waitForFunction((idx) => game.world.parts[idx].collected === true, i, { timeout: 3000 });
  await sleep(120);
  if (i === 0) check('part prompt shows the count; E picks up the detail', before.prompt.includes('Крышка с трубочкой') && before.prompt.includes('0/4') && (await page.evaluate(() => game.progress.seryozha.parts.length === 1)), JSON.stringify(before));
}
s = await page.evaluate(() => ({ parts: game.progress.seryozha.parts, active: game.world.parts.some((p) => p.active), codeGiven: game.progress.seryozha.codeGiven, total: game.totalDone(), quest: document.getElementById('quest-count').textContent.trim(), toast: document.getElementById('toast-root').innerText }));
check('all four parts collected: task still awaiting the code, daily goal not yet counted', s.parts.length === 4 && s.active === false && s.codeGiven === false && s.total === 0 && s.quest === '0 / 39' && s.toast.includes('Все 4 детали собраны'), JSON.stringify({ ...s, toast: s.toast.slice(-200) }));

// return to Seryozha: he gives the safe code
await teleport(-6.55, 20.2, Math.PI / 2 - 0.05, 6.0, 0.16);
await page.waitForFunction(() => game.near?.id === 'seryozha', null, { timeout: 3000 });
s = await page.evaluate(() => ({ prompt: document.getElementById('interact-prompt').innerText }));
check('with all parts, Seryozha is ready to give the code', s.prompt.includes('Получить код от сейфа'), JSON.stringify(s));
await page.keyboard.press('KeyE');
await page.waitForFunction(() => game.mini?.name === 'seryozha');
await sleep(250);
const codeLines = await readDialog();
const codeText = codeLines.join(' ');
check('code dialogue reveals 1964 and includes Seryozha’s catchphrases', codeLines.length === 3 && codeText.includes('1964') && codeText.includes('Уникально!!') && codeText.includes('Загогулина!') && codeText.includes('Хехехе, ну ты!!! Понимаешь!!'), JSON.stringify(codeLines));
await page.waitForFunction(() => !game.mini);
await sleep(300);
s = await page.evaluate(() => ({ codeGiven: game.progress.seryozha.codeGiven, toast: document.getElementById('toast-root').innerText, prompt: document.getElementById('interact-prompt').innerText }));
check('Seryozha gave the code: 1964; prompt points to the safe at house #2', s.codeGiven === true && s.toast.includes('1964') && s.prompt.includes('Код от сейфа: 1964'), JSON.stringify(s));

// open the safe with the code
await teleport(7.0, 58.6, -Math.PI / 2 - 0.05, 5.2, 0.15);
await page.waitForFunction(() => game.near?.id === 'safe', null, { timeout: 3000 });
await sleep(300);
s = await page.evaluate(() => ({ prompt: document.getElementById('interact-prompt').innerText }));
check('safe prompt now asks for the four-digit code', s.prompt.includes('Сейф дяди Сережи') && s.prompt.includes('Ввести код из четырёх цифр'), JSON.stringify(s));
await page.screenshot({ path: 'shots/seryozha-safe-outside.png' });
await page.keyboard.press('KeyE');
await page.waitForFunction(() => game.mini?.name === 'safe', null, { timeout: 4000 });
await sleep(450);
await page.screenshot({ path: 'shots/seryozha-safe.png' });
s = await page.evaluate(() => ({ done: game.mini.done, openDisabled: document.getElementById('sf-open').disabled, code: document.getElementById('sf-code').innerText.replace(/\n/g, ''), hasKeypad: document.querySelectorAll('.sf-keypad button').length === 12 }));
check('safe keypad opens: four empty digits, 12 keys, Open disabled until full', s.done === false && s.openDisabled === true && s.hasKeypad, JSON.stringify(s));
for (const k of ['Digit0', 'Digit0', 'Digit0', 'Digit0']) { await page.keyboard.press(k); await sleep(60); }
await page.screenshot({ path: 'shots/seryozha-safe-wrong.png' });
await page.keyboard.press('Enter');
await sleep(250);
s = await page.evaluate(() => ({ done: game.mini.done, safeOpen: game.progress.seryozha.safeOpen, msg: document.getElementById('sf-msg').innerText, code: document.getElementById('sf-code').innerText.replace(/\n/g, '') }));
check('wrong code does not open the safe; it clears and explains', s.done === false && s.safeOpen === false && s.msg.includes('Не подходит') && !s.code.includes('0'), JSON.stringify(s));
for (const k of ['Digit1', 'Digit9', 'Digit6', 'Digit4']) { await page.keyboard.press(k); await sleep(70); }
await sleep(150);
await page.screenshot({ path: 'shots/seryozha-safe-code.png' });
await page.keyboard.press('Enter');
await page.waitForFunction(() => game.mini?.done === true, null, { timeout: 2500 });
await sleep(350);
s = await page.evaluate(() => ({ done: game.progress.seryozha.safeOpen, worldOpen: game.world.safe.open, keyVisible: game.world.safe.keyGroup.visible, doorRot: game.world.safe.door.rotation.y, total: game.totalDone(), quest: document.getElementById('quest-count').textContent.trim(), summary: document.getElementById('sf-summary').innerText, toast: document.getElementById('toast-root').innerText }));
check('code 1964 opens the safe: door swings, keys appear, but the daily goal is not complete until the ride', s.done === true && s.worldOpen === true && s.keyVisible === true && s.doorRot < -1 && s.total === 0 && s.quest === '0 / 39' && s.summary.includes('СЕЙФ ОТКРЫТ') && s.summary.includes('Ключи от машины') && s.toast.includes('Ключи от машины у тебя'), JSON.stringify({ ...s, summary: s.summary.slice(0, 160) }));
await page.screenshot({ path: 'shots/seryozha-safe-open.png' });
await page.keyboard.press('Space');
await page.waitForFunction(() => !game.mini);
await sleep(350);

// the car is now unlocked
await teleport(-5.9, 61.8, Math.PI / 2, 5.8, 0.16);
await page.waitForFunction(() => game.near?.id === 'car', null, { timeout: 3000 });
s = await page.evaluate(() => ({ prompt: document.getElementById('interact-prompt').innerText }));
check('after the safe, the car prompt invites you for a drive', s.prompt.includes('Машина дяди Сережи') && s.prompt.includes('прокатиться по Луговой'), JSON.stringify(s));
await page.screenshot({ path: 'shots/seryozha-car-outside.png' });
await page.keyboard.press('KeyE');
await page.waitForFunction(() => game.mini?.name === 'car', null, { timeout: 4000 });
await sleep(450);
await page.screenshot({ path: 'shots/seryozha-car-start.png' });
s = await page.evaluate(() => ({ x: game.mini.x, z: game.mini.z, yaw: game.mini.yaw, speed: game.mini.speed, dist: game.mini.dist, charsHidden: game.characters.every((c) => !c.root.visible), car: game.world.car.position.toArray().map((v) => +v.toFixed(2)), pedals: document.querySelectorAll('[data-car-key]').length, task: document.getElementById('car-task').textContent }));
check('drive starts on Lugovaya: car on the road, HUD with speed and 30 m task, four touch pedals', s.x === 1.8 && s.z === 60 && Math.abs(s.yaw - Math.PI) < 0.001 && s.speed === 0 && s.dist === 0 && s.charsHidden && s.car.join(',') === '1.8,0,60' && s.pedals === 4 && s.task.includes('30 метров'), JSON.stringify(s));

await page.keyboard.down('KeyW');
await page.waitForFunction(() => game.mini?.credited === true, null, { timeout: 8000 });
await sleep(120);
await page.screenshot({ path: 'shots/seryozha-car-drive.png' });
await page.keyboard.up('KeyW');
s = await page.evaluate(() => ({ dist: game.mini.dist, speed: game.mini.speed, rides: game.progress.seryozha.rides, total: game.totalDone(), quest: document.getElementById('quest-count').textContent.trim(), rowClass: document.querySelector('#quest-list .quest[data-quest="seryozha"]').className, row: document.querySelector('#quest-list .quest[data-quest="seryozha"]').innerText.replace(/\n/g, ' | '), task: document.getElementById('car-task').textContent, feedback: document.getElementById('car-feedback').textContent, toast: document.getElementById('toast-root').innerText, speedText: document.getElementById('car-speed').textContent, distText: document.getElementById('car-dist').textContent }));
check('driving 30 metres completes the ride: goal, +180 vibe, toast, task turns green', s.dist >= 30 && s.rides === 1 && s.total === 1 && s.quest === '1 / 39' && s.rowClass.includes('done') && s.row.includes('1/1') && s.task.includes('Зачёт') && s.feedback.includes('+180') && s.toast.includes('Прокатился по Луговой') && Number(s.speedText) > 0 && Number(s.distText) >= 30, JSON.stringify(s));

const yawBefore = await page.evaluate(() => game.mini.yaw);
await page.keyboard.down('KeyD');
await sleep(300);
await page.keyboard.up('KeyD');
const yawAfter = await page.evaluate(() => game.mini.yaw);
check('steering with D turns the car', Math.abs(yawAfter - yawBefore) > 0.08, JSON.stringify({ yawBefore, yawAfter }));

await page.keyboard.press('Escape');
await page.waitForFunction(() => !game.mini);
await sleep(450);
s = await page.evaluate(() => ({ state: game.state, chars: game.characters.every((c) => c.root.visible), carPos: game.world.car.position.toArray().map((v) => +v.toFixed(2)), carRot: +game.world.car.rotation.y.toFixed(3), prompt: document.getElementById('interact-prompt').innerText, rowClass: document.querySelector('#quest-list .quest[data-quest="seryozha"]').className, quest: document.getElementById('quest-count').textContent.trim(), rides: game.progress.seryozha.rides }));
check('Esc exits the drive and parks the car back at house #1; the goal stays done', s.state === 'playing' && s.chars && s.carPos.join(',') === '-8.05,0,61.8' && Math.abs(s.carRot - 0.035) < 0.01 && s.prompt.includes('Прокатиться ещё раз по Луговой') && s.rowClass.includes('done') && s.quest === '1 / 39' && s.rides === 1, JSON.stringify(s));
await page.screenshot({ path: 'shots/seryozha-car-after.png' });

// saved progress survives reload
await page.reload({ waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => !!window.game);
await sleep(700);
await page.click('#start-btn');
await sleep(900);
s = await page.evaluate(() => ({ state: game.state, sr: game.progress.seryozha, partsActive: game.world.parts.some((p) => p.active), safeOpen: game.world.safe.open, keyVisible: game.world.safe.keyGroup.visible, carPos: game.world.car.position.toArray().map((v) => +v.toFixed(2)), total: game.totalDone(), quest: document.getElementById('quest-count').textContent.trim(), rowClass: document.querySelector('#quest-list .quest[data-quest="seryozha"]').className, saved: JSON.parse(localStorage.getItem('lugovaya-save-v3')).seryozha }));
check('all Seryozha stages, parts, opened safe and ride goal are saved across reload', s.state === 'playing' && s.sr.met === true && s.sr.parts.length === 4 && s.sr.codeGiven === true && s.sr.safeOpen === true && s.sr.rides === 1 && s.partsActive === false && s.safeOpen && s.keyVisible && s.carPos.join(',') === '-8.05,0,61.8' && s.total === 1 && s.quest === '1 / 39' && s.rowClass.includes('done') && s.saved?.rides === 1, JSON.stringify(s));
console.log('LOGS', JSON.stringify(logs));
await browser.close();
