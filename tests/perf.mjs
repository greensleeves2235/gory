import { chromium } from 'playwright-core';

const configs = [
  { name: 'default-headless', headless: true, args: [] },
  { name: 'd3d11-headless', headless: true, args: ['--use-gl=angle', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--enable-gpu'] },
  { name: 'headed-default', headless: false, args: ['--ignore-gpu-blocklist', '--enable-gpu', '--window-position=20,20'] },
];

for (const cfg of configs) {
  let browser;
  try {
    browser = await chromium.launch({
      executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
      headless: cfg.headless,
      args: [...cfg.args, '--window-size=1440,900'],
    });
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto('http://127.0.0.1:4173/', { waitUntil: 'domcontentloaded', timeout: 30000 });
    await page.waitForFunction(() => !!window.game, null, { timeout: 30000 });
    const gl = await page.evaluate(() => {
      const g = window.game;
      const gl = g.renderer.getContext();
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      return ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
    });
    await page.click('#start-btn');
    const fps = await page.evaluate(
      () =>
        new Promise((resolve) => {
          let n = 0;
          const start = performance.now();
          const step = (t) => {
            n++;
            if (t - start > 3000) resolve({ frames: n, seconds: (t - start) / 1000, fps: n / ((t - start) / 1000) });
            else requestAnimationFrame(step);
          };
          requestAnimationFrame(step);
        }),
    );
    console.log(cfg.name, 'GL=', gl, 'fps=', fps, 'errors=', errors.slice(0, 2));
  } catch (e) {
    console.log(cfg.name, 'ERROR', String(e).slice(0, 400));
  } finally {
    await browser?.close();
  }
}
