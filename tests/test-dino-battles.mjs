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

// 1. Dino battles live on the street bench on the right side of Lugovaya (near house #2).
// The bench is locked until all eight dinosaur figurines are collected.
await page.evaluate(() => {
  const g = game;
  const ids = g.world.pickups.filter((p) => p.kind === 'dino').map((p) => p.id);
  g.progress.dinos = ids.slice(0, 7);
  g.ui.refresh();
  g.leader.pos.set(7.25, 0, 70.3);
  g.leader.vx = g.leader.vz = 0;
  g.leader.yaw = -Math.PI / 2;
  g.snapCamera();
});
await page.waitForFunction(() => game.near?.id === 'dino-bench', null, { timeout: 3000 });
await sleep(450);
let s = await page.evaluate(() => ({
  prompt: document.getElementById('interact-prompt').innerText.replace(/\n/g, ' | '),
  dinos: game.progress.dinos.length,
  bench: game.world.interactables.find((x) => x.kind === 'dino-bench') ? { id: 'dino-bench', x: game.world.interactables.find((x) => x.kind === 'dino-bench').pos.x, z: game.world.interactables.find((x) => x.kind === 'dino-bench').pos.z } : null,
}));
check('с семью динозаврами на скамейке: подсказка «Скамейка динозавровых боёв» и прогресс 7/8, игра ещё не открыта', s.prompt.includes('Скамейка динозавровых боёв') && s.prompt.includes('собрано 7/8') && s.dinos === 7 && s.bench?.id === 'dino-bench' && s.bench.x === 7.25 && s.bench.z === 70.3, JSON.stringify(s));
await page.keyboard.press('KeyE');
await sleep(350);
s = await page.evaluate(() => ({ mini: game.mini?.name || null, toast: document.getElementById('toast-root').innerText.replace(/\n/g, ' | ') }));
check('E на скамейке без полной коллекции не запускает бой: звучит подсказка «Собери всех динозавриков — 7/8» и совет садиться на скамейку позже', s.mini === null && s.toast.includes('Скамейка динозавровых боёв') && s.toast.includes('Собери всех динозавриков — 7/8') && s.toast.includes('садись на скамейку'), JSON.stringify(s));
await page.evaluate(() => {
  const g = game;
  g.progress.dinos = g.world.pickups.filter((p) => p.kind === 'dino').map((p) => p.id);
  g.ui.refresh();
});
await sleep(400);
s = await page.evaluate(() => ({ prompt: document.getElementById('interact-prompt').innerText.replace(/\n/g, ' | '), dinos: game.progress.dinos.length }));
check('когда все восемь динозавриков собраны, скамейка зовёт на «Динозавровые бои» — нажми E', s.prompt.includes('Скамейка зовёт: «Динозавровые бои»! Нажми E') && s.dinos === 8, JSON.stringify(s));
await page.screenshot({ path: 'shots/dino-bench-world.png' });
await page.keyboard.press('KeyE');
await page.waitForFunction(() => game.mini?.name === 'dino-battles', null, { timeout: 4000 });
await sleep(400);

