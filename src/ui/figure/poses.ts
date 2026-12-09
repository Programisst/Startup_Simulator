// Позы фигуры — только числа (углы суставов), поэтому любую можно плавно перевести в любую другую.
export interface Limb { swing: number; bend: number; out: number; /** Плечо приподнято */ lift: number }
export interface FigurePose {
  /** Высота таза. NaN нельзя: для стоящего считается по ногам, чтобы подошва касалась пола. */
  hip: number;
  /** 1 — таз держат ноги, 0 — таз на высоте hip (кресло, кровать) */
  grounded: number;
  lean: number; tilt: number;
  nod: number; turn: number; breath: number;
  legL: Limb; legR: Limb; armL: Limb; armR: Limb;
  cup: number; phone: number; eyes: number; brow: number; toe: number; sway: number;
}
const limb = (swing = 0, bend = 0, out = 0, lift = 0): Limb => ({ swing, bend, out, lift });
const blendLimb = (x: Limb, y: Limb, t: number): Limb => ({ swing: x.swing + (y.swing - x.swing) * t, bend: x.bend + (y.bend - x.bend) * t, out: x.out + (y.out - x.out) * t, lift: x.lift + (y.lift - x.lift) * t });
const ease = (t: number) => { const x = Math.max(0, Math.min(1, t)); return x * x * (3 - 2 * x); };
const base = (): FigurePose => ({
  hip: 20, grounded: 1, lean: 0, tilt: 0, nod: 0, turn: 0, breath: 0,
  legL: limb(0, 0, .1), legR: limb(0, 0, .1), armL: limb(.04, .16, .2), armR: limb(.04, .16, .2), cup: 0, phone: 0, eyes: 1, brow: 0, toe: 0, sway: 0,
});
/** Моргание раз в несколько секунд, неравномерно. */
const blink = (time: number) => { const t = time % 4.3; return t < .13 || (t > 2.9 && t < 3.02 && time % 8.6 > 4.3) ? 0 : 1; };

/** Плавное включение жеста: 0 → 1 → 0 за время от from до to. */
const gesture = (t: number, from: number, to: number, soft = .6) => ease((t - from) / soft) * (1 - ease((t - to + soft) / soft));

export function idlePose(time: number): FigurePose {
  const p = base(), slow = Math.sin(time * 1.9);
  p.breath = slow; p.eyes = blink(time);
  p.armL.swing += slow * .03; p.armR.swing -= slow * .03;
  // Переминается с ноги на ногу, оглядывается, достаёт телефон, потягивается.
  const t = time % 38, shift = Math.sin(time * .42);
  p.tilt = shift * .012; p.legL.out += Math.max(0, shift) * .05; p.legR.out += Math.max(0, -shift) * .05;
  p.turn = gesture(t, 5, 9) * Math.sin((t - 5) / 4 * Math.PI * 2) * .6;
  const phone = gesture(t, 13, 20);
  p.armR = blendLimb(p.armR, limb(.55, 1.5 + Math.sin(time * 5) * .03, -.08), phone); p.nod += phone * .24; p.phone = phone > .6 ? 1 : 0;
  const stretch = gesture(t, 26, 29.4, .9);
  p.armL = blendLimb(p.armL, limb(2.75, .35, .25, 1), stretch); p.armR = blendLimb(p.armR, limb(2.75, .35, .25, 1), stretch);
  p.lean -= stretch * .1; p.nod -= stretch * .16; if (stretch > .7) p.eyes = 0;
  const think = gesture(t, 32, 36);
  p.armL = blendLimb(p.armL, limb(.75, 2.05, -.2), think); p.nod += think * .04; p.turn += think * .25; p.brow = think;
  return p;
}

/** Примерочная: стоит неподвижно и только моргает — вблизи любое дыхание на долю точки видно как дрожь. */
export function fittingPose(time: number): FigurePose {
  const p = base();
  p.eyes = blink(time);
  return p;
}
/** Поворот в примерочной идёт ступенями: между ними рисунок не меняется. */
export const fittingTurn = (turn: number) => Math.round(turn / (Math.PI / 24)) * (Math.PI / 24);

/** phase — радианы, полный шаг левой и правой = 2π; amount — сила шага (разгон и торможение). */
export function walkPose(phase: number, amount: number): FigurePose {
  const p = base(), s = Math.sin(phase);
  const leg = (angle: number): Limb => {
    const swing = Math.sin(angle), lifting = Math.max(0, Math.cos(angle));
    return limb((swing * .56 + .04) * amount, (lifting ** 1.5 * .95 + .1) * amount);
  };
  p.legL = leg(phase); p.legR = leg(phase + Math.PI);
  p.armL = limb(.04 - s * .58 * amount, .16 + (.3 - s * .18) * amount, .16);
  p.armR = limb(.04 + s * .58 * amount, .16 + (.3 + s * .18) * amount, .16);
  p.lean = .07 * amount; p.nod = Math.cos(phase * 2) * .03 * amount; p.tilt = s * .03 * amount;
  return p;
}

