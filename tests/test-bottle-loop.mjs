import { chromium } from 'playwright-core';

const URL = process.env.GAME_URL || 'http://127.0.0.1:4173/';
const browser = await chromium.launch({
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  headless: true,
  args: ['--ignore-gpu-blocklist', '--enable-gpu', '--window-size=1440,900', '--autoplay-policy=no-user-gesture-required'],
});
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
const logs = [];
page.on('console', (m) => { if (m.type() === 'error') logs.push('[console.error] ' + m.text()); });
page.on('pageerror', (e) => logs.push('[PAGEERROR] ' + e.message));
const sleep = (ms) => page.waitForTimeout(ms);
let failed = 0;
const check = (label, ok, extra = '') => {
  if (!ok) failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${extra ? ' — ' + extra : ''}`);
};

await page.goto(URL, { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => !!window.game);
await sleep(650);
await page.click('#start-btn');
await sleep(900);

// Put the save into the state right after the first six bottles were handed in,
// with the last Dunkin gum still in the pocket. All six bottles are already gone.
await page.evaluate(() => {
  const g = game;
  const b = g.progress.bottles;
  b.collected = ['bottle-0', 'bottle-1', 'bottle-2', 'bottle-3', 'bottle-4', 'bottle-5'];
  b.delivered = 6;
  b.handedNow = 6;
  b.gum = 1;
  b.rounds = 0;
  for (const bt of g.world.bottles) g.world.setBottleCollected(bt.id, true);
  g.leader.pos.set(7.7, 0, -83.0);
  g.leader.vx = 0;
  g.leader.vz = 0;
  g.leader.yaw = Math.PI;
  g.resetTrailAt?.(7.7, -83.0, Math.PI);
  g.snapCamera();
  g.ui.refresh();
  for (const el of [...g.ui.toastEls]) el.remove();
  g.ui.toastEls.length = 0;
});
await sleep(800);
let s = await page.evaluate(() => ({
  near: game.near?.id,
  prompt: document.getElementById('interact-prompt').innerText.replace(/\n/g, ' | '),
  gum: game.progress.bottles.gum,
  visible: game.world.bottles.filter((b) => b.root.visible).length,
  quest: document.getElementById('quest-count').textContent.trim(),
}));
check(
  'исходная точка: первая партия сдана, шесть бутылок исчезли, осталась последняя жвачка Dunkin и сцена готова к шоу',
  s.near === 'club-dancer' && s.prompt.includes('Отдать жвачку Dunkin') && s.prompt.includes('у тебя 1') && s.gum === 1 && s.visible === 0 && s.quest === '6 / 41',
  JSON.stringify(s),
);

await page.keyboard.press('KeyE');
await sleep(480);
s = await page.evaluate(() => {
  const g = game;
  const d = g.world.dancer;
  return {
    bottles: g.progress.bottles,
    prompt: document.getElementById('interact-prompt').innerText.replace(/\n/g, ' | '),
    visible: g.world.bottles.filter((b) => b.root.visible && !b.collected).length,
    rootsHidden: g.world.bottles.every((b) => b.root.visible && !b.collected),
    superShow: d.super,
    reactMax: d.reactMax,
    toast: document.getElementById('toast-root').innerText.replace(/\n/g, ' | '),
    quest: document.getElementById('quest-count').textContent.trim(),
  };
});
check(
  'последняя жвачка потрачена — в тот же миг по Луговой снова разбросаны все шесть бутылок, счётчик раунда увеличился, цель «Бутылки» осталась выполненной',
  s.bottles.gum === 0 && s.bottles.delivered === 6 && s.bottles.handedNow === 0 && s.bottles.rounds === 1 && s.bottles.collected.length === 0 && s.visible === 6 && s.rootsHidden && s.quest === '6 / 41' && s.superShow === false && s.reactMax === 3.6 && s.prompt.includes('Жвачки Dunkin нет') && s.toast.includes('Жвачки закончились') && s.toast.includes('шесть пустых бутылок снова спрятаны'),
  JSON.stringify(s),
);

// Collect the fresh six bottles again, just like in the first round.
for (let i = 0; i < 6; i++) {
  await page.evaluate((idx) => {
    const g = game;
    const b = g.world.bottles[idx];
    g.leader.pos.set(b.x + (b.x > 0 ? -1.05 : 1.05), 0, b.z);
    g.leader.vx = 0;
    g.leader.vz = 0;
  }, i);
  await page.waitForFunction((idx) => game.near?.id === `bottle-${idx}`, i, { timeout: 3000 });
  await page.keyboard.press('KeyE');
  await page.waitForFunction((idx) => game.world.bottles[idx].collected === true, i, { timeout: 3000 });
  await sleep(100);
}
s = await page.evaluate(() => ({
  collected: game.progress.bottles.collected.length,
  handedNow: game.progress.bottles.handedNow,
  delivered: game.progress.bottles.delivered,
  gum: game.progress.bottles.gum,
  visible: game.world.bottles.filter((b) => b.root.visible).length,
  vibe: game.progress.vibe,
}));
check(
  'вторая партия из шести бутылок собирается заново: они снова исчезают с земли, каждая даёт +8 вайба, а сдавать их всё ещё нужно дяде Васе',
  s.collected === 6 && s.handedNow === 0 && s.delivered === 6 && s.gum === 0 && s.visible === 0 && s.vibe === 48,
  JSON.stringify(s),
);

// Hand the second batch to Uncle Vasya at house #14.
await page.evaluate(() => {
  const g = game;
  g.leader.pos.set(6.9, 0, -68.3);
  g.leader.vx = 0;
  g.leader.vz = 0;
  g.leader.yaw = -Math.PI / 2;
  g.resetTrailAt?.(6.9, -68.3, -Math.PI / 2);
  g.snapFollowers?.();
  g.cam.yaw = -Math.PI / 2 + 0.18;
  g.cam.dist = 6.2;
  g.cam.pitch = 0.16;
  g.snapCamera();
  for (const el of [...g.ui.toastEls]) el.remove();
  g.ui.toastEls.length = 0;
});
await page.waitForFunction(() => game.near?.id === 'vasya', null, { timeout: 3000 });
await sleep(350);
s = await page.evaluate(() => ({ near: game.near?.id, gum: game.progress.bottles.gum, prompt: document.getElementById('interact-prompt').innerText.replace(/\n/g, ' | ') }));
check('дядя Вася снова принимает вторую партию: подсказка «Сдать бутылки (6 шт.)», жвачек пока 0', s.near === 'vasya' && s.gum === 0 && s.prompt.includes('Сдать бутылки (6 шт.)') && s.prompt.includes('жвачки Dunkin'), JSON.stringify(s));
await page.keyboard.press('KeyE');
await page.waitForFunction(() => game.mini?.name === 'vasya', null, { timeout: 4000 });
await sleep(400);
s = await page.evaluate(() => { const m = game.mini; return { toDeliver: m.toDeliver, left: m.left, handed: m.handed, phase: m.phase }; });
check('вторая сдача начинается с чистого листа: снова 6 бутылок к обмену, 0 в ящике', s.phase === 'hand' && s.toDeliver === 6 && s.left === 6 && s.handed === 0, JSON.stringify(s));
for (let i = 0; i < 6; i++) {
  await page.keyboard.press('Space');
  await sleep(300);
}
await page.waitForFunction(() => game.mini?.phase === 'closing' || game.mini?.phase === 'done', null, { timeout: 2000 });
if (await page.evaluate(() => game.mini?.phase === 'closing')) await sleep(700);
await page.waitForFunction(() => game.mini?.phase === 'done', null, { timeout: 5000 });
await sleep(450);
s = await page.evaluate(() => {
  const g = game;
  const b = g.progress.bottles;
  return {
    gum: b.gum,
    handedNow: b.handedNow,
    delivered: b.delivered,
    rounds: b.rounds,
    summaryTitle: document.querySelector('#vx-summary h3')?.textContent,
    summaryNote: document.querySelector('#vx-summary .fb-summary-note')?.textContent,
    toast: document.getElementById('toast-root').innerText.replace(/\n/g, ' | '),
    total: g.totalDone(),
    quest: document.getElementById('quest-count').textContent.trim(),
    vibe: g.progress.vibe,
    visible: g.world.bottles.filter((x) => x.root.visible).length,
  };
});
check(
  'у дяди Васи вторая партия — новая награда и новая порция жвачек: 6 Dunkin, «НОВАЯ ПАРТИЯ ПРИНЯТА!», +135 вайба, те же выполненные 6 единиц плана и снова 6 жвачек',
  s.gum === 6 && s.handedNow === 6 && s.delivered === 6 && s.rounds === 1 && s.summaryTitle === 'НОВАЯ ПАРТИЯ ПРИНЯТА!' && s.summaryNote.toLowerCase().includes('новая партия') && s.summaryNote.includes('Приходи ещё') && s.toast.includes('новая партия принята') && s.total === 6 && s.quest === '6 / 41' && s.vibe === 183 && s.visible === 0,
  JSON.stringify(s),
);
await page.screenshot({ path: 'shots/bottle-loop-repeat-summary.png' });
await page.keyboard.press('Space');
await page.waitForFunction(() => !game.mini);
await sleep(350);
s = await page.evaluate(() => ({ prompt: document.getElementById('interact-prompt').innerText.replace(/\n/g, ' | '), near: game.near?.id }));
check('после второй сдачи подсказка Васи снова «Тара сдана, жвачки Dunkin у тебя»', s.prompt.includes('Тара сдана, жвачки Dunkin у тебя'), JSON.stringify(s));

// Back at the club: each repeat-round gum now buys a bigger SUPER SHOW.
await page.evaluate(() => {
  const g = game;
  g.leader.pos.set(7.7, 0, -83.0);
  g.leader.vx = 0;
  g.leader.vz = 0;
  g.leader.yaw = Math.PI;
  g.resetTrailAt?.(7.7, -83.0, Math.PI);
  g.snapFollowers?.();
  g.cam.yaw = 0;
  g.cam.dist = 7.7;
  g.cam.pitch = 0.29;
  g.snapCamera();
  for (const el of [...g.ui.toastEls]) el.remove();
  g.ui.toastEls.length = 0;
});
await page.waitForFunction(() => game.near?.id === 'club-dancer', null, { timeout: 3000 });
await sleep(450);
s = await page.evaluate(() => ({ prompt: document.getElementById('interact-prompt').innerText.replace(/\n/g, ' | '), gum: game.progress.bottles.gum }));
check('после второй сдачи у сцены уже другая подсказка: «SUPER SHOW! Shake it, baby!» и 6 жвачек Dunkin', s.prompt.includes('SUPER SHOW! Shake it, baby!') && s.prompt.includes('у тебя 6') && s.gum === 6, JSON.stringify(s));
await page.keyboard.press('KeyE');
await sleep(600);
s = await page.evaluate(() => {
  const g = game;
  const d = g.world.dancer;
  return {
    gum: g.progress.bottles.gum,
    superShow: d.super,
    react: +d.react.toFixed(2),
    reactMax: d.reactMax,
    spin: +d.rig.rotation.y.toFixed(2),
    toast: document.getElementById('toast-root').innerText.replace(/\n/g, ' | '),
    timers: g.characters.map((c) => +c.danceTimer.toFixed(2)),
    rounds: g.progress.bottles.rounds,
  };
});
check(
  'за жвачку из второй партии танцовщица показывает СУПЕР-ШОУ: дольше, быстрее, с двойным кружением и большим праздником для отряда',
  s.gum === 5 && s.superShow === true && s.reactMax === 5.2 && s.react > 4.2 && Math.abs(s.spin) > 0.5 && s.timers.every((t) => t > 0) && s.toast.includes('SUPER SHOW') && s.toast.includes('Duke Nukem 3D') && s.rounds === 1,
  JSON.stringify(s),
);
await sleep(500);
await page.screenshot({ path: 'shots/club-dancer-super.png' });

// Spend the other five super-gums: only when the last one is used do the bottles return again.
for (let i = 0; i < 5; i++) {
  await page.keyboard.press('KeyE');
  await sleep(280);
}
s = await page.evaluate(() => ({
  gum: game.progress.bottles.gum,
  rounds: game.progress.bottles.rounds,
  handedNow: game.progress.bottles.handedNow,
  collected: game.progress.bottles.collected.length,
  visible: game.world.bottles.filter((b) => b.root.visible).length,
  toast: document.getElementById('toast-root').innerText.replace(/\n/g, ' | '),
}));
check('после шести супер-жвачек цикл идёт на третий круг: жвачек 0, раунд 2, все шесть бутылок снова можно собирать', s.gum === 0 && s.rounds === 2 && s.handedNow === 0 && s.collected === 0 && s.visible === 6 && s.toast.includes('Жвачки закончились') && s.toast.includes('шесть пустых бутылок'), JSON.stringify(s));

// Reload: the fresh round is restored without losing the completed goal or the collected gum logic.
await page.reload({ waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => !!window.game);
await sleep(650);
await page.click('#start-btn');
await sleep(900);
s = await page.evaluate(() => {
  const g = game;
  const b = g.progress.bottles;
  return {
    gum: b.gum,
    collected: b.collected.length,
    handedNow: b.handedNow,
    delivered: b.delivered,
    rounds: b.rounds,
    visible: g.world.bottles.filter((x) => x.root.visible && !x.collected).length,
    total: g.totalDone(),
    saved: JSON.parse(localStorage.getItem('lugovaya-save-v3')).bottles,
  };
});
check(
  'после перезагрузки третий круг на месте: 6 видимых бутылок, жвачек 0, delivered 6, rounds 2, сохранение то же, цель выполнена',
  s.gum === 0 && s.collected === 0 && s.handedNow === 0 && s.delivered === 6 && s.rounds === 2 && s.visible === 6 && s.total === 6 && s.saved.handedNow === 0 && s.saved.rounds === 2 && s.saved.delivered === 6,
  JSON.stringify(s),
);

console.log('LOGS', JSON.stringify(logs));
await browser.close();
if (failed || logs.length) process.exitCode = 1;
