// Жизнь за стенами квартиры: прохожие, кафе, соседи в окнах, машины, кот, птицы, дым. Ничего не знает о партии.
import { randomAppearance, type AvatarAppearance } from '../avatar/model';
import { FigureBuffer, renderFigure } from '../figure/figure';
import { idlePose, sitPose, walkPose, type FigurePose } from '../figure/poses';
import { FigurePen, mix, shadeFigure } from '../figure/raster';
import type { Point } from '../isometric/raster';
import { CITY, STREET } from './layout';

type Ctx = CanvasRenderingContext2D;
const UNIT = 1.86, STEPS = 14;
const canvasOf = (w: number, h: number) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const any = <T,>(list: readonly T[]): T => list[Math.floor(Math.random() * list.length)]!;
const ease = (t: number) => { const x = Math.max(0, Math.min(1, t)); return x * x * (3 - 2 * x); };
/** Куда смотрит идущий, если на экране он сдвигается на dx, dy. */
export const headingOf = (dx: number, dy: number) => Math.atan2(2 * dy - dx, 2 * dy + dx);
const polygon = (points: readonly number[]) => { const p = new Path2D(); for (let i = 0; i < points.length; i += 2) p.lineTo(points[i]!, points[i + 1]!); p.closePath(); return p; };

/** Рисунки одного человека: каждый шаг считается один раз и дальше берётся готовым. */
class Sprites {
  private readonly ready = new Map<string, HTMLCanvasElement>();
  private readonly buffer = new FigureBuffer(124, 186, 62, 166, UNIT);
  constructor(readonly look: AvatarAppearance) {}
  get(key: string, heading: number, pose: () => FigurePose): HTMLCanvasElement {
    const turn = Math.round(heading / (Math.PI / 8)), id = key + ':' + turn;
    let c = this.ready.get(id);
    if (!c) {
      renderFigure(this.buffer, this.look, pose(), turn * Math.PI / 8);
      c = canvasOf(this.buffer.width, this.buffer.height);
      c.getContext('2d')!.putImageData(new ImageData(this.buffer.rgba, this.buffer.width, this.buffer.height), 0, 0);
      this.ready.set(id, c);
    }
    return c;
  }
  draw(ctx: Ctx, at: Point, sprite: HTMLCanvasElement, size = 1) {
    ctx.drawImage(sprite, Math.round(at.x - this.buffer.ox * size), Math.round(at.y - this.buffer.oy * size), sprite.width * size, sprite.height * size);
  }
}

// ---- звери: те же объёмные части, что у людей ----
function animal(kind: 'dog' | 'cat', phase: number, heading: number, coat: number): HTMLCanvasElement {
  const b = new FigureBuffer(80, 74, 40, 58, UNIT); b.clear();
  const pen = new FigurePen(b, heading, 1), dark = mix(coat, 0x2a1c22, .35), pale = mix(coat, 0xfff4e0, .6);
  if (kind === 'dog') {
    for (const [f, s, o] of [[4, -1.6, 0], [4, 1.6, Math.PI], [-4, -1.6, Math.PI], [-4, 1.6, 0]] as const) { const a = Math.sin(phase + o) * .6; pen.bone([f, s, 7], [f + Math.sin(a) * 6, s, 7 - Math.cos(a) * 6], 1.5, 1.1, s < 0 ? 1 : 2, t => t > .75 ? pale : coat); }
    pen.bone([-5, 0, 8], [4.5, 0, 8.6], 3.3, 3.7, 5, coat); pen.bone([4.5, 0, 9.4], [7.6, 0, 13], 2.6, 2.6, 5, coat);
    pen.ball([8.8, 0, 14.6], 3.6, 6, coat); pen.bone([11, 0, 13.6], [13.2, 0, 13.2], 2, 1.5, 6, pale); pen.ball([14.4, 0, 13.8], .9, 7, 0x2a2024);
    for (const s of [-1, 1]) { pen.bone([8, s * 2.8, 17], [8.6, s * 4, 13.4], 1.3, 1, 8, dark); pen.ball([11.4, s * 1.6, 15.6], .6, 7, 0x2a2024); }
    pen.bone([-6, 0, 10], [-9.5, Math.sin(phase * 1.7) * 2.4, 14.5], 1.3, .7, 9, coat); pen.bone([5.6, -2, 11], [5.6, 2, 11], 1.4, 1.4, 10, 0xb8483f);
  } else {
    pen.solid([-1, 0, 4.6], 4.4, 3.6, 4.8, 5, coat); pen.solid([1.6, 0, 7], 2.8, 2.7, 4.4, 5, (f) => f > .5 ? pale : coat);
    for (const s of [-1.2, 1.2]) pen.bone([3, s, 5], [3.6, s, .9], 1.1, 1, 6, pale);
    pen.ball([2.4, 0, 12.6], 3.4, 7, coat); pen.ball([5, 0, 11.8], 1.2, 7, pale);
    for (const s of [-1, 1]) { pen.bone([2, s * 2, 14.8], [1.8, s * 2.6, 17.4], 1.2, .3, 8, dark); pen.ball([5.2, s * 1.4, 13.2], .6, 9, 0x3d4a2c); }
    const w = Math.sin(phase) * 3; pen.bone([-4.6, 0, 2], [-8, w * .6, 2.6], 1.3, 1.2, 10, coat); pen.bone([-8, w * .6, 2.6], [-9, w, 6.4], 1.2, .9, 10, dark);
  }
  shadeFigure(b, UNIT);
  const c = canvasOf(b.width, b.height); c.getContext('2d')!.putImageData(new ImageData(b.rgba, b.width, b.height), 0, 0);
  return c;
}