// 2. The fight is staged on the real Lugovaya bench: real street behind, two detailed
// figs held by two child palms (to the wrist) gripping their torsos from the screen edges.
s = await page.evaluate(() => {
  const m = game.mini;
  return {
    phase: m.phase,
    round: m.round,
    fighters: m.fighters.map((f) => {
      let modelMeshes = 0;
      f.model.traverse((o) => { if (o.isMesh) modelMeshes++; });
      return { name: f.def.name, id: f.def.id, hp: f.hp, actor: f.actor.name, model: f.model.name, hand: f.hand.name, handScaleX: f.hand.scale.x, holds: f.hand.userData.holds, pose: f.hand.userData.pose, handParts: f.hand.children.length, modelMeshes, handParent: f.hand.parent === f.actor, modelOnActor: f.model.parent === f.actor };
    }),
    stage: Boolean(m.stageRoot),
    stagePos: m.stageRoot.position.toArray().map((v) => +v.toFixed(2)),
    stageRot: +m.stageRoot.rotation.y.toFixed(3),
    stageScale: m.stageRoot.scale.x,
    worldVisible: game.world.group.visible,
    charsHidden: game.characters.every((c) => !c.root.visible),
    ringHidden: game.selectRing.visible === false,
    banner: document.getElementById('dn-banner-main').textContent,
    leftName: document.querySelector('.dn-fighter-left .dn-name b')?.textContent,
    rightName: document.querySelector('.dn-fighter-right .dn-name b')?.textContent,
    timer: document.getElementById('dn-timer').textContent,
    help: document.querySelector('.dn-help')?.textContent,
    cameraX: +game.camera.position.x.toFixed(2),
    cameraY: +game.camera.position.y.toFixed(2),
    cameraZ: +game.camera.position.z.toFixed(2),
    camFov: +game.camera.fov.toFixed(1),
    bgVisible: Boolean(game.world.sky?.visible),
  };
});
check(
  '«Динозавровые бои» идут на скамейке в реальной Луговой: мир и дом №2 видны, герои спрятаны; две детальные фигурки — Тираннозавр и Спинозавр — в руках-ладонях до запястья, левая рука держит за туловище слева, правая справа',
  s.phase === 'announce' && s.round === 1 && s.fighters.length === 2 && s.fighters[0].id === 'rex' && s.fighters[1].id === 'spino' && s.fighters[0].model === 'dino-trex' && s.fighters[1].model === 'dino-spino' && s.fighters[0].hand === 'child-hand-left' && s.fighters[1].hand === 'child-hand-right' && s.fighters[0].handScaleX === -1 && s.fighters[1].handScaleX === 1 && s.fighters[0].holds === 'torso' && s.fighters[1].holds === 'torso' && s.fighters[0].pose === 'palm-to-wrist' && s.fighters[1].pose === 'palm-to-wrist' && s.fighters[0].handParts >= 20 && s.fighters[1].handParts >= 20 && s.fighters[0].modelMeshes >= 30 && s.fighters[1].modelMeshes >= 30 && s.fighters[0].handParent && s.fighters[1].handParent && s.fighters[0].modelOnActor && s.fighters[1].modelOnActor && s.stage && s.stagePos.join(',') === '8.85,0.51,70.3' && Math.abs(s.stageRot + Math.PI / 2) < 0.001 && s.stageScale === 0.36 && s.worldVisible && s.bgVisible && s.charsHidden && s.ringHidden && s.banner === 'ROUND 1' && s.leftName === 'ТИРАННОЗАВР' && s.rightName === 'СПИНОЗАВР' && s.timer === '60' && s.help.includes('J — укус') && s.help.includes('K — удар хвостом') && s.help.includes('L — ярость'),
  JSON.stringify(s),
);
await page.screenshot({ path: 'shots/dino-battles-round.png' });
await page.waitForFunction(() => game.mini?.phase === 'fight', null, { timeout: 4000 });
await sleep(650);
s = await page.evaluate(() => ({
  phase: game.mini.phase,
  camX: game.camera.position.x,
  camZ: game.camera.position.z,
  fov: game.camera.fov,
  timer: game.mini.timer,
  round: game.mini.round,
  worldAgain: game.world.group.visible,
  banner: document.getElementById('dn-banner-main').textContent,
}));
check('после гонга ROUND 1 → FIGHT!: бой начинается, таймер пошёл, камера стоит сбоку у скамейки (Луговая видна за боем)', s.phase === 'fight' && s.timer < 60 && s.camX > 6.6 && s.camX < 7.5 && Math.abs(s.camZ - 70.3) < 0.25 && s.worldAgain && Math.abs(s.fov - 38) < 0.1, JSON.stringify(s));
await page.screenshot({ path: 'shots/dino-battles-fight.png' });

// 3. Deterministic control/mechanics checks: the AI still moves and attacks in real play,
// but for these checks we park it on its side so each hit is measurable.
await page.evaluate(() => {
  const m = game.mini;
  m._updateAi = function (f) { f.aiMove = 0; f.aiBlockT = 0; f.aiTimer = 99; };
  m.fighters[0].x = -1.2;
  m.fighters[1].x = 1.2;
});
await page.keyboard.down('KeyD');
await sleep(240);
await page.keyboard.up('KeyD');
const movedRight = await page.evaluate(() => +game.mini.fighters[0].x.toFixed(2));
await page.keyboard.down('KeyA');
await sleep(240);
await page.keyboard.up('KeyA');
s = await page.evaluate(() => ({ x: +game.mini.fighters[0].x.toFixed(2), hp: game.mini.fighters.map((f) => f.hp) }));
check('A/D двигают фигурку игрока по столу: D — вправо, A — влево', movedRight > -0.95 && s.x < movedRight - 0.2, JSON.stringify({ movedRight, ...s }));

