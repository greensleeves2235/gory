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
  g.enterCar();
});
await page.waitForFunction(() => game.mini?.name === 'car', null, { timeout: 4000 });
await sleep(450);

async function resetDrive(speed) {
  await page.evaluate((sp) => {
    const m = game.mini;
    // Steering geometry is tested without chicken collisions interfering.
    for (const c of m.chickens) {
      c.hit = true;
      c.group.visible = false;
    }
    m.x = 0;
    m.z = 42;
    m.yaw = Math.PI;
    m.roll = 0;
    m.dist = 0;
    m.speed = sp;
    m.hitShake = 0;
  }, speed);
}

async function pressFor(key, ms) {
  await page.keyboard.down(key);
  await sleep(ms);
  await page.keyboard.up(key);
  await sleep(60);
  return page.evaluate(() => {
    const m = game.mini;
    return { yaw: m.yaw, x: m.x, z: m.z, dist: m.dist, speed: m.speed };
  });
}

await resetDrive(7);
let s = await pressFor('KeyD', 450);
check(
  'D (вперёд): «Жигули» действительно едут вправо — машина смещается в +X, камера смотрит вдоль −Z, а угол поворота уменьшается',
  s.x > 0.2 && s.yaw < Math.PI - 0.2,
  JSON.stringify(s),
);
await page.screenshot({ path: 'shots/car-steer-right.png' });

await resetDrive(7);
s = await pressFor('KeyA', 450);
check(
  'A (вперёд): «Жигули» действительно едут влево — машина смещается в −X, а угол поворота увеличивается',
  s.x < -0.2 && s.yaw > Math.PI + 0.2,
  JSON.stringify(s),
);
await page.screenshot({ path: 'shots/car-steer-left.png' });

await resetDrive(7);
s = await pressFor('ArrowRight', 450);
check(
  'стрелка → (вперёд): тоже ведёт вправо, как и D — +X и уменьшение yaw',
  s.x > 0.2 && s.yaw < Math.PI - 0.2,
  JSON.stringify(s),
);

await resetDrive(7);
s = await pressFor('ArrowLeft', 450);
check(
  'стрелка ← (вперёд): тоже ведёт влево, как и A — −X и увеличение yaw',
  s.x < -0.2 && s.yaw > Math.PI + 0.2,
  JSON.stringify(s),
);

await resetDrive(-4.5);
s = await pressFor('KeyD', 450);
check(
  'D (задним ходом): машина тоже уезжает вправо по экрану — +X, хотя нос при этом заворачивает влево (yaw растёт)',
  s.x > 0.1 && s.yaw > Math.PI + 0.1,
  JSON.stringify(s),
);

await resetDrive(-4.5);
s = await pressFor('KeyA', 450);
check(
  'A (задним ходом): машина уезжает влево по экрану — −X, хотя нос при этом заворачивает вправо (yaw уменьшается)',
  s.x < -0.1 && s.yaw < Math.PI - 0.1,
  JSON.stringify(s),
);

// The original Seryozha test only checked that "D turns the wheel"; make sure that
// the direction stays correct after a real forward drive with the gas key held.
await resetDrive(0);
await page.keyboard.down('KeyW');
await sleep(500);
await page.keyboard.down('KeyD');
await sleep(350);
await page.keyboard.up('KeyD');
await page.keyboard.up('KeyW');
await sleep(80);
s = await page.evaluate(() => {
  const m = game.mini;
  return { x: m.x, yaw: m.yaw, speed: m.speed, dist: m.dist };
});
check(
  'на настоящем разгоне с зажатым газом D уводит машину вправо: x растёт, yaw меньше π',
  s.x > 0.2 && s.yaw < Math.PI - 0.05 && s.dist > 1,
  JSON.stringify(s),
);

console.log('LOGS', JSON.stringify(logs));
await browser.close();
if (failed || logs.length) process.exitCode = 1;
