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
await sleep(1000);
await page.evaluate(() => { for (const el of [...game.ui.toastEls]) el.remove(); game.ui.toastEls.length = 0; });
let s = await page.evaluate(() => ({
  count: document.getElementById('quest-count').textContent.trim(),
  rows: game.ui.getGoalRows().map((r) => r.key),
  row: document.querySelector('#quest-list .quest[data-quest="contra"]')?.innerText.replace(/\n/g, ' | '),
  near: game.near?.id,
  prompt: document.getElementById('interact-prompt').innerText.replace(/\n/g, ' | '),
  gate: !!game.world.forestGate,
  total: game.totalDone(),
}));
check('fresh game: 41 daily goals, the forest entrance is right at the start of the village', s.count === '0 / 41' && s.rows.length === 14 && s.rows[s.rows.length - 1] === 'contra' && s.row.includes('Пробиться сквозь чащу') && s.row.includes('0/1') && s.near === 'contra' && s.prompt.includes('Лесная тропа «Контра»') && s.prompt.includes('грибы, пни и крапива') && s.gate && s.total === 0, JSON.stringify(s));
await page.screenshot({ path: 'shots/contra-outside-start.png' });
await page.evaluate(() => { const g = game; g.cam.dist = 11.5; g.cam.pitch = 0.3; g.cam.yaw = Math.PI; g.snapCamera(); });
await sleep(400);
await page.screenshot({ path: 'shots/contra-entrance.png' });
await page.keyboard.press('KeyE');
await page.waitForFunction(() => game.mini?.name === 'contra', null, { timeout: 4000 });
await sleep(380);
await page.screenshot({ path: 'shots/contra-start.png' });
s = await page.evaluate(() => { const m = game.mini; return { phase: m.phase, squad: m.squadOrder.map((h) => h.name), lives: m.lives, enemyCount: m.enemies.length, types: [...new Set(m.enemies.map((e) => e.type))], playerX: m.player.x, viewW: m.viewW, stage: Boolean(m.stageRoot), heroViews: m.heroViews.length, heroModelIds: m.heroViews.map((h) => h.char.def.id), heroOutfits: m.heroViews.map((h) => h.char.def.outfit), heroMainMatch: m.heroViews.every((h) => game.characters.some((c) => c.def === h.char.def)), heroShown: m.heroViews.filter((h) => h.group.visible).map((h) => h.char.def.id), worldHidden: game.world.group.visible === false, camera3d: m.getCamera().fov, banner: document.getElementById('ct-banner').textContent, feedback: document.getElementById('ct-feed').textContent, chips: [...document.querySelectorAll('.ct-chip')].map((e) => e.textContent.trim()) }; });
check('Contra in the forest starts: squad «Луговая» (Вантей, Юрец, Тоха, Колян), 4 lives, enemies — mushrooms, stumps and nettles', s.phase === 'play' && s.squad.join(',') === 'Вантей,Юрец,Тоха,Колян' && s.lives === 4 && s.enemyCount === 16 && s.types.includes('mush') && s.types.includes('stump') && s.types.includes('nettle') && s.stage === true && s.heroViews === 4 && s.heroModelIds.join(',') === 'vantey,yurets,tokha,kolyan' && s.heroOutfits.join(',') === 'polo,sweater,jacket,radio' && s.heroMainMatch && s.heroShown.join(',') === 'vantey' && s.worldHidden && s.camera3d === 40 && s.banner.includes('ЛЕСНАЯ ТРОПА') && s.feedback.includes('Отряд «Луговая»') && s.chips.length === 4, JSON.stringify(s));

// movement with arrows
const x0 = await page.evaluate(() => game.mini.player.x);
await page.keyboard.down('ArrowRight');
await sleep(260);
await page.keyboard.up('ArrowRight');
const x1 = await page.evaluate(() => game.mini.player.x);
check('стрелка вправо ведёт героя по лесной тропе', x1 - x0 > 15, JSON.stringify({ x0, x1 }));

