import { chromium } from 'playwright-core';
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
await page.goto('http://127.0.0.1:4173/', { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => !!window.game);
await sleep(700);
await page.click('#start-btn');
await sleep(900);

// switch squad members
for (const [key, idx, name, alias] of [['Digit2', 1, 'Юрец', 'Рафаэль'], ['Digit3', 2, 'Тоха', 'Микеланджело'], ['Digit4', 3, 'Колян', 'Донателло'], ['Digit1', 0, 'Вантей', 'Леонардо']]) {
  await page.keyboard.press(key);
  await sleep(220);
  const s = await page.evaluate(() => ({ active: game.active, name: document.getElementById('active-name').textContent, role: document.getElementById('active-role').textContent, alias: document.getElementById('active-role').textContent }));
  check('switch to ' + name, s.active === idx && s.name === name && s.role.startsWith(alias), JSON.stringify(s));
}
// jump
const y0 = await page.evaluate(() => game.leader.pos.y);
await page.keyboard.press('Space');
await sleep(180);
const y1 = await page.evaluate(() => ({ y: game.leader.pos.y, grounded: game.leader.grounded }));
check('jump works', y1.y > y0 + 0.1, JSON.stringify(y1));
await sleep(900);
check('landed again', await page.evaluate(() => game.leader.grounded && game.leader.pos.y === 0));

// speaker cooldown + repeated use
await page.evaluate(() => { const g = game; g.leader.pos.set(-5.3, 0, 45); g.leader.vx = g.leader.vz = 0; });
await page.waitForFunction(() => game.near?.id === 'speaker-0');
await page.keyboard.press('KeyE');
await page.waitForFunction(() => game.mini?.name === 'rhythm');
await sleep(250);
await page.click('#rhythm-skip');
await page.waitForFunction(() => game.mini?.finished === true);
await page.keyboard.press('Space'); await page.waitForFunction(() => !game.mini); await sleep(300);
const cd = await page.evaluate(() => ({ healAvailable: game.world.speakers[0].healAvailable, cool: document.querySelector('[data-id="speaker-0"]')?.classList.contains('cooling'), marker: document.querySelector('[data-id="speaker-0"]')?.className, prompt: document.getElementById('interact-prompt').innerText }));
check('speaker enters cooldown and marker shows cooling', cd.healAvailable === false && cd.cool === true, JSON.stringify(cd));
await page.keyboard.press('KeyE');
await page.waitForFunction(() => !game.audio.musicPlaying);
await sleep(120);
await page.keyboard.press('KeyE');
await page.waitForFunction(() => game.mini?.name === 'rhythm');
const healed2 = await page.evaluate(() => game.mini.healedBase);
check('second use during cooldown heals 0 but still plays', healed2 === 0, JSON.stringify({ healed2 }));
await page.click('#rhythm-skip'); await page.waitForFunction(() => game.mini?.finished === true); await page.keyboard.press('Space'); await page.waitForFunction(() => !game.mini); await sleep(200);

// race timeout
await page.evaluate(() => { const g = game; g.leader.pos.set(-5.7, 0, 35.2); g.leader.vx = g.leader.vz = 0; });
await page.waitForFunction(() => game.near?.id === 'bike');
await page.keyboard.press('KeyE');
await page.waitForFunction(() => game.race !== null);
await page.evaluate(() => { game.race.timeLeft = 0.05; });
await page.waitForFunction(() => game.race === null, null, { timeout: 3000 });
await sleep(250);
const to = await page.evaluate(() => ({ race: game.race, biking: game.biking, bannerHidden: document.getElementById('race-banner').classList.contains('hidden'), toast: document.getElementById('toast-root').innerText }));
check('race timeout ends race and hides banner', to.race === null && to.biking === true && to.bannerHidden === true, JSON.stringify(to));
await page.keyboard.press('KeyE'); await sleep(200);
check('dismount after timeout', await page.evaluate(() => game.biking === false));
console.log('LOGS', JSON.stringify(logs));
await browser.close();
