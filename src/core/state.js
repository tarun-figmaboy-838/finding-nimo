// Settings persistence (localStorage, fails safe in private mode). Progress lives only for
// the current visit: a refresh always starts the adventure from the beginning.
const KEY = 'flushfrenzy.save.v1';

const prefersReduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const params = new URLSearchParams(location.search);

const defaults = () => ({
  progress: {
    tutorialDone: false,
    nextLevel: 0, // 0 = tutorial, 1..8 = level to play next, 9 = finished
    completed: false,
    introSeen: false,
  },
  settings: {
    muted: false,
    music: 0.55,
    sfx: 0.9,
    voice: 1,
    reducedMotion: prefersReduced,
  },
});

function load() {
  const d = defaults();
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (raw && typeof raw === 'object') {
      Object.assign(d.settings, raw.settings || {});
    }
  } catch {
    /* corrupted or unavailable storage: start fresh */
  }
  if (params.has('mute')) d.settings.muted = true;
  if (params.has('reduced')) d.settings.reducedMotion = true;
  if (params.has('fresh')) return defaults();
  return d;
}

export const store = load();
export const settings = store.settings;
export const progress = store.progress;

export function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(store));
  } catch {
    /* storage full / disabled */
  }
}

export function resetProgress() {
  Object.assign(progress, defaults().progress, { introSeen: progress.introSeen });
  save();
}

export function completeStage(id) {
  if (id === 0) progress.tutorialDone = true;
  progress.nextLevel = Math.max(progress.nextLevel, id + 1);
  if (id >= 8) progress.completed = true;
  save();
}