// jump
const y0 = await page.evaluate(() => game.mini.player.y);
await page.keyboard.press('Space');
await sleep(120);
const jumped = await page.evaluate(() => ({ y: game.mini.player.y, onGround: game.mini.player.onGround }));
check('Пробел — герой прыгает (отрывается от земли)', jumped.y < y0 - 5 && jumped.onGround === false, JSON.stringify({ y0, jumped }));
await page.waitForFunction(() => game.mini?.player?.onGround === true, null, { timeout: 2500 });

// crouch
await page.keyboard.down('ArrowDown');
await sleep(110);
const crouched = await page.evaluate(() => ({ crouch: game.mini.player.crouch, h: game.mini.player.h, vx: game.mini.player.vx }));
await page.keyboard.up('ArrowDown');
await sleep(50);
check('стрелка вниз — герой приседает и не бежит', crouched.crouch === true && crouched.h === 19 && crouched.vx === 0, JSON.stringify(crouched));

// fire
await page.keyboard.down('KeyJ');
await sleep(170);
const fired = await page.evaluate(() => ({ shots: game.mini.shotsFired, bullets: game.mini.bullets.length }));
await page.keyboard.up('KeyJ');
await page.screenshot({ path: 'shots/contra-fire.png' });
check('J (можно держать) — герой стреляет очередью, пули летят по тропе', fired.shots >= 1 && fired.bullets >= 1, JSON.stringify(fired));

// isolated kill: one mushroom one shot away
await page.evaluate(() => {
  const m = game.mini;
  m.resetLevel();
  m.bannerT = 0; m.bannerEl.classList.remove('show');
  m.invincible = 999;
  m.enemies.forEach((e, i) => { if (i !== 0) e.dead = true; });
  const e = m.enemies[0];
  e.type = 'mush'; e.x = 176; e.lo = 166; e.hi = 190; e.y = 236; e.hp = 1; e.maxHp = 2; e.awake = true; e.timer = 999; e.charge = 0; e.speed = 0; e.dead = false;
  m.player.x = 96; m.player.y = 236; m.player.vx = 0; m.player.vy = 0; m.player.onGround = true; m.player.facing = 1;
  m.cameraX = 0; m.bullets.length = 0; m.ebullets.length = 0; m.defeated = 0; m.bannerT = 0;
  m.updateHud();
});
await sleep(70);
await page.keyboard.down('KeyJ');
await page.waitForFunction(() => game.mini?.enemies?.[0]?.dead === true, null, { timeout: 2000 });
await sleep(100);
await page.keyboard.up('KeyJ');
await page.screenshot({ path: 'shots/contra-kill.png' });
s = await page.evaluate(() => { const m = game.mini; return { dead: m.enemies[0].dead, defeated: m.defeated, shots: m.shotsFired, particles: m.particles.length, score: m.defeated }; });
check('мухомор рассыпается от попаданий: счётчик побеждённых врагов растёт', s.dead === true && s.defeated === 1 && s.shots >= 2, JSON.stringify(s));

// spread capsule on the first log platform
await page.evaluate(() => {
  const m = game.mini;
  m.resetLevel();
  m.bannerT = 0; m.bannerEl.classList.remove('show');
  m.invincible = 999;
  m.enemies.forEach((e) => { e.dead = true; });
  m.player.x = 626; m.player.y = 188; m.player.vy = 0; m.player.onGround = true; m.player.vx = 0;
  m.cameraX = 200;
});
await sleep(150);
s = await page.evaluate(() => { const m = game.mini; return { taken: m.pickups[0].taken, weapon: m.weapon, label: document.getElementById('ct-weapon').textContent, feed: document.getElementById('ct-feed').textContent }; });
check('капсула-шишка на бревне даёт ВЕЕР ×3', s.taken === true && s.weapon === 'spread' && s.label.includes('ВЕЕР ×3') && s.feed.includes('капсулу') === false && s.feed.includes('ВЕЕР ×3'), JSON.stringify(s));
const shotsBefore = await page.evaluate(() => game.mini.shotsFired);
await page.keyboard.down('KeyJ');
await sleep(60);
const spread = await page.evaluate(() => ({ bullets: game.mini.bullets.length, shots: game.mini.shotsFired, weapon: game.mini.weapon }));
await page.keyboard.up('KeyJ');
check('из ВЕЕРА ×3 за один выстрел вылетает три пули', spread.weapon === 'spread' && spread.bullets >= 3 && spread.shots > shotsBefore, JSON.stringify(spread));

