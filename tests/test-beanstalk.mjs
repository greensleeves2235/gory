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
const vibeBefore = await page.evaluate(() => game.progress.vibe);
await page.evaluate(() => {
  for (const el of [...game.ui.toastEls]) el.remove();
  game.ui.toastEls.length = 0;
  const g = game;
  g.leader.pos.set(-7.25, 0, -15.4);
  g.leader.vx = g.leader.vz = 0;
  g.leader.yaw = Math.PI / 2;
  g.snapCamera();
});
await page.waitForFunction(() => game.near?.id === 'bean-yard', null, { timeout: 4000 });
await sleep(450);
let s = await page.evaluate(() => ({
  near: game.near?.id,
  prompt: document.getElementById('interact-prompt').innerText.replace(/\n/g, ' | '),
  yard: game.world.interactables.find((i) => i.kind === 'bean-yard') ? { x: game.world.interactables.find((i) => i.kind === 'bean-yard').pos.x, z: game.world.interactables.find((i) => i.kind === 'bean-yard').pos.z } : null,
  beanProgress: game.progress.beanstalk,
}));
check('во дворе дома №9 появилась «Бобовая грядка»: маркер, подсказка и место для входа', s.near === 'bean-yard' && s.prompt.includes('Огород за домом №9 · Бобовая грядка') && s.prompt.includes('Отыщи три волшебных боба') && s.yard?.x === -7.25 && s.yard?.z === -15.4 && s.beanProgress?.done === false, JSON.stringify(s));
await page.screenshot({ path: 'shots/bean-outside.png' });
await page.keyboard.press('KeyE');
await page.waitForFunction(() => game.mini?.name === 'beanstalk', null, { timeout: 5000 });
await sleep(550);
s = await page.evaluate(() => {
  const m = game.mini;
  const hero = game.characters[game.active];
  return {
    phase: m.phase,
    beans: m.beans.length,
    beansFound: m.beansFound,
    heroRoot: m.hero.root.name,
    heroDefId: m.heroDef?.id,
    sameAsHero: m.heroDef === hero?.def && m.hero.root !== hero?.root,
    heroHasParts: Boolean(m.hero.parts?.head && m.hero.parts?.armL && m.hero.parts?.armR && m.hero.parts?.legL),
    wardrobe: m.heroDef?.outfit,
    worldHidden: game.world.group.visible === false,
    charsHidden: game.characters.every((c) => !c.root.visible),
    yardVisible: m.yardRoot.visible,
    stalkVisible: m.stalkRoot.visible,
    topVisible: m.topRoot.visible,
    interiorVisible: m.interiorRoot.visible,
    objective: document.getElementById('bn-objective').textContent,
    chapter: document.getElementById('bn-chapter').textContent,
    beanCounter: document.getElementById('bn-beans').textContent,
    heroPos: m.hero.root.position.toArray().map((v) => +v.toFixed(2)),
    camera: game.camera.position.toArray().map((v) => +v.toFixed(2)),
  };
});
check('мини-игра открылась во дворе: Вантей — оригинальная Character-модель героя (лицо, причёска, одежда, анимации), 3 боба, тёмный мир спрятан; камера смотрит на дом №9 и грядку', s.phase === 'yard' && s.beans === 3 && s.beansFound === 0 && s.heroDefId === 'vantey' && s.sameAsHero && s.heroHasParts && s.wardrobe === 'polo' && s.worldHidden && s.charsHidden && s.yardVisible && !s.stalkVisible && !s.topVisible && !s.interiorVisible && s.objective.includes('0/3') && s.chapter === 'ОГОРОД ЗА ДОМОМ №9' && s.beanCounter === '0 / 3' && s.camera[0] === 0 && s.camera[2] > 9, JSON.stringify(s));
s = await page.evaluate(() => {
  const m = game.mini;
  const matColors = (group) => {
    const out = [];
    group.traverse((o) => { if (o.isMesh && o.material?.color) out.push(o.material.color.getHexString()); });
    return [...new Set(out)];
  };
  let houseMeshes = 0;
  m.house9?.traverse((o) => { if (o.isMesh) houseMeshes++; });
  const toys = Object.fromEntries(Object.entries(m.bogatyr).map(([k, g]) => [k, {
    name: g.name, inYard: g.parent === m.yardRoot, pos: g.position.toArray().map((v) => +v.toFixed(2)), colors: matColors(g),
  }]));
  return {
    houseDef: m.houseDef ? { number: m.houseDef.number, w: m.houseDef.w, color: m.houseDef.color, roof: m.houseDef.roof, trim: m.houseDef.trim, accent: m.houseDef.accent, style: m.houseDef.style, type: m.houseDef.type, shutters: Boolean(m.houseDef.shutters), door: m.houseDef.door, fence: m.houseDef.fence } : null,
    houseName: m.house9?.name, houseMeshes, houseRotation: m.house9?.rotation.y, houseZ: m.house9 ? +m.house9.position.z.toFixed(2) : null,
    toys,
    vegRight: { name: m.vegBedRight?.name, inYard: m.vegBedRight?.parent === m.yardRoot, parts: m.vegBedRight?.children.length, colors: m.vegBedRight ? matColors(m.vegBedRight) : [] },
    vegLeft: { name: m.vegBedLeft?.name, inYard: m.vegBedLeft?.parent === m.yardRoot, parts: m.vegBedLeft?.children.length, colors: m.vegBedLeft ? matColors(m.vegBedLeft) : [] },
  };
});
const isRedHex = (h) => { const r = parseInt(h.slice(0, 2), 16), g = parseInt(h.slice(2, 4), 16), b = parseInt(h.slice(4, 6), 16); return r > g + 35 && r > b + 35; };
check('за домом — огород: настоящий синий дом №9 с Луговой (родная модель: цвет #7099b1, арки-окна с белой резьбой, крыша #77685d, крыльцо, номер 9), повёрнут фасадом к огороду', s.houseDef?.number === 9 && s.houseDef?.w === 9.9 && s.houseDef?.color === '#7099b1' && s.houseDef?.roof === '#77685d' && s.houseDef?.trim === '#f5efe2' && s.houseDef?.accent === '#ce5a3d' && s.houseDef?.style === 'arch' && s.houseDef?.type === 'front' && s.houseDef?.shutters === false && s.houseDef?.door === '#4b6371' && s.houseDef?.fence === '#4f7f9c' && s.houseName === 'house-9' && s.houseMeshes >= 20 && s.houseRotation === 0 && s.houseZ === -6.15, JSON.stringify(s));
const toyData = s.toys || {};
check('во дворе лежат красные богатырские шлем, щит и меч, а также красный конь-игрушка-качалка: все четыре группы на месте, в огороде и имеют красные материалы', ['helmet', 'shield', 'sword', 'horse'].every((k) => toyData[k]?.inYard && toyData[k]?.name?.startsWith('bogatyr-') && toyData[k]?.colors?.some(isRedHex)) && toyData.helmet?.name === 'bogatyr-helmet' && toyData.shield?.name === 'bogatyr-shield' && toyData.sword?.name === 'bogatyr-sword' && toyData.horse?.name === 'bogatyr-rocking-horse', JSON.stringify(toyData));
check('в огороде две настоящие грядки: справа капуста с морковью, слева тыквенная бахча; обе — в yardRoot', s.vegRight?.name === 'veg-bed-right' && s.vegRight?.inYard && s.vegRight?.parts > 20 && s.vegRight?.colors.length > 3 && s.vegLeft?.name === 'veg-patch-left' && s.vegLeft?.inYard && s.vegLeft?.parts > 15 && s.vegLeft?.colors.some((c) => { const r = parseInt(c.slice(0, 2), 16); const g = parseInt(c.slice(2, 4), 16); return r > g; }), JSON.stringify({ right: s.vegRight, left: s.vegLeft }));
await page.screenshot({ path: 'shots/bean-yard.png' });