export const SEAT_HIP = 24;
export function sitPose(time: number, typing: boolean): FigurePose {
  const p = base();
  p.grounded = 0; p.hip = SEAT_HIP; p.eyes = blink(time);
  p.legL = limb(1.4, 1.35, .12); p.legR = limb(1.4, 1.35, .12);
  p.breath = Math.sin(time * 1.7); p.lean = typing ? .1 : -.04; p.nod = typing ? .06 + Math.sin(time * .9) * .05 : 0;
  // Пальцы перебирают клавиши: короткие паузы, будто думает.
  const busy = typing && time % 5.5 < 4.3 ? 1 : 0;
  const l = Math.max(0, Math.sin(time * 15)) * .14 * busy, r = Math.max(0, Math.sin(time * 15 + 2.2)) * .14 * busy;
  p.armL = limb(.62 + l, .78 - l, .06); p.armR = limb(.62 + r, .78 - r, .06);
  if (typing && !busy) p.turn = Math.sin((time % 5.5 - 4.3) / 1.2 * Math.PI) * .3;
  return p;
}

/** Кофе целиком: 0 — протянул руку к машине, середина — пьёт, 1 — чашка на месте. */
export function coffeePose(progress: number): FigurePose {
  const p = idlePose(0);
  p.turn = 0;
  const reach = ease(progress / .12) * (1 - ease((progress - .24) / .08)) + ease((progress - .86) / .06) * (1 - ease((progress - .94) / .06));
  const hold = ease((progress - .26) / .08) * (1 - ease((progress - .84) / .08));
  const sip = Math.max(ease((progress - .38) / .08) * (1 - ease((progress - .54) / .08)), ease((progress - .64) / .08) * (1 - ease((progress - .78) / .08)));
  p.armR = limb(.04 + reach * 1.15 + hold * .3 + sip * .55, .16 + reach * .25 + hold * 1.25 + sip * .42, .2 - hold * .2 - sip * .35);
  p.nod = -sip * .16 + reach * .08;
  p.breath = Math.sin(progress * 14);
  p.eyes = sip > .75 ? 0 : 1;
  p.cup = progress > .2 && progress < .92 ? 1 : 0;
  return p;
}

/** Высота матраса в мерах тела. */
const MATTRESS = 29;
/** Сидит на краю кровати, ноги свесил. */
export function perchPose(): FigurePose {
  const p = base();
  p.grounded = 0; p.hip = MATTRESS + 2.5; p.lean = -.06;
  p.legL = limb(1.3, 1.1, .1); p.legR = limb(1.3, 1.1, .1); p.armL = limb(-.1, .1, .34); p.armR = limb(-.1, .1, .34);
  return p;
}
/** Ноги уже на кровати, опирается на руки сзади. */
export function settlePose(): FigurePose {
  const p = perchPose();
  p.lean = -.42; p.nod = .2; p.legL = limb(1.72, .42, .05); p.legR = limb(1.62, .2, .05); p.armL = limb(-.95, .1, .25); p.armR = limb(-.95, .1, .25);
  return p;
}
/** Лежит на спине: голова на подушке, ноги вытянуты, руки вдоль тела. */
export function liePose(time: number): FigurePose {
  const p = base();
  p.grounded = 0; p.hip = MATTRESS + 3; p.lean = -Math.PI / 2;
  p.legL = limb(Math.PI / 2, .05, .05); p.legR = limb(Math.PI / 2, .05, .05);
  p.armL = limb(.05, .25, .12); p.armR = limb(.05, .25, .12); p.toe = .6;
  p.nod = .3; p.turn = -.22; p.breath = Math.sin(time * 1.2); p.eyes = 0;
  return p;
}
/** Лечь в кровать: 0 — стоит спиной к ней, 1 — спит. */
export function bedPose(stand: FigurePose, progress: number, time: number): FigurePose {
  const at = (from: number, to: number) => ease((progress - from) / (to - from));
  let p = blendPose(stand, perchPose(), at(.08, .3));
  p = blendPose(p, settlePose(), at(.32, .54));
  p = blendPose(p, liePose(time), at(.52, .76));
  p.eyes = progress > .84 ? 0 : progress > .7 ? 1 - (progress - .7) / .14 : 1;
  return p;
}

export function blendPose(a: FigurePose, b: FigurePose, amount: number): FigurePose {
  const t = Math.max(0, Math.min(1, amount)), mix = (x: number, y: number) => x + (y - x) * t;
  const limbs = (x: Limb, y: Limb): Limb => ({ swing: mix(x.swing, y.swing), bend: mix(x.bend, y.bend), out: mix(x.out, y.out), lift: mix(x.lift, y.lift) });
  return {
    hip: mix(a.hip, b.hip), grounded: mix(a.grounded, b.grounded), lean: mix(a.lean, b.lean), tilt: mix(a.tilt, b.tilt),
    nod: mix(a.nod, b.nod), turn: mix(a.turn, b.turn), breath: mix(a.breath, b.breath),
    legL: limbs(a.legL, b.legL), legR: limbs(a.legR, b.legR), armL: limbs(a.armL, b.armL), armR: limbs(a.armR, b.armR),
    cup: t < .5 ? a.cup : b.cup, phone: t < .5 ? a.phone : b.phone, eyes: mix(a.eyes, b.eyes), brow: mix(a.brow, b.brow), toe: mix(a.toe, b.toe), sway: mix(a.sway, b.sway),
  };
}
export { ease };
