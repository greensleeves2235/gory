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
await page.evaluate(() => {
  const g = window.game;
  g.leader.pos.set(-5.75, 0, -36.5);
  g.leader.yaw = Math.PI * 0.5 * 3;
  g.cam.yaw = Math.PI * 0.3;
  g.resetTrailAt(g.leader.pos.x, g.leader.pos.z, g.leader.yaw);
  g.snapFollowers();
  g.snapCamera();
});
await page.waitForTimeout(500);
console.log('near board:', await page.evaluate(() => ({ near: game.near?.id, prompt: document.getElementById('interact-prompt').innerText })));
await page.keyboard.press('KeyE');
await page.waitForFunction(() => window.game.mini?.name === 'board');
await page.waitForTimeout(500);
await page.screenshot({ path: 'shots/board-chess-start.png' });
console.log('board open:', await page.evaluate(() => ({ tab: game.mini.tab, title: document.querySelector('.board-card .mini-title').innerText })));

// select queen, verify legal target highlights, then deliver Qe8#
await page.click('[data-sq="e7"]');
await page.waitForTimeout(200);
console.log('queen selected:', await page.evaluate(() => ({ selected: game.mini.chess.selected, targets: [...document.querySelectorAll('.chess-sq.target')].map((b) => b.dataset.sq), feedback: document.getElementById('chess-feedback').innerText })));
await page.screenshot({ path: 'shots/board-chess-selected.png' });
await page.click('[data-sq="e8"]');
await page.waitForTimeout(350);
console.log('chess result:', await page.evaluate(() => ({ chess: game.progress.chess, solved: game.mini.chess.solved, feedback: document.getElementById('chess-feedback').innerText, vibe: game.progress.vibe })));
await page.screenshot({ path: 'shots/board-chess-solved.png' });

// domino tab
await page.click('[data-tab="domino"]');
await page.waitForTimeout(300);
await page.screenshot({ path: 'shots/board-domino-start.png' });
console.log('domino start:', await page.evaluate(() => ({ tab: game.mini.tab, hand: game.mini.domino.hand, ends: document.getElementById('domino-ends').innerText })));
await page.click('[data-domino-tile="d1"]');
await page.waitForTimeout(250);
console.log('after d1:', await page.evaluate(() => ({ chain: game.mini.domino.chain, hand: game.mini.domino.hand.map((t) => t.id), feedback: document.getElementById('domino-feedback').innerText })));
await page.click('[data-domino-tile="d2"]');
await page.waitForTimeout(350);
console.log('domino result:', await page.evaluate(() => ({ domino: game.progress.domino, solved: game.mini.domino.solved, chain: game.mini.domino.chain, vibe: game.progress.vibe, feedback: document.getElementById('domino-feedback').innerText })));
await page.screenshot({ path: 'shots/board-domino-solved.png' });

await page.keyboard.press('Escape');
await page.waitForTimeout(600);
console.log('after close:', await page.evaluate(() => ({ mini: game.mini?.name || null, chess: game.progress.chess, domino: game.progress.domino, near: game.near?.id || null })));
console.log('logs:', logs);
await browser.close();
