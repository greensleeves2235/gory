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
await page.waitForTimeout(800);
await page.click('#start-btn');
await page.waitForTimeout(1300);
await page.screenshot({ path: 'shots/start.png' });

// teleport near speaker 0 with partial health and look at it
await page.evaluate(() => {
  const g = window.game;
  g.progress.health = 62;
  g.leader.pos.set(-5.3, 0, 45.0);
  g.leader.yaw = Math.PI / 2;
  g.cam.yaw = -Math.PI / 2;
  g.resetTrailAt(g.leader.pos.x, g.leader.pos.z, g.leader.yaw);
  g.snapFollowers();
  g.snapCamera();
  g.ui.refresh();
});
await page.waitForTimeout(500);
console.log('near speaker:', await page.evaluate(() => ({ near: game.near?.id, prompt: document.getElementById('interact-prompt').innerText, health: game.progress.health })));
await page.screenshot({ path: 'shots/speaker-near.png' });
await page.keyboard.press('KeyE');
await page.waitForTimeout(500);
console.log('mini open:', await page.evaluate(() => ({ mini: game.mini?.name, health: game.progress.health, speakers: game.progress.speakers, vibe: game.progress.vibe, music: game.audio.musicPlaying, track: game.audio.currentTrack })));
await page.waitForTimeout(500);
console.log('notes debug:', await page.evaluate(() => {
  const m = game.mini;
  const n = m.notes[0];
  const cs = getComputedStyle(n.el);
  return { name: m.name, elapsed: m.elapsed, inline: n.el.getAttribute('style'), opacity: cs.opacity, top: cs.top, rect: n.el.getBoundingClientRect().toJSON(), html: document.getElementById('rhythm-notes').children.length };
}));
await page.screenshot({ path: 'shots/rhythm-start.png' });

for (let i = 0; i < 8; i++) {
  await page.waitForFunction((idx) => window.game.mini?.notes?.[idx] && window.game.mini.elapsed >= window.game.mini.notes[idx].t - 0.16, i, { timeout: 8000 });
  await page.keyboard.press('Space');
  await page.waitForTimeout(40);
}
await page.waitForFunction(() => window.game.mini?.finished === true, null, { timeout: 8000 });
await page.waitForTimeout(350);
console.log('rhythm done:', await page.evaluate(() => ({ hits: game.mini.hits, health: game.progress.health, vibe: game.progress.vibe })));
await page.screenshot({ path: 'shots/rhythm-result.png' });
await page.keyboard.press('Space');
await page.waitForTimeout(600);
console.log('after close:', await page.evaluate(() => ({ mini: game.mini?.name || null, speakers: game.progress.speakers, playing: game.audio.musicPlaying, worldMusic: game.world.musicPlaying, vibe: game.progress.vibe })));
await page.screenshot({ path: 'shots/after-speaker.png' });
console.log('logs:', logs);
await browser.close();
