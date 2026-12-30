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
const clean = (s) => s.replace(/\s+/g, ' ').trim();
let failed = 0;
const check = (label, ok, extra = '') => {
  if (!ok) failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${extra ? ' — ' + extra : ''}`);
};

await page.goto(URL, { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => !!window.game);
await sleep(700);
await page.click('#start-btn');
await sleep(900);

// 1. The new neighbour at the club: placement, sign and the Duke Nukem 3D homage.
let s = await page.evaluate(() => {
  const g = game;
  const d = g.world.dancer;
  const it = g.world.interactables.find((x) => x.kind === 'dancer');
  const cs = g.world.colliders.find((c) => c.type === 'circle' && Math.abs(c.x - 8.9) < 0.01 && Math.abs(c.z + 86.0) < 0.01);
  return {
    exists: !!d,
    rootPos: d?.root.position.toArray(),
    rig: !!d?.rig,
    signText: d?.signText,
    homage: d?.homage,
    menuText: d?.menuText,
    outfit: d?.outfit,
    outfitColor: d?.outfitColor,
    lightCount: (d?.pinkLight ? 1 : 0) + (d?.cyanLight ? 1 : 0),
    item: it ? { id: it.id, title: it.title, icon: it.icon, x: it.pos.x, z: it.pos.z, radius: it.radius } : null,
    collider: !!cs,
    items: g.world.interactables.filter((x) => x.kind === 'dancer').length,
  };
});
check(
  'У ДК появилась отдельная неоновая сцена «Танцовщица из ДК»: подпись SHAKE IT, BABY!, строка «В ДУХЕ DUKE NUKEM 3D · 1996», меню «1 ЖВАЧКА DUNKIN = ТАНЕЦ»',
  s.exists && s.rig && s.rootPos.join(',') === '8.9,0,-86' && s.signText === 'SHAKE IT, BABY!' && s.homage === 'В ДУХЕ DUKE NUKEM 3D · 1996' && s.menuText === '1 ЖВАЧКА DUNKIN = ТАНЕЦ' && s.outfit === 'Синий ретро-купальник' && s.outfitColor === '#2b63b6' && s.lightCount === 2 && s.item?.id === 'club-dancer' && s.item?.title === 'Танцовщица из ДК' && s.item?.icon === '💃' && s.item?.radius === 2.55 && s.collider && s.items === 1,
  JSON.stringify(s),
);

await page.evaluate(() => {
  const g = game;
  g.leader.pos.set(7.7, 0, -83.0);
  g.leader.vx = 0;
  g.leader.vz = 0;
  g.leader.yaw = Math.PI;
  g.resetTrailAt?.(g.leader.pos.x, g.leader.pos.z, g.leader.yaw);
  g.snapCamera();
  g.progress.bottles.gum = 0;
  g.ui.refresh();
  for (const el of [...g.ui.toastEls]) el.remove();
  g.ui.toastEls.length = 0;
});
await sleep(900);

s = await page.evaluate(() => ({
  near: game.near?.id,
  prompt: document.getElementById('interact-prompt').innerText.replace(/\n/g, ' | '),
  gum: game.progress.bottles.gum,
  goal: document.getElementById('quest-count').textContent.trim(),
  gumPocketHidden: document.getElementById('gum-pocket').classList.contains('hidden'),
}));
check(
  'игрок подходит к сцене у ДК: подсказка «Танцовщица из ДК», Shake it, baby!, но без жвачки Dunkin танец не заказать',
  s.near === 'club-dancer' && s.prompt.includes('Танцовщица из ДК') && s.prompt.includes('Shake it, baby!') && s.prompt.includes('Жвачки Dunkin нет') && s.prompt.includes('дядя Вася') && s.gum === 0 && s.goal === '0 / 41' && s.gumPocketHidden,
  JSON.stringify(s),
);

await page.keyboard.press('KeyE');
await sleep(320);
s = await page.evaluate(() => ({
  gum: game.progress.bottles.gum,
  react: game.world.dancer.react,
  toast: document.getElementById('toast-root').innerText.replace(/\n/g, ' | '),
  prompt: document.getElementById('interact-prompt').innerText.replace(/\n/g, ' | '),
}));
check(
  'без жвачки E не тратит ничего и не запускает шоу: танцовщица отвечает «Сначала принеси жвачку Dunkin»',
  s.gum === 0 && s.react === 0 && s.toast.includes('Танцовщица: «Shake it, baby!»') && s.toast.includes('Сначала принеси жвачку Dunkin') && s.prompt.includes('Жвачки Dunkin нет'),
  JSON.stringify(s),
);

await page.evaluate(() => {
  const g = game;
  g.progress.bottles.gum = 2;
  g.ui.refresh();
  for (const el of [...g.ui.toastEls]) el.remove();
  g.ui.toastEls.length = 0;
});
await sleep(450);
s = await page.evaluate(() => ({
  prompt: document.getElementById('interact-prompt').innerText.replace(/\n/g, ' | '),
  gumCount: document.getElementById('gum-count')?.textContent,
  gumPocketHidden: document.getElementById('gum-pocket').classList.contains('hidden'),
  react: game.world.dancer.react,
  dance: game.world.dancer.dances,
}));
check(
  '2 жвачки Dunkin на месте: подсказка предлагает отдать одну за танец, счётчик жвачек показывает 2',
  s.prompt.includes('Shake it, baby! Отдать жвачку Dunkin за танец') && s.prompt.includes('у тебя 2') && s.gumCount === '2' && !s.gumPocketHidden && s.react === 0 && s.dance === 0,
  JSON.stringify(s),
);
await page.screenshot({ path: 'shots/club-dancer-idle.png' });

await page.keyboard.press('KeyE');
await sleep(650);
s = await page.evaluate(() => {
  const g = game;
  const d = g.world.dancer;
  return {
    gum: g.progress.bottles.gum,
    react: +d.react.toFixed(2),
    reactMax: d.reactMax,
    dances: d.dances,
    spin: +d.rig.rotation.y.toFixed(2),
    armL: +d.armL.rotation.z.toFixed(2),
    armR: +d.armR.rotation.z.toFixed(2),
    blends: g.characters.map((c) => +c.danceBlend.toFixed(2)),
    timers: g.characters.map((c) => +c.danceTimer.toFixed(2)),
    toast: document.getElementById('toast-root').innerText.replace(/\n/g, ' | '),
    prompt: document.getElementById('interact-prompt').innerText.replace(/\n/g, ' | '),
    gumCount: document.getElementById('gum-count')?.textContent,
  };
});
check(
  'E за жвачку запускает шоу: списана 1 жвачка, тост «Shake it, baby!» с оммажем Duke Nukem 3D, танцовщица кружится с поднятыми руками, весь отряд пускается в пляс',
  s.gum === 1 && s.react > 2.4 && s.react <= 3.6 && s.reactMax === 3.6 && s.dances === 1 && s.spin > 0.2 && s.armL < -1.5 && s.armR > 1.5 && s.timers.every((t) => t > 0) && s.blends.some((b) => b > 0.2) && s.toast.includes('Shake it, baby!') && s.toast.includes('Duke Nukem 3D') && s.toast.includes('жвачка Dunkin') && s.prompt.includes('у тебя 1') && s.gumCount === '1',
  JSON.stringify(s),
);
await page.screenshot({ path: 'shots/club-dancer-dance.png' });

await page.keyboard.press('KeyE');
await sleep(220);
s = await page.evaluate(() => {
  const g = game;
  const d = g.world.dancer;
  return {
    gum: g.progress.bottles.gum,
    dances: d.dances,
    react: +d.react.toFixed(2),
    prompt: document.getElementById('interact-prompt').innerText.replace(/\n/g, ' | '),
    gumPocketHidden: document.getElementById('gum-pocket').classList.contains('hidden'),
    saved: JSON.parse(localStorage.getItem('lugovaya-save-v3')).bottles.gum,
    goal: document.getElementById('quest-count').textContent.trim(),
    vibe: g.progress.vibe,
  };
});
check(
  'вторая жвачка запускает шоу ещё раз и заканчивается: жвачек 0, счётчик и сохранение это помнят, подсказка снова просит принести Dunkin',
  s.gum === 0 && s.dances === 2 && s.react > 3.0 && s.prompt.includes('Жвачки Dunkin нет') && s.gumPocketHidden && s.saved === 0 && s.goal === '0 / 41' && s.vibe === 0,
  JSON.stringify(s),
);
const reactBefore = s.react;
await page.keyboard.press('KeyE');
await sleep(240);
s = await page.evaluate(() => {
  const g = game;
  const d = g.world.dancer;
  return { gum: g.progress.bottles.gum, dances: d.dances, react: +d.react.toFixed(2) };
});
check(
  'когда жвачки закончились, E больше ничего не списывает и не перезапускает танец',
  s.gum === 0 && s.dances === 2 && s.react < reactBefore && s.react > 2.5,
  JSON.stringify({ ...s, reactBefore }),
);

await sleep(3800);
s = await page.evaluate(() => {
  const d = game.world.dancer;
  return {
    react: d.react,
    armL: +d.armL.rotation.z.toFixed(2),
    armR: +d.armR.rotation.z.toFixed(2),
    spin: +d.rig.rotation.y.toFixed(2),
    timers: game.characters.map((c) => +c.danceTimer.toFixed(2)),
  };
});
check(
  'через 3,6 секунды шоу заканчивается: руки опускаются, танец отряда прекращён, танцовщица возвращается в исходную позу',
  s.react === 0 && Math.abs(s.armL) < 1 && Math.abs(s.armR) < 1 && s.timers.every((t) => t === 0),
  JSON.stringify(s),
);

await page.playerClose?.();
console.log('LOGS', JSON.stringify(logs));
await browser.close();
if (failed || logs.length) process.exitCode = 1;