// ordinary walking in the yard
const x0 = await page.evaluate(() => game.mini.hero.root.position.x);
await page.keyboard.down('KeyD');
await sleep(240);
await page.keyboard.up('KeyD');
const x1 = await page.evaluate(() => +game.mini.hero.root.position.x.toFixed(2));
await page.keyboard.down('KeyW');
await sleep(240);
await page.keyboard.up('KeyW');
const z1 = await page.evaluate(() => +game.mini.hero.root.position.z.toFixed(2));
check('WASD ходит Вантея по двору с анимацией оригинальной модели', x1 > x0 + 0.25 && z1 < 2.65, JSON.stringify({ x0, x1, z1 }));

for (let i = 0; i < 3; i++) {
  await page.evaluate((idx) => {
    const m = game.mini;
    const b = m.beans[idx];
    m.hero.root.position.set(b.x, 0, b.z);
  }, i);
  await sleep(130);
  const prompt = await page.evaluate(() => ({ hidden: game.mini.promptEl.hidden, text: game.mini.promptTextEl.textContent }));
  await page.keyboard.press('KeyE');
  await page.waitForFunction((n) => game.mini.beansFound === n, i + 1);
  await sleep(120);
  check(`волшебный боб №${i + 1}: подсказка «Подобрать волшебный боб», E подбирает, счётчик ${i + 1}/3`, !prompt.hidden && prompt.text === 'Подобрать волшебный боб' && await page.evaluate(() => game.mini.beansFound) === i + 1, JSON.stringify(prompt));
}
s = await page.evaluate(() => ({ found: game.mini.beansFound, token: document.getElementById('bn-bean-token').className, objective: document.getElementById('bn-objective').textContent, beansVisible: game.mini.beans.map((b) => b.group.visible) }));
check('все три боба найдены: токен «3/3» загорелся, объективы зовут к грядке', s.found === 3 && s.token.includes('got') && s.objective.includes('Посади их в грядку') && s.beansVisible.every((v) => v === false), JSON.stringify(s));

