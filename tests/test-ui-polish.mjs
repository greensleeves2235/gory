import { chromium } from 'playwright-core';
const URL = process.env.GAME_URL || 'http://127.0.0.1:4173/';
const browser = await chromium.launch({
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  headless: true,
  args: ['--ignore-gpu-blocklist', '--enable-gpu', '--window-size=1280,720', '--autoplay-policy=no-user-gesture-required'],
});
const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
const logs = [];
page.on('console', (m) => { if (m.type() === 'error') logs.push('[console.error] ' + m.text()); });
page.on('pageerror', (e) => logs.push('[PAGEERROR] ' + e.message + '\n' + e.stack));
const sleep = (ms) => page.waitForTimeout(ms);
const check = (label, ok, extra = '') => console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${extra ? ' — ' + extra : ''}`);
await page.goto(URL, { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => !!window.game);
await sleep(650);
await page.click('#start-btn');
await sleep(900);
await page.evaluate(() => { for (const el of [...game.ui.toastEls]) el.remove(); game.ui.toastEls.length = 0; });

// ---- HUD daily plan: it must fit above the squad, scroll to every row, and collapse ----------
let s = await page.evaluate(() => {
  const body = document.getElementById('quest-body');
  const card = document.querySelector('.quest-card');
  const sq = document.getElementById('squad').getBoundingClientRect();
  const cb = card.getBoundingClientRect();
  const bb = body.getBoundingClientRect();
  const rows = [...document.querySelectorAll('#quest-list .quest')];
  const btn = document.getElementById('quest-toggle');
  return { rows: rows.length, last: rows.at(-1).innerText.replace(/\n/g, ' | '), bodyOverflow: getComputedStyle(body).overflowY, scrollH: body.scrollHeight, clientH: body.clientHeight, scrollTop: body.scrollTop, cardBottom: Math.round(cb.bottom), squadTop: Math.round(sq.top), bodyTop: Math.round(bb.top), bodyBottom: Math.round(bb.bottom), btnText: btn.innerText, aria: btn.getAttribute('aria-expanded'), toggleVisible: btn.getBoundingClientRect().width > 20, collapsed: card.classList.contains('collapsed') };
});
check('план на день на экране 1280×720: все 14 дел в прокручиваемом списке, карточка больше не налезает на отряд', s.rows === 14 && s.last.includes('Пробиться сквозь чащу') && s.bodyOverflow === 'auto' && s.scrollH > s.clientH && s.cardBottom < s.squadTop && s.toggleVisible && s.aria === 'true' && !s.collapsed, JSON.stringify(s));
await page.locator('.quest-body').hover();
await page.mouse.wheel(0, 1600);
await sleep(260);
s = await page.evaluate(() => {
  const body = document.getElementById('quest-body');
  const last = document.querySelector('#quest-list .quest:last-child');
  const lb = last.getBoundingClientRect();
  const bb = body.getBoundingClientRect();
  return { scrollTop: body.scrollTop, lastTop: Math.round(lb.top), lastBottom: Math.round(lb.bottom), bodyTop: Math.round(bb.top), bodyBottom: Math.round(bb.bottom), visible: lb.top >= bb.top - 1 && lb.bottom <= bb.bottom + 1 };
});
check('план на день скроллится колесом до последнего дела — «Пробиться сквозь чащу» видно целиком', s.scrollTop > 20 && s.visible, JSON.stringify(s));
await page.screenshot({ path: 'shots/hud-scrolled.png' });
const expandedHeight = await page.evaluate(() => Math.round(document.querySelector('.quest-card').getBoundingClientRect().height));
await page.click('#quest-toggle');
await sleep(250);
s = await page.evaluate(() => {
  const card = document.querySelector('.quest-card');
  const body = document.getElementById('quest-body');
  const btn = document.getElementById('quest-toggle');
  const cb = card.getBoundingClientRect();
  return { collapsed: card.classList.contains('collapsed'), aria: btn.getAttribute('aria-expanded'), title: btn.title, bodyDisplay: getComputedStyle(body).display, height: Math.round(cb.height), count: document.getElementById('quest-count').textContent.trim(), rows: document.querySelectorAll('#quest-list .quest').length, top: Math.round(cb.top) };
});
check('кнопка-шеврон сворачивает план на день: список скрыт, остаётся заголовок с 0 / 41, aria-expanded=false', s.collapsed && s.aria === 'false' && s.title.includes('Развернуть') && s.bodyDisplay === 'none' && s.height < expandedHeight - 100 && s.height < 80 && s.count === '0 / 41' && s.rows === 14, JSON.stringify({ ...s, expandedHeight }));
await page.screenshot({ path: 'shots/hud-collapsed.png' });
await page.click('#quest-toggle');
await sleep(220);
s = await page.evaluate(() => { const card = document.querySelector('.quest-card'), btn = document.getElementById('quest-toggle'), body = document.getElementById('quest-body'); return { collapsed: card.classList.contains('collapsed'), aria: btn.getAttribute('aria-expanded'), title: btn.title, bodyDisplay: getComputedStyle(body).display, h: Math.round(card.getBoundingClientRect().height) }; });
check('повторный клик разворачивает план обратно', !s.collapsed && s.aria === 'true' && s.title.includes('Свернуть') && s.bodyDisplay !== 'none' && s.h > 250, JSON.stringify(s));

// ---- speaker music: off/on, visuals, dance and birds/wind ambience ----------------------------
await page.setViewportSize({ width: 1440, height: 900 });
await sleep(250);
await page.evaluate(() => { const sp = game.world.speakers[0]; game.leader.pos.set(sp.x + 1.8, 0, sp.z + 0.8); game.leader.vx = 0; game.leader.vz = 0; game.snapCamera(); });
await page.waitForFunction(() => game.near?.kind === 'speaker', null, { timeout: 3000 });
s = await page.evaluate(() => ({ prompt: document.getElementById('interact-prompt').innerText.replace(/\n/g, ' | '), music: game.audio.musicPlaying, ambient: game.audio.ambientOn, muted: game.audio.muted }));
check('у выключенной колонки до включения нет подсказки «выключить музыку»; звук игры не замьючен, птицы и ветер включены', !s.prompt.includes('Выключить музыку') && s.prompt.toLowerCase().includes('включить кассету') && s.music === false && s.ambient === true && s.muted === false, JSON.stringify(s));
await page.keyboard.press('KeyE');
await page.waitForFunction(() => game.mini?.name === 'rhythm', null, { timeout: 3000 });
await sleep(250);
s = await page.evaluate(() => ({ music: game.audio.musicPlaying, idx: game.musicSpeakerIndex, worldIdx: game.world.musicSpeakerIndex, speakers: game.world.speakers.map((x) => x.playing), muteBtn: document.getElementById('rhythm-mute-music')?.innerText || '', speakersGoal: game.progress.speakers[0] }));
check('E у колонки включает музыку: звучит трек, колонка №1 светится, в ритм-игре есть кнопка «Выключить музыку»', s.music === true && s.idx === 0 && s.worldIdx === 0 && s.speakers[0] === true && s.speakers[1] === false && s.speakers[2] === false && s.muteBtn.includes('Выключить музыку') && s.speakersGoal === true, JSON.stringify(s));
await page.screenshot({ path: 'shots/speaker-rhythm.png' });
await page.keyboard.press('Escape');
await page.waitForFunction(() => !game.mini);
await sleep(650);
s = await page.evaluate(() => ({ music: game.audio.musicPlaying, idx: game.musicSpeakerIndex, worldIdx: game.world.musicSpeakerIndex, speakers: game.world.speakers.map((x) => x.playing), prompt: document.getElementById('interact-prompt').innerText.replace(/\n/g, ' | '), blend: game.characters.map((c) => +c.danceBlend.toFixed(2)), timers: game.characters.map((c) => +c.danceTimer.toFixed(2)) }));
check('после ритм-игры музыка играет, подсказка предлагает её выключить, а все четверо танцуют', s.music === true && s.idx === 0 && s.worldIdx === 0 && s.speakers[0] === true && s.speakers[1] === false && s.prompt.includes('Выключить музыку') && s.prompt.includes('ребята перестанут танцевать') && s.timers.every((t) => t > 0) && s.blend.some((b) => b > 0.2), JSON.stringify(s));
await sleep(350);
await page.screenshot({ path: 'shots/speaker-music-on.png' });
await page.keyboard.press('KeyE');
await sleep(700);
s = await page.evaluate(() => ({ mini: game.mini?.name || null, music: game.audio.musicPlaying, idx: game.musicSpeakerIndex, worldIdx: game.world.musicSpeakerIndex, worldPlaying: game.world.musicPlaying, speakers: game.world.speakers.map((x) => x.playing), prompt: document.getElementById('interact-prompt').innerText.replace(/\n/g, ' | '), blend: game.characters.map((c) => +c.danceBlend.toFixed(3)), timers: game.characters.map((c) => +c.danceTimer.toFixed(2)), ambient: game.audio.ambientOn, muted: game.audio.muted, toast: document.getElementById('toast-root').innerText.replace(/\n/g, ' | '), save: JSON.parse(localStorage.getItem('lugovaya-save-v3')).speakers }));
check('E у играющей колонки выключает музыку: трек и подсветка гаснут, подсказка обычная, все танцы остановлены, птицы и ветер остаются, звук не замьючен', s.mini === null && s.music === false && s.idx === null && s.worldIdx === null && s.worldPlaying === false && s.speakers.every((x) => x === false) && !s.prompt.includes('Выключить музыку') && s.timers.every((t) => t === 0) && s.blend.every((b) => b < 0.08) && s.ambient === true && s.muted === false && s.toast.includes('Музыка выключена') && s.toast.includes('птиц') && s.toast.includes('ветр') && s.save[0] === true, JSON.stringify(s));
await page.screenshot({ path: 'shots/speaker-music-off.png' });
await page.keyboard.press('KeyE');
await page.waitForFunction(() => game.mini?.name === 'rhythm', null, { timeout: 3000 });
await sleep(200);
await page.locator('#rhythm-mute-music').click();
await page.waitForFunction(() => !game.mini);
await sleep(450);
s = await page.evaluate(() => ({ music: game.audio.musicPlaying, idx: game.musicSpeakerIndex, worldIdx: game.world.musicSpeakerIndex, speakers: game.world.speakers.map((x) => x.playing), prompt: document.getElementById('interact-prompt').innerText.replace(/\n/g, ' | '), timers: game.characters.map((c) => +c.danceTimer.toFixed(2)), ambient: game.audio.ambientOn, muted: game.audio.muted }));
check('кнопка «Выключить музыку» внутри ритм-игры тоже останавливает трек и танец, возвращая птиц и ветер', s.music === false && s.idx === null && s.worldIdx === null && s.speakers.every((x) => x === false) && s.prompt.includes('включить музыку') && s.timers.every((t) => t === 0) && s.ambient === true && s.muted === false, JSON.stringify(s));
console.log('LOGS', JSON.stringify(logs));
await browser.close();