const resetFight = async (leftX = 0, rightX = 1.0) => {
  await page.evaluate(({ l, r }) => {
    const m = game.mini;
    const a = m.fighters[0], b = m.fighters[1];
    for (const f of [a, b]) { f.action = null; f.actionKind = null; f.actionHit = false; f.actionT = 0; f.stun = 0; f.cooldown = 0; f.y = 0; f.vy = 0; f.onGround = true; f.blocking = false; f.hitT = 0; f.rage = 0; }
    a.hp = 100;
    b.hp = 100;
    a.x = l;
    b.x = r;
    m.combo = 0;
    m.comboT = 0;
    m.bestCombo = 0;
    m.hitsLanded = 0;
    m.specialsLanded = 0;
  }, { l: leftX, r: rightX });
  await sleep(60);
};

await resetFight();
await page.keyboard.press('KeyJ');
await page.waitForFunction(() => game.mini.hitsLanded >= 1, null, { timeout: 2000 });
await sleep(70);
s = await page.evaluate(() => {
  const m = game.mini;
  return {
    hp: m.fighters.map((f) => f.hp),
    combo: m.combo,
    rage: m.fighters[0].rage,
    hits: m.hitsLanded,
    feed: document.getElementById('dn-feed').textContent,
    particles: m._particles.length,
    shake: m.shake,
    hpWidth: document.getElementById('dn-hp-right').style.width,
  };
});
check('J — быстрый укус: −7 здоровья Спинозавру, +12 ярости, комбо 1, искры и полоска здоровья справа уменьшилась', s.hp[1] === 93 && s.hp[0] === 100 && s.combo === 1 && s.rage === 12 && s.hits === 1 && s.feed === 'УКУС! −7' && s.particles > 0 && s.hpWidth === '93%', JSON.stringify(s));
await page.screenshot({ path: 'shots/dino-battles-hit.png' });

await resetFight();
await page.keyboard.press('KeyK');
await page.waitForFunction(() => game.mini.fighters[1].hp < 100, null, { timeout: 2000 });
s = await page.evaluate(() => ({
  hp: game.mini.fighters.map((f) => f.hp),
  hitKind: game.mini.koMove,
  action: game.mini.fighters[0].actionKind,
  hits: game.mini.hitsLanded,
  feed: document.getElementById('dn-feed').textContent,
  particles: game.mini._particles.length,
}));
check('K — тяжёлый удар хвостом: −14 здоровья, сильнее искры и отбрасывание', s.hp[1] === 86 && s.action === 'heavy' && s.hits === 1 && s.feed === 'ХВОСТ! −14' && s.particles > 0, JSON.stringify(s));

// Guard: hold S, let the CPU throw a light bite; it should only chip.
await resetFight();
await page.keyboard.down('KeyS');
await sleep(180);
await page.evaluate(() => { const m = game.mini; m._startAction(m.fighters[1], 'light'); });
await page.waitForFunction(() => game.mini.fighters[0].hp < 100, null, { timeout: 2000 });
s = await page.evaluate(() => ({
  hp: game.mini.fighters.map((f) => f.hp),
  block: game.mini.fighters[0].blocking,
  feed: document.getElementById('dn-feed').textContent,
  particles: game.mini._particles.length,
}));
await page.keyboard.up('KeyS');
check('S — блок: вражеский укус не отнимает 7, а только 2 здоровья (25%); вспыхивает «БЛОК!»', s.hp[0] === 98 && s.hp[1] === 100 && s.feed.startsWith('БЛОК!') && s.feed.includes('2 урона') && s.particles > 0, JSON.stringify(s));