await page.evaluate(() => {
  const m = game.mini;
  m.hero.root.position.set(m.positions.bed.x, 0, m.positions.bed.z + 0.85);
});
await sleep(160);
s = await page.evaluate(() => ({ hidden: game.mini.promptEl.hidden, text: game.mini.promptTextEl.textContent }));
check('у грядки появляется подсказка «Посадить три боба в грядку»', !s.hidden && s.text === 'Посадить три боба в грядку', JSON.stringify(s));
await page.screenshot({ path: 'shots/bean-yard-plant.png' });
await page.keyboard.press('KeyE');
await page.waitForFunction(() => game.mini.phase === 'growing');
await sleep(1250);
s = await page.evaluate(() => ({ phase: game.mini.phase, growthT: game.mini.growthT, scaleY: game.mini.stalkRoot.scale.y, stalkVisible: game.mini.stalkRoot.visible, top: game.mini.topRoot.visible, chapter: document.getElementById('bn-chapter').textContent }));
check('после посадки начался великанский рост: стебель тянется вверх на глазах (масштаб растёт), глава «ВЕЛИКАНСКИЙ РОСТ»', s.phase === 'growing' && s.growthT > 0.8 && s.scaleY > 0.12 && s.scaleY < 1 && s.stalkVisible && s.chapter === 'ВЕЛИКАНСКИЙ РОСТ', JSON.stringify(s));
await page.screenshot({ path: 'shots/bean-growth.png' });
await page.waitForFunction(() => game.mini.phase === 'climb', null, { timeout: 8000 });
await sleep(350);
s = await page.evaluate(() => {
  const m = game.mini;
  return { phase: m.phase, scaleY: m.stalkRoot.scale.y, top: m.topRoot.visible, meter: !document.getElementById('bn-meter').hidden, help: document.getElementById('bn-help').textContent, obj: document.getElementById('bn-objective').textContent, treeParts: { trunk: m.stalkRoot.children.length, topColumns: m.templeColumns.length }, platforms: m.climbPlatforms.length, kinds: [...new Set(m.climbPlatforms.map((p) => p.kind))], on: m.climbOn, x: +m.climbX.toFixed(2), y: +m.climbY.toFixed(2), topY: m.climbTop, heroY: m.hero.root.position.y };
});
check('древо выросло до неба: стебель в полную высоту, восьмигранный храм показался наверху, начался подъём с альтиметром', s.phase === 'climb' && s.scaleY === 1 && s.top && s.meter && s.help.includes('прыжок') && s.treeParts.trunk > 20 && s.treeParts.topColumns === 8, JSON.stringify(s));
check('это не лестница: 16 сучьев и лиан-платформ чередуются слева и справа, Вантей стоит на нижней ветке, подсказка учит прыгать (Пробел / W / ↑)', s.platforms === 16 && s.kinds.includes('branch') && s.kinds.includes('vine') && s.kinds.includes('start') && s.kinds.includes('crown') && s.on === 0 && s.x === 0 && s.y === 1.2 && s.heroY === 1.2 && s.topY === 27.45 && s.help.includes('Пробел') && s.help.includes('прыжок') && s.obj.includes('Прыгай по ветвям и лианам'), JSON.stringify(s));
await page.screenshot({ path: 'shots/bean-climb-base.png' });

