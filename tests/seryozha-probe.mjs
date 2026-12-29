import { chromium } from 'playwright-core';
import fs from 'node:fs';
fs.mkdirSync('shots', { recursive: true });
const browser = await chromium.launch({
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  headless: true,
  args: ['--ignore-gpu-blocklist', '--enable-gpu', '--window-size=1440,900', '--autoplay-policy=no-user-gesture-required'],
});
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
const logs = [];
page.on('console', (m) => { if (m.type() === 'error') logs.push('[console.error] ' + m.text()); });
page.on('pageerror', (e) => logs.push('[PAGEERROR] ' + e.message + '\n' + e.stack));
await page.goto('http://127.0.0.1:4173/', { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => !!window.game);
await page.waitForTimeout(700);
await page.click('#start-btn');
await page.waitForTimeout(900);
await page.evaluate(() => { for (const el of [...game.ui.toastEls]) el.remove(); game.ui.toastEls.length = 0; });
console.log('initial:', await page.evaluate(() => ({ count: document.getElementById('quest-count').textContent.trim(), rows: game.ui.getGoalRows().length, last: document.querySelector('#quest-list .quest:last-child')?.innerText.replace(/\n/g, ' | '), parts: game.world.parts.map((p) => ({ id: p.id, active: p.active, visible: p.root.visible })), safeOpen: game.world.safe.open, car: game.world.car.position.toArray() })));
async function teleport(x, z, yaw, dist = 6.2, pitch = 0.18) {
  await page.evaluate(([x, z, yaw, dist, pitch]) => { const g = game; g.leader.pos.set(x, 0, z); g.leader.vx = g.leader.vz = 0; g.leader.yaw = yaw; g.cam.yaw = yaw; g.cam.dist = dist; g.cam.pitch = pitch; g.snapCamera(); }, [x, z, yaw, dist, pitch]);
}
await teleport(-6.55, 20.2, Math.PI / 2 - 0.05, 6.0, 0.16);
await page.waitForFunction(() => game.near?.id === 'seryozha', null, { timeout: 4000 });
await page.waitForTimeout(500);
console.log('near seryozha:', await page.evaluate(() => ({ prompt: document.getElementById('interact-prompt').innerText, count: document.getElementById('quest-count').textContent.trim() })));
await page.screenshot({ path: 'shots/seryozha-outside.png' });
await page.keyboard.press('KeyE');
await page.waitForFunction(() => game.mini?.name === 'seryozha', null, { timeout: 4000 });
await page.waitForTimeout(600);
await page.screenshot({ path: 'shots/seryozha-talk.png' });
console.log('dialog:', await page.evaluate(() => ({ mode: game.mini.mode, cam: game.camera.position.toArray().map((v) => +v.toFixed(2)), fov: +game.camera.fov.toFixed(1), text: document.getElementById('sr-text').textContent })));
const lines = [];
for (let i = 0; i < 12; i++) {
  const s = await page.evaluate(() => ({ text: document.getElementById('sr-text').textContent, btn: document.getElementById('sr-next').innerText.replace(/\n/g, ' '), mini: game.mini?.name || null }));
  lines.push(s.text);
  await page.keyboard.press('Space');
  await page.waitForTimeout(240);
  if (!(await page.evaluate(() => !!game.mini))) break;
}
console.log('lines:', lines);
console.log('after talk:', await page.evaluate(() => ({ met: game.progress.seryozha.met, parts: game.world.parts.map((p) => ({ id: p.id, active: p.active, visible: p.root.visible })), prompt: document.getElementById('interact-prompt').innerText, quest: document.getElementById('quest-count').textContent.trim(), toast: document.getElementById('toast-root').innerText.slice(-160) })));
// collect the four parts
for (let i = 0; i < 4; i++) {
  await page.evaluate((idx) => { const g = game; const p = g.world.parts[idx]; g.leader.pos.set(p.x + (p.x > 0 ? -1.05 : 1.05), 0, p.z); g.leader.vx = g.leader.vz = 0; g.cam.dist = 5; g.cam.pitch = 0.3; g.snapCamera(); }, i);
  await page.waitForFunction((idx) => game.near?.id === `part-${idx}`, i, { timeout: 3000 });
  if (i === 0) await page.screenshot({ path: 'shots/seryozha-part.png' });
  await page.keyboard.press('KeyE');
  await page.waitForFunction((idx) => game.world.parts[idx].collected === true, i, { timeout: 3000 });
  await page.waitForTimeout(120);
}
console.log('parts collected:', await page.evaluate(() => ({ parts: game.progress.seryozha.parts, codeGiven: game.progress.seryozha.codeGiven, toast: document.getElementById('toast-root').innerText.split('\n').slice(-3).join(' | ') })));
// return for the code
await teleport(-6.55, 20.2, Math.PI / 2 - 0.05, 6.0, 0.16);
await page.waitForFunction(() => game.near?.id === 'seryozha', null, { timeout: 4000 });
await page.keyboard.press('KeyE');
await page.waitForFunction(() => game.mini?.name === 'seryozha', null, { timeout: 4000 });
await page.waitForTimeout(350);
const lines2 = [];
for (let i = 0; i < 8; i++) {
  lines2.push(await page.evaluate(() => document.getElementById('sr-text').textContent));
  await page.keyboard.press('Space');
  await page.waitForTimeout(240);
  if (!(await page.evaluate(() => !!game.mini))) break;
}
console.log('code lines:', lines2);
console.log('after code:', await page.evaluate(() => ({ codeGiven: game.progress.seryozha.codeGiven, toast: document.getElementById('toast-root').innerText.split('\n').slice(-3).join(' | ') })));
// safe
await teleport(7.0, 58.6, -Math.PI / 2 - 0.05, 5.2, 0.15);
await page.waitForFunction(() => game.near?.id === 'safe', null, { timeout: 4000 });
await page.waitForTimeout(450);
console.log('near safe:', await page.evaluate(() => ({ near: game.near?.id, prompt: document.getElementById('interact-prompt').innerText })));
await page.screenshot({ path: 'shots/seryozha-safe-outside.png' });
await page.keyboard.press('KeyE');
await page.waitForFunction(() => game.mini?.name === 'safe', null, { timeout: 4000 });
await page.waitForTimeout(450);
await page.screenshot({ path: 'shots/seryozha-safe.png' });
console.log('safe mini:', await page.evaluate(() => ({ cam: game.camera.position.toArray().map((v) => +v.toFixed(2)), fov: +game.camera.fov.toFixed(1), openDisabled: document.getElementById('sf-open').disabled })));
for (const k of ['Digit1', 'Digit9', 'Digit6', 'Digit4']) { await page.keyboard.press(k); await page.waitForTimeout(80); }
await page.waitForTimeout(150);
await page.screenshot({ path: 'shots/seryozha-safe-code.png' });
await page.keyboard.press('Enter');
await page.waitForFunction(() => game.mini?.done === true, null, { timeout: 2500 });
await page.waitForTimeout(400);
await page.screenshot({ path: 'shots/seryozha-safe-open.png' });
console.log('safe opened:', await page.evaluate(() => ({ done: game.progress.seryozha.safeOpen, worldOpen: game.world.safe.open, summary: document.getElementById('sf-summary').innerText.slice(0, 180), toast: document.getElementById('toast-root').innerText.split('\n').slice(-3).join(' | ') })));
await page.keyboard.press('Space');
await page.waitForFunction(() => !game.mini);
await page.waitForTimeout(250);
// car
await teleport(-5.9, 61.8, Math.PI, 5.8, 0.16);
await page.waitForFunction(() => game.near?.id === 'car', null, { timeout: 4000 });
await page.waitForTimeout(450);
console.log('near car:', await page.evaluate(() => ({ near: game.near?.id, prompt: document.getElementById('interact-prompt').innerText })));
await page.screenshot({ path: 'shots/seryozha-car-outside.png' });
await page.keyboard.press('KeyE');
await page.waitForFunction(() => game.mini?.name === 'car', null, { timeout: 4000 });
await page.waitForTimeout(500);
await page.screenshot({ path: 'shots/seryozha-car-start.png' });
console.log('drive start:', await page.evaluate(() => ({ x: game.mini.x, z: game.mini.z, yaw: game.mini.yaw, cam: game.camera.position.toArray().map((v) => +v.toFixed(2)), fov: +game.camera.fov.toFixed(1), car: game.world.car.position.toArray().map((v) => +v.toFixed(2)), task: document.getElementById('car-task').textContent })));
await page.keyboard.down('KeyW');
await page.waitForTimeout(1400);
await page.keyboard.down('KeyD');
await page.waitForTimeout(500);
await page.keyboard.up('KeyD');
await page.waitForTimeout(1800);
await page.keyboard.up('KeyW');
await page.waitForTimeout(300);
await page.screenshot({ path: 'shots/seryozha-car-drive.png' });
console.log('drive end:', await page.evaluate(() => ({ x: +game.mini.x.toFixed(2), z: +game.mini.z.toFixed(2), yaw: +game.mini.yaw.toFixed(2), speed: +game.mini.speed.toFixed(2), dist: +game.mini.dist.toFixed(1), rides: game.progress.seryozha.rides, total: game.totalDone(), task: document.getElementById('car-task').textContent, feedback: document.getElementById('car-feedback').textContent, quest: document.getElementById('quest-count').textContent.trim() })));
await page.keyboard.press('Escape');
await page.waitForFunction(() => !game.mini);
await page.waitForTimeout(450);
await page.screenshot({ path: 'shots/seryozha-car-after.png' });
console.log('after drive:', await page.evaluate(() => ({ state: game.state, car: game.world.car.position.toArray().map((v) => +v.toFixed(2)), rot: +game.world.car.rotation.y.toFixed(3), chars: game.characters.every((c) => c.root.visible), prompt: document.getElementById('interact-prompt').innerText, quest: document.getElementById('quest-count').textContent.trim(), row: document.querySelector('#quest-list .quest[data-quest="seryozha"]')?.innerText.replace(/\n/g, ' | '), toast: document.getElementById('toast-root').innerText.split('\n').slice(-3).join(' | ') })));
console.log('logs:', logs);
await browser.close();
