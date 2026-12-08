// Fixed 16:9 composition (1920x1080 logical units) scaled to fit any screen.
import { VIEW_W, VIEW_H } from './camera.js';

export const stageEl = document.getElementById('stage');
export const worldSvg = document.getElementById('world');
export const uiEl = document.getElementById('ui');
export const fxEl = document.getElementById('fx');

let scale = 1;

export function fitStage() {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  scale = Math.min(vw / VIEW_W, vh / VIEW_H);
  stageEl.style.transform = `translate(-50%, -50%) scale(${scale})`;
  document.documentElement.style.setProperty('--stage-scale', scale);
  document.body.classList.toggle('portrait', vh > vw * 1.05);
}

export function stageScale() {
  return scale;
}

window.addEventListener('resize', fitStage);
window.addEventListener('orientationchange', () => setTimeout(fitStage, 150));
fitStage();