// Fall off the start branch deliberately: the wind puts us back on the last safe branch.
await page.keyboard.down('KeyA');
await page.waitForFunction(() => game.mini.climbFallCount >= 1, null, { timeout: 4000 });
await page.keyboard.up('KeyA');
await sleep(90);
s = await page.evaluate(() => ({ falls: game.mini.climbFallCount, on: game.mini.climbOn, x: +game.mini.climbX.toFixed(2), y: +game.mini.climbY.toFixed(2), lands: game.mini.climbLandings }));
check('с ветки можно сорваться: падение возвращает на последнюю безопасную ветку (счётчик падений, снова нижний сук)', s.falls >= 1 && s.on === 0 && Math.abs(s.x) < 0.25 && s.y === 1.2, JSON.stringify(s));

// A real keyboard platforming bot: from each pad, run to its centre, then hold
// left/right + Space. With jump v=8.15 and gravity 17, a 1.75 m rise takes ~0.63 s;
// the 3.5 m/s horizontal speed carries the hero to the next alternating leaf.
let climbBotOk = true;
for (let target = 1; target < 16; target++) {
  let atCentre = false;
  for (let k = 0; k < 180; k++) {
    const q = await page.evaluate(() => { const m = game.mini; const cur = m.climbOn; return { on: cur, x: m.climbX, cx: cur === null ? 0 : m.climbPlatforms[cur].x }; });
    if (q.on === null) break;
    if (Math.abs(q.cx - q.x) < 0.085) { atCentre = true; break; }
    const dir = q.x < q.cx ? 'KeyD' : 'KeyA';
    await page.keyboard.down(dir); await sleep(20); await page.keyboard.up(dir);
  }
  if (!atCentre) { climbBotOk = false; break; }
  const cur = await page.evaluate(() => ({ x: game.mini.climbX, tx: game.mini.climbPlatforms[game.mini.climbOn + 1].x }));
  const dir = cur.tx > cur.x ? 'KeyD' : 'KeyA';
  await page.keyboard.down(dir);
  await page.keyboard.press('Space');
  let landed = false;
  for (let k = 0; k < 88; k++) {
    await sleep(25);
    if (await page.evaluate((n) => game.mini.climbOn === n, target)) { landed = true; break; }
  }
  await page.keyboard.up(dir);
  if (!landed) { climbBotOk = false; break; }
  if (target === 10) { await sleep(120); await page.screenshot({ path: 'shots/bean-climb.png' }); }
}
await sleep(220);
s = await page.evaluate(() => { const m = game.mini; return { ok: false, phase: m.phase, on: m.climbOn, x: +m.climbX.toFixed(2), y: +m.climbY.toFixed(2), promptHidden: m.promptEl.hidden, prompt: m.promptTextEl.textContent, lands: m.climbLandings, falls: m.climbFallCount, meter: document.getElementById('bn-meter-text').textContent, camY: game.camera.position.y, objective: m.objectiveEl.textContent }; });
s.ok = climbBotOk;
check('Вантей по-настоящему прыгает по сучьям и лианам: 15 прыжков вверх (Пробел + вбок), каждый приземляется на следующую ветку, камера следует за героем, альтиметр показывает 27 м', s.ok && s.phase === 'climb' && s.on === 15 && s.y === 27.45 && s.lands >= 15 && s.falls >= 1 && s.meter.includes('27') && s.camY > 28 && s.objective.includes('27 / 27'), JSON.stringify(s));
check('на вершине последней лианы появляется подсказка «Взобраться на восьмирик» — только когда герой стоит на верхней платформе', s.promptHidden === false && s.prompt === 'Взобраться на восьмирик' && s.on === 15, JSON.stringify({ on: s.on, prompt: s.prompt, hidden: s.promptHidden }));
await page.keyboard.press('KeyE');
await page.waitForFunction(() => game.mini.phase === 'platform', null, { timeout: 3000 });
await sleep(1950);
s = await page.evaluate(() => ({ phase: game.mini.phase, hero: game.mini.hero.root.position.toArray().map((v) => +v.toFixed(1)), topVisible: game.mini.topRoot.visible, topY: game.mini.topRoot.position.y, octagon: game.mini.octagonInfo, columns: game.mini.templeColumns.length, chapter: document.getElementById('bn-chapter').textContent, obj: document.getElementById('bn-objective').textContent }));
check('герой стоит на восьмирике: платформа и храм восьмигранные, восемь колонн, глава «ВОСЬМИРИК»', s.phase === 'platform' && s.topVisible && s.topY === 30 && s.octagon.sides === 8 && s.octagon.columns === 8 && s.columns === 8 && s.hero[1] === 30 && s.chapter === 'ВОСЬМИРИК', JSON.stringify(s));
await page.screenshot({ path: 'shots/bean-platform.png' });

