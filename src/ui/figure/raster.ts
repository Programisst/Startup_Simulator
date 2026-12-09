// Рисовальщик фигуры: объёмные части → точки с глубиной и направлением поверхности → свет, тени и контур в манере картинки города.
export type V = [number, number, number];
/** Цвет точки по её месту на части: вдоль первой, второй и третьей оси, от −1 до 1. −1 — точки нет. */
export type Paint = number | ((a: number, b: number, c: number) => number);

export const hex = (color: string) => Number.parseInt(color.slice(1), 16);
export const mix = (a: number, b: number, t: number) => {
  const r = (a >> 16) + ((b >> 16) - (a >> 16)) * t, g = ((a >> 8) & 255) + (((b >> 8) & 255) - ((a >> 8) & 255)) * t, l = (a & 255) + ((b & 255) - (a & 255)) * t;
  return (Math.round(r) << 16) | (Math.round(g) << 8) | Math.round(l);
};
export const add = (a: V, b: V): V => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const lerp = (a: V, b: V, t: number): V => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

export class FigureBuffer {
  readonly rgba: Uint8ClampedArray<ArrayBuffer>;
  readonly depth: Float32Array; readonly part: Uint8Array; readonly color: Int32Array; readonly normal: Float32Array; readonly gloss: Uint8Array;
  private used = { x0: 0, x1: 0, y0: 0, y1: 0 };
  /** ox, oy — клетка, где на полу стоит человек; unit — сколько клеток в одной мере тела: больше — детальнее. */
  constructor(readonly width: number, readonly height: number, readonly ox: number, readonly oy: number, readonly unit = 1) {
    const n = width * height;
    this.rgba = new Uint8ClampedArray(n * 4); this.depth = new Float32Array(n); this.part = new Uint8Array(n);
    this.color = new Int32Array(n); this.normal = new Float32Array(n * 3); this.gloss = new Uint8Array(n);
  }
  clear() { this.rgba.fill(0); this.depth.fill(-1e9); this.part.fill(0); this.used = { x0: this.width, x1: 0, y0: this.height, y1: 0 }; }
  touch(x0: number, y0: number, x1: number, y1: number) {
    const u = this.used;
    u.x0 = Math.min(u.x0, x0); u.y0 = Math.min(u.y0, y0); u.x1 = Math.max(u.x1, x1); u.y1 = Math.max(u.y1, y1);
  }
  get bounds() { return this.used; }
}

const UP = Math.sqrt(3) / 2, FLAT = .5;
/** GLOSS: 0 — ткань, 1 — волосы, 2 — кожа, 3 — гладкое */
export type Gloss = 0 | 1 | 2 | 3;

export class FigurePen {
  private readonly cos: number; private readonly sin: number;
  readonly unit: number;
  constructor(readonly out: FigureBuffer, heading: number, size: number) {
    this.cos = Math.cos(heading); this.sin = Math.sin(heading); this.unit = out.unit * size;
  }
  /** Перёд человека, его бок, вверх → экран: вправо, вниз и к камере. */
  view([f, s, h]: V): V {
    const dx = f * this.cos - s * this.sin, dy = f * this.sin + s * this.cos;
    const a = (dx - dy) * Math.SQRT1_2, b = (dx + dy) * Math.SQRT1_2;
    return [a, b * FLAT - h * UP, b * UP + h * FLAT];
  }
  ball(at: V, r: number, id: number, paint: Paint, gloss: Gloss = 0) { this.solid(at, r, r, r, id, paint, gloss); }
  /** Эллипсоид: радиусы вдоль осей F, S, T. */
  solid(at: V, rf: number, rs: number, rt: number, id: number, paint: Paint, gloss: Gloss = 0, F: V = [1, 0, 0], S: V = [0, 1, 0], T: V = [0, 0, 1]) {
    const { out, unit } = this, { width, height, depth, part, color, normal } = out;
    const c = this.view(at), cx = c[0] * unit + out.ox, cy = c[1] * unit + out.oy, cz = c[2] * unit;
    const f = this.view(F), s = this.view(S), t = this.view(T);
    rf *= unit; rs *= unit; rt *= unit;
    const ex = Math.hypot(f[0] * rf, s[0] * rs, t[0] * rt), ey = Math.hypot(f[1] * rf, s[1] * rs, t[1] * rt);
    const x0 = Math.max(2, Math.floor(cx - ex)), x1 = Math.min(width - 3, Math.ceil(cx + ex)), y0 = Math.max(2, Math.floor(cy - ey)), y1 = Math.min(height - 3, Math.ceil(cy + ey));
    if (x0 > x1 || y0 > y1) return;
    out.touch(x0, y0, x1, y1);
    const df = f[2] / rf, ds = s[2] / rs, dt = t[2] / rt, A = df * df + ds * ds + dt * dt;
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const px = x + .5 - cx, py = y + .5 - cy;
      const pf = (px * f[0] + py * f[1]) / rf, ps = (px * s[0] + py * s[1]) / rs, pt = (px * t[0] + py * t[1]) / rt;
      const B = pf * df + ps * ds + pt * dt, D = B * B - A * (pf * pf + ps * ps + pt * pt - 1);
      if (D < 0) continue;
      const z = (Math.sqrt(D) - B) / A, i = y * width + x;
      if (cz + z <= depth[i]!) continue;
      const a = pf + z * df, b = ps + z * ds, e = pt + z * dt;
      const ink = typeof paint === 'number' ? paint : paint(a, b, e);
      if (ink < 0) continue;
      const na = a / rf, nb = b / rs, ne = e / rt;
      const nx = na * f[0] + nb * s[0] + ne * t[0], ny = na * f[1] + nb * s[1] + ne * t[1], nz = na * f[2] + nb * s[2] + ne * t[2], len = Math.hypot(nx, ny, nz) || 1;
      depth[i] = cz + z; part[i] = id; color[i] = ink; out.gloss[i] = gloss;
      normal[i * 3] = nx / len; normal[i * 3 + 1] = ny / len; normal[i * 3 + 2] = nz / len;
    }
  }
  /** Конечность: плавно сужается от a к b. Цвет может зависеть от места вдоль неё. */
  bone(a: V, b: V, ra: number, rb: number, id: number, paint: number | ((t: number) => number), gloss: Gloss = 0) {
    const steps = Math.max(1, Math.ceil(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) / Math.max(.4, Math.min(ra, rb) * .3)));
    for (let k = 0; k <= steps; k++) { const t = k / steps; this.ball(lerp(a, b, t), ra + (rb - ra) * t, id, typeof paint === 'number' ? paint : paint(t), gloss); }
  }
}

