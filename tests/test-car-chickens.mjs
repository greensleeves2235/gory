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
page.on('pageerror', (e) => logs.push('[PAGEERROR] ' + e.message + '\n' + e.stack));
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
await page.evaluate(() => {
  const g = game;
  g.progress.seryozha.safeOpen = true;
  for (const el of [...g.ui.toastEls]) el.remove();
  g.ui.toastEls.length = 0;
  g.enterCar();
});
await page.waitForFunction(() => game.mini?.name === 'car', null, { timeout: 4000 });
await sleep(550);

let s = await page.evaluate(() => {
  const m = game.mini;
  return {
    chickens: m.chickens.length,
    alive: m.chickens.filter((c) => c.group.visible && !c.hit).length,
    goal: m.chickenGoal,
    hits: m.chickensHit,
    debris: m.debris.length,
    names: game.scene.children.filter((o) => o.name.startsWith('drive-chickens') || o.name === 'drive-chicken-debris').map((o) => o.name),
    task: document.getElementById('car-task').textContent,
    counter: document.getElementById('car-chickens').textContent,
    hud: document.getElementById('car-chicken-hud').innerText.replace(/\n/g, ' | '),
    hudHidden: document.getElementById('car-chicken-hud').classList.contains('done'),
  };
});
check(
  '«Жигули» выезжают на Луговую, впереди на дороге — 10 кур, под заданием счётчик «Сбить куриц 0 / 10»; куры ещё целые, обломков нет',
  s.chickens === 10 && s.alive === 10 && s.goal === 10 && s.hits === 0 && s.debris === 0 && s.names.join(',') === 'drive-chickens,drive-chicken-debris' && s.task.includes('30 метров') && s.task.includes('10 куриц') && s.counter === '0' && s.hud.includes('СБИТЬ КУРИЦ') && s.hud.includes('0 / 10') && !s.hudHidden,
  JSON.stringify(s),
);
await page.screenshot({ path: 'shots/car-chickens-start.png' });

await page.keyboard.down('KeyW');
await page.waitForFunction(() => game.mini?.chickensHit >= 1, null, { timeout: 5000 });
await page.keyboard.up('KeyW');
await sleep(70);
s = await page.evaluate(() => {
  const m = game.mini;
  const hit = m.chickens.find((c) => c.hit);
  const mats = new Set(m.debris.map((d) => d.mesh.material.uuid));
  return {
    hitIndex: hit?.index,
    hits: m.chickensHit,
    hidden: hit ? !hit.group.visible : false,
    debris: m.debris.length,
    rings: m.burstRings.length,
    materials: mats.size,
    shake: m.hitShake,
    counter: document.getElementById('car-chickens').textContent,
    feedback: document.getElementById('car-feedback').innerText,
    hitX: hit?.x,
    hitZ: hit?.z,
  };
});
check(
  'первое столкновение: курица исчезает и лопается — 46 мелких обломков из 6 материалов разлетаются, ударная волна, тряска камеры, счётчик 1 / 10 и «БУМ!»',
  s.hits === 1 && s.hidden && s.debris >= 40 && s.rings >= 1 && s.materials >= 5 && s.shake > 0.05 && s.counter === '1' && s.feedback.includes('БУМ') && s.feedback.includes('Курица №1') && s.feedback.includes('в пух и прах'),
  JSON.stringify(s),
);
const origin = { x: s.hitX, z: s.hitZ };
await page.screenshot({ path: 'shots/car-chickens-burst.png' });
await sleep(220);
s = await page.evaluate(({ x, z }) => {
  const m = game.mini;
  const spread = m.debris.filter((d) => Math.hypot(d.mesh.position.x - x, d.mesh.position.z - z) > 0.45).length;
  return {
    debris: m.debris.length,
    spread,
    maxY: Math.max(...m.debris.map((d) => d.mesh.position.y)),
    minY: Math.min(...m.debris.map((d) => d.mesh.position.y)),
    ringScale: m.burstRings[0]?.mesh.scale.x,
  };
}, origin);
check(
  'обломки действительно разлетаются в разные стороны и вверх: десятки кусочков уже дальше 45 см от места удара, верхние — выше метра; кольцо ударной волны расширяется',
  s.debris > 0 && s.spread >= 12 && s.maxY > 1.1 && s.minY >= 0.03 && (!s.ringScale || s.ringScale > 1.2),
  JSON.stringify(s),
);
await sleep(950);
s = await page.evaluate(() => ({ debris: game.mini.debris.length, rings: game.mini.burstRings.length, hits: game.mini.chickensHit }));
check(
  'перья и кусочки живут не вечно: через секунду часть уже опала и исчезла, ударное кольцо погасло, а счётчик остался 1',
  s.debris < 46 && s.rings === 0 && s.hits === 1,
  JSON.stringify(s),
);