await page.evaluate(() => { game.mini.hero.root.position.set(game.mini.positions.door.x, 30, game.mini.positions.door.z); });
await sleep(180);
s = await page.evaluate(() => ({ text: game.mini.promptTextEl.textContent, hidden: game.mini.promptEl.hidden }));
check('у дверей храма — «Войти в Храм Восьми Ветров»', !s.hidden && s.text === 'Войти в Храм Восьми Ветров', JSON.stringify(s));
await page.keyboard.press('KeyE');
await page.waitForFunction(() => game.mini.phase === 'temple', null, { timeout: 3000 });
await sleep(2900);
s = await page.evaluate(() => {
  const m = game.mini;
  const colColors = [new Set(), new Set()];
  m.innerColumns.forEach((c, i) => c.traverse((o) => { if (o.isMesh && o.material?.color) colColors[i % 2].add(o.material.color.getHexString()); }));
  return { phase: m.phase, interior: m.interiorRoot.visible, outerHidden: !m.yardRoot.visible && !m.topRoot.visible && !m.stalkRoot.visible, bg: game.scene.background.getHexString(), grailIn: m.grailGroup.visible, barrier: m.grailBarrier.visible, tooth: m.toothMesh.visible, objective: m.objectiveEl.textContent, chapter: m.chapterEl.textContent, info: m.interiorInfo, columns: m.innerColumns.length, windows: m.templeWindows.length, lamps: m.innerFlames.length, angels: m.templeAngels.length, mosaic: !!m.mosaicFloor, goldenWindows: m.templeWindows.every((w) => w.name?.startsWith('temple-window-')), hemi: m.hemi.intensity, sun: m.sun.intensity, innerLight: m.interiorLight.intensity, innerLightVisible: m.interiorLight.visible, brightBg: m.hemi.intensity > 1.3 && m.sun.intensity > 1.8 && m.interiorLight.visible && m.interiorLight.intensity > 10 };
});
check('внутри Храма Восьми Ветров — СВЕТЛЫЙ мраморный храм: золото, белый мрамор, мозаичный пол-восьмирик, 8 колонн, 8 лампад, 3 сияющих арочных окна, 2 ангела, алтарь, Грааль за печатью и дракон с Зубом', s.phase === 'temple' && s.interior && s.outerHidden && s.bg === 'bde4fb' && s.grailIn && s.barrier && s.tooth && s.objective.includes('загадку Грааля') && s.chapter === 'ХРАМ ВОСЬМИ ВЕТРОВ' && s.info?.style === 'sunlit-marble' && s.info?.windows === 3 && s.info?.mosaics === 1 && s.info?.angels === 2 && s.info?.lampstands === 8 && s.columns === 8 && s.windows === 3 && s.goldenWindows && s.lamps === 8 && s.angels === 2 && s.mosaic && s.brightBg && s.hemi > 1.3 && s.sun > 1.8 && s.innerLight > 10, JSON.stringify(s));
await page.screenshot({ path: 'shots/bean-temple.png' });