/** Метка: глаза, брови и рот свет почти не меняет — иначе лицо «плывёт». */
export const FLAT_INK = 0x1000000;
const ramps = new Map<number, number[]>();
/** Пять тонов: свет теплее, тень уходит в сливовый — как на картинке. */
const ramp = (c: number): number[] => {
  const key = c;
  c &= FLAT_INK - 1;
  let r = ramps.get(key);
  if (!r) {
    if (ramps.size > 4000) ramps.clear();
    r = key >= FLAT_INK ? [c, c, c, mix(c, 0x3a2142, .1), mix(c, 0x3a2142, .2)] : [mix(c, 0xffe9c0, .3), mix(c, 0xfff0d2, .17), c, mix(c, 0x44284a, .24), mix(c, 0x3a2142, .44)];
    ramps.set(key, r);
  }
  return r;
};
const LX = -.52, LY = -.6, LZ = .61;
const INK = 0x2a1b24;

export function shadeFigure(out: FigureBuffer, unit: number) {
  const { width, depth, part, color, normal, rgba, gloss } = out;
  const b = out.bounds;
  const set = (i: number, c: number) => { const k = i * 4; rgba[k] = c >> 16; rgba[k + 1] = (c >> 8) & 255; rgba[k + 2] = c & 255; rgba[k + 3] = 255; };
  const reach = Math.max(1, Math.round(unit * 1.6)), gap = 1.5 * unit;
  for (let y = b.y0; y <= b.y1; y++) for (let x = b.x0; x <= b.x1; x++) {
    const i = y * width + x, id = part[i];
    if (!id) continue;
    let nx = 0, ny = 0, nz = 0;
    for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) {
      const j = i + oy * width + ox;
      if (part[j] !== id) continue;
      const k = j * 3; nx += normal[k]!; ny += normal[k + 1]!; nz += normal[k + 2]!;
    }
    const len = Math.hypot(nx, ny, nz) || 1;
    let lit = (nx * LX + ny * LY + nz * LZ) / len;
    // Тень от того, что ближе к свету и к нам: подбородок на шее, чёлка на лбу, рука на боку.
    for (let k = 1; k <= 2; k++) {
      const j = i - Math.round(reach * .6 * k) - reach * k * width;
      if (j > 0 && part[j] && part[j] !== id) { const over = depth[j]! - depth[i]!; if (over > gap && over < 16 * unit) lit -= .34; }
    }
    const g = gloss[i]!, tone = lit > (g === 1 ? .84 : g === 3 ? .88 : g === 2 ? .95 : .965) ? 0 : lit > (g === 2 ? .5 : .56) ? 1 : lit > (g === 2 ? -.2 : .06) ? 2 : lit > (g === 2 ? -.7 : -.42) ? 3 : 4;
    set(i, ramp(color[i]!)[tone]!);
  }
  // Контур: снаружи тёмный, между частями тела — мягче, в цвет самой вещи.
  const steps = [-1, 1, -width, width], edge: [number, number][] = [], crease: [number, number][] = [];
  for (let y = b.y0 - 1; y <= b.y1 + 1; y++) for (let x = b.x0 - 1; x <= b.x1 + 1; x++) {
    const i = y * width + x;
    if (!part[i]) { for (const d of steps) if (part[i + d]) { edge.push([i, mix(color[i + d]! & 0xffffff, INK, .78)]); break; } continue; }
    for (const d of steps) if (part[i + d] && part[i + d] !== part[i] && (depth[i + d]! - depth[i]! > 1.7 * unit || part[i] === 1 && part[i + d] === 2)) { crease.push([i, mix(color[i]! & 0xffffff, INK, .55)]); break; }
  }
  for (const [i, c] of crease) set(i, c);
  for (const [i, c] of edge) set(i, c);
  if (unit > 1.7) {
    const second: [number, number][] = [];
    for (const [i, c] of edge) for (const d of [1, width]) { const j = i + d; if (j < part.length && !part[j] && !rgba[j * 4 + 3]) second.push([j, c]); }
    for (const [j, c] of second) set(j, c);
  }
}
