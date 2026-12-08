// Level-specific reward machines (brief §08), built only from painted sprites.
// Each sits on the right of the tank next to the exit it controls, stays still
// while the player is thinking, and plays a short SEQUENTIAL reward.
import { s, g } from '../utils/svg.js';
import { sprite } from '../core/sprite.js';
import { TANK, SUPPLY, FISH_PIPE_W, FRAME } from '../components/tank.js';
import { pipeRun } from '../components/pipes.js';
import { sfx } from '../audio/sfx.js';
import { ease as E } from '../animations/ease.js';

const X1 = TANK.x1;
const WR = FRAME.wallR; // outer face of the right wall
const WM = (TANK.x1 + FRAME.wallR) / 2; // middle of the right wall section

export function buildMechanism(kind, ctx) {
  const { tank, scope, layer, back } = ctx;
  const ey = tank.exit.y;
  const M = { kind, async reward() {}, ambient() {}, light: null };
  const spin = (sp, deg, ms, easing = E.inOutCubic) => {
    const r0 = sp.rot;
    return scope.anim(ms, (t) => {
      sp.rot = r0 + deg * t;
      sp.place();
    }, easing);
  };

  if (kind === 'goldenValve') {
    // L1: a bigger golden valve on the fill line (it turns before the water rises)
    tank.inletValve.el.remove();
    const v = sprite('valve', { w: 74, x: SUPPLY.x, y: SUPPLY.valveY - 4 });
    layer.appendChild(v.el);
    tank.inletValve = v;
    return M;
  }

  if (kind === 'lowerGate') {
    // L2: two gold bolts on the wall lock the outlet; they slide out one by one
    const bolts = [-1, 1].map((d) => {
      const b = sprite('bolt', { h: 40, x: WM, y: ey + d * 64, rot: 90 });
      layer.appendChild(b.el);
      return { b, d };
    });
    M.reward = async () => {
      for (const { b, d } of bolts) {
        sfx.unlock();
        const y0 = b.y;
        await scope.anim(320, (t) => {
          b.y = y0 + d * 40 * t;
          b.place();
        }, E.outBack);
        await scope.wait(120);
      }
      await Promise.all(bolts.map(({ b }) => scope.anim(260, (t) => b.el.setAttribute('opacity', (1 - t).toFixed(2)))));
    };
    return M;
  }

  if (kind === 'floatLever') {
    // L3: a float lever bolted to the wall trips when the tank is full
    const lever = sprite('lever', { w: 92, ax: 0.22, ay: 0.86, x: WM - 6, y: ey - 150, rot: -30 });
    layer.appendChild(lever.el);
    M.reward = async () => {
      sfx.clank();
      await spin(lever, 60, 520, E.outBack);
    };
    return M;
  }

  if (kind === 'pressureGauge') {
    // L4: pressure gauge on the outlet; needle swings from red to green as it drains
    const gx = WR + 120, gy = ey - 170;
    const stub = pipeRun([[gx, gy + 40], [gx, ey - FISH_PIPE_W / 2 + 4]], { kind: 'metal', w: 30, capStart: false, capEnd: false });
    const gauge = sprite('gauge', { w: 132, x: gx, y: gy });
    const needle = sprite('needle', { h: 62, ax: 0.2, ay: 0.85, x: gx, y: gy + 8, rot: 70 });
    layer.append(stub.front, gauge.el, needle.el);
    M.onDrain = (t) => {
      needle.rot = 70 - t * 125;
      needle.place();
    };
    M.reward = async () => {
      sfx.tick();
      await scope.anim(500, (t) => {
        needle.rot = -55 + Math.sin(t * Math.PI * 3) * 6 * (1 - t);
        needle.place();
      });
    };
    return M;
  }

  if (kind === 'floatingPlatform') {
    // L5: the old reservoir's hand pump sits on the outlet pipe and primes it
    const pump = sprite('pump', { w: 92, ax: 0.5, ay: 0.96, x: WR + 150, y: ey - FISH_PIPE_W / 2 + 6 });
    layer.appendChild(pump.el);
    M.reward = async () => {
      for (let i = 0; i < 3; i++) {
        sfx.squeak();
        await scope.anim(240, (t) => {
          pump.sy = 1 - Math.sin(t * Math.PI) * 0.1;
          pump.place();
        });
      }
    };
    return M;
  }

  if (kind === 'valveChain') {
    // L6: the valve factory — three valves open in order, each lighting its lamp
    const y = ey - 200;
    const xs = [WR + 70, WR + 180, WR + 290];
    const line = pipeRun([[X1 + 4, y], [WR + 340, y]], { kind: 'metal', w: 28, capStart: false, capEnd: true });
    back.appendChild(line.front);
    const units = xs.map((x) => {
      const v = sprite('valve', { w: 66, x, y });
      const red = sprite('lamp_red', { w: 30, x: x + 46, y });
      const green = sprite('lamp_green', { w: 30, x: x + 46, y, opacity: 0 });
      layer.append(v.el, red.el, green.el);
      return { v, red, green };
    });
    M.reward = async () => {
      for (const u of units) {
        sfx.valve(1);
        await spin(u.v, 300, 520);
        u.red.el.setAttribute('opacity', 0);
        u.green.el.setAttribute('opacity', 1);
        sfx.tick();
        await scope.wait(110);
      }
    };
    return M;
  }

  if (kind === 'waterLift') {
    // L7: the deep station's main outlet valve, mounted on the exit pipe
    const v = sprite('valve', { w: 96, x: WR + 170, y: ey });
    layer.appendChild(v.el);
    M.reward = async () => {
      sfx.valve(2);
      await spin(v, 720, 1300);
      sfx.clank();
    };
    return M;
  }

  if (kind === 'floodgate') {
    // L8: the massive ocean floodgate on the final outlet; locks release one by one
    const fx = WR + 250;
    const lightId = 'oceanLightGrad';
    const lightDefs = s('defs', {}, [
      s('radialGradient', { id: lightId, cx: 0.5, cy: 0.5, r: 0.5 }, [
        s('stop', { offset: 0, 'stop-color': '#BFF1FF', 'stop-opacity': 0.85 }),
        s('stop', { offset: 0.45, 'stop-color': '#45B9DF', 'stop-opacity': 0.35 }),
        s('stop', { offset: 1, 'stop-color': '#219EBC', 'stop-opacity': 0 }),
      ]),
    ]);
    const light = s('ellipse', { cx: fx + 380, cy: ey, rx: 700, ry: 420, fill: `url(#${lightId})`, opacity: 0.12 });
    back.append(lightDefs, light);
    const gate = sprite('floodgate', { w: 190, x: fx, y: ey });
    const locks = [-60, 0, 60].map((dy) => {
      const b = sprite('bolt', { h: 36, x: fx - 98, y: ey + dy * 0.9 });
      layer.appendChild(b.el);
      return b;
    });
    layer.appendChild(gate.el);
    M.light = light;
    M.reward = async () => {
      for (const b of locks) {
        sfx.unlock();
        const x0 = b.x;
        await scope.anim(300, (t) => {
          b.x = x0 - 40 * t;
          b.place();
          b.el.setAttribute('opacity', (1 - t * 0.85).toFixed(2));
        }, E.outBack);
        await scope.wait(160);
      }
      sfx.gate();
      await scope.anim(1600, (t) => {
        gate.sx = 1 - 0.82 * t;
        gate.x = fx + 70 * t;
        gate.place();
        light.setAttribute('opacity', (0.12 + 0.88 * t).toFixed(3));
      }, E.inOutSine);
    };
    return M;
  }

  return M; // tutorial: the gate bolt alone
}
