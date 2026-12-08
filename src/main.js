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
clock.start();

const params = new URLSearchParams(location.search);
const jump = params.get('scene');
if (jump === 'play') scenes.go('play', { k: Number(params.get('k') || 0) });
else if (jump) scenes.go(jump);
else scenes.go('loading');

if (params.has('qa')) window.__ff = { scenes, clock, settings };