/** Машина из коробок в той же изометрии; рисуется мелко и увеличивается — получаются ровные пиксели. */
function carSprite(color: number, kind: 'taxi' | 'car' | 'van'): HTMLCanvasElement {
  const c = canvasOf(150, 110), g = c.getContext('2d')!, css = (n: number) => '#' + n.toString(16).padStart(6, '0');
  const P = (x: number, y: number, z: number): [number, number] => [72 + (x - y) * .86, 50 + (x + y) * .5 - z];
  const face = (pts: [number, number][], fill: number, line = true) => { g.beginPath(); pts.forEach(p => g.lineTo(...p)); g.closePath(); g.fillStyle = css(fill); g.fill(); if (line) { g.strokeStyle = css(mix(fill, 0x241820, .72)); g.lineWidth = 1; g.stroke(); } };
  const box = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, col: number, inset = 0) => {
    face([P(x0 + inset, y0 + inset, z1), P(x1 - inset, y0 + inset, z1), P(x1 - inset, y1 - inset, z1), P(x0 + inset, y1 - inset, z1)], mix(col, 0xfff0d8, .28));
    face([P(x0, y1, z0), P(x1, y1, z0), P(x1 - inset, y1 - inset, z1), P(x0 + inset, y1 - inset, z1)], col);
    face([P(x1, y0, z0), P(x1, y1, z0), P(x1 - inset, y1 - inset, z1), P(x1 - inset, y0 + inset, z1)], mix(col, 0x3a2142, .24));
  };
  g.fillStyle = 'rgba(40,28,44,.35)'; g.beginPath(); g.ellipse(72, 56, 56, 25, .5, 0, 7); g.fill();
  const tall = kind === 'van' ? 33 : 17;
  const wheel = (x: number) => { const [wx, wy] = P(x, 14.5, 4); g.fillStyle = '#26222a'; g.beginPath(); g.ellipse(wx, wy, 6, 7.4, -.3, 0, 7); g.fill(); g.fillStyle = '#b9b4b6'; g.beginPath(); g.ellipse(wx, wy, 2.6, 3.4, -.3, 0, 7); g.fill(); };
  box(-40, 40, -14, 14, 4, tall, color, 1);
  if (kind === 'van') { face([P(25, 13.8, 20), P(38, 13.8, 20), P(37, 13.4, 30), P(25, 13.4, 30)], 0x8fb4c6); face([P(39.6, -11, 19), P(39.6, 11, 19), P(39, 10.5, 30), P(39, -10.5, 30)], 0x7fa4ba); face([P(-30, 14, 13), P(14, 14, 13), P(14, 14, 18), P(-30, 14, 18)], mix(color, 0xc0504a, .8), false); }
  else {
    box(-24, 20, -12, 12, tall, 30, color, 5);
    face([P(-19, 11.3, tall + 1.5), P(-3, 11.3, tall + 1.5), P(-3, 8.2, 28), P(-17, 8.2, 28)], 0x93b8ca); face([P(0, 11.3, tall + 1.5), P(17, 11.3, tall + 1.5), P(13, 8.2, 28), P(0, 8.2, 28)], 0x93b8ca);
    face([P(19, -9.6, tall + 1.5), P(19, 9.6, tall + 1.5), P(15.6, 7, 28.5), P(15.6, -7, 28.5)], 0x7fa4ba);
    if (kind === 'taxi') { box(-5, 5, -4, 4, 30, 35, 0xf6e7b8); for (let k = -18; k < 18; k += 6) face([P(k, 14, 9), P(k + 3, 14, 9), P(k + 3, 14, 12), P(k, 14, 12)], 0x33303a, false); }
  }
  wheel(-25); wheel(24);
  for (const y of [-10, 10]) face([P(40, y - 2.4, 9), P(40, y + 2.4, 9), P(40, y + 2.4, 13), P(40, y - 2.4, 13)], 0xfff0b8);
  face([P(40, -12, 5), P(40, 12, 5), P(40, 12, 7), P(40, -12, 7)], 0x4a4650, false);
  // Края без полупрозрачных точек.
  const d = g.getImageData(0, 0, 150, 110); for (let i = 3; i < d.data.length; i += 4) if (d.data[i]! > 130) d.data[i] = 255; g.putImageData(d, 0, 0);
  return c;
}

