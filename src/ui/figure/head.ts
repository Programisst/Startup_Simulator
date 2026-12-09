// Голова: лицо, причёска, борода, очки и головной убор. Все размеры — в долях радиуса головы.
import { PALETTES, type AvatarAppearance } from '../avatar/model';
import type { FigurePose } from './poses';
import { FLAT_INK, hex, mix, type FigurePen, type Gloss, type V } from './raster';

const FACE = 20, HAIR = 24, HAT = 30, EAR = 22, NOSE = FACE;
const INK = 0x2a1c22;

export function drawHead(pen: FigurePen, look: AvatarAppearance, pose: FigurePose, at: V, R: number, nod: number) {
  const woman = look.gender === 'female';
  const nc = Math.cos(nod), ns = Math.sin(nod), tc = Math.cos(pose.turn), ts = Math.sin(pose.turn);
  // Оси головы в осях тела: вперёд, вбок, вверх.
  const F: V = [tc * nc, ts, -tc * ns], S: V = [-ts * nc, tc, ts * ns], T: V = [ns, 0, nc];
  const place = (f: number, s: number, u: number): V => [
    at[0] + (F[0] * f + S[0] * s + T[0] * u) * R, at[1] + (F[1] * f + S[1] * s + T[1] * u) * R, at[2] + (F[2] * f + S[2] * s + T[2] * u) * R,
  ];
  const blob = (f: number, s: number, u: number, rf: number, rs: number, ru: number, id: number, paint: Parameters<FigurePen['ball']>[3], gloss: Gloss = 0) =>
    pen.solid(place(f, s, u), rf * R, rs * R, ru * R, id, paint, gloss, F, S, T);
  const lock = (a: V, b: V, ra: number, rb: number, id = HAIR) => pen.bone(place(...a), place(...b), ra * R, rb * R, id, hair, 1);

  const skin = hex(PALETTES.skin[look.skin]), hair = hex(PALETTES.hairColor[look.hairColor]);
  const shade = mix(skin, 0x8a3f3a, .3), brow = mix(mix(hair, INK, .2), skin, .25), lip = mix(skin, 0xa83f45, woman ? .5 : .36);
  const iris = hex(PALETTES.eyes[look.eyes]), tinted = look.glasses === 'shades' || look.glasses === 'aviator', frame = look.glasses === 'aviator' ? 0xc79a45 : look.glasses === 'shades' ? 0x2c2a33 : look.glasses === 'round' ? 0x8a6336 : 0x35333c;
  const cheek = look.face === 'round' ? 1.04 : look.face === 'defined' ? .92 : look.face === 'square' ? 1.0 : .98;
  const jaw = look.face === 'round' ? .76 : look.face === 'defined' ? .58 : look.face === 'square' ? .8 : .68;
  const beard = look.beard;
  const beardInk = beard === 'stubble' ? mix(skin, hair, .3) : hair;
  const inBeard = (f: number, a: number, u: number): boolean => {
    if (beard === 'none' || f < -.12) return false;
    const lips = a < .2 && u > -.58 && u < -.43;
    const mustache = a < .3 && u > -.46 + a * .22 - .02 && u < -.31 - a * .2 && f > .3;
    if (beard === 'mustache') return mustache;
    if (beard === 'goatee') return mustache || (a < .27 && u < -.4 && f > .2 && !lips);
    const line = beard === 'full' ? -.2 + (a > .5 ? .14 : 0) : -.33;
    const cheekLine = a < .34 ? -.37 : line - (a < .62 ? (.62 - a) * .35 : 0);
    return (u < cheekLine || mustache || (f < .25 && u < line + .16 && f > -.06)) && !lips;
  };

  // ---- лицо ----
  const sx = look.eyeShape === 'almond' ? .16 : look.eyeShape === 'wide' ? .155 : .14, sy = look.eyeShape === 'wide' ? .25 : look.eyeShape === 'almond' ? .17 : .22;
  const openness = Math.max(.02, Math.min(1, pose.eyes)) * (look.eyeShape === 'sleepy' ? .68 : 1);
  const face = (f: number, s: number, u: number): number => {
    const c = features(f, s, u);
    return c === skin || c === beardInk || c === shade ? c : c | FLAT_INK;
  };
  const features = (f: number, s: number, u: number): number => {
    const a = Math.abs(s), out = s > 0 ? 1 : -1;
    if (f > .12) {
      const ex = a - .37, ey = u + .04;
      if (look.glasses !== 'none') {
        const round = look.glasses === 'round' || look.glasses === 'aviator';
        const ring = round ? Math.hypot(ex, ey * .95) / .27 : Math.max(Math.abs(ex) / .28, Math.abs(ey + (look.glasses === 'shades' ? .02 : 0)) / .21);
        if (ring < 1.18 && ring > .88) return frame;
        if (tinted && ring <= .9) return ex * out + ey > .12 && ex * out + ey < .22 ? 0x6e7488 : 0x34323d;
        if (a < .12 && ey > .02 && ey < .1) return frame;
        if (a > .62 && Math.abs(ey - .04) < .05) return frame;
      }
      // глаз: белок, радужка, зрачок, блик, ресницы
      const top = sy * openness - (look.eyeShape === 'almond' ? ex * -.16 : ex * ex * 2.4), low = -sy * Math.max(.35, openness);
      if (openness < .25) { if (Math.abs(ex) < sx * 1.05 && Math.abs(ey + .07 - ex * ex * 2) < .042) return INK; }
      else if (Math.abs(ex) < sx * 1.12) {
        const lid = top - Math.max(0, ex * ex - .004) * 1.5;
        if (ey > lid && ey < lid + (woman ? .075 : .058)) return INK;
        if (woman && ex > sx * .75 && ey > lid - .02 && ey < lid + .1) return INK;
        if (ey <= lid && ey > low + ex * ex * 5) {
          const ir = Math.hypot(ex * 1.15 + .015, (ey + .015) * .78);
          if (Math.hypot(s * 1 - (out * .37 - .04), ey - sy * .3) < .05) return 0xfff8ee;
          if (ir < .075) return 0x2a1c20;
          if (ir < .15) return ey > .03 ? mix(iris, INK, .55) : iris;
          return Math.abs(ex) < sx ? mix(skin, 0xfffaf2, .75) : skin;
        }
      } 
      // брови
      const bt = look.brows === 'thick' ? .062 : look.brows === 'soft' ? .036 : .046;
      const bend = look.brows === 'straight' ? 0 : look.brows === 'arched' ? .1 - Math.abs(ex - .04) * .75 : -(ex - .02) * (ex - .02) * 3 + .03;
      if (Math.abs(ex - .01) < (look.brows === 'thick' ? .17 : .13) && Math.abs(u - .37 - bend - pose.brow * .07) < bt) return brow;
      // рот
      const curve = look.mouth === 'smile' || look.mouth === 'grin' ? a * a * 1.5 - .02 : look.mouth === 'smirk' ? Math.max(0, s + .05) * .32 - .02 : a * a * 1.2;
      const mw = look.mouth === 'grin' ? .21 : look.mouth === 'calm' ? .12 : .18, my = u + .52 - curve;
      if (a < mw) {
        if (look.mouth === 'grin' && my < .02 && my > -.1 + a * a * 2) return my > -.035 ? 0xfaf3ea : 0x8e3f44;
        if (Math.abs(my) < .034) return mix(lip, INK, .34);
        if (my < 0 && my > -.085 && a < mw * .62 && look.mouth !== 'grin') return woman ? lip : mix(skin, lip, .45);
      }
      // нос: тень под кончиком
      if (a < .07 && u < -.29 && u > -.35) return shade;
      if (inBeard(f, a, u)) return beardInk;
      if (look.mark === 'freckles' && a > .16 && a < .58 && u < -.2 && u > -.4 && (Math.floor(a * 15) * 3 + Math.floor((u + 1) * 17) * 5) % 7 === 0) return mix(skin, 0x8a4a2c, .4);
      if (look.mark === 'mole' && Math.hypot(s - .3, u + .42) < .045) return mix(skin, INK, .7);
      if (look.mark === 'scar' && Math.abs(s + .52 + (u + .2) * .3) < .025 && u < -.12 && u > -.42) return mix(skin, 0xf8d8c8, .7);
      if (Math.hypot(a - .56, (u + .33) * 1.25) < (look.mark === 'blush' ? .19 : .14)) return mix(skin, 0xe0705f, look.mark === 'blush' ? .42 : .2);
    } else {
      if (look.glasses !== 'none' && Math.abs(u + .0) < .05 && f > -.3) return frame;
      if (inBeard(f, a, u)) return beardInk;
    }
    return skin;
  };
  blob(0, 0, 0, 1, cheek, 1, FACE, face, 2);
  // Челюсть чуть вперёд и вниз: лицо не шар. Черты рисуются по месту на голове, а не на самой челюсти.
  const J = [.14, -.46] as const, jr = [.8, jaw + .06, .56] as const;
  blob(J[0], 0, J[1], jr[0], jr[1], jr[2], FACE, (f, s, u) => face(J[0] + f * jr[0], s * jr[1] / cheek, J[1] + u * jr[2]), 2);
  if (beard === 'full') for (const s of [-.34, 0, .34]) blob(.5 - Math.abs(s) * .5, s, -.82 - (s ? 0 : .05), .34, .3, .32, FACE, hair, 1);
  const n = look.nose === 'strong' ? 1.3 : look.nose === 'straight' ? 1.1 : .85;
  blob(.95, 0, -.22, .12 * n, .075 * n, .1 * n, NOSE, mix(skin, 0xf0a890, .12), 2);
  if (look.nose !== 'small') blob(.9, 0, -.08, .09 * n, .05 * n, .18, NOSE, skin, 2);
  for (const side of [-1, 1]) {
    blob(-.04, side * cheek, -.14, .17, .12, .22, EAR, (f, s) => s * side > .35 && f < .4 ? shade : skin, 2);
  }

  if (look.ears !== 'none') for (const side of [-1, 1]) {
    if (look.ears === 'airpods') { blob(.12, side * (cheek + .06), -.2, .1, .08, .1, EAR + 1, 0xfaf8f4, 3); blob(.15, side * (cheek + .06), -.34, .055, .055, .14, EAR + 1, 0xfaf8f4, 3); }
    else if (look.ears === 'studs') blob(.04, side * (cheek + .08), -.32, .08, .08, .08, EAR + 1, 0xf2c65a, 3);
    else for (let k = 0; k < 10; k++) { const an = k / 10 * 6.28; blob(.02 + Math.sin(an) * .13, side * (cheek + .09), -.47 + Math.cos(an) * .14, .05, .05, .05, EAR + 1, 0xe8b94c, 3); }
  }

  // ---- причёска ----
  const style = look.hair, hat = look.hat === 'cap' || look.hat === 'capBack' || look.hat === 'beanie' || look.hat === 'bucket';
  if (style !== 'bald') {
    const low = { short: [.02, -.42], side: [.0, -.42], quiff: [.06, -.38], messy: [-.04, -.5], buzz: [.06, -.4], undercut: [.42, .3], mohawk: [.2, -.3], curls: [-.05, -.5], afro: [.0, -.5], pixie: [-.22, -.6], bob: [-.7, -.85], wavy: [-.72, -.85], long: [-.72, -.85], ponytail: [.06, -.45], bun: [.06, -.45], braids: [.0, -.6] }[style];
    const [sideLow, backLow] = low as [number, number];
    const fringe = (s: number): number => {
      switch (style) {
        case 'side': return .5 - (s + .45) * (s > -.45 ? .26 : -1.1) * .9;
        case 'bob': return .36 + Math.abs(Math.sin(s * 14)) * .05;
        case 'long': case 'wavy': return .64 - Math.abs(s) * .75;
        case 'ponytail': case 'bun': return .6 - s * s * .55 - (woman ? Math.max(0, Math.sin(s * 4 + 1.2)) * .14 : 0);
        case 'buzz': return .56 - s * s * .12;
        case 'mohawk': case 'undercut': case 'quiff': return .55 - s * s * .16;
        case 'braids': return .62 - Math.abs(s) * .5;
        case 'pixie': return .34 + s * .22 + Math.sin(s * 13) * .05;
        default: return .46 + Math.sin(s * 11 + .6) * .06 - s * .08;
      }
    };
    const thin = style === 'buzz', stubbled = mix(hair, skin, .42);
    const cap = (f: number, s: number, u: number): number => {
      if (hat && u > .5) return -1;
      const top = fringe(s), a = Math.abs(s);
      const front = f > .4 ? top : f > .02 ? sideLow + (top - sideLow) * ((f - .02) / .38) ** 1.5 : f > -.35 ? sideLow + (backLow - sideLow) * ((.02 - f) / .37) : backLow;
      const rough = thin ? 0 : Math.sin(Math.atan2(s, f) * 13) * .06;
      const temple = f > .02 && f < .34 && a > .8 && u > -.28 && !woman ? -1 : 0;
      if (u < front + rough && !temple) return style === 'undercut' && u > backLow - .72 && u > (f > .1 ? .05 : -.45) && f < .4 || style === 'mohawk' && u > .2 && f < .5 ? stubbled : -1;
      if (temple && u < front && f < .14 + (u + .28) * .2) return mix(hair, skin, .25);
      if (temple && u < front) return -1;
      if (thin) return stubbled;
      if (style === 'mohawk' && a > .3) return stubbled;
      // пряди
      const wave = Math.sin(Math.atan2(s, f + .2) * 10 + u * 3 + Math.sin(u * 9) * .5);
      if (style === 'ponytail' || style === 'bun' || style === 'braids') return Math.sin(s * 17 + (f > 0 ? 0 : 1)) > .78 ? mix(hair, INK, .2) : hair;
      return wave > .82 ? mix(hair, INK, .2) : wave < -.9 ? mix(hair, 0xffe8c8, .12) : hair;
    };
    const th = thin ? .02 : .1;
    blob(-.05, 0, .07, 1 + th, cheek + th, 1 + th, HAIR, (f, s, u) => cap(f, s, u), 1);
    if (!hat) {
      if (style === 'short') for (const [f, s, u, r] of [[.68, -.45, .72, .22], [.78, -.12, .7, .24], [.76, .24, .68, .22], [.6, .54, .62, .2], [.2, .1, 1.0, .3], [-.3, -.2, .98, .32]] as const) blob(f, s, u, r, r * 1.25, r * .8, HAIR, hair, 1);
      if (style === 'side') { lock([.62, -.46, .84], [.74, .5, .58], .17, .2); lock([.3, -.5, .96], [.42, .74, .62], .2, .2); lock([-.1, -.4, 1.04], [.1, .8, .6], .2, .18); }
      if (style === 'quiff') { for (const s of [-.42, -.14, .14, .42]) lock([.66, s, .72], [.62 - Math.abs(s) * .2, s * .9 + .06, 1.2 - Math.abs(s) * .25], .23, .15); lock([.2, 0, 1.0], [-.4, 0, .98], .35, .3); }
      if (style === 'messy') for (let k = 0; k < 17; k++) { const an = k * 2.4, h = .45 + (k * 37 % 50) / 100, w = Math.sqrt(1 - h * h); const f = Math.cos(an) * w, s = Math.sin(an) * w; if (f > .62 && h < .55) continue; lock([f, s, h], [f * 1.3, s * 1.34, h * 1.22], .23, .07); }
      if (style === 'undercut') { lock([.72, -.3, .74], [.5, .5, 1.02], .22, .22); lock([.4, -.4, .98], [.1, .5, 1.06], .24, .22); lock([-.1, -.4, 1.0], [-.5, .3, .9], .24, .2); lock([.74, .1, .72], [.62, .66, .74], .2, .14); }
      if (style === 'mohawk') for (let k = 0; k < 8; k++) { const an = .62 - k * .36; lock([Math.cos(1.57 - an) * .95 - .05, 0, Math.sin(1.57 - Math.abs(an)) * .95], [Math.sin(an) * 1.36, 0, Math.cos(an) * 1.42 + .04], .2, .1); }
      if (style === 'pixie') { for (const s of [-.5, -.2, .12, .4]) lock([.4, s - .25, .88], [.86 - Math.abs(s) * .25, s + .05, .42 + s * .25], .2, .11); lock([-.2, -.3, 1.02], [-.5, .4, .9], .3, .26); }
      if (style === 'bob') for (const s of [-.62, -.36, -.1, .16, .42, .64]) lock([.45, s * .9, .85], [.86 - s * s * .5, s, .4], .19, .13);
      if (style === 'long' || style === 'wavy') for (const s of [-1, 1]) { lock([.5, s * .06, .92], [.66, s * .58, .52], .18, .17); lock([.66, s * .58, .52], [.42, s * .94, -.1], .17, .14); }
      if (style === 'braids') for (const s of [-1, 1]) lock([.55, s * .06, .9], [.36, s * .86, .2], .16, .14);
      if (woman && (style === 'ponytail' || style === 'bun')) for (const s of [-1, 1]) { lock([.6, s * .42, .62], [.56, s * .86, .02], .1, .09); lock([.56, s * .86, .02], [.5, s * .88, -.42], .09, .04); }
      if (style === 'ponytail' || style === 'bun') lock([.62, -.3, .72], [.5, .52, .74], .14, .12);
    }
    if (style === 'curls' || style === 'afro') {
      const big = style === 'afro', count = big ? 46 : 34;
      for (let k = 0; k < count; k++) {
        const u = .96 - k / (count - 1) * 1.5, an = k * 2.399, w = Math.sqrt(1 - Math.min(.97, u * u)), f = Math.cos(an) * w, s = Math.sin(an) * w;
        if (f > .42 && u < (big ? .5 : .42) || f > .05 && u < -.02 || hat && u > .3) continue;
        const r = big ? 1.18 : .99, size = big ? .34 : .25 + k % 3 * .03;
        blob(f * r - .08, s * r, u * r + .1, size, size, size, HAIR + k % 4, mix(hair, k % 3 ? INK : 0xffe8c8, k % 3 ? .06 : .06), 1);
      }
    }
    if (style === 'bob' || style === 'long' || style === 'wavy') {
      const n = 13;
      for (let k = 0; k < n; k++) {
        const an = Math.PI + (k / (n - 1) - .5) * 3.75, f = Math.cos(an) * .94 - .06, s = Math.sin(an) * .98, outer = Math.abs(k - 6) / 6;
        const end = style === 'bob' ? -.92 + outer * .05 : -1.75 + outer * .42 - k % 2 * .1;
        if (style === 'wavy') { let prev: V = [f, s, .1]; for (let j = 1; j <= 5; j++) { const t = j / 5, next: V = [f * (1 - t * .12), s * (1 + t * .06) + Math.sin(t * 7 + k * .6) * .09, .1 + (end - .1) * t]; lock(prev, next, .25, .24 - t * .06); prev = next; } }
        else if (style === 'bob') { lock([f, s, .1], [f, s * 1.05, end + .2], .26, .25); lock([f, s * 1.05, end + .2], [f * .84 + .05, s * .9, end], .25, .14); }
        else lock([f, s, .1], [f * .92 - .04, s * .88, end], .26, .15);
      }
    }
    if (style === 'ponytail') {
      const sway = pose.sway * .25;
      blob(-.92, 0, .52, .17, .22, .22, HAT, 0xb8584c, 0);
      for (const s of [-.12, 0, .12]) { lock([-1.0, s, .52], [-1.36, s * 1.6 + sway * .5, .16], .2, .27); lock([-1.36, s * 1.6 + sway * .5, .16], [-1.28, s * 1.2 + sway, -.95], .27, .1); }
    }
    if (style === 'bun') { blob(-.66, 0, hat ? .2 : .98, .42, .42, .38, HAIR + 1, (f, s, u) => Math.sin(Math.atan2(s, f) * 3 + u * 7) > .7 ? mix(hair, INK, .22) : hair, 1); }
    if (style === 'braids') for (const s of [-1, 1]) for (let k = 0; k < 8; k++) {
      const t = k / 7; blob(-.35 + t * .62, s * (.95 - t * .12), -.28 - t * 1.15, .17 - t * .05, .19 - t * .05, .17, HAIR + k % 2, k === 7 ? 0xb8584c : k % 2 ? mix(hair, INK, .14) : hair, 1);
    }
  }

  // ---- головной убор ----
  const cloth = hex(PALETTES.hatColor[look.hatColor]);
  if (look.hat === 'cap' || look.hat === 'capBack') {
    const way = look.hat === 'cap' ? 1 : -1;
    blob(-.04, 0, .1, 1.16, cheek + .17, 1.17, HAT, (f, s, u) => u < .34 - f * way * .06 ? -1 : u > .97 ? mix(cloth, INK, .3) : Math.abs(s) < .035 && u > .4 || Math.abs(Math.abs(s) - .55) < .03 ? mix(cloth, INK, .2) : way * f > .62 && Math.hypot(s, u - .62) < .16 ? 0xf0e4cc : way < 0 && f > .5 && Math.abs(s) < .3 && u < .56 && u > .4 ? hair : cloth);
    pen.solid(place(way * 1.12, 0, .42), .62 * R, .74 * R, .09 * R, HAT + 1, (_f, _s, u) => u < 0 ? mix(cloth, INK, .35) : mix(cloth, INK, .08), 0, F, S, T);
  }
  if (look.hat === 'beanie') {
    blob(-.06, 0, .16, 1.14, cheek + .16, 1.22, HAT, (f, s, u) => u < .2 ? -1 : Math.sin(Math.atan2(s, f) * 16) > .55 ? mix(cloth, INK, .16) : cloth);
    for (let k = 0; k < 30; k++) { const an = k / 30 * Math.PI * 2; blob(Math.cos(an) * 1.06 - .05, Math.sin(an) * (cheek + .09), .4, .14, .14, .19, HAT + 1, k % 2 ? mix(cloth, 0xffffff, .12) : mix(cloth, INK, .06)); }
    blob(-.16, 0, 1.42, .24, .24, .22, HAT + 2, mix(cloth, 0xffffff, .55));
  }
  if (look.hat === 'bucket') {
    blob(-.04, 0, .14, 1.14, cheek + .16, 1.12, HAT, (f, s, u) => u < .3 ? -1 : u < .42 ? mix(cloth, INK, .3) : u > .86 ? mix(cloth, 0xffffff, .1) : Math.abs(Math.sin(Math.atan2(s, f) * 2)) < .05 ? mix(cloth, INK, .2) : cloth);
    for (let ring = 0; ring < 3; ring++) for (let k = 0; k < 40; k++) { const an = k / 40 * Math.PI * 2, r = 1.1 + ring * .09; blob(Math.cos(an) * r - .04, Math.sin(an) * (r - .02), .44 - ring * .12, .15, .15, .07, HAT + 1, ring === 2 ? mix(cloth, INK, .2) : cloth); }
  }
  if (look.hat === 'headband') for (let k = 0; k < 44; k++) { const an = k / 44 * Math.PI * 2; blob(Math.cos(an) * 1.1 - .05, Math.sin(an) * (cheek + .1), .46 + Math.cos(an) * .08, .09, .09, .13, HAT + 1, k % 11 === 0 ? mix(cloth, 0xffffff, .5) : cloth); }
  if (look.hat === 'headphones') {
    let prev: V | null = null;
    for (let k = 0; k <= 14; k++) { const an = (k / 14 - .5) * Math.PI * .98, p: V = [-.05, Math.sin(an) * (cheek + .2), Math.cos(an) * 1.3 - .06]; if (prev) pen.bone(place(...prev), place(...p), R * .09, R * .09, HAT, 0x3a3841, 3); prev = p; }
    for (const s of [-1, 1]) { blob(-.02, s * (cheek + .14), -.1, .3, .17, .34, HAT + 1, 0x35333c, 3); blob(-.02, s * (cheek + .24), -.1, .22, .13, .26, HAT + 1, cloth, 3); }
  }
}
