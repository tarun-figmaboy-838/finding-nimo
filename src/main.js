// Boot: validate the maths of every level, register scenes, start the clock.
import { clock } from './core/clock.js';
import { scenes } from './core/scenes.js';
import { settings } from './core/state.js';
import { fitStage } from './core/stage.js';
import { validateAll } from './levels/validate.js';
import { ALL_STAGES } from './levels/levels.js';
import { LoadingScene } from './scenes/loading.js';
import { MenuScene } from './scenes/menu.js';
import { IntroScene } from './scenes/intro.js';
import { PlayScene } from './scenes/play.js';
import { EndingScene } from './scenes/ending.js';
import { audio } from './audio/engine.js';
import { initPlates } from './core/plates.js';
import { isCancel } from './core/scope.js';

// leaving a scene cancels its animations on purpose: never report that as an error
window.addEventListener('unhandledrejection', (e) => {
  if (isCancel(e.reason)) e.preventDefault();
});

const report = validateAll(ALL_STAGES);
if (report.length) console.error('Level validation failed:\n' + report.join('\n'));

document.body.classList.toggle('reduced', settings.reducedMotion);
scenes.register('loading', LoadingScene);
scenes.register('menu', MenuScene);
scenes.register('intro', IntroScene);
scenes.register('play', PlayScene);
scenes.register('ending', EndingScene);

// unlock audio on the first gesture anywhere
const unlock = () => audio.unlock();
window.addEventListener('pointerdown', unlock, { once: true });
window.addEventListener('keydown', unlock, { once: true });
document.getElementById('rotate-hint')?.addEventListener('click', () => document.body.classList.add('dismiss-rotate'));
document.addEventListener('visibilitychange', () => {
  if (document.hidden) audio.pause();
  else if (!clock.paused) audio.resume();
});

fitStage();
initPlates(document.getElementById('stage'));
clock.start();

const params = new URLSearchParams(location.search);
const jump = params.get('scene');
if (jump === 'play') scenes.go('play', { k: Number(params.get('k') || 0) });
else if (jump) scenes.go(jump);
else scenes.go('loading');

if (params.has('qa')) window.__ff = { scenes, clock, settings };

// ?dev=1 — screen jumps for testing (toggle with the ` key)
if (params.has('dev')) {
  const jumps = [
    ['Loading', 'loading'], ['Menu', 'menu'], ['Intro', 'intro'], ['Tutorial', 'play', 0],
    ...[1, 2, 3, 4, 5, 6, 7, 8].map((k) => [`L${k}`, 'play', k]), ['Ending', 'ending'],
  ];
  const bar = document.createElement('div');
  bar.id = 'devbar';
  bar.style.cssText = 'position:fixed;right:8px;bottom:8px;z-index:9999;justify-content:flex-end;display:flex;flex-wrap:wrap;gap:4px;max-width:96vw;' +
    'padding:6px;border-radius:8px;background:rgba(0,0,0,.72);font:600 12px system-ui,sans-serif';
  for (const [label, scene, k] of jumps) {
    const b = document.createElement('button');
    b.textContent = label;
    b.style.cssText = 'all:unset;cursor:pointer;padding:5px 9px;border-radius:5px;background:#2a4f66;color:#fff';
    b.onclick = () => (scene === 'play' ? scenes.go('play', { k }) : scenes.go(scene));
    bar.appendChild(b);
  }
  document.body.appendChild(bar);
  window.addEventListener('keydown', (e) => {
    if (e.key === '`') bar.style.display = bar.style.display === 'none' ? 'flex' : 'none';
  });
  window.__ff = { scenes, clock, settings };
}
