// Exact pipe/travel geometry without the DOM: polylines with rounded (filleted)
// corners plus optional loop-de-loops. Gives an SVG path string, the total
// length, and position + heading at any distance — used both to draw pipes and
// to move the fish along them, so the fish is always perfectly inside its pipe.

export class Route {
  /** pts: [[x,y], ...]; radius: corner fillet; loops: [{at: index, r, dir}] */
  constructor(pts, radius = 30, loops = []) {
    this.segs = [];
    this._build(pts, radius, loops);
    this.length = this.segs.reduce((a, sg) => a + sg.len, 0);
  }

  _build(pts, radius, loops) {
    const P = pts.map(([x, y]) => ({ x, y }));
    let cur = { ...P[0] };
    const loopAt = new Map(loops.map((l) => [l.at, l]));
    for (let i = 1; i < P.length; i++) {
      const a = P[i - 1], b = P[i], c = P[i + 1];
      const d1 = norm(b.x - a.x, b.y - a.y);
      let end = { ...b };
      let fillet = null;
      if (c) {
        const d2 = norm(c.x - b.x, c.y - b.y);
        const cross = d1.x * d2.y - d1.y * d2.x;
        const dot = Math.max(-1, Math.min(1, d1.x * d2.x + d1.y * d2.y));
        const turn = Math.acos(dot);
        if (turn > 1e-3) {
          const lenIn = Math.hypot(b.x - a.x, b.y - a.y);
          const lenOut = Math.hypot(c.x - b.x, c.y - b.y);
          let t = radius * Math.tan(turn / 2);
          t = Math.min(t, lenIn / 2, lenOut / 2);
          const r = t / Math.tan(turn / 2);
          const A = { x: b.x - d1.x * t, y: b.y - d1.y * t };
          const B = { x: b.x + d2.x * t, y: b.y + d2.y * t };
          const side = cross > 0 ? 1 : -1; // +1 = clockwise on screen
          const nx = -d1.y * side, ny = d1.x * side;
          const C = { x: A.x + nx * r, y: A.y + ny * r };
          end = A;
          fillet = { C, r, a0: Math.atan2(A.y - C.y, A.x - C.x), sweep: turn * side, B };
        }
      }
      this._line(cur, end);
      const loop = loopAt.get(i - 1);
      if (loop) this._splitLineWithLoop(loop);
      cur = end;
      if (fillet) {
        this._arc(fillet.C, fillet.r, fillet.a0, fillet.sweep);
        cur = fillet.B;
      }
    }
  }

  _line(a, b) {
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    if (len < 1e-6) return;
    this.segs.push({ type: 'L', a: { ...a }, b: { ...b }, len, ang: Math.atan2(b.y - a.y, b.x - a.x) });
  }

  _arc(C, r, a0, sweep) {
    this.segs.push({ type: 'A', C, r, a0, sweep, len: Math.abs(sweep) * r });
  }

  /** Insert a full vertical loop in the middle of the last straight segment. */
  _splitLineWithLoop(loop) {
    const sg = this.segs.pop();
    const mid = { x: (sg.a.x + sg.b.x) / 2, y: (sg.a.y + sg.b.y) / 2 };
    const d = norm(sg.b.x - sg.a.x, sg.b.y - sg.a.y);
    this._line(sg.a, mid);
    const dir = loop.dir ?? -1; // -1 loops "up" (anticlockwise on screen) when travelling right
    const nx = d.y * dir, ny = -d.x * dir;
    const C = { x: mid.x - nx * loop.r, y: mid.y - ny * loop.r };
    const a0 = Math.atan2(mid.y - C.y, mid.x - C.x);
    this._arc(C, loop.r, a0, Math.PI * 2 * -dir * (d.x >= 0 ? 1 : -1));
    this._line(mid, sg.b);
  }

  /** Position + heading (radians) at distance s along the route. */
  at(s) {
    s = Math.max(0, Math.min(this.length, s));
    for (const sg of this.segs) {
      if (s <= sg.len) return pointOn(sg, s);
      s -= sg.len;
    }
    const last = this.segs[this.segs.length - 1];
    return pointOn(last, last.len);
  }

  /** Curvature magnitude near s (for squash & stretch at corners). */
  bendAt(s) {
    let acc = 0;
    for (const sg of this.segs) {
      if (s <= acc + sg.len) return sg.type === 'A' ? 1 / sg.r : 0;
      acc += sg.len;
    }
    return 0;
  }

  get d() {
    let out = '';
    let first = true;
    for (const sg of this.segs) {
      if (sg.type === 'L') {
        if (first) out += `M${f(sg.a.x)} ${f(sg.a.y)}`;
        out += ` L${f(sg.b.x)} ${f(sg.b.y)}`;
      } else {
        const st = pointOn(sg, 0);
        if (first) out += `M${f(st.x)} ${f(st.y)}`;
        // split big arcs so full loops render
        const parts = Math.ceil(Math.abs(sg.sweep) / (Math.PI * 0.9));
        for (let k = 1; k <= parts; k++) {
          const a = sg.a0 + (sg.sweep * k) / parts;
          const x = sg.C.x + Math.cos(a) * sg.r, y = sg.C.y + Math.sin(a) * sg.r;
          out += ` A${f(sg.r)} ${f(sg.r)} 0 0 ${sg.sweep > 0 ? 1 : 0} ${f(x)} ${f(y)}`;
        }
      }
      first = false;
    }
    return out;
  }

  /** Evenly spaced samples (for brass collars, bubbles...). */
  samples(step, from = 0, to = this.length) {
    const out = [];
    for (let s = from; s <= to; s += step) out.push({ s, ...this.at(s) });
    return out;
  }
}

function pointOn(sg, s) {
  if (sg.type === 'L') {
    const t = s / sg.len;
    return { x: sg.a.x + (sg.b.x - sg.a.x) * t, y: sg.a.y + (sg.b.y - sg.a.y) * t, angle: sg.ang };
  }
  const a = sg.a0 + (s / sg.len) * sg.sweep;
  return { x: sg.C.x + Math.cos(a) * sg.r, y: sg.C.y + Math.sin(a) * sg.r, angle: a + (sg.sweep > 0 ? Math.PI / 2 : -Math.PI / 2) };
}

const norm = (x, y) => {
  const l = Math.hypot(x, y) || 1;
  return { x: x / l, y: y / l };
};
const f = (v) => v.toFixed(1);