// Puzzle 1: the eight winds. Wrong sign resets the circle; sun → storm → silence opens the seal.
await page.evaluate(() => { const m = game.mini; m.hero.root.position.set(m.positions.grail.x, 0, m.positions.grail.z + 0.85); });
await sleep(160);
s = await page.evaluate(() => ({ text: game.mini.promptTextEl.textContent, hidden: game.mini.promptEl.hidden }));
check('у чаши — подсказка «Разгадать загадку Грааля»', !s.hidden && s.text === 'Разгадать загадку Грааля', JSON.stringify(s));
await page.keyboard.press('KeyE');
await page.waitForFunction(() => game.mini.modal === 'grail');
await sleep(250);
s = await page.evaluate(() => ({ runes: document.querySelectorAll('[data-bn-rune]').length, modalVisible: !document.getElementById('bn-grail-modal').hidden, lead: document.querySelector('#bn-grail-modal .bn-modal-lead').innerText, status: document.getElementById('bn-grail-feedback').textContent }));
check('открылась «Загадка восьми ветров»: восемь рунных кнопок-ветров и подсказка «рассвет → гроза → тишина»', s.runes === 8 && s.modalVisible && s.lead.includes('рассвет') && s.lead.includes('гроза') && s.lead.includes('тишина') && s.status.includes('Ждём'), JSON.stringify(s));
await page.screenshot({ path: 'shots/bean-grail-puzzle.png' });
await page.click('[data-bn-rune="0"]');
await page.click('[data-bn-rune="1"]');
await sleep(120);
s = await page.evaluate(() => ({ feedback: document.getElementById('bn-grail-feedback').textContent, input: game.mini.grailInput.length, modal: game.mini.modal }));
check('неверный знак сбрасывает круг ветров и просит начать заново', s.feedback.includes('Ветер рассеял знаки') && s.input === 0 && s.modal === 'grail', JSON.stringify(s));
await page.click('[data-bn-rune="0"]');
await page.click('[data-bn-rune="4"]');
await page.click('[data-bn-rune="6"]');
await page.waitForFunction(() => game.mini.grailUnsealed === true);
await page.waitForFunction(() => game.mini.modal === null, null, { timeout: 3000 });
await sleep(250);
s = await page.evaluate(() => ({ unsealed: game.mini.grailUnsealed, barrier: game.mini.grailBarrier.visible, prompt: game.mini.promptTextEl.textContent }));
check('рассвет → гроза → тишина снимают печать восьми ветров; подсказка меняется на «Забрать Святой Грааль»', s.unsealed && !s.barrier && s.prompt === 'Забрать Святой Грааль', JSON.stringify(s));
await page.keyboard.press('KeyE');
await page.waitForFunction(() => game.mini.grailTaken === true);
await sleep(200);
s = await page.evaluate(() => ({ taken: game.mini.grailTaken, visible: game.mini.grailGroup.visible, token: document.getElementById('bn-grail-token').className, objective: game.mini.objectiveEl.textContent }));
check('Святой Грааль добыт и лежит в сумке; цель меняется на Зуб Дракона', s.taken && !s.visible && s.token.includes('got') && s.objective.includes('Зуб Дракона'), JSON.stringify(s));

// Puzzle 2: echo the dragon's heart; repeat Ветер → Капля → Звезда → Искра.
await page.evaluate(() => { const m = game.mini; m.hero.root.position.set(m.positions.dragon.x, 0, m.positions.dragon.z + 0.95); });
await sleep(160);
s = await page.evaluate(() => ({ text: game.mini.promptTextEl.textContent }));
check('у каменного дракона — «Повторить эхо дракона»', s.text === 'Повторить эхо дракона', JSON.stringify(s));
await page.keyboard.press('KeyE');
await page.waitForFunction(() => game.mini.modal === 'echo');
await sleep(760);
await page.screenshot({ path: 'shots/bean-echo-puzzle.png' });
s = await page.evaluate(() => ({ buttons: document.querySelectorAll('[data-bn-echo]').length, playing: game.mini.echoPlaying, modal: !document.getElementById('bn-echo-modal').hidden }));
check('открылось «Разбуди дракона»: четыре знака, эхо проигрывается по очереди', s.buttons === 4 && s.playing && s.modal, JSON.stringify(s));
await page.waitForFunction(() => game.mini.echoAwait === true, null, { timeout: 5000 });
const echoSeq = await page.evaluate(() => game.mini.echoSeq);
s = await page.evaluate(() => ({ feedback: document.getElementById('bn-echo-feedback').textContent }));
check('после проигрывания эха дракон ждёт повтор четырёх знаков', s.feedback.includes('Теперь повтори эхо'), JSON.stringify({ feedback: s.feedback, echoSeq }));
for (const idx of echoSeq) {
  await page.click(`[data-bn-echo="${idx}"]`);
  await sleep(120);
}
await page.waitForFunction(() => game.mini.toothUnsealed === true);
await page.waitForFunction(() => game.mini.modal === null, null, { timeout: 3000 });
await sleep(220);
s = await page.evaluate(() => ({ unsealed: game.mini.toothUnsealed, jaw: game.mini.dragonJaw.rotation.x, eye: game.mini.dragonEyeMats[0].emissiveIntensity, prompt: game.mini.promptTextEl.textContent }));
check('эхо совпало: глаза дракона загораются, пасть открывается, зуба можно забрать', s.unsealed && s.jaw > 0.25 && s.eye > 1 && s.prompt === 'Забрать Зуб Дракона', JSON.stringify(s));
await page.keyboard.press('KeyE');
await page.waitForFunction(() => game.mini.toothTaken === true);
await sleep(220);
s = await page.evaluate(() => ({ taken: game.mini.toothTaken, tooth: game.mini.toothMesh.visible, token: document.getElementById('bn-tooth-token').className, objective: game.mini.objectiveEl.textContent }));
check('Зуб Дракона добыт; оба сокровища в сумке, цель зовёт к алтарю-восьмирику', s.taken && !s.tooth && s.token.includes('got') && s.objective.includes('восьмирику'), JSON.stringify(s));
await sleep(1550);
await page.screenshot({ path: 'shots/bean-dragon-awake.png' });