// Special is locked before the rage bar is full and becomes a huge hit when it is full.
await resetFight();
await page.keyboard.press('KeyL');
await sleep(120);
s = await page.evaluate(() => ({ action: game.mini.fighters[0].action, feed: document.getElementById('dn-feed').textContent, rage: game.mini.fighters[0].rage }));
check('L при пустой шкале ярости не запускает спешл — подсказка просит наполнить шкалу', s.action === null && s.feed.includes('Ярость ещё не полна') && s.rage === 0, JSON.stringify(s));
await page.evaluate(() => { const m = game.mini; m.fighters[0].rage = 100; m._updateHud?.(); });
await sleep(80);
s = await page.evaluate(() => ({ hint: document.getElementById('dn-rage-hint').textContent, fill: document.getElementById('dn-rage-fill').style.width, full: document.getElementById('dn-rage-fill').classList.contains('full') }));
check('полная шкала ярости загорается: подсказка «L — ЯРОСТЬ ГОТОВА!»', s.hint.includes('ЯРОСТЬ ГОТОВА') && s.fill === '100%' && s.full, JSON.stringify(s));
await page.keyboard.press('KeyL');
await page.waitForFunction(() => game.mini.specialsLanded >= 1, null, { timeout: 2500 });
await sleep(70);
s = await page.evaluate(() => ({
  hp: game.mini.fighters.map((f) => f.hp),
  rage: game.mini.fighters[0].rage,
  specials: game.mini.specialsLanded,
  action: game.mini.fighters[0].actionKind,
  feed: document.getElementById('dn-feed').textContent,
  particles: game.mini._particles.length,
  shake: game.mini.shake,
}));
check('при полной ярости L показывает «ЯРОСТЬ ЮРСКОГО ПЕРИОДА»: −30 здоровья, шкала обнулилась, большой взрыв искр и тряска', s.hp[1] === 70 && s.rage === 0 && s.specials === 1 && s.action === 'special' && s.feed.includes('ЯРОСТЬ ЮРСКОГО ПЕРИОДА') && s.feed.includes('−30') && s.particles > 15 && s.shake > 0.4, JSON.stringify(s));
await page.screenshot({ path: 'shots/dino-battles-special.png' });

// Sprite jump.
await resetFight();
await page.keyboard.press('KeyW');
await sleep(160);
s = await page.evaluate(() => ({ y: +game.mini.fighters[0].y.toFixed(2), onGround: game.mini.fighters[0].onGround }));
check('W — фигурка прыгает над столом', s.y > 0.2 && s.onGround === false, JSON.stringify(s));
await page.waitForFunction(() => game.mini.fighters[0].onGround === true, null, { timeout: 3000 });

