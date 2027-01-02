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
  for (const el of [...game.ui.toastEls]) el.remove();
  game.ui.toastEls.length = 0;
  const g = game;
  g.leader.pos.set(-8.55, 0, -83.2);
  g.leader.vx = g.leader.vz = 0;
  g.leader.yaw = -Math.PI / 2;
  g.resetTrailAt(g.leader.pos.x, g.leader.pos.z, g.leader.yaw);
  g.snapFollowers();
  g.cam.yaw = -Math.PI / 2 + 0.28;
  g.cam.dist = 8.4;
  g.cam.pitch = 0.3;
  g.snapCamera();
});
await page.waitForFunction(() => game.near?.id === 'derby', null, { timeout: 4000 });
await sleep(400);
await page.keyboard.press('KeyE');
await page.waitForFunction(() => game.mini?.name === 'derby', null, { timeout: 4000 });
await sleep(1500);

const data = await page.evaluate(() => {
  const m = game.mini;
  const hex = (mat) => mat.color.getHexString();
  const sampleBadge = (sprite) => {
    const c = sprite.material.map.image;
    const ctx = c.getContext('2d');
    return [...ctx.getImageData(28, 64, 1, 1).data];
  };
  return m.players.map((p) => {
    const kit = p.group.userData.kit;
    const rigChildren = p.rig.children;
    const countMat = (mat) => rigChildren.filter((mesh) => mesh.material === mat).length;
    return {
      name: p.name,
      team: p.team,
      role: p.role,
      shirt: hex(kit.shirt),
      shirt2: hex(kit.shirt2),
      shorts: hex(kit.shorts),
      socks: hex(kit.socks),
      striped: kit.striped,
      shirtMeshes: countMat(kit.shirt),
      trimMeshes: countMat(kit.shirt2),
      shortsMeshes: countMat(kit.shorts),
      badgeW: p.group.userData.tex.image.width,
      badgeH: p.group.userData.tex.image.height,
      badgeScale: p.group.userData.sprite.scale.toArray().map((v) => +v.toFixed(3)),
      badgeY: p.group.userData.sprite.position.y,
      badgePixel: sampleBadge(p.group.userData.sprite),
      ring: p.ring.visible,
      ringColor: p.ring.material.color.getHexString(),
    };
  });
});
const gory = data.filter((p) => p.team === 0);
const bab = data.filter((p) => p.team === 1);
const uniform = (arr, field) => arr.every((p) => p[field] === arr[0][field]);

check('в дерби те же восемь игроков: слева ГорЫ — Колян, Тоха, Юрец, Вантей; справа Бабурино — Семён, Прохор, Дёма, Кузя', data.length === 8 && gory.map((p) => p.name).join(',') === 'Колян,Тоха,Юрец,Вантей' && bab.map((p) => p.name).join(',') === 'Семён,Прохор,Дёма,Кузя', JSON.stringify(data.map((p) => p.name)));

check(
  'все четверо из Гор — в одинаковых футболках: зелёная основа с белыми поперечными полосами, одинаковые зелёные трусы и светлые гетры; полосатость включена у всех, включая вратаря Коляна',
  uniform(gory, 'shirt') && uniform(gory, 'shirt2') && uniform(gory, 'shorts') && uniform(gory, 'socks') && gory.every((p) => p.shirt === '2d9554' && p.shirt2 === 'f6f3e7' && p.shorts === '286342' && p.socks === 'ede7d6' && p.striped === true) && gory.every((p) => p.shirtMeshes >= 5 && p.trimMeshes >= 4 && p.shortsMeshes >= 1),
  JSON.stringify(gory.map((p) => ({ name: p.name, shirt: p.shirt, shirt2: p.shirt2, shorts: p.shorts, socks: p.socks, striped: p.striped, meshes: p.shirtMeshes, trim: p.trimMeshes }))),
);

check(
  'Бабурино — все четверо, включая вратаря Семёна, в красных футболках и белых трусах; красные гетры завершают форму',
  uniform(bab, 'shirt') && uniform(bab, 'shirt2') && uniform(bab, 'shorts') && uniform(bab, 'socks') && bab.every((p) => p.shirt === 'b5222b' && p.shirt2 === 'f4efe2' && p.shorts === 'f4efe2' && p.socks === 'b5222b' && p.striped === false) && bab.every((p) => p.shirtMeshes >= 5 && p.trimMeshes >= 1 && p.shortsMeshes >= 1),
  JSON.stringify(bab.map((p) => ({ name: p.name, shirt: p.shirt, shirt2: p.shirt2, shorts: p.shorts, socks: p.socks, striped: p.striped, meshes: p.shirtMeshes, trim: p.trimMeshes }))),
);

const rgb = (hex) => [parseInt(hex.slice(0, 2), 16), parseInt(hex.slice(2, 4), 16), parseInt(hex.slice(4, 6), 16)];
const isWhite = (h) => rgb(h).every((v) => v > 210);
const isGreen = (h) => { const [r, g, b] = rgb(h); return g > r + 25 && g > b + 15; };
const isRed = (h) => { const [r, g, b] = rgb(h); return r > g + 80 && r > b + 80; };
check('цвета читаются как бело-зелёные у Гор (белый + зелёный) и красно-белые у Бабурино (красная футболка + белые трусы)', isGreen(gory[0].shirt) && isWhite(gory[0].shirt2) && isWhite(gory[0].socks) && isRed(bab[0].shirt) && isWhite(bab[0].shorts) && isWhite(bab[0].shirt2) && gory[0].shirt !== bab[0].shirt, JSON.stringify({ gory: [gory[0].shirt, gory[0].shirt2, gory[0].shorts, gory[0].socks], bab: [bab[0].shirt, bab[0].shirt2, bab[0].shorts, bab[0].socks] }));

check(
  'именные плашки над каждым игроком стали крупнее и подняты выше головы: 512×128, 1.5×0.375, у Гор тёмно-зелёная плашка, у Бабурино — красная; имена всех восьми уникальны',
  data.every((p) => p.badgeW === 512 && p.badgeH === 128 && p.badgeScale.join(',') === '1.5,0.375,1' && p.badgeY === 2.3) && new Set(data.map((p) => p.name)).size === 8 && gory.every((p) => p.badgePixel[1] > p.badgePixel[0] && p.badgePixel[3] > 180) && bab.every((p) => p.badgePixel[0] > p.badgePixel[1] && p.badgePixel[3] > 180),
  JSON.stringify(data.map((p) => ({ name: p.name, size: [p.badgeW, p.badgeH], scale: p.badgeScale, y: p.badgeY, pixel: p.badgePixel.slice(0, 3) }))),
);

check('управляемый игрок по-прежнему один: жёлтое кольцо только у активного Горца, у Бабурино колец нет', gory.filter((p) => p.ring).length === 1 && bab.every((p) => !p.ring), JSON.stringify(data.filter((p) => p.ring).map((p) => p.name)));

await page.screenshot({ path: 'shots/derby-kits.png' });
await page.screenshot({ path: 'shots/derby-kits-zoom.png', clip: { x: 420, y: 280, width: 600, height: 380 } });

console.log('LOGS', JSON.stringify(logs));
await browser.close();
if (failed || logs.length) process.exitCode = 1;