// The octagonal altar, the dragon's final question and the golden age.
await page.evaluate(() => { const m = game.mini; m.hero.root.position.set(m.positions.altar.x, 0, m.positions.altar.z + 0.9); });
await sleep(180);
s = await page.evaluate(() => ({ text: game.mini.promptTextEl.textContent }));
check('алтарь-восьмирик зовёт совершить обряд, когда оба сокровища на месте', s.text === 'Совершить обряд на восьмирике', JSON.stringify(s));
await page.keyboard.press('KeyE');
await page.waitForFunction(() => game.mini.phase === 'finale');
await sleep(2500);
s = await page.evaluate(() => ({ phase: game.mini.phase, altarGrail: game.mini.altarGrail.visible, altarTooth: game.mini.altarTooth.visible, wings: game.mini.dragonWings.map((w) => +w.group.scale.x.toFixed(2)), chapter: game.mini.chapterEl.textContent }));
check('финал начался: Грааль и Зуб легли на восьмирик, дракон пробуждается и раскрывает крылья', s.phase === 'finale' && s.altarGrail && s.altarTooth && s.chapter === 'ПРОБУЖДЕНИЕ' && s.wings.every((v) => Math.abs(v) > 0.4), JSON.stringify(s));
await page.screenshot({ path: 'shots/bean-finale.png' });
await page.waitForFunction(() => game.mini.modal === 'riddle', null, { timeout: 5000 });
await sleep(220);
s = await page.evaluate(() => ({ title: document.querySelector('#bn-riddle-modal h3').textContent, options: [...document.querySelectorAll('[data-bn-answer]')].map((b) => b.innerText.replace(/\s+/g, ' ').trim()), modal: !document.getElementById('bn-riddle-modal').hidden }));
check('дракон задаёт последний вопрос «Что сильнее времени и выше звёзд?» с четырьмя ответами', s.title.includes('ЧТО СИЛЬНЕЕ ВРЕМЕНИ') && s.options.length === 4 && s.options.some((t) => t.includes('Дружба')) && s.modal, JSON.stringify(s));
await page.screenshot({ path: 'shots/bean-riddle.png' });
await page.click('[data-bn-answer="gold"]');
await sleep(120);
s = await page.evaluate(() => ({ feedback: document.getElementById('bn-riddle-feedback').textContent, phase: game.mini.phase }));
check('неверный ответ «Золото» не засчитывается: дракон ждёт правильного ответа', s.feedback.includes('не то') && s.phase === 'finale', JSON.stringify(s));
await page.click('[data-bn-answer="friendship"]');
await page.waitForFunction(() => game.mini.phase === 'ending', null, { timeout: 3000 });
await page.waitForFunction(() => game.mini.endingReturned === true, null, { timeout: 4000 });
await sleep(450);
s = await page.evaluate(() => {
  const m = game.mini;
  const sf = game.starfall;
  return { phase: m.phase, returned: m.endingReturned, shown: m.endingShown, worldVisible: game.world.group.visible, chars: game.characters.map((c) => c.root.visible), stage: m.stageRoot.visible, miniHero: m.hero.root.visible, miniCam: m.getCamera(), starfall: !!sf, inScene: sf?.root?.parent === game.scene, sfT: sf?.t, meteors: sf?.meteors.length, dust: sf?.dust.length, sky: !!sf?.sky, starClass: m.el.classList.contains('starfall-mode'), endingHidden: document.getElementById('bn-ending').hidden, overlayBefore: true };
});
check('после ответа «Дружба» герой ВОЗВРАЩАЕТСЯ НА НАСТОЯЩУЮ ЛУГОВУЮ: мир и все жители снова видны, мини-сцена скрыта, камера основная, а в реальной сцене уже летит звёздный дождь (звёзды, кометы, золотые искры)', s.phase === 'ending' && s.returned && !s.shown && s.worldVisible && s.chars.every(Boolean) && !s.stage && !s.miniHero && s.miniCam === null && s.starfall && s.inScene && s.sfT >= 0.05 && s.meteors > 0 && s.dust > 0 && s.sky && s.starClass && s.endingHidden, JSON.stringify(s));
await sleep(650);
await page.screenshot({ path: 'shots/bean-starfall.png' });
await page.waitForFunction(() => !document.getElementById('bn-ending').hidden && game.mini.endingShown, null, { timeout: 5000 });
await sleep(420);
s = await page.evaluate(() => {
  const p = game.progress;
  const saved = JSON.parse(localStorage.getItem('lugovaya-save-v3') || '{}');
  const sf = game.starfall;
  return {
    phase: game.mini.phase, returned: game.mini.endingReturned, reward: game.mini.reward, firstClear: game.mini.firstClear, vibe: p.vibe,
    beanstalk: p.beanstalk, savedBeanstalk: saved.beanstalk, savedVibe: saved.vibe, runs: p.beanstalk.runs,
    title: document.querySelector('#bn-ending h2').innerText.replace(/\n/g, ' '),
    endingText: document.getElementById('bn-ending').innerText.replace(/\n/g, ' | '),
    again: Boolean(document.querySelector('[data-bn-again]')), done: Boolean(document.querySelector('[data-bn-done]')),
    starfallStill: !!sf && sf.t > 2 && sf.meteors.length > 0 && sf.dust.length > 0, worldStill: game.world.group.visible && game.characters.every((c) => c.root.visible),
  };
});
check('эпичная концовка на реальной Луговой: карточка «ЗОЛОТОЙ ВЕК ЛУГОВОЙ», звёздный дождь над домами и героем, друзья ждут дома, +500 вайба; сохранение, 3/3 загадки и кнопки на месте', s.phase === 'ending' && s.returned && s.reward === 500 && s.firstClear && s.title === 'ЗОЛОТОЙ ВЕК ЛУГОВОЙ' && s.endingText.includes('звёздный дождь') && s.endingText.includes('золотые искры') && s.endingText.includes('Вантей, Юрец, Тоха и Колян') && s.endingText.includes('+500') && s.endingText.includes('3 / 3') && s.beanstalk?.done === true && s.beanstalk?.runs === 1 && s.beanstalk?.best > 0 && s.savedBeanstalk?.done === true && s.savedVibe === s.vibe && s.vibe === vibeBefore + 500 && s.again && s.done && s.starfallStill && s.worldStill, JSON.stringify(s));
await page.screenshot({ path: 'shots/bean-ending.png' });

