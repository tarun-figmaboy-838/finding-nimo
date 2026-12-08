// Pause menu: freezes the whole film (game clock + audio context), offers
// resume / restart / map / menu and settings toggles.
import { h } from '../utils/dom.js';
import { button, setIcon } from './ui.js';
import { clock } from '../core/clock.js';
import { audio } from '../audio/engine.js';
import { settings, save } from '../core/state.js';
import { sfx } from '../audio/sfx.js';

let open = null;

export function isPaused() {
  return !!open;
}

export function openPause({ onRestart, onMenu, onMap, canRestart = true } = {}) {
  if (open) return;
  sfx.panel();
  clock.paused = true;
  setTimeout(() => audio.pause(), 60);

  // painted round toggles: sound on/off and calm (reduced) motion
  const opt = (label, getIcon, flip) => {
    const b = button({ icon: getIcon(), cls: 'btn-round', aria: label, sound: 'select', onClick: () => { flip(); setIcon(b, getIcon()); } });
    return h('div', { class: 'opt' }, [b, h('span', { text: label })]);
  };
  const panel = h('div', { class: 'panel', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Paused' }, [
    h('h2', { text: 'Paused' }),
    h('div', { class: 'row' }, [button({ label: 'Resume', icon: 'play', variant: 'gold', cls: 'btn-big', onClick: () => close() })]),
    h('div', { class: 'row' }, [
      canRestart ? button({ label: 'Restart', icon: 'restart', variant: 'cream', onClick: () => { close(); onRestart?.(); } }) : null,
      button({ label: 'Menu', icon: 'home', variant: 'cream', onClick: () => { close(); onMenu?.(); } }),
    ]),
    h('div', { class: 'opt-row' }, [
      opt('Sound', () => (settings.muted ? 'soundOff' : 'soundOn'), () => { settings.muted = !settings.muted; save(); audio.applySettings(); }),
      opt('Calm motion', () => (settings.reducedMotion ? 'pause' : 'play'), () => { settings.reducedMotion = !settings.reducedMotion; save(); document.body.classList.toggle('reduced', settings.reducedMotion); }),
    ]),
  ]);

  const ov = h('div', { class: 'overlay' }, [panel]);
  document.getElementById('ui').appendChild(ov);
  const onKey = (e) => {
    if (e.key === 'Escape' || e.key === 'p' || e.key === 'P') {
      e.preventDefault();
      close();
    }
  };
  window.addEventListener('keydown', onKey, true);
  setTimeout(() => panel.querySelector('button')?.focus(), 50);

  function close() {
    if (!open) return;
    window.removeEventListener('keydown', onKey, true);
    ov.remove();
    open = null;
    clock.paused = false;
    audio.resume();
    sfx.press();
  }
  open = { close };
}

export function closePause() {
  open?.close();
}
