// Screen 01 — loading: the fish swims through a curved glass pipe; painted
// bubbles fill the brass progress rail as real assets finish loading.
import { Scene, scenes } from '../core/scenes.js';
import { g, s } from '../utils/svg.js';
import { h } from '../utils/dom.js';
import { url, preloadInitial } from '../core/assets.js';
import { sprite } from '../core/sprite.js';
import { pipeRun, ensureFlowCss } from '../components/pipes.js';
import { Fish } from '../characters/fish.js';
import { button } from '../components/ui.js';
import { audio } from '../audio/engine.js';
import { music } from '../audio/music.js';
import { sfx } from '../audio/sfx.js';
import { installDefs } from '../components/tank.js';

export class LoadingScene extends Scene {
  async enter() {
    installDefs();
    ensureFlowCss();
    const bgId = 'ldbg';
    this.root.append(
      s('image', { href: url('assets/bg/soil1.webp'), x: -60, y: -40, width: 2040, height: 1140, preserveAspectRatio: 'xMidYMid slice', opacity: 0.85 }),
      s('defs', {}, [s('radialGradient', { id: bgId, cx: 0.5, cy: 0.45, r: 0.6 }, [s('stop', { offset: 0, 'stop-color': '#FFF3D6', 'stop-opacity': 0.35 }), s('stop', { offset: 1, 'stop-color': '#19384B', 'stop-opacity': 0.55 })])]),
      s('rect', { width: 1920, height: 1080, fill: `url(#${bgId})` }),
    );
    // a curved glass pipe loop (painted straights + elbows)
    const pts = [[160, 520], [560, 520], [560, 700], [1360, 700], [1360, 520], [1760, 520]];
    this.pipe = pipeRun(pts, { kind: 'glass', w: 86, capStart: true, capEnd: true, water: 0.7 });
    this.fish = new Fish(this.scope, { size: 92 });
    this.root.append(this.pipe.back, this.fish.el, this.pipe.front);
    // brass progress rail with 6 sockets; bubbles pop into them
    const railW = 620;
    this.root.appendChild(s('image', { href: url('assets/ui/progress.webp'), x: 960 - railW / 2, y: 870 - (78 * railW) / 567 / 2, width: railW, height: (78 * railW) / 567 }));
    this.sockets = [];
    for (let i = 0; i < 6; i++) {
      const x = 960 - railW / 2 + ((96 + i * 77.6) * railW) / 567;
      const b = sprite('bubble', { w: 34, x, y: 870, opacity: 0 });
      this.root.appendChild(b.el);
      this.sockets.push(b);
    }
    this.title = h('div', { class: 'logo enter-pop', style: { top: '120px' } }, [h('div', { class: 't1', html: 'Flush Frenzy'.split('').map((c, i) => `<span style="animation-delay:${i * 0.09}s">${c === ' ' ? '&nbsp;' : c}</span>`).join('') }), h('div', { class: 't2', text: 'A Fraction Adventure' })]);
    this.pct = h('div', { class: 'pct', text: 'Loading 0%' });
    this.ui.appendChild(h('div', { class: 'loading-ui' }, [this.title, this.pct]));
  }

  start() {
    const route = this.pipe.route;
    let sPos = 0;
    this.scope.tick((dt) => {
      sPos = (sPos + dt * 0.22) % route.length;
      const p = route.at(sPos);
      this.fish.x = p.x;
      this.fish.y = p.y;
      this.fish.orient(p.angle, { maxTilt: 40 });
    });
    this.scope.run(async () => {
      let shown = 0;
      await preloadInitial((k) => {
        this.pct.textContent = `Loading ${Math.round(k * 100)}%`;
        const n = Math.floor(k * 6 + 1e-6);
        while (shown < n) {
          const b = this.sockets[shown++];
          this.scope.anim(320, (t) => {
            b.sx = b.sy = 0.4 + 0.6 * t;
            b.place();
            b.el.setAttribute('opacity', t.toFixed(2));
          });
        }
      });
      this.pct.textContent = 'Ready!';
      const tap = button({ label: 'Tap to start', icon: 'play', variant: 'gold', cls: 'btn-big btn-play-idle tap', shine: true, onClick: () => go() });
      this.ui.querySelector('.loading-ui').appendChild(tap);
      tap.focus();
      const go = () => {
        audio.unlock();
        sfx.bubbles(6);
        music.jingle('start');
        scenes.go('menu');
      };
      if (new URLSearchParams(location.search).has('auto')) go();
    });
  }
}