// team lives: hit knocks out a hero and leads to game over when all four are down
await page.evaluate(() => { const m = game.mini; m.invincible = 0; m.hurtPlayer(); });
await sleep(120);
s = await page.evaluate(() => { const m = game.mini; return { lives: m.lives, heroIdx: m.heroIdx, active: document.querySelector('.ct-chip.active')?.textContent.trim(), lost: document.querySelectorAll('.ct-chip.lost').length, weapon: m.weapon, invincible: m.invincible > 0, shownHero: m.heroViews[m.heroIdx].char.def.id, shownModelMatchesMain: m.heroViews[m.heroIdx].char.def === game.characters[1].def, feed: document.getElementById('ct-feed').textContent }; });
check('попадание выбивает бойца: на тропе следующий герой, оружие сбрасывается, есть короткая неуязвимость', s.lives === 3 && s.heroIdx === 1 && s.active === 'Юрец' && s.shownHero === 'yurets' && s.shownModelMatchesMain && s.lost === 1 && s.weapon === 'single' && s.invincible === true && s.feed.includes('выбыл') && s.feed.includes('Юрец'), JSON.stringify(s));
await page.evaluate(() => { const m = game.mini; m.hurtPlayer(); });
await sleep(60);
const ignored = await page.evaluate(() => game.mini.lives);
check('во время неуязвимости повторное попадание не отнимает бойца', ignored === 3, JSON.stringify({ ignored }));
await page.evaluate(() => { const m = game.mini; for (let i = 0; i < 3; i++) { m.invincible = 0; m.hurtPlayer(); } });
await sleep(350);
s = await page.evaluate(() => { const m = game.mini; return { lives: m.lives, phase: m.phase, won: m.won, summary: document.getElementById('ct-summary').innerText.replace(/\n/g, ' | '), summaryHidden: document.getElementById('ct-summary').hidden, progressed: game.progress.contra.done, total: game.totalDone(), quest: document.getElementById('quest-count').textContent.trim() }; });
check('когда выбывают все четверо — «ЧАЩА НЕ ПУСТИЛА», прогресса нет', s.lives === 0 && s.phase === 'done' && s.won === false && s.summary.includes('ЧАЩА НЕ ПУСТИЛА') && s.summaryHidden === false && s.progressed === false && s.total === 0 && s.quest === '0 / 41', JSON.stringify({ ...s, summary: s.summary.slice(0, 200) }));
await page.screenshot({ path: 'shots/contra-fail.png' });
await page.keyboard.press('KeyR');
await page.waitForFunction(() => game.mini?.phase === 'play' && game.mini.lives === 4, null, { timeout: 2500 });
await sleep(200);
s = await page.evaluate(() => { const m = game.mini; return { lives: m.lives, heroIdx: m.heroIdx, x: m.player.x, summaryHidden: document.getElementById('ct-summary').hidden, doneClass: m.el.classList.contains('done'), enemies: m.enemies.filter((e) => !e.dead).length }; });
check('R — заново с тропы: все четверо в строю, враги вернулись', s.lives === 4 && s.heroIdx === 0 && s.x < 80 && s.summaryHidden && !s.doneClass && s.enemies === 16, JSON.stringify(s));