/** Окна домов: левый верхний угол стекла, ширина, высота; slope — куда идёт стена. */
interface Pane { x: number; y: number; w: number; h: number; slope: number; opens?: number }
export const WINDOWS: Pane[] = [
  { x: 522, y: 650, w: 57, h: 90, slope: .5 }, { x: 647, y: 713, w: 53, h: 106, slope: .5, opens: .42 }, { x: 770, y: 786, w: 54, h: 108, slope: .5, opens: .4 }, { x: 893, y: 852, w: 59, h: 80, slope: .5 },
  { x: 1195, y: 850, w: 60, h: 92, slope: -.42 }, { x: 1415, y: 746, w: 48, h: 112, slope: -.45 },
  { x: 306, y: 124, w: 40, h: 112, slope: .5 }, { x: 413, y: 181, w: 41, h: 106, slope: .5 }, { x: 308, y: 371, w: 46, h: 62, slope: .5 }, { x: 184, y: 124, w: 44, h: 68, slope: .5 },
  { x: 1583, y: 810, w: 40, h: 100, slope: .5 },
];
const CAFE = [[60, 312, 95, 329, 95, 418, 60, 400], [108, 335, 179, 370, 179, 440, 108, 432], [192, 378, 213, 385, 226, 373, 241, 366, 241, 432, 192, 428]];
const CAFE_LAMPS: [number, number][] = [[134, 362], [219, 394]];
const DOOR = [0, 250, 27, 262, 27, 430, 0, 418];
const DOORSTEP: Point = { x: 16, y: 432 };

interface Walker { sprites: Sprites; path: Point[]; leg: number; at: Point; speed: number; phase: number; style: 'walk' | 'jog' | 'phone' | 'coffee'; dog?: { coat: number; frames: Map<number, HTMLCanvasElement> }; wait: number; cafe?: 'in' | 'out'; fade: number; gone?: boolean }
interface Car { sprite: HTMLCanvasElement; t: number; speed: number; way: 1 | -1 }
interface Neighbour { pane: Pane; sprites: Sprites; age: number; span: number; from: number; to: number; lean: boolean }

