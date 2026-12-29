import '@fontsource-variable/unbounded';
import '@fontsource-variable/manrope';
import '@fontsource/caveat/700.css';
import './styles.css';
import { Game } from './game/Game.js';

async function boot() {
  try {
    await Promise.all([
      document.fonts.load('800 80px "Unbounded Variable"', 'ЛУГОВАЯ'),
      document.fonts.load('600 24px "Manrope Variable"', 'Луговая'),
      document.fonts.load('700 48px "Caveat"', 'Шахматы Домино'),
    ]);
    await document.fonts.ready;
    const game = new Game();
    window.game = game;
  } catch (err) {
    console.error('Не удалось запустить игру:', err);
    const loading = document.getElementById('loading-screen');
    if (loading) {
      loading.classList.add('error');
      const text = loading.querySelector('.loading-text');
      if (text) text.textContent = 'Не получилось запустить 3D. Проверь, что включён WebGL, и обнови страницу.';
      const bar = loading.querySelector('.loading-bar');
      if (bar) bar.style.display = 'none';
    }
  }
}

boot();
