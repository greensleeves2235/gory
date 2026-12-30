import { chromium } from 'playwright-core';
const browser = await chromium.launch({
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  headless: true,
  args: ['--ignore-gpu-blocklist', '--enable-gpu', '--window-size=844,390', '--autoplay-policy=no-user-gesture-required'],
});
const ctx = await browser.newContext({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
const page = await ctx.newPage();
const logs = [];
page.on('console', (m) => { if (m.type() === 'error') logs.push(m.text()); });
page.on('pageerror', (e) => logs.push(e.message));
const sleep = (ms) => page.waitForTimeout(ms);
const check = (label, ok, extra = '') => console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${extra ? ' — ' + extra : ''}`);
await page.goto('http://127.0.0.1:4173/', { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => !!window.game);
await sleep(700);
await page.tap('#start-btn');
await sleep(900);
await page.evaluate(() => game.interact(game.near));
await page.waitForFunction(() => game.mini?.name === 'contra', null, { timeout: 4000 });
await sleep(450);
await page.screenshot({ path: 'shots/contra-mobile-start.png' });
let s = await page.evaluate(() => {
  const r = (sel) => { const e = document.querySelector(sel); if (!e) return null; const b = e.getBoundingClientRect(); return { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height), text: e.innerText.replace(/\n/g, ' | ') }; };
  return { vw: innerWidth, vh: innerHeight, scrollW: document.documentElement.scrollWidth, scrollH: document.documentElement.scrollHeight, touch: getComputedStyle(document.querySelector('.ct-touch')).display, hint: getComputedStyle(document.querySelector('.ct-hint')).display, dpad: r('.ct-dpad'), fire: r('[data-ct-act="fire"]'), jump: r('[data-ct-act="jump"]'), top: r('.ct-top'), close: r('.ct-close'), viewW: game.mini.viewW, stage: Boolean(game.mini.stageRoot), cameraFov: game.mini.getCamera().fov, banner: document.getElementById('ct-banner').textContent, rotate: getComputedStyle(document.querySelector('.ct-rotate')).display };
});
check('мобильная «Контра»: горизонтальный экран 844×390, canvas 584×270, видны крестовина и кнопки ОГОНЬ/ПРЫЖОК, без прокрутки', s.vw === 844 && s.vh === 390 && s.scrollW === 844 && s.stage === true && s.cameraFov === 40 && s.viewW === 584 && s.touch === 'flex' && s.hint === 'none' && s.rotate === 'none' && s.fire && s.fire.w > 40 && s.jump && s.dpad.w > 100, JSON.stringify(s));

const right = page.locator('[data-ct-dir="right"]');
const beforeX = await page.evaluate(() => game.mini.player.x);
await right.dispatchEvent('pointerdown', { pointerId: 61, pointerType: 'touch', button: 0, bubbles: true });
await sleep(280);
await right.dispatchEvent('pointerup', { pointerId: 61, pointerType: 'touch', button: 0, bubbles: true });
const afterX = await page.evaluate(() => game.mini.player.x);
check('сенсорная стрелка → ведёт героя вправо', afterX - beforeX > 15, JSON.stringify({ beforeX, afterX }));

const jump = page.locator('[data-ct-act="jump"]');
await jump.dispatchEvent('pointerdown', { pointerId: 62, pointerType: 'touch', button: 0, bubbles: true });
await jump.dispatchEvent('pointerup', { pointerId: 62, pointerType: 'touch', button: 0, bubbles: true });
await sleep(120);
s = await page.evaluate(() => ({ y: game.mini.player.y, onGround: game.mini.player.onGround }));
check('сенсорная кнопка ПРЫЖОК подбрасывает героя', s.y < 231 && s.onGround === false, JSON.stringify(s));
await page.waitForFunction(() => game.mini?.player?.onGround === true, null, { timeout: 2500 });

const fire = page.locator('[data-ct-act="fire"]');
await fire.dispatchEvent('pointerdown', { pointerId: 63, pointerType: 'touch', button: 0, bubbles: true });
await sleep(170);
s = await page.evaluate(() => ({ shots: game.mini.shotsFired, bullets: game.mini.bullets.length, touchFire: game.mini.touchFire }));
await sleep(120);
await page.screenshot({ path: 'shots/contra-mobile-play.png' });
await fire.dispatchEvent('pointerup', { pointerId: 63, pointerType: 'touch', button: 0, bubbles: true });
await sleep(50);
const touchReleased = await page.evaluate(() => game.mini.touchFire);
check('удержание ОГОНЬ — автоматическая стрельба; после отпускания огонь прекращается', s.shots >= 1 && s.bullets >= 1 && s.touchFire === true && touchReleased === false, JSON.stringify({ ...s, touchReleased }));

await page.setViewportSize({ width: 390, height: 844 });
await sleep(250);
await page.screenshot({ path: 'shots/contra-mobile-portrait.png' });
s = await page.evaluate(() => ({ rotate: getComputedStyle(document.querySelector('.ct-rotate')).display, text: document.querySelector('.ct-rotate').innerText.replace(/\n/g, ' | '), viewW: game.mini.viewW }));
check('портретный телефон получает просьбу развернуть экран горизонтально', s.rotate === 'flex' && s.text.includes('Разверни телефон горизонтально'), JSON.stringify(s));
await page.setViewportSize({ width: 844, height: 390 });
await sleep(250);
await page.tap('[data-ct-close]');
await page.waitForFunction(() => !game.mini);
await sleep(300);
s = await page.evaluate(() => ({ state: game.state, scrollW: document.documentElement.scrollWidth, prompt: document.getElementById('interact-prompt').innerText.replace(/\n/g, ' | '), near: game.near?.id }));
check('кнопка выйти возвращает к лесной тропе, экран снова без прокрутки', s.state === 'playing' && s.scrollW === 844 && s.near === 'contra' && s.prompt.includes('Лесная тропа'), JSON.stringify(s));
console.log('logs:', logs);
await browser.close();