export class CityLife {
  private walkers: Walker[] = []; private cars: Car[] = []; private neighbours: Neighbour[] = [];
  private birds: { x: number; y: number; vx: number; vy: number; n: number }[] = [];
  private leaves: { x: number; y: number; age: number; sway: number }[] = [];
  private nextWalker = 0; private nextCar = 3; private nextNeighbour = 1; private nextBird = 6; private nextLeaf = 1; private time = 0; private door = 0; private visitors = 2; private nextExit = 16;
  private readonly cast = Array.from({ length: 9 }, () => new Sprites(stranger()));
  private readonly patrons = Array.from({ length: 4 }, () => new Sprites(stranger()));
  private readonly cat: HTMLCanvasElement[] = [];
  private readonly glass = canvasOf(1, 1); private readonly shade = canvasOf(1, 1);
  private readonly carKinds = [carSprite(0xe3b13f, 'taxi'), carSprite(0x5d86a3, 'car'), carSprite(0xb55a4c, 'car'), carSprite(0xe6dccb, 'van'), carSprite(0x6f8c6c, 'car')];
  private castAt = 0;
  constructor(private readonly back: CanvasImageSource, private readonly street: CanvasImageSource) {
    for (let k = 0; k < 10; k++) this.cat.push(animal('cat', k / 10 * Math.PI * 2, Math.PI / 4 - .3, 0xc98a4e));
    for (let k = 0; k < 3; k++) { this.addWalker(0); const w = this.walkers[k]; if (w) { const a = w.path[0]!, b = w.path[1]!, t = .2 + k * .25; w.at = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }; } }
  }

  private addWalker(dark: number) {
    const sprites = this.cast[this.castAt++ % this.cast.length]!;
    if (this.walkers.some(w => w.sprites === sprites)) return;
    const way = Math.random() < .5, lane = Math.random() * 34 - 15, shift = (p: Point): Point => ({ x: p.x - lane, y: p.y + lane * .6 });
    const start = shift(way ? STREET.from : STREET.to), end = shift(way ? STREET.to : STREET.from);
    const visit = Math.random() < .28 && this.visitors < 4 && dark < .9;
    const style = Math.random() < .15 ? 'jog' : any(['walk', 'walk', 'walk', 'phone', 'coffee'] as const);
    const path = visit ? [start, { x: 110, y: 630 }, { x: 14, y: 520 }, DOORSTEP] : [start, end];
    this.walkers.push({ sprites, path: way && visit ? [{ x: -50, y: 530 }, { x: 8, y: 510 }, DOORSTEP] : path, leg: 1, at: { ...start }, speed: style === 'jog' && !visit ? 120 : 48 + Math.random() * 24, phase: Math.random() * 6, style: visit ? 'walk' : style, wait: 0, fade: 0, ...(visit ? { cafe: 'in' as const } : {}), ...(!visit && style !== 'jog' && Math.random() < .22 ? { dog: { coat: any([0xc49a66, 0x6b4a38, 0xe8dcc6, 0x4a444a]), frames: new Map() } } : {}) });
    const w = this.walkers.at(-1)!; w.at = { ...w.path[0]! };
  }

  step(dt: number, dark: number) {
    this.time += dt;
    this.nextWalker -= dt;
    if (this.nextWalker <= 0 && this.walkers.length < (dark > .8 ? 3 : 6)) { this.addWalker(dark); this.nextWalker = 2 + Math.random() * 4 + dark * 6; }
    // Кто-то выходит из кафе.
    this.nextExit -= dt;
    if (this.nextExit <= 0 && this.visitors > 0) {
      const sprites = this.cast.find(s => !this.walkers.some(w => w.sprites === s));
      if (sprites) { this.visitors--; this.walkers.push({ sprites, path: [DOORSTEP, { x: 14, y: 520 }, { x: 110, y: 630 }, STREET.to], leg: 1, at: { ...DOORSTEP }, speed: 54, phase: 0, style: 'coffee', wait: .8, fade: 0, cafe: 'out' }); }
      this.nextExit = 12 + Math.random() * 14;
    }
    let doorBusy = false;
    for (const w of this.walkers) {
      const target = w.path[w.leg];
      w.fade = Math.min(1, w.fade + dt * 2.5);
      if (w.cafe === 'out' && w.wait > 0) { w.wait -= dt; doorBusy = true; w.fade = Math.min(w.fade, 1 - w.wait / .8); continue; }
      if (w.cafe === 'out' && Math.hypot(w.at.x - DOORSTEP.x, w.at.y - DOORSTEP.y) < 46) doorBusy = true;
      if (!target) {
        if (w.cafe === 'in') { doorBusy = true; w.wait += dt; w.fade = 1 - ease((w.wait - .35) / .5); if (w.wait > .9) { w.gone = true; this.visitors++; } } else w.gone = true;
        continue;
      }
      if (w.cafe === 'in' && Math.hypot(w.at.x - DOORSTEP.x, w.at.y - DOORSTEP.y) < 62) doorBusy = true;
      const dx = target.x - w.at.x, dy = target.y - w.at.y, d = Math.hypot(dx, dy), move = Math.min(d, w.speed * dt);
      if (d > .01) { w.at.x += dx / d * move; w.at.y += dy / d * move; }
      w.phase += move / 12.5;
      if (d <= move + .5) w.leg++;
    }
    this.walkers = this.walkers.filter(w => !w.gone);
    this.door += ((doorBusy ? 1 : 0) - this.door) * (1 - Math.exp(-dt * 6));

    this.nextCar -= dt;
    if (this.nextCar <= 0) { this.cars.push({ sprite: any(this.carKinds), t: 0, speed: 150 + Math.random() * 60, way: 1 }); this.nextCar = 7 + Math.random() * 12 + dark * 8; }
    for (const car of this.cars) car.t += car.speed * dt;
    this.cars = this.cars.filter(c => c.t < 760);

    this.nextNeighbour -= dt;
    if (this.nextNeighbour <= 0 && this.neighbours.length < 5) {
      const pane = any(WINDOWS.filter(p => !this.neighbours.some(n => n.pane === p)));
      const lean = Boolean(pane.opens) && dark < .7 && Math.random() < .75, way = Math.random() < .5;
      this.neighbours.push({ pane, sprites: this.cast[Math.floor(Math.random() * this.cast.length)]!, age: 0, span: lean ? 11 + Math.random() * 6 : 4 + Math.random() * 4, from: way ? -.35 : 1.35, to: way ? 1.35 : -.35, lean });
      this.nextNeighbour = 1.4 + Math.random() * 2.6;
    }
    for (const n of this.neighbours) n.age += dt;
    this.neighbours = this.neighbours.filter(n => n.age < n.span);

    this.nextBird -= dt;
    if (this.nextBird <= 0 && dark < .4) { const right = Math.random() < .5, y = 60 + Math.random() * 260; for (let k = 0; k < 3 + Math.random() * 4; k++) this.birds.push({ x: (right ? -30 : CITY.width + 30) - (right ? 1 : -1) * k * 26, y: y + Math.abs(k - 2) * 15, vx: (right ? 1 : -1) * 150, vy: -14, n: Math.random() * 6 }); this.nextBird = 12 + Math.random() * 16; }
    for (const b of this.birds) { b.x += b.vx * dt; b.y += b.vy * dt; }
    this.birds = this.birds.filter(b => b.x > -260 && b.x < CITY.width + 260);
    this.nextLeaf -= dt;
    if (this.nextLeaf <= 0) { this.leaves.push({ x: 175 + Math.random() * 220, y: 500 + Math.random() * 110, age: 0, sway: Math.random() * 6 }); this.nextLeaf = .9 + Math.random() * 1.8; }
    for (const l of this.leaves) l.age += dt;
    while (this.leaves[0] && this.leaves[0].age > 6) this.leaves.shift();
  }

  /** Всё, что за стеной квартиры. Герой и мебель рисуются потом. */
  draw(ctx: Ctx, dark: number) {
    this.drawCafe(ctx); this.drawWindows(ctx, dark); this.drawStreet(ctx, dark); this.drawRoofs(ctx, dark);
  }

  private drawCafe(ctx: Ctx) {
    const t = this.time;
    const seats: [number, number, number, number][] = [[76, 452, .8, .2], [126, 466, .82, 1.2], [160, 472, .82, 2.6], [222, 476, .8, 2.8]];
    ctx.save();
    const all = new Path2D(); CAFE.forEach(p => all.addPath(polygon(p))); ctx.clip(all);
    // Бариста ходит за стойкой, за столиками сидят.
    const way = Math.sin(t * .23) , bx = 150 + way * 70, moving = Math.abs(Math.cos(t * .23)) > .35;
    ctx.globalAlpha = .88;
    const barista = this.patrons[3]!, heading = Math.cos(t * .23) > 0 ? -.1 : Math.PI - .1, f = Math.floor(t * 9) % STEPS;
    barista.draw(ctx, { x: bx, y: 452 + (bx - 150) * .4 }, barista.get(moving ? 'w' + f : 'stand', moving ? heading : Math.PI / 4, () => moving ? walkPose(f / STEPS * Math.PI * 2, .8) : idlePose(1)), .58);
    seats.slice(0, Math.min(3, 1 + this.visitors)).forEach(([x, y, size, h], i) => {
      const s = this.patrons[i]!, k = Math.floor((t * .9 + i * 1.7) % 8), sip = k === 5 || k === 6;
      s.draw(ctx, { x, y: y + (Math.sin(t * 1.4 + i * 2) > .3 ? 1 : 0) }, s.get('c' + (sip ? 'sip' : k % 3), h, () => {
        const p = sitPose(1 + k % 3, false); p.turn = (k % 3 - 1) * .45; p.hip = 20;
        p.armR = sip ? { swing: .9, bend: 1.7, out: -.1, lift: 0 } : { swing: .5 + k % 3 * .15, bend: .9, out: 0, lift: 0 }; p.cup = 1; return p;
      }), size * .86);
    });
    ctx.globalAlpha = 1;
    ctx.fillStyle = 'rgba(120,62,24,.26)'; ctx.fillRect(50, 300, 200, 150);
    // Лампы висят ближе к стеклу, на стекле — отблеск.
    for (const [x, y] of CAFE_LAMPS) { ctx.save(); ctx.beginPath(); ctx.ellipse(x, y, 17, 13, 0, 0, 7); ctx.rect(x - 2, y - 40, 4, 34); ctx.clip(); ctx.drawImage(this.back, 0, 0); ctx.restore(); }
    ctx.fillStyle = 'rgba(255,246,220,.1)';
    for (const x of [70, 120, 150, 205]) { ctx.beginPath(); ctx.moveTo(x, 290); ctx.lineTo(x + 12, 290); ctx.lineTo(x - 28, 450); ctx.lineTo(x - 40, 450); ctx.fill(); }
    ctx.restore();
    // Пар над чашками и дверь
    for (let k = 0; k < 4; k++) { const p = (t * .35 + k / 4) % 1; ctx.fillStyle = `rgba(255,244,226,${.28 * (1 - p) * Math.min(1, p * 4)})`; ctx.fillRect(Math.round(148 + k * 14 + Math.sin(p * 6 + k) * 3), Math.round(425 - p * 34), 4, 4); }
    if (this.door > .02) {
      const open = ease(this.door);
      ctx.save(); ctx.clip(polygon(DOOR));
      const g = ctx.createLinearGradient(0, 250, 0, 430); g.addColorStop(0, '#f3c777'); g.addColorStop(.6, '#b9743c'); g.addColorStop(1, '#6d4330');
      ctx.fillStyle = g; ctx.fillRect(0, 245, 30, 190);
      ctx.drawImage(this.back, 0, 245, 28, 190, 0, 245 + open * 3, 28 * (1 - open * .72), 190);
      ctx.fillStyle = '#2a2230'; ctx.fillRect(28 * (1 - open * .72) - 2, 250, 2, 180);
      ctx.restore();
    }
  }

  private shape({ x, y, w, h, slope }: Pane, from = 0, to = 1) { return polygon([x, y + h * from, x + w, y + w * slope + h * from, x + w, y + w * slope + h * to, x, y + h * to]); }

  /** Освещённое вечером окно и тени жильцов на шторах. light — картинка только со стёклами. */
  drawLitWindow(ctx: Ctx, pane: Pane, light: CanvasImageSource, power: number) {
    if (this.neighbours.some(n => n.pane === pane && n.lean)) return;
    const x = pane.x - 4, y = Math.round(pane.y - 34), w = pane.w + 8, h = pane.h + 72, g = this.glass.getContext('2d')!;
    this.glass.width = w; this.glass.height = h;
    g.drawImage(light, x, y, w, h, 0, 0, w, h);
    g.globalCompositeOperation = 'source-atop';
    for (const n of this.neighbours) if (n.pane === pane) {
      const { sprite, at } = this.passing(n), s = this.shade.getContext('2d')!;
      this.shade.width = w; this.shade.height = h;
      s.translate(-x, -y); n.sprites.draw(s, at, sprite, .84); s.setTransform(1, 0, 0, 1, 0, 0);
      s.globalCompositeOperation = 'source-in'; s.fillStyle = '#7a3f2c'; s.fillRect(0, 0, w, h);
      g.globalAlpha = .62; g.drawImage(this.shade, 0, 0);
    }
    ctx.globalAlpha = power; ctx.drawImage(this.glass, x, y); ctx.globalAlpha = 1;
  }

  /** Сосед проходит по комнате за стеклом. */
  private passing({ pane, sprites, age, span, from, to }: Neighbour) {
    const u = from + (to - from) * age / span, f = Math.floor(age * 11) % STEPS, way = to > from;
    return {
      at: { x: pane.x + pane.w * u, y: pane.y + pane.w * u * pane.slope + pane.h * .52 + 104 },
      sprite: sprites.get('walk' + f, pane.slope > 0 ? (way ? 0 : Math.PI) : (way ? -Math.PI / 2 : Math.PI / 2), () => walkPose(f / STEPS * Math.PI * 2, .9)),
    };
  }

  private drawWindows(ctx: Ctx, dark: number) {
    for (const n of this.neighbours) {
      const { pane } = n, t = n.age / n.span;
      ctx.save();
      if (n.lean) {
        // Створка поднимается, сосед выглядывает на улицу.
        const open = ease(t / .14) * (1 - ease((t - .88) / .12)), from = pane.opens!, lift = open * pane.h * .36;
        ctx.clip(this.shape(pane, from, 1));
        ctx.fillStyle = dark > .4 ? '#c98a48' : '#4b3840'; ctx.fillRect(pane.x, pane.y, pane.w, pane.h + 60);
        const out = ease((t - .12) / .12) * (1 - ease((t - .78) / .1)), look = Math.sin(n.age * .8) > 0 ? 0 : 1;
        n.sprites.draw(ctx, { x: pane.x + pane.w * .5, y: pane.y + pane.h + 112 - out * 34 }, n.sprites.get('lean' + look, Math.PI / 2 - .3, () => { const p = idlePose(1); p.turn = look ? .5 : -.4; p.lean = .12; p.armL = { swing: .5, bend: .9, out: .1, lift: 0 }; p.armR = { swing: .5, bend: .9, out: .1, lift: 0 }; return p; }), .86);
        ctx.drawImage(this.back, 0, -lift);
        // Подоконник с цветами остаётся на месте.
        ctx.clip(this.shape(pane, .84, 1)); ctx.drawImage(this.back, 0, 0);
        ctx.fillStyle = 'rgba(0,0,0,0)';
      } else {
        ctx.clip(this.shape(pane));
        // Рамы остаются спереди.
        const { sprite, at } = this.passing(n);
        ctx.globalAlpha = .62;
        n.sprites.draw(ctx, at, sprite, .84);
        ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'multiply'; ctx.drawImage(this.back, 0, 0); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = .34; ctx.drawImage(this.back, 0, 0); ctx.globalAlpha = 1;
      }
      ctx.restore();
    }
  }

  private drawStreet(ctx: Ctx, dark: number) {
    ctx.save();
    ctx.beginPath(); ctx.rect(0, 0, STREET.edge, CITY.height); ctx.clip();
    for (const car of this.cars) {
      const x = -200 + car.t * .88, y = 735 + car.t * .56;
      ctx.imageSmoothingEnabled = false; ctx.drawImage(car.sprite, Math.round(x - 150), Math.round(y - 112 + (Math.sin(car.t * .2) > 0 ? 1 : 0)), 300, 220);
      if (dark > .2) { ctx.globalCompositeOperation = 'screen'; const g = ctx.createRadialGradient(x + 130, y + 84, 0, x + 130, y + 84, 120); g.addColorStop(0, `rgba(255,236,170,${.55 * dark})`); g.addColorStop(1, 'rgba(255,236,170,0)'); ctx.fillStyle = g; ctx.fillRect(x, y - 40, 270, 250); ctx.globalCompositeOperation = 'source-over'; }
    }
    ctx.imageSmoothingEnabled = true;
    for (const w of [...this.walkers].sort((a, b) => a.at.y - b.at.y + (b.at.x - a.at.x) * .53)) {
      const target = w.path[Math.min(w.leg, w.path.length - 1)]!, waiting = w.wait > 0 && w.cafe === 'out', heading = waiting ? Math.PI / 4 : headingOf(target.x - w.at.x || 1, target.y - w.at.y || -1);
      const f = Math.floor(w.phase / (Math.PI * 2) * STEPS) % STEPS, still = waiting || !w.path[w.leg];
      ctx.globalAlpha = w.fade;
      ctx.fillStyle = `rgba(52,34,48,${.28 - dark * .1})`; ctx.beginPath(); ctx.ellipse(w.at.x, w.at.y, 23, 9, 0, 0, 7); ctx.fill();
      if (w.dog) {
        const ox = w.path[1]!.x > w.path[0]!.x ? 62 : -62, dx = w.at.x + ox, dy = w.at.y + ox * .53 + 8, df = Math.floor(w.phase * 2) % 8;
        let d = w.dog.frames.get(df); if (!d) w.dog.frames.set(df, d = animal('dog', df / 8 * Math.PI * 2, heading, w.dog.coat));
        ctx.fillStyle = 'rgba(52,34,48,.24)'; ctx.beginPath(); ctx.ellipse(dx, dy, 17, 6, 0, 0, 7); ctx.fill();
        ctx.strokeStyle = '#8c3f3a'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(w.at.x + ox * .2, w.at.y - 40); ctx.quadraticCurveTo(w.at.x + ox * .6, w.at.y - 14, dx, dy - 22); ctx.stroke();
        ctx.drawImage(d, Math.round(dx - 40), Math.round(dy - 58));
      }
      const { style } = w;
      w.sprites.draw(ctx, w.at, w.sprites.get(still ? 'stand' : style + f, heading, () => {
        if (still) return idlePose(1);
        const p = walkPose(f / STEPS * Math.PI * 2, style === 'jog' ? 1.3 : .9);
        if (style === 'jog') { p.lean = .17; p.armL.bend = 1.5; p.armR.bend = 1.5; }
        if (style === 'phone') { p.armR = { swing: .55, bend: 1.5, out: -.08, lift: 0 }; p.phone = 1; p.nod = .22; }
        if (style === 'coffee') { p.armR = { swing: .4, bend: 1.2, out: .05, lift: 0 }; p.cup = 1; }
        return p;
      }));
    }
    ctx.globalAlpha = 1;
    // Дерево шелестит: крона сдвигается полосами, ствол и фонарь стоят.
    const img = this.street as HTMLImageElement;
    ctx.drawImage(img, 0, 250, img.width, img.height - 250, 0, 650, img.width, img.height - 250);
    for (let y = 0; y < 250; y += 10) { const sway = Math.sin(this.time * 1.25 + y * .018) * (250 - y) / 250 * 3 + Math.sin(this.time * 3.1 + y * .07) * .8; ctx.drawImage(img, 0, y, 408, 10, sway, 400 + y, 408, 10); ctx.drawImage(img, 408, y, img.width - 408, 10, 408, 400 + y, img.width - 408, 10); }
    ctx.restore();
    for (const leaf of this.leaves) {
      ctx.globalAlpha = Math.max(0, Math.min(1, leaf.age * 2, (6 - leaf.age) * .8)); ctx.fillStyle = leaf.sway > 3 ? '#f2cf57' : '#c9b23f';
      const x = leaf.x + Math.sin(leaf.age * 1.9 + leaf.sway) * 16 - leaf.age * 7, y = leaf.y + leaf.age * 34, flip = Math.sin(leaf.age * 4 + leaf.sway) > 0;
      if (x < 450) ctx.fillRect(Math.round(x), Math.round(y), flip ? 6 : 4, flip ? 4 : 6);
    }
    ctx.globalAlpha = 1;
  }

  private drawRoofs(ctx: Ctx, dark: number) {
    const t = this.time;
    for (const [x, y, n] of [[1533, 162, 0], [1570, 178, 2.2]] as const) for (let k = 0; k < 6; k++) {
      const p = (t * .13 + k / 6 + n) % 1, r = 6 + p * 20;
      ctx.fillStyle = `rgba(${dark > .5 ? '150,150,180' : '250,240,228'},${.3 * (1 - p) * Math.min(1, p * 6)})`;
      const px = Math.round((x + p * 34 + Math.sin(p * 7 + k) * 6) / 2) * 2, py = Math.round((y - p * 120) / 2) * 2;
      ctx.beginPath(); ctx.arc(px, py, r, 0, 7); ctx.fill();
    }
    const frame = Math.sin(t * .5) > -.2 ? Math.floor((Math.sin(t * 1.1) + 1) * 4.9) : 4;
    ctx.drawImage(this.cat[frame]!, 1428 - 40, 152 - 58);
    for (const b of this.birds) {
      const flap = Math.sin(t * 11 + b.n) * 6; ctx.strokeStyle = '#3a3340'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(b.x - 9, b.y - flap); ctx.lineTo(b.x, b.y); ctx.lineTo(b.x + 9, b.y - flap); ctx.stroke();
    }
  }
}

/** Прохожий: случайный человек, без слишком необычных вещей. */
function stranger(): AvatarAppearance {
  const look = randomAppearance();
  if (look.shoes === 'slippers' || look.shoes === 'socks') look.shoes = 'sneakers';
  if (look.neck === 'badge') look.neck = 'none';
  return look;
}