// Hit the remaining chickens by placing the car just ahead of each one (the same collision test as a steering player).
await page.evaluate(() => { game.mini.dist = 0; game.mini.speed = 0; });
for (let guard = 0; guard < 14; guard++) {
  const n = await page.evaluate(() => game.mini?.chickensHit || 0);
  if (n >= 10) break;
  await page.evaluate(() => {
    const m = game.mini;
    const ch = m.chickens.find((c) => !c.hit);
    if (!ch) return;
    m.x = ch.x;
    m.z = ch.z + 1.8;
    m.yaw = Math.PI;
    m.speed = 7;
    m.roll = 0;
    m.hitShake = 0;
  });
  await page.waitForFunction((prev) => (game.mini?.chickensHit || 0) > prev, n, { timeout: 2500 });
  await sleep(75);
}
await page.screenshot({ path: 'shots/car-chickens-final.png' });
s = await page.evaluate(() => {
  const m = game.mini;
  return {
    hits: m.chickensHit,
    done: m.chickenDone,
    alive: m.chickens.filter((c) => c.group.visible && !c.hit).length,
    counter: document.getElementById('car-chickens').textContent,
    hudClass: document.getElementById('car-chicken-hud').className,
    feedback: document.getElementById('car-feedback').innerText,
    toast: document.getElementById('toast-root').innerText.replace(/\n/g, ' | '),
    task: document.getElementById('car-task').textContent,
    taskDone: document.getElementById('car-task').classList.contains('done'),
    credited: m.credited,
    vibe: game.progress.vibe,
    savedVibe: JSON.parse(localStorage.getItem('lugovaya-save-v3')).vibe,
    debris: m.debris.length,
  };
});
check(
  '10 куриц сбиты: счётчик 10 / 10, задача про «все 10 куриц» зелёная, перьевой салют, тост «10 КУРИЦ — В ПУХ И ПРАХ!», +120 вайба и сохранение; 30-метровый заезд ещё не засчитан',
  s.hits === 10 && s.done && s.alive === 0 && s.counter === '10' && s.hudClass.includes('done') && s.feedback.includes('ВСЕ 10 КУРИЦ') && s.toast.includes('10 КУРИЦ — В ПУХ И ПРАХ!') && s.toast.includes('+120 вайба') && s.toast.includes('перья') && s.task.includes('Все 10 куриц') && s.taskDone && s.credited === false && s.vibe === 120 && s.savedVibe === 120 && s.debris > 0,
  JSON.stringify(s),
);

// Finishing the 30-metre ride still works and now keeps both parts of the task in the HUD.
await page.evaluate(() => {
  const m = game.mini;
  m.speed = 0;
  m.x = 1.8;
  m.z = 30;
  m.yaw = Math.PI;
  m.dist = 29.5;
});
await page.keyboard.down('KeyW');
await page.waitForFunction(() => game.mini?.credited === true, null, { timeout: 4000 });
await page.keyboard.up('KeyW');
await sleep(150);
s = await page.evaluate(() => {
  const m = game.mini;
  return {
    credited: m.credited,
    rides: game.progress.seryozha.rides,
    total: game.totalDone(),
    quest: document.getElementById('quest-count').textContent.trim(),
    task: document.getElementById('car-task').textContent,
    taskDone: document.getElementById('car-task').classList.contains('done'),
    feedback: document.getElementById('car-feedback').innerText,
    toast: document.getElementById('toast-root').innerText.replace(/\n/g, ' | '),
    vibe: game.progress.vibe,
    hits: m.chickensHit,
  };
});
check(
  'после 10 куриц обычный зачёт за 30 метров тоже срабатывает: +180 вайба, «Зачёт!», цель 1 / 41, в задаче остаются и 30 метров, и все 10 куриц',
  s.credited && s.rides === 1 && s.total === 1 && s.quest === '1 / 41' && s.task.includes('Зачёт!') && s.task.includes('10 куриц') && s.taskDone && s.feedback.includes('+180') && s.toast.includes('Прокатился по Луговой') && s.vibe === 300 && s.hits === 10,
  JSON.stringify(s),
);

await page.keyboard.press('Escape');
await page.waitForFunction(() => !game.mini);
await sleep(400);
s = await page.evaluate(() => {
  const g = game;
  return {
    state: g.state,
    characters: g.characters.every((c) => c.root.visible),
    carPos: g.world.car.position.toArray().map((v) => +v.toFixed(2)),
    groups: g.scene.children.filter((o) => o.name === 'drive-chickens' || o.name === 'drive-chicken-debris').length,
    savedVibe: JSON.parse(localStorage.getItem('lugovaya-save-v3')).vibe,
    rides: g.progress.seryozha.rides,
  };
});
check(
  'Esc высаживает из машины: герои снова видны, «Жигули» припаркованы у дома №1, куриные группы и обломки убраны со сцены, прогресс сохранён',
  s.state === 'playing' && s.characters && s.carPos.join(',') === '-8.05,0,61.8' && s.groups === 0 && s.savedVibe === 300 && s.rides === 1,
  JSON.stringify(s),
);

await page.evaluate(() => game.enterCar());
await page.waitForFunction(() => game.mini?.name === 'car', null, { timeout: 4000 });
await sleep(300);
s = await page.evaluate(() => {
  const m = game.mini;
  return {
    hits: m.chickensHit,
    chickens: m.chickens.length,
    alive: m.chickens.filter((c) => c.group.visible && !c.hit).length,
    debris: m.debris.length,
    counter: document.getElementById('car-chickens').textContent,
    hudDone: document.getElementById('car-chicken-hud').classList.contains('done'),
    groups: game.scene.children.filter((o) => o.name === 'drive-chickens' || o.name === 'drive-chicken-debris').length,
  };
});
check(
  'новый заезд начинается с чистой дороги: снова 10 целых кур, 0 / 10, без старых обломков и дубликатов групп; куриный вызов можно повторять',
  s.hits === 0 && s.chickens === 10 && s.alive === 10 && s.debris === 0 && s.counter === '0' && !s.hudDone && s.groups === 2,
  JSON.stringify(s),
);

console.log('LOGS', JSON.stringify(logs));
await browser.close();
if (failed || logs.length) process.exitCode = 1;
