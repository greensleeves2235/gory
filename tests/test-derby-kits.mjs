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
await sleep(1600);

const data = await page.evaluate(() => {
  const m = game.mini;
  const heroes = Object.fromEntries(game.characters.map((c) => [c.def.name, c]));
  const px = (img, x, y) => [...img.getContext('2d').getImageData(x, y, 1, 1).data].slice(0, 3);
  const players = m.players.map((p) => {
    const c = p.character;
    const img = p.kit?.shirt?.map?.image;
    let numberDecals = 0;
    c.parts.torso.traverse((o) => {
      if (o.isMesh && o.material?.transparent && o.material?.map) numberDecals++;
    });
    const hero = heroes[p.name];
    return {
      name: p.name,
      team: p.team,
      role: p.role,
      hasCharacter: Boolean(c),
      rootName: c?.root?.name || null,
      outfit: c?.def?.outfit || null,
      parts: {
        head: Boolean(c?.parts?.head),
        torso: Boolean(c?.parts?.torso),
        arms: Boolean(c?.parts?.armL && c?.parts?.armR),
        legs: Boolean(c?.parts?.legL && c?.parts?.legR),
        eyes: c?.eyes?.length || 0,
      },
      ownHeroModel: hero ? {
        sameId: c.def.id === hero.def.id,
        sameSkin: c.def.skin === hero.def.skin,
        sameHair: c.def.hair === hero.def.hair,
        sameHairStyle: c.def.hairStyle === hero.def.hairStyle,
        sameBandana: c.def.bandanaColor === hero.def.bandanaColor,
        sameGlasses: Boolean(c.def.glasses) === Boolean(hero.def.glasses),
        sameScale: c.def.scale === hero.def.scale,
        separateRoot: c.root !== hero.root,
        heroHiddenInDerby: hero.root.visible === false,
      } : null,
      kit: {
        number: p.kit.number,
        colors: p.kit.colors,
        hoops: p.kit.hoops,
        shirtHasMap: Boolean(p.kit.shirt.map),
        shirtMapSize: img ? [img.width, img.height] : null,
        base: img ? px(img, 128, 100) : null,
        hoop: img ? px(img, 128, 50) : null,
        topBand: img ? px(img, 128, 357) : null,
        shorts: p.kit.shorts.color.getHexString(),
        socks: p.kit.socks.color.getHexString(),
        numberDecals,
      },
      groupChildren: p.group.children.length,
      spriteChildren: p.group.children.filter((o) => o.isSprite).length,
      hasFloatingLabel: Boolean(p.group.userData.sprite || p.group.userData.tex || p.group.userData.mat),
      ring: p.ring.visible,
    };
  });
  const lineup = [...m.el.querySelectorAll('.db-lineup')].map((e) => e.innerText.replace(/\s+/g, ' ').trim());
  const rect = (sel) => {
    const r = m.el.querySelector(sel)?.getBoundingClientRect();
    return r ? { top: +r.top.toFixed(1), bottom: +r.bottom.toFixed(1), left: +r.left.toFixed(1) } : null;
  };
  return {
    players,
    lineup,
    top: rect('.db-top'),
    sub: rect('.db-sub'),
    feed: rect('.db-feed'),
    active: m.players[m.activeIdx].name,
    activeLineup: m.el.querySelector('.db-gory .db-lineup span.is-active')?.innerText.replace(/\s+/g, ' ').trim() || null,
    leftoverNameElements: m.el.querySelectorAll('.db-name, .db-player-name').length,
  };
});
const gory = data.players.filter((p) => p.team === 0);
const bab = data.players.filter((p) => p.team === 1);
const isWhite = (a) => a.every((v) => v > 210);
const isGreen = (a) => a[1] > a[0] + 50 && a[1] > a[2] + 25;
const isRed = (a) => a[0] > a[1] + 80 && a[0] > a[2] + 80;
const sameColors = (a, b) => a.every((v, i) => v === b[i]);

check(
  'в дерби восемь Character-моделей: у Гор — родные герои Вантей, Юрец, Тоха, Колян (те же лица, причёски, банданы, очки и пропорции, но отдельные копии); Бабурино — Семён, Прохор, Дёма, Кузя',
  data.players.length === 8 && gory.length === 4 && bab.length === 4 && gory.map((p) => p.name).join(',') === 'Колян,Тоха,Юрец,Вантей' && bab.map((p) => p.name).join(',') === 'Семён,Прохор,Дёма,Кузя' && data.players.every((p) => p.hasCharacter && p.outfit === 'football' && p.parts.head && p.parts.torso && p.parts.arms && p.parts.legs && p.parts.eyes === 2) && gory.every((p) => p.ownHeroModel && Object.values(p.ownHeroModel).every(Boolean)) && gory.map((p) => p.rootName).join(',') === 'char-kolyan,char-tokha,char-yurets,char-vantey',
  JSON.stringify(data.players.map((p) => ({ name: p.name, root: p.rootName, outfit: p.outfit, parts: p.parts, hero: p.ownHeroModel }))),
);

