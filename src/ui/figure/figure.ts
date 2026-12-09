// Человек из объёмных частей на общем скелете: один рисунок для любого поворота и позы, поэтому голова, шея и руки не могут разъехаться.
import { LAYERED, PALETTES, type AvatarAppearance } from '../avatar/model';
import { drawHead } from './head';
import type { FigurePose, Limb } from './poses';
import { add, FigureBuffer, FigurePen, hex, lerp, mix, shadeFigure, type V } from './raster';

export { FigureBuffer };
const INK = 0x2a1c22, WHITE = 0xf3ece0;
const PELVIS = 5, TOP = 6;

export function renderFigure(out: FigureBuffer, look: AvatarAppearance, pose: FigurePose, heading: number): { hand: { x: number; y: number }; head: { x: number; y: number } } {
  out.clear();
  const woman = look.gender === 'female';
  const pen = new FigurePen(out, heading, look.height === 'tall' ? 1.05 : look.height === 'short' ? .94 : 1);
  const skin = hex(PALETTES.skin[look.skin]), shirt = hex(PALETTES.shirt[look.shirt]), layer = hex(PALETTES.layer[look.layer]), pants = hex(PALETTES.pants[look.pants]);
  const shoe = hex(PALETTES.shoesColor[look.shoesColor]), extra = hex(PALETTES.accessoryColor[look.accessoryColor]);
  const pale = (shirt >> 16) + ((shirt >> 8) & 255) + (shirt & 255) > 560;
  const second = pale ? mix(shirt, 0x7d5a58, .62) : mix(shirt, 0xfff4e0, .62);
  const over = LAYERED.includes(look.top) && look.top !== 'vest', dress = look.top === 'dress';
  const knit = look.top === 'hoodie' || look.top === 'sweater' || look.top === 'turtleneck', puffy = look.top === 'puffer';
  const sleeveInk = over ? layer : shirt, bare = look.top === 'tank' || dress, short = look.top === 'tee' || look.top === 'polo';
  const legInk = dress ? shirt : pants;

  // ---- скелет ----
  const bulk = look.body === 'slim' ? .88 : look.body === 'strong' ? 1.1 : look.body === 'soft' ? 1.12 : 1;
  const THIGH = 9.2, SHIN = 9, FOOT = 2.4;
  const reach = (l: Limb) => THIGH * Math.cos(l.swing) + SHIN * Math.cos(l.swing - l.bend);
  const standing = Math.max(reach(pose.legL), reach(pose.legR)) + FOOT;
  const hipH = pose.hip + (standing - pose.hip) * pose.grounded;
  const lc = Math.cos(pose.lean), ls = Math.sin(pose.lean);
  /** Точка туловища: up — вдоль спины от таза; выше пояса спина может сгибаться. */
  const trunk = (f: number, s: number, up: number): V => [f * lc + up * ls, s + up * pose.tilt, hipH + up * lc - f * ls];
  const breath = pose.breath * .22, skirt = dress || look.bottom === 'skirt' || look.bottom === 'midi', skirtInk = dress ? shirt : pants, low = dress || look.bottom === 'midi';

  // ---- ноги ----
  const legs = ([[pose.legL, -1], [pose.legR, 1]] as const).map(([l, side]) => {
    const hip: V = [0, side * (woman ? 2.7 : 3), hipH];
    const a = l.swing, b = l.swing - l.bend, o = side * l.out;
    const knee: V = [hip[0] + Math.sin(a) * THIGH, hip[1] + o * 4, hip[2] - Math.cos(a) * THIGH];
    const ankle: V = [knee[0] + Math.sin(b) * SHIN, knee[1] + o * 2, knee[2] - Math.cos(b) * SHIN];
    return { hip, knee, ankle, b, side };
  });
  const loose = skirt ? 1 : look.bottom === 'wide' ? 1.22 : look.bottom === 'joggers' || look.bottom === 'cargo' || look.bottom === 'track' ? 1.08 : look.bottom === 'leggings' ? .86 : 1, limbBulk = .4 + bulk * .6;
  for (const { hip, knee, ankle, b, side } of legs) {
    const id = side < 0 ? 1 : 2, naked = skirt || look.bottom === 'shorts';
    const thigh = (t: number) => naked && t > (skirt ? .72 : .78) ? skin : look.bottom === 'ripped' && t > .8 && t < .94 ? skin : look.bottom === 'cargo' && t > .5 && t < .86 ? mix(legInk, INK, t < .56 || t > .82 ? .34 : .14) : t > .82 ? mix(legInk, INK, .1) : legInk;
    pen.bone(hip, knee, (woman ? 4.1 : 4) * limbBulk * loose, 3.15 * limbBulk * loose * (naked ? .9 : 1), id, thigh, naked ? 2 : 0);
    if (look.bottom === 'shorts') pen.bone(lerp(hip, knee, .3), lerp(hip, knee, .82), 4.2 * limbBulk, 4.1 * limbBulk, id, t => t > .86 ? mix(pants, INK, .18) : pants);
    const sock = look.shoes === 'boots' || look.shoes === 'hightops' ? .5 : look.shoes === 'sandals' ? 2 : .78;
    pen.bone(knee, ankle, 3.05 * limbBulk * loose * (naked ? .88 : 1), (naked ? 2 : look.bottom === 'joggers' || look.bottom === 'track' || look.bottom === 'leggings' ? 2.2 : look.bottom === 'wide' ? 3.3 : 2.55) * limbBulk, id,
      t => naked ? (t > sock ? 0xeee7da : skin) : (look.bottom === 'joggers' || look.bottom === 'track') && t > .84 ? mix(pants, INK, .25) : t < .16 ? mix(pants, INK, .1) : look.bottom === 'jeans' && t > .66 ? mix(pants, 0xffffff, .34) : look.bottom === 'ripped' && t < .24 && t > .14 ? skin : pants, naked ? 2 : 0);
    if (look.bottom === 'cargo' && !skirt) pen.solid(add(lerp(hip, knee, .66), [0, side * 3.6, 0]), 2.3, 1.2, 2.5, id, (_f, _s, u) => u > .35 ? mix(pants, INK, .34) : mix(pants, INK, .1));
    if (look.bottom === 'track' && !skirt) { pen.bone(add(hip, [0, side * 3.3 * limbBulk, -1]), add(knee, [0, side * 2.9 * limbBulk, 0]), .75, .7, id, WHITE); pen.bone(add(knee, [0, side * 2.9 * limbBulk, 0]), add(ankle, [0, side * 1.8, 1.5]), .7, .6, id, WHITE); }
    // обувь: подошва, верх, шнурки; носок чуть отстаёт от голени
    const toe = Math.max(-.7, Math.min(1.4, (b > 0 ? b * .4 : b * .75) + pose.toe)), cs = Math.cos(toe), sn = Math.sin(toe), splay = side * .2;
    const FW: V = [cs, splay, sn], UPV: V = [-sn, 0, cs], trainer = look.shoes === 'sneakers' || look.shoes === 'runners' || look.shoes === 'hightops', sole = look.shoes === 'runners' ? 0xe8663f : trainer ? (look.shoesColor === 'white' ? 0xd8cfc0 : 0xf2ece0) : mix(shoe, INK, .55);
    const heel: V = [ankle[0], ankle[1], ankle[2] - .2], mid = add(heel, [FW[0] * 1.5, FW[1] * 1.5, FW[2] * 1.5]);
    const top = (f: number, s: number, u: number) => u < (look.shoes === 'socks' ? -2 : look.shoes === 'runners' ? -.22 : -.34) ? sole : look.shoes === 'runners' && Math.abs(s) > .6 && Math.sin(f * 9 + u * 3) > .6 ? WHITE : trainer && f > 0 && f < .5 && Math.abs(s) < .3 && u > .3 && Math.sin(f * 24) > 0 ? mix(shoe, look.shoesColor === 'white' ? INK : 0xffffff, .5) : look.shoes === 'sandals' && !(Math.abs(f - .1) < .16 || Math.abs(f + .55) < .14) ? skin : look.shoes === 'slippers' && f < -.3 && u > -.1 ? -1 : f < -.75 ? mix(shoe, INK, .25) : shoe;
    if (look.shoes === 'slippers') pen.solid(heel, 2, 1.9, 1.8, id + 2, 0xeee7da, 0);
    pen.solid(mid, 5, 2.6, 2.45, id + 2, top, look.shoes === 'loafers' ? 3 : 0, FW, [-splay, 1, 0], UPV);
    if (look.shoes === 'boots' || look.shoes === 'hightops') pen.bone(heel, lerp(ankle, knee, .34), 2.7, 2.8, id + 2, t => t > .85 ? mix(shoe, look.shoes === 'boots' ? INK : 0xffffff, .3) : shoe);
  }
  const pattern = (x: number, up: number, front: boolean, base: number): number => {
    if (look.pattern === 'stripe') return Math.floor((up + 40) / 1.75) % 2 ? second : base;
    if (look.pattern === 'wide') return (up + 40) % 8 < 3.4 ? second : base;
    if (look.pattern === 'dots') { const row = Math.floor((up + 40) / 2.5), dx = (x + 40 + (row % 2) * 1.6) % 3.2 - 1.6, dy = (up + 40) % 2.5 - 1.25; return Math.hypot(dx, dy) < .72 ? second : base; }
    if (look.pattern === 'half') return x > 0 ? second : base;
    if (look.pattern === 'check') { const h = (up + 40) % 3.6 < 1.1, v = (x + 40) % 3.6 < 1.1; return h && v ? second : h || v ? mix(base, second, .5) : base; }
    if (look.pattern === 'block') return up > 11.5 ? second : base;
    if (front && look.pattern === 'bolt') { const y = up - 11.8; if (Math.abs(y) < 3.2 && Math.abs(x - y * (y > 0 ? .5 : .5) + (y > 0 ? .5 : -.5)) < (y > 0 ? .9 : 1.1 - (-y) * .3)) return pale ? 0xd89a2e : 0xf2c84e; }
    if (front && look.pattern === 'heart') { const X = x / 2.5, Y = (up - 11.8) / 2.5; if ((X * X + Y * Y - .55) ** 3 - X * X * Y * Y * Y < 0) return pale ? 0xc0504a : 0xf3e4d4; }
    if (front && look.pattern === 'star') { const X = x, Y = up - 11.8, an = Math.atan2(X, Y), d = Math.hypot(X, Y); if (d < 1.7 + 1.5 * Math.cos(an * 5) ** 3 * (Math.cos(an * 5) > 0 ? 1 : .4)) return pale ? 0xd89a2e : 0xf6d878; }
    if (front && look.pattern === 'code') { const Y = up - 11.8, a = Math.abs(x); if (Math.abs(Y) < 2.4 && (Math.abs(a - 3.4 + Math.abs(Y)) < .55 || Math.abs(x - Y * .42) < .5)) return pale ? 0x4d6f8f : 0xbfe3d0; }
    if (front && look.pattern === 'rocket') { const Y = up - 11.8, a = Math.abs(x); if (Y > -2 && Y < 3.4 && a < 1.5 - Math.max(0, Y - 1) * .6) return Math.hypot(x, Y - .8) < .65 ? 0x7fb4d6 : pale ? 0xc0504a : 0xf6efe2; if (Y <= -.6 && Y > -2.6 && a < 2.4 && a > 1.2) return 0xc0504a; if (Y <= -2 && Y > -4 && a < .9 + (Y + 4) * .1) return 0xf0b040; }
    return base;
  };
  if (skirt) {
    // Юбка идёт за ногами: стоя — конусом, сидя — по бёдрам.
    const end = lerp(legs[0]!.knee, legs[1]!.knee, .5), from: V = [0, 0, hipH + 1.5];
    const spread = Math.abs(legs[0]!.knee[0] - legs[1]!.knee[0]);
    for (let k = 0; k <= 12; k++) { const t = k / 12, c = lerp(from, end, t * (low ? 1.25 : .86)); pen.solid(c, (4.8 + t * 2.2 + spread * t * .42) * limbBulk, (6 + t * 2.4) * limbBulk, 1.6, PELVIS, (f, s) => t > .92 ? mix(skirtInk, 0xffffff, .16) : Math.sin(Math.atan2(s, f) * 9) > .75 ? mix(skirtInk, INK, .16) : dress ? pattern(s * 6, 2 - t * 14, f > .3, shirt) : skirtInk); }
  }

  // ---- туловище: таз, талия, грудь, плечи одной плавной формой ----
  const shape = woman ? [[-1.5, 4.6, 3.9], [2, 5.1, 4.1], [7, 4.25, 3.5], [13, 5.05, 4.2], [17, 4.9, 3.6], [19.8, 2.9, 2.6]] : [[-1.5, 4.5, 3.8], [2, 4.9, 4], [7, 4.8, 3.7], [13, 5.9, 4.3], [17, 5.8, 3.8], [19.8, 3.1, 2.7]];
  const size = (up: number): [number, number] => {
    let k = 0; while (k < shape.length - 2 && shape[k + 1]![0]! < up) k++;
    const a = shape[k]!, b = shape[k + 1]!, t = Math.max(0, Math.min(1, (up - a[0]!) / (b[0]! - a[0]!))), e = t * t * (3 - 2 * t);
    const belly = look.body === 'soft' ? Math.exp(-((up - 6) ** 2) / 22) * 1.1 : 0, chest = look.body === 'strong' ? Math.exp(-((up - 15) ** 2) / 18) * .9 : 0;
    const coat = puffy ? 1.25 : over || knit ? .45 : 0;
    return [(a[1]! + (b[1]! - a[1]!) * e) * bulk ** .8 + belly * .4 + chest + (up > 2 ? coat : 0), (a[2]! + (b[2]! - a[2]!) * e) * bulk ** .6 + belly + chest * .3 + (up > 2 ? coat : 0)];
  };
  const tucked = look.top === 'shirt' || look.top === 'polo' && woman, zipped = look.top === 'zip' || look.top === 'leather' || look.top === 'puffer';
  const hem = tucked ? 3.4 : look.top === 'blazer' || look.top === 'cardigan' ? -1.4 : look.top === 'coat' || dress ? -3 : look.top === 'tee' || look.top === 'sweatshirt' ? 1.2 : .4;
  const cloth = (x: number, up: number, front: boolean, f: number): number => {
    if (up < hem) return up > hem - .9 && tucked ? 0x5a4030 : legInk;
    const a = Math.abs(x);
    if (dress) return up > 18 && front ? skin : up > 4 && up < 6 ? mix(shirt, INK, .3) : pattern(x, up, front, shirt);
    if (look.top === 'tank' && (up > 17.6 || up > 14.6 && a > 4.3 || front && up > 16 && a < 2)) return skin;
    if (look.top === 'denim' || look.top === 'leather' || look.top === 'puffer' || look.top === 'zip' || look.top === 'cardigan' || look.top === 'coat') {
      const open = look.top === 'puffer' || look.top === 'zip' ? Math.max(0, up - 12) * .22 : look.top === 'cardigan' ? 1 + Math.max(0, up - 6) * .17 : look.top === 'coat' ? Math.max(0, up - 9) * .28 : 1.4 + Math.max(0, up - 11) * .2;
      if (front && a < open) return up > 18.4 ? mix(shirt, INK, .2) : pattern(x, up, true, shirt);
      if (front && a < open + .55) return look.top === 'leather' || zipped ? 0xc9c4bc : mix(layer, look.top === 'coat' ? 0xffffff : INK, .25);
      if (puffy) return Math.abs((up + 40) % 3.4 - 1.7) > 1.35 ? mix(layer, INK, .34) : (up + 40) % 3.4 > 2 ? mix(layer, 0xffffff, .16) : layer;
      if (look.top === 'denim') return up < hem + 1.5 || Math.abs(up - 13.4) < .3 || front && Math.abs(a - 3.2) < .25 ? mix(layer, 0xe0b070, .35) : front && a > 2.4 && a < 4.4 && up > 10.4 && up < 13 ? mix(layer, 0xffffff, .12) : layer;
      if (look.top === 'leather') return front && a < open + 2.2 && up > 13 ? mix(layer, 0xffffff, .14) : up < hem + 1.3 ? mix(layer, INK, .3) : layer;
      if (look.top === 'cardigan') return up < hem + 1.8 ? mix(layer, INK, Math.sin(x * 4) > 0 ? .26 : .14) : front && a > open + .55 && a < open + 1.5 ? mix(layer, INK, (up + 40) % 3.4 < 1 ? .5 : .1) : Math.sin(x * 2.4) > .6 ? mix(layer, INK, .07) : layer;
      if (look.top === 'coat') return front && a < open + 1.6 && up > 9 ? mix(layer, 0xffffff, .12) : front && Math.abs(a - 1.8) < .5 && (Math.abs(up - 7) < .5 || Math.abs(up - 3.5) < .5) ? mix(layer, INK, .5) : up > 4.4 && up < 5.6 && !front ? mix(layer, INK, .3) : layer;
      if (look.top === 'zip') return up < hem + 1.7 ? mix(layer, INK, .22) : front && up > 3.6 && up < 7.6 && a > 1.6 && a < 4.4 && Math.abs(a - 3 + (up - 5.6) * .5) < .35 ? mix(layer, INK, .34) : layer;
    }
    if (look.top === 'jacket' || look.top === 'vest') {
      const gapW = look.top === 'vest' ? 1.9 : 1.5 + Math.max(0, up - 11) * .14;
      if (front && a < gapW) return up > 18.4 ? mix(shirt, INK, .2) : pattern(x, up, true, shirt);
      if (front && a < gapW + .6) return mix(layer, look.top === 'jacket' ? 0xe8dcc0 : INK, .3);
      if (up < hem + 1.7 && look.top === 'jacket') return mix(layer, INK, Math.sin(x * 3) > 0 ? .3 : .2);
      if (look.top === 'vest' && Math.abs((up + 40) % 3.2) < .5) return mix(layer, INK, .22);
      if (look.top === 'jacket' && front && a > 2.9 && a < 4.5 && Math.abs(up - 6.2 + (a - 3.6) * .8) < .4) return mix(layer, INK, .35);
      return layer;
    }
    if (look.top === 'blazer') {
      const v = (up - 8) * .25;
      if (front && up > 8 && a < v) return up > 18 ? WHITE : pattern(x, up, true, shirt);
      if (front && up > 8.6 && a < v + 1.3) return mix(layer, 0xffffff, .12);
      if (front && up <= 8 && a < .28) return mix(layer, INK, .4);
      if (front && Math.hypot(x, up - 6.4) < .6) return mix(layer, 0xe8c070, .7);
      if (front && a > 2.4 && a < 4.4 && Math.abs(up - 3.6) < .4) return mix(layer, INK, .35);
      return layer;
    }
    if (look.top === 'hoodie') {
      if (up < hem + 1.8) return mix(shirt, INK, .2);
      if (front && up > 3.6 && up < 8.6 && a < 4.1 - Math.max(0, up - 5.8) * .5) return up > 8 || a > 3.6 - Math.max(0, up - 5.8) * .5 ? mix(shirt, INK, .34) : mix(shirt, INK, .07);
      if (front && Math.abs(a - 1.3) < .34 && up > 12.2 && up < 18) return up < 13 ? 0x8d8172 : WHITE;
    }
    if (look.top === 'sweater' || look.top === 'turtleneck') {
      if (up < hem + 2) return mix(shirt, INK, Math.sin(x * 4.5) > 0 ? .28 : .16);
      if (up > 17.6) return mix(shirt, INK, .16);
      if (look.pattern === 'plain' && Math.sin(x * 2.2) > .4 && Math.sin(up * 2.6 + x) > .2) return mix(shirt, INK, .08);
    }
    if ((look.top === 'sweatshirt' || look.top === 'longsleeve') && (look.top === 'sweatshirt' || up > 17) && (up < hem + 1.5 || up > 18.2)) return mix(shirt, INK, .15);
    if (look.top === 'tee' && up > 18.3) return mix(shirt, INK, .18);
    if (look.top === 'polo' && front && up > 13.5 && a < .8) return Math.abs((up + 40) % 2 - 1) < .4 ? mix(shirt, INK, .5) : mix(shirt, INK, .14);
    if (look.top === 'shirt' && front) {
      if (a < .5 && Math.abs((up + 40) % 3 - 1.5) < .42) return mix(shirt, INK, .5);
      if (Math.abs(x - .9) < .25) return mix(shirt, INK, .18);
      if (x > 2 && x < 4.4 && up > 10.6 && up < 14 && (up > 13.4 || x < 2.5 || x > 4 || up < 11.1)) return mix(shirt, INK, .16);
    }
    // складки у пояса
    if (f > -.4 && up < hem + 5 && up > hem + 1 && Math.sin(up * 2.6 + a * 1.4) > .9 && a > 2) return mix(pattern(x, up, front, shirt), INK, .12);
    return pattern(x, up, front, shirt);
  };
  const back: V = [lc, 0, -ls], spine: V = [ls, pose.tilt, lc];
  for (let k = 0; k <= 26; k++) {
    const up = -1.5 + k * .82, [w, d] = size(up), lift = up > 8 ? breath * (up - 8) / 10 : 0;
    const c = trunk(.2 + (up > 10 ? breath * .25 : 0), 0, up + lift);
    pen.solid(c, d, w, 3, up < hem - .5 ? PELVIS : TOP, (f, s, t) => cloth(s * w, up + t * 3 * .8, f > .15, f), 0, back, [0, 1, 0], spine);
  }
  // шея
  pen.bone(trunk(.3, 0, 19.5), trunk(.7, 0, 25), woman ? 2.3 : 2.7, woman ? 2.2 : 2.5, 7, skin, 2);
  if (look.top === 'turtleneck') for (let k = 0; k < 3; k++) pen.solid(trunk(.5, 0, 20.4 + k * 1.1), 3, 3.2, 1.2, 8, mix(shirt, INK, k % 2 ? .05 : .12));
  if (look.top === 'coat') for (let k = 0; k <= 10; k++) { const t = k / 10, end = lerp(legs[0]!.knee, legs[1]!.knee, .5), c = lerp([0, 0, hipH] as V, end, t * .95); pen.solid(c, 5.3 + t * 1.4 + Math.abs(legs[0]!.knee[0] - legs[1]!.knee[0]) * t * .5, 6.6 + t * 1.2, 1.9, TOP, (f, s) => f > .7 && Math.abs(s) < .1 + t * .22 ? -1 : t > .92 ? mix(layer, INK, .2) : layer); }
  if (look.top === 'shirt' || look.top === 'polo' || look.top === 'denim' || look.top === 'leather' || look.top === 'coat' || look.top === 'blazer') for (const side of [-1, 1]) { pen.bone(trunk(.4, side * 2.9, 20.8), trunk(3.6, side * 1.1, 18.6), 1.2, .95, 8, look.top === 'blazer' ? WHITE : over ? mix(layer, 0xffffff, .16) : mix(shirt, 0xffffff, .2)); pen.bone(trunk(.4, side * 2.9, 20.8), trunk(-2.2, 0, 21), 1.2, 1.1, 8, over ? layer : mix(shirt, 0xffffff, .1)); }
  if (look.top === 'hoodie' || look.top === 'zip') { const shirt = look.top === 'zip' ? layer : hex(PALETTES.shirt[look.shirt]); for (let k = -5; k <= 5; k++) { const an = Math.PI + k * .42; pen.ball(trunk(Math.cos(an) * 3.2 - .8, Math.sin(an) * 4.2, 19.6 - Math.cos(an) * .7), 2, 8, mix(shirt, INK, .07)); } pen.solid(trunk(-4, 0, 17.6), 1.9, 3.6, 2.9, 8, mix(shirt, INK, .04)); }
  if (look.top === 'sweater') for (let k = 0; k < 14; k++) { const an = k / 14 * Math.PI * 2; pen.ball(trunk(Math.cos(an) * 2.7 + .4, Math.sin(an) * 3, 20.4), 1.15, 8, mix(shirt, INK, .1)); }
  if (look.top === 'jacket' || puffy) for (let k = -5; k <= 5; k++) { const an = Math.PI + k * .46; pen.ball(trunk(Math.cos(an) * 2.8 + .3, Math.sin(an) * 3.4, 20.2), 1.35, 8, mix(layer, INK, .2)); }

  // ---- аксессуары на теле ----
  if (look.neck === 'tie') { pen.ball(trunk(4, 0, 18.2), 1, 9, extra); pen.bone(trunk(4.5, 0, 17.4), trunk(5, 0, 9), .8, 1.35, 9, t => Math.floor(t * 8) % 3 === 2 ? mix(extra, 0xffffff, .35) : extra); }
  if (look.neck === 'badge') { for (const s of [-1, 1]) pen.bone(trunk(.8, s * 3.2, 20.6), trunk(5.1, s * .3, 11.5), .42, .42, 9, extra); pen.solid(trunk(5.4, 0, 9.8), .45, 1.7, 2.1, 9, (_f, s, t) => t > .2 ? extra : Math.abs(s) < .5 && t < -.1 ? 0x6f7f90 : 0xfbf6ea, 3, back, [0, 1, 0], spine); }
  if (look.neck === 'chain' || look.neck === 'pendant') for (let k = -6; k <= 6; k++) pen.ball(trunk(2.4 + (6 - Math.abs(k)) * .42, k * .56, 20.2 - (6 - Math.abs(k)) * .62), .52, 9, 0xe2b34c, 3);
  if (look.neck === 'pendant') pen.ball(trunk(5.4, 0, 15.6), 1, 9, extra, 3);
  if (look.neck === 'bowtie') { for (const s of [-1, 1]) pen.solid(trunk(4, s * 1.5, 18.6), .8, 1.5, 1.2, 9, extra); pen.ball(trunk(4.5, 0, 18.6), .8, 9, mix(extra, INK, .25)); }
  if (look.neck === 'scarf') { for (let k = 0; k < 16; k++) { const an = k / 16 * Math.PI * 2; pen.ball(trunk(Math.cos(an) * 3.1 + .5, Math.sin(an) * 3.7, 20.7 + Math.cos(an) * .4), 1.75, 9, k % 4 ? extra : mix(extra, 0xffffff, .24)); } pen.bone(trunk(4, 2, 19.4), trunk(5, 2.6, 11.6), 1.6, 1.8, 9, t => Math.floor(t * 9) % 4 === 3 ? mix(extra, 0xffffff, .3) : extra); }
  if (look.bag === 'backpack') {
    const bag = (f: number, s: number, u: number) => u > .28 && u < .42 ? mix(extra, INK, .4) : u < .1 && Math.abs(s) < .55 && f < 0 ? (u > 0 || u < -.75 ? mix(extra, INK, .3) : mix(extra, 0xffffff, .12)) : extra;
    for (const [u, r] of [[7.4, 1], [10.5, 1.04], [13.6, .96]] as const) pen.solid(trunk(-5.6, 0, u), 3 * r, 4.9 * r, 4.3, 14, bag, 0, back, [0, 1, 0], spine);
    for (const s of [-1, 1]) { pen.bone(trunk(-3, s * 3.4, 18), trunk(2.6, s * 3.9, 18.6), .95, .95, 9, mix(extra, INK, .25)); pen.bone(trunk(2.6, s * 3.9, 18.6), trunk(3.7, s * 4.5, 9), .95, .8, 9, mix(extra, INK, .25)); }
  }

  if (look.bag === 'crossbody') {
    for (let k = 0; k <= 18; k++) { const t = k / 18, s = -4.6 + t * 10.4, up = 18.4 - t * 15.4; for (const front of [1, -1]) { const [w, d] = size(up); pen.ball(trunk(front * Math.sqrt(Math.max(0, 1 - Math.min(1, s / (w + .6)) ** 2)) * (d + .5), s, up), .62, 9, mix(extra, INK, .3)); } }
    pen.solid(trunk(1.4, 7.4, 1.6), 3.4, 1.7, 3, 14, (_f, _s, u) => u > .1 && u < .28 ? mix(extra, INK, .4) : u > .28 ? mix(extra, INK, .12) : extra);
  }
  if (look.bag === 'waist') { for (let k = 0; k < 20; k++) { const an = k / 20 * 6.28, [w, d] = size(2.6); pen.ball(trunk(Math.cos(an) * (d + .4), Math.sin(an) * (w + .4), 2.6), .8, 9, mix(extra, INK, .3)); } pen.solid(trunk(5.2, 1, 2.6), 1.8, 3, 1.8, 14, (_f, _s, u) => u > .25 && u < .5 ? 0xd0cac0 : extra); }

  // ---- руки ----
  const wide = (woman ? 5.1 : 6) * bulk ** .7 + (look.body === 'strong' ? .5 : 0), armBulk = (woman ? .9 : 1) * (.5 + bulk * .5);
  let hand: V = [0, 0, 0];
  for (const [l, side] of [[pose.armL, -1], [pose.armR, 1]] as const) {
    const shoulder = trunk(0, side * (wide + .6), 16.9 + breath + l.lift * 1.6);
    const along = (angle: number, len: number, o: number): V => {
      const a = angle - pose.lean;
      return [Math.sin(a) * len * Math.cos(o), side * Math.sin(o) * len, -Math.cos(a) * len * Math.cos(o)];
    };
    const elbow = add(shoulder, along(l.swing, 8, l.out)), wrist = add(elbow, along(l.swing + l.bend, 7, l.out - l.bend * .22));
    const id = side < 0 ? 10 : 11, coat = puffy ? .8 : over || knit ? .3 : 0;
    const ink = (t: number) => {
      if (look.pattern === 'stripe' && !over) return Math.floor(t * 5) % 2 ? second : sleeveInk;
      if (look.pattern === 'block' && !over && t < .35 || look.pattern === 'half' && !over && side > 0) return second;
      if (puffy) return Math.abs((t * 3.2) % 1 - .5) > .4 ? mix(layer, INK, .32) : layer;
      return sleeveInk;
    };
    if (bare) { pen.bone(shoulder, elbow, 2.5 * armBulk, 2.1 * armBulk, id, skin, 2); pen.bone(elbow, wrist, 2.1 * armBulk, 1.7, id, skin, 2); if (dress) pen.ball(shoulder, 2.8 * armBulk, id, shirt); }
    else if (short) { pen.bone(shoulder, elbow, 2.5 * armBulk, 2.2 * armBulk, id, skin, 2); pen.bone(shoulder, lerp(shoulder, elbow, .58), 3 * armBulk, 2.95 * armBulk, id, t => t > .86 ? mix(shirt, INK, .2) : ink(t)); pen.bone(elbow, wrist, 2.2 * armBulk, 1.75, id, skin, 2); }
    else {
      pen.bone(shoulder, elbow, 2.95 * armBulk + coat, 2.55 * armBulk + coat, id, t => t > .86 && Math.abs(l.bend) > .4 ? mix(ink(t), INK, .14) : ink(t));
      pen.bone(elbow, lerp(elbow, wrist, .86), 2.5 * armBulk + coat, 2.05 * armBulk + coat, id, t => t > .82 ? mix(look.top === 'blazer' ? WHITE : sleeveInk, INK, look.top === 'blazer' ? .05 : .2) : ink(t + 1));
    }
    const palm = add(wrist, along(l.swing + l.bend, 1.3, l.out - l.bend * .22));
    pen.ball(wrist, 1.75, id, skin, 2); pen.ball(palm, 2, id + 2, skin, 2);
    pen.ball(add(palm, [1.3, -side * .8, .3]), 1.05, id + 2, skin, 2);
    if (look.wrist !== 'none' && side < 0) for (let k = 0; k < 10; k++) {
      const an = k / 10 * 6.28, ring = bare || short ? 1.8 : 2.35, at = lerp(elbow, wrist, .84), face = k === 3;
      pen.ball(add(at, [Math.cos(an) * ring, Math.sin(an) * ring, 0]), look.wrist === 'beads' ? .85 : face && look.wrist !== 'bracelet' ? 1.25 : .75, 15, look.wrist === 'bracelet' ? 0xe2b34c : look.wrist === 'beads' ? (k % 2 ? extra : mix(extra, 0xffffff, .5)) : face ? (look.wrist === 'smart' ? 0x8fd0e8 : WHITE) : look.wrist === 'smart' ? 0x2e2c36 : extra, 3);
    }
    if (side > 0) hand = palm;
  }
  if (pose.cup) {
    const c: V = [hand[0] + 2.2, hand[1] - 1, hand[2] + .2];
    pen.bone([c[0], c[1], c[2] - 1.6], [c[0], c[1], c[2] + 1.6], 1.8, 2.1, 16, 0xd27a52); pen.solid([c[0], c[1], c[2] + 2.6], 1.9, 1.9, .9, 16, (_f, _s, u) => u > .5 ? 0x4a2c20 : 0xe6966c); pen.ball([c[0] - .6, c[1] + 2.4, c[2]], .9, 16, 0xd27a52);
  }
  if (pose.phone) pen.solid([hand[0] + 1.3, hand[1] - .7, hand[2] + 1.4], .6, 1.5, 2.6, 16, f => f < -.2 ? 0x9fd0e8 : 0x2e2c36, 3);

  // ---- голова ----
  const R = 10.8, head = trunk(1, 0, 31 + breath * .5), nod = pose.nod + pose.lean - .26;
  drawHead(pen, look, pose, head, R, nod);
  shadeFigure(out, pen.unit);
  const h = pen.view(hand), top = pen.view([head[0], head[1], head[2] + R + 3]), k = pen.unit / out.unit;
  return { hand: { x: h[0] * k, y: h[1] * k }, head: { x: top[0] * k, y: top[1] * k } };
}