// 4. KO, round reset, DIНO-ФИНИШ special and the victory summary.
await resetFight();
await page.evaluate(() => { document.getElementById('dn-hp-right').style.width = '93%'; const f = game.mini.fighters[1]; f.hp = 1; f.stun = 0; f.action = null; });
await sleep(80);
await page.keyboard.press('KeyJ');
await page.waitForFunction(() => game.mini.phase === 'ko', null, { timeout: 2500 });
s = await page.evaluate(() => ({
  phase: game.mini.phase,
  wins: game.mini.wins,
  banner: document.getElementById('dn-banner-main').textContent,
  sub: document.getElementById('dn-banner-sub').textContent,
  hp: game.mini.fighters.map((f) => f.hp),
  loser: game.mini.koLoser,
  summaryHidden: document.getElementById('dn-summary').hidden,
}));
check('здоровье Спинозавра на нуле — K.O., раунд за Тираннозавром, счёт 1 : 0, фигурка проигравшего заваливается', s.phase === 'ko' && s.wins.join(',') === '1,0' && s.banner === 'K.O.' && s.sub.includes('Спинозавр выбывает') && s.hp[1] === 0 && s.loser === 1 && s.summaryHidden, JSON.stringify(s));
await page.waitForFunction(() => game.mini.phase === 'announce' && game.mini.round === 2, null, { timeout: 4000 });
s = await page.evaluate(() => ({ phase: game.mini.phase, round: game.mini.round, wins: game.mini.wins, hp: game.mini.fighters.map((f) => f.hp), banner: document.getElementById('dn-banner-main').textContent, timer: document.getElementById('dn-timer').textContent }));
check('после паузы начинается ROUND 2: здоровье обоих снова 100, таймер 60, счёт 1 : 0 сохранён', s.phase === 'announce' && s.round === 2 && s.wins.join(',') === '1,0' && s.hp.join(',') === '100,100' && s.banner === 'ROUND 2' && s.timer === '60', JSON.stringify(s));
await page.waitForFunction(() => game.mini.phase === 'fight', null, { timeout: 3500 });
await resetFight(0, 1.0);
await page.evaluate(() => { const m = game.mini; m.fighters[1].hp = 1; m.fighters[0].rage = 100; });
await sleep(80);
await page.keyboard.press('KeyL');
await page.waitForFunction(() => game.mini.phase === 'ko', null, { timeout: 3000 });
s = await page.evaluate(() => ({ phase: game.mini.phase, wins: game.mini.wins, banner: document.getElementById('dn-banner-main').textContent, sub: document.getElementById('dn-banner-sub').textContent, loser: game.mini.koLoser }));
check('добивающий спешл на нуле здоровья — «ДИНО-ФИНИШ!», второй раунд за игроком, счёт 2 : 0', s.phase === 'ko' && s.wins.join(',') === '2,0' && s.banner === 'ДИНО-ФИНИШ!' && s.sub.includes('Спинозавр выбывает') && s.loser === 1, JSON.stringify(s));
await page.waitForFunction(() => game.mini?.phase === 'matchOver', null, { timeout: 4500 });
await sleep(250);
s = await page.evaluate(() => {
  const m = game.mini;
  return {
    phase: m.phase,
    wins: m.wins,
    summaryHidden: document.getElementById('dn-summary').hidden,
    title: document.querySelector('#dn-summary h2')?.textContent,
    text: document.getElementById('dn-summary').innerText.replace(/\n/g, ' | ').slice(0, 900),
    reward: m.matchReward,
    vibe: game.progress.vibe,
    savedVibe: JSON.parse(localStorage.getItem('lugovaya-save-v3')).vibe,
    again: Boolean(document.querySelector('[data-dn-again]')),
    exit: Boolean(document.querySelector('[data-dn-exit-summary]')),
  };
});
check('финальный экран: победа в турнире, счёт 2 : 0, статистика ударов/комбо, +150 вайба и большая кнопка «ЕЩЁ РАЗ»', s.phase === 'matchOver' && s.wins.join(',') === '2,0' && !s.summaryHidden && (s.title === 'ПОБЕДА!' || s.title === 'БЕЗУПРЕЧНАЯ ПОБЕДА!') && s.text.includes('Счёт раундов 2 : 0') && s.text.toLowerCase().includes('раундов взято') && s.text.toLowerCase().includes('лучшее комбо') && s.text.includes('+150') && s.reward === 150 && s.vibe >= 150 && s.savedVibe === s.vibe && s.again && s.exit, JSON.stringify(s));
await page.screenshot({ path: 'shots/dino-battles-summary.png' });

// 5. Rematch resets the match, then Esc returns to the village and cleans the stage.
await page.click('[data-dn-again]');
await sleep(350);
s = await page.evaluate(() => ({
  phase: game.mini.phase,
  round: game.mini.round,
  wins: game.mini.wins,
  summaryHidden: document.getElementById('dn-summary').hidden,
  hp: game.mini.fighters.map((f) => f.hp),
  banner: document.getElementById('dn-banner-main').textContent,
}));
check('кнопка «ЕЩЁ РАЗ» сбрасывает матч: ROUND 1, счёт 0 : 0, здоровье 100 у обоих, итоговый экран скрыт', s.phase === 'announce' && s.round === 1 && s.wins.join(',') === '0,0' && s.summaryHidden && s.hp.join(',') === '100,100' && s.banner === 'ROUND 1', JSON.stringify(s));
await page.keyboard.press('Escape');
await page.waitForFunction(() => !game.mini, null, { timeout: 3000 });
await sleep(350);
s = await page.evaluate(() => {
  const g = game;
  return {
    state: g.state,
    worldVisible: g.world.group.visible,
    chars: g.characters.every((c) => c.root.visible),
    stage: g.scene.children.some((o) => o.name === 'dino-battles-stage'),
    ring: g.selectRing.visible,
    bests: !!document.getElementById('dn-summary'),
    vibe: g.progress.vibe,
    savedVibe: JSON.parse(localStorage.getItem('lugovaya-save-v3')).vibe,
  };
});
check('Esc закрывает бои: мир и герои снова видны, сцена и HUD убраны, вайб +150 сохранён; можно вернуться к скамейке и начать снова', s.state === 'playing' && s.worldVisible && s.chars && !s.stage && !s.bests && s.vibe >= 150 && s.savedVibe === s.vibe, JSON.stringify(s));

console.log('LOGS', JSON.stringify(logs));
await browser.close();
if (failed || logs.length) process.exitCode = 1;