const starTbeforeClose = await page.evaluate(() => game.starfall?.t || 0);
await page.click('[data-bn-done]');
await page.waitForFunction(() => !game.mini, null, { timeout: 3000 });
await sleep(520);
s = await page.evaluate(() => {
  const sf = game.starfall;
  return { state: game.state, miniGone: !game.mini, worldVisible: game.world.group.visible, chars: game.characters.every((c) => c.root.visible), stageLeft: Boolean(game.scene.getObjectByName('beanstalk-stage')), beanHudGone: !document.querySelector('.bn-hud'), starfall: !!sf, starT: sf?.t, meteors: sf?.meteors.length, dust: sf?.dust.length, beanstalk: game.progress.beanstalk, saved: JSON.parse(localStorage.getItem('lugovaya-save-v3') || '{}').beanstalk };
});
check('кнопка «ДОМОЙ» убирает мини-игру и её HUD, но звёздный дождь ПРОДОЛЖАЕТСЯ уже на обычной Луговой: герой, жители, сохранение и прогресс остаются', s.state === 'playing' && s.miniGone && s.worldVisible && s.chars && !s.stageLeft && s.beanHudGone && s.starfall && s.starT > starTbeforeClose + 0.2 && s.meteors > 0 && s.dust > 0 && s.beanstalk.done && s.beanstalk.runs === 1 && s.saved.done, JSON.stringify(s));
await page.screenshot({ path: 'shots/bean-starfall-world.png' });

console.log('LOGS', JSON.stringify(logs));
await browser.close();
if (failed || logs.length) process.exitCode = 1;
