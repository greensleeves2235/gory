import { chromium } from 'playwright-core';
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--window-size=1440,900'] });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
await page.goto('http://127.0.0.1:4173/', { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => !!window.game);
await page.click('#start-btn');
await page.waitForTimeout(800);
const fps = async (label) =>
  console.log(
    label,
    await page.evaluate(
      () =>
        new Promise((resolve) => {
          let n = 0;
          const start = performance.now();
          const step = (t) => {
            n++;
            if (t - start > 2500) resolve({ fps: +(n / ((t - start) / 1000)).toFixed(1), calls: window.game.renderer.info.render.calls });
            else requestAnimationFrame(step);
          };
          requestAnimationFrame(step);
        }),
    ),
  );
await fps('baseline');
await page.evaluate(() => {
  const s = window.game.world.sun.shadow;
  s.map.dispose();
  s.map = null;
  s.mapSize.set(1024, 1024);
});
await page.waitForTimeout(400);
await fps('shadow1024');
await page.evaluate(() => {
  window.game.renderer.shadowMap.enabled = false;
  window.game.world.sun.castShadow = false;
  window.game.scene.traverse((o) => { if (o.material) { const a = Array.isArray(o.material) ? o.material : [o.material]; a.forEach((m) => { m.needsUpdate = true; }); } });
});
await page.waitForTimeout(500);
await fps('no-shadows');
await browser.close();