// boss: enter the clearing, then finish Пень-Патриарх one shot away
await page.evaluate(() => {
  const m = game.mini;
  m.bannerT = 0; m.bannerEl.classList.remove('show');
  m.invincible = 999;
  m.enemies.forEach((e) => { e.dead = true; });
  m.player.x = 2700; m.player.y = 236; m.player.vx = 0; m.player.vy = 0; m.player.onGround = true; m.player.facing = 1; m.player.aim = 'side';
  m.cameraX = 2568; m.bullets.length = 0; m.ebullets.length = 0;
});
await page.waitForFunction(() => Boolean(game.mini?.boss) && !game.mini.bossbarEl.hidden, null, { timeout: 2500 });
await sleep(850);
await page.screenshot({ path: 'shots/contra-boss.png' });
s = await page.evaluate(() => { const m = game.mini; const b = m.boss; return { hp: b.hp, maxHp: b.maxHp, x: b.x, bossbarHidden: m.bossbarEl.hidden, bossbarText: document.getElementById('ct-bossbar').innerText.replace(/\n/g, ' | '), banner: document.getElementById('ct-banner').textContent }; });
check('в конце тропы появляется босс ПЕНЬ-ПАТРИАРХ с полоской здоровья', s.hp === 52 && s.maxHp === 52 && s.bossbarHidden === false && s.bossbarText.includes('ПЕНЬ-ПАТРИАРХ'), JSON.stringify(s));
await page.evaluate(() => { const m = game.mini; m.boss.hp = 1; });
await page.keyboard.down('KeyJ');
await page.waitForFunction(() => game.mini?.boss?.dying > 0 || game.mini?.phase === 'done', null, { timeout: 2500 });
await page.keyboard.up('KeyJ');
await sleep(450);
await page.screenshot({ path: 'shots/contra-boss-hit.png' });
await page.waitForFunction(() => game.mini?.phase === 'done', null, { timeout: 5000 });
await sleep(450);
await page.screenshot({ path: 'shots/contra-summary.png' });
s = await page.evaluate(() => { const m = game.mini; const pc = game.progress.contra; return { won: m.won, phase: m.phase, hp: m.boss?.hp, done: pc.done, wins: pc.wins, best: pc.best, total: game.totalDone(), quest: document.getElementById('quest-count').textContent.trim(), rowClass: document.querySelector('#quest-list .quest[data-quest="contra"]').className, row: document.querySelector('#quest-list .quest[data-quest="contra"]').innerText.replace(/\n/g, ' | '), summary: document.getElementById('ct-summary').innerText.replace(/\n/g, ' | '), summaryHidden: document.getElementById('ct-summary').hidden, vibe: game.progress.vibe, toast: document.getElementById('toast-root').innerText }; });
check('Пень-Патриарх повержен — «ЧАЩА ПОКОРЕНА!»: 41-е дело, +300 вайба, счётчик 1 / 41', s.won === true && s.phase === 'done' && s.hp === 0 && s.done === true && s.wins === 1 && s.best > 0 && s.total === 1 && s.quest === '1 / 41' && s.rowClass.includes('done') && s.row.includes('1/1') && s.summaryHidden === false && s.summary.includes('ЧАЩА ПОКОРЕНА') && s.summary.includes('Пень-Патриарх') && s.summary.includes('Луговая') && s.vibe === 300 && s.toast.includes('Чаща пройдена'), JSON.stringify({ ...s, summary: s.summary.slice(0, 260) }));

// close summary and check prompt + persistence
await page.keyboard.press('Space');
await page.waitForFunction(() => !game.mini);
await sleep(400);
s = await page.evaluate(() => ({ state: game.state, prompt: document.getElementById('interact-prompt').innerText.replace(/\n/g, ' | '), rowClass: document.querySelector('#quest-list .quest[data-quest="contra"]').className, quest: document.getElementById('quest-count').textContent.trim() }));
check('после победы возвращаемся к лесной тропе; подсказка предлагает сыграть ещё раз', s.state === 'playing' && s.prompt.includes('Отряд уже пробился сквозь чащу') && s.prompt.includes('сыграть ещё раз') && s.rowClass.includes('done') && s.quest === '1 / 41', JSON.stringify(s));
await page.screenshot({ path: 'shots/contra-after.png' });
await page.reload({ waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => !!window.game);
await sleep(700);
await page.click('#start-btn');
await sleep(900);
s = await page.evaluate(() => ({ done: game.progress.contra.done, wins: game.progress.contra.wins, best: game.progress.contra.best, total: game.totalDone(), quest: document.getElementById('quest-count').textContent.trim(), rowClass: document.querySelector('#quest-list .quest[data-quest="contra"]').className, saved: JSON.parse(localStorage.getItem('lugovaya-save-v3')).contra }));
check('победа в чаще и 41-е дело сохраняются после перезагрузки', s.done === true && s.wins === 1 && s.best > 0 && s.total === 1 && s.quest === '1 / 41' && s.rowClass.includes('done') && s.saved?.done === true && s.saved?.wins === 1 && s.saved?.best > 0, JSON.stringify(s));
console.log('LOGS', JSON.stringify(logs));
await browser.close();
