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
    const v = sprite('valve', { w: 68, x: SUPPLY.x, y: SUPPLY.valveY });
    layer.appendChild(v.el);
    tank.inletValve = v;
    return M;
  }

  if (kind === 'lowerGate' || kind === 'floatLever') {
    // L2 / L3: the outlet's ball valve alone (no props on the wall that connect to nothing)
    return M;
  }

  if (kind === 'pressureGauge') {
    // L4: pressure gauge on the outlet; needle swings from red to green as it drains
    const gx = WR + 330, gy = ey + 170; // under the outlet pipe, right of the valve
    const stub = pipeRun([[gx, ey + FISH_PIPE_W / 2 - 4], [gx, gy - 40]], { kind: 'metal', w: 30, capStart: false, capEnd: false });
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

  if (kind === 'floatingPlatform' || kind === 'valveChain') {
    // L5 / L6: the outlet's ball valve alone (no dead-end pipes, lamps or loose props)
    return M;
  }

  if (kind === 'waterLift') {
    // L7: the outlet's own ball valve is the machine here (no second valve on the same pipe)
    return M;
  }

  if (kind === 'floodgate') {
    // L8: the last outlet leads to the sea: ocean light glows down the pipe when the valve opens
    const fx = WR + 378;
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
    // the outlet's ball valve is the gate; the reward is the ocean light pouring in down the pipe
    M.light = light;
    M.reward = async () => {
      sfx.gate();
      await scope.anim(1400, (t) => light.setAttribute('opacity', (0.12 + 0.88 * t).toFixed(3)), E.inOutSine);
    };
    return M;
  }

  return M; // tutorial: the gate bolt alone
}