check(
  'ГорЫ все четверо — в одинаковых футболках: родная модель одевается в зелёно-белые полосы (изумрудная ткань + белые кольца, коллары и гетры), одинаковые зелёные трусы; у всех есть номера на груди и спине',
  gory.every((p) => {
    const k = p.kit;
    return k.colors.shirt === '#2d9554' && k.colors.trim === '#f6f3e7' && k.colors.shorts === '#286342' && k.colors.socks === '#ede7d6' && k.hoops === true && k.shirtHasMap && k.shirtMapSize.join('x') === '256x384' && isGreen(k.base) && isWhite(k.hoop) && isWhite(k.topBand) && k.shorts === '286342' && k.socks === 'ede7d6' && k.numberDecals >= 1;
  }) && gory.every((p) => sameColors(p.kit.base, gory[0].kit.base) && sameColors(p.kit.hoop, gory[0].kit.hoop) && sameColors(p.kit.topBand, gory[0].kit.topBand)),
  JSON.stringify(gory.map((p) => ({ name: p.name, ...p.kit }))),
);

check(
  'Бабурино все четверо — в красных футболках и белых трусах (и красных гетрах); красная ткань с белой полосой-воротником, у всех номера; форма отличается от горовской',
  bab.every((p) => {
    const k = p.kit;
    return k.colors.shirt === '#b5222b' && k.colors.trim === '#f4efe2' && k.colors.shorts === '#f4efe2' && k.colors.socks === '#b5222b' && k.hoops === false && k.shirtHasMap && k.shirtMapSize.join('x') === '256x384' && isRed(k.base) && isRed(k.hoop) && isWhite(k.topBand) && k.shorts === 'f4efe2' && k.socks === 'b5222b' && k.numberDecals >= 1;
  }) && bab.every((p) => sameColors(p.kit.base, bab[0].kit.base) && sameColors(p.kit.hoop, bab[0].kit.hoop)),
  JSON.stringify(bab.map((p) => ({ name: p.name, ...p.kit }))),
);

check(
  'номера игроков: ГорЫ — 1 Колян, 4 Тоха, 8 Юрец, 10 Вантей; Бабурино — 1 Семён, 3 Прохор, 6 Дёма, 9 Кузя',
  gory.map((p) => `${p.kit.number} ${p.name}`).join(', ') === '1 Колян, 4 Тоха, 8 Юрец, 10 Вантей' && bab.map((p) => `${p.kit.number} ${p.name}`).join(', ') === '1 Семён, 3 Прохор, 6 Дёма, 9 Кузя',
  JSON.stringify(data.players.map((p) => `${p.kit.number} ${p.name}`)),
);

check(
  'плавающих плашек над головами больше нет: у игроков только модель и активное кольцо, шильдиков-спрайтов ноль; имена и номера переехали в компактные составы команд в верхней панели',
  data.players.every((p) => p.groupChildren === 2 && p.spriteChildren === 0 && !p.hasFloatingLabel) && data.leftoverNameElements === 0 && data.lineup.length === 2 && data.lineup[0] === '1 Колян 4 Тоха 8 Юрец 10 Вантей' && data.lineup[1] === '1 Семён 3 Прохор 6 Дёма 9 Кузя',
  JSON.stringify({ lineup: data.lineup, elements: data.leftoverNameElements, groups: data.players.map((p) => [p.groupChildren, p.spriteChildren, p.hasFloatingLabel]) }),
);

check(
  'верхняя панель с составами не наезжает на строку таймера и ленту комментатора: шапка → таймер → фид идут с зазором; кольцо только у активного Горца',
  data.top.bottom <= data.sub.top && data.sub.bottom <= data.feed.top && gory.filter((p) => p.ring).length === 1 && bab.every((p) => !p.ring) && gory.find((p) => p.ring)?.name === data.active && data.activeLineup?.includes(data.active),
  JSON.stringify({ top: data.top, sub: data.sub, feed: data.feed, active: data.active, activeLineup: data.activeLineup, rings: gory.filter((p) => p.ring).map((p) => p.name) }),
);

await page.screenshot({ path: 'shots/derby-kits.png' });
await page.screenshot({ path: 'shots/derby-kits-zoom.png', clip: { x: 420, y: 280, width: 600, height: 380 } });

console.log('LOGS', JSON.stringify(logs));
await browser.close();
if (failed || logs.length) process.exitCode = 1;
