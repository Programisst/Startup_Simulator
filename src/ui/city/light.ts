// Сутки за окном: время → свет улицы. Опорные часы, между ними плавный переход.
export type RGB = [number, number, number];
export interface CityLight {
  /** На это умножается картинка */
  tint: RGB;
  /** 0 — день, 1 — ночь: фонари, окна, вывески */
  dark: number;
  /** Низкое тёплое солнце: рассвет и закат */
  glow: number; glowColor: RGB;
}
const KEYS: [hour: number, tint: RGB, dark: number, glow: number, glowColor: RGB][] = [
  [0, [84, 92, 154], 1, 0, [255, 190, 150]],
  [4.6, [88, 96, 158], 1, 0, [255, 170, 150]],
  [6, [196, 170, 190], .5, .55, [255, 160, 130]],
  [7.4, [250, 228, 212], .08, .5, [255, 206, 150]],
  [9.5, [255, 252, 246], 0, .1, [255, 236, 200]],
  [14, [255, 255, 255], 0, 0, [255, 236, 200]],
  [16.8, [255, 246, 226], 0, .2, [255, 210, 140]],
  [18.6, [255, 218, 182], .22, .48, [255, 150, 80]],
  [19.8, [182, 150, 180], .62, .26, [255, 140, 100]],
  [21, [112, 112, 172], .95, 0, [255, 120, 110]],
  [24, [84, 92, 154], 1, 0, [255, 190, 150]],
];
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const blend = (a: RGB, b: RGB, t: number): RGB => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];

export function cityLight(minutes: number): CityLight {
  const h = (((minutes % 1440) + 1440) % 1440) / 60;
  let i = 0;
  while (i < KEYS.length - 2 && KEYS[i + 1]![0] <= h) i++;
  const a = KEYS[i]!, b = KEYS[i + 1]!, t = (h - a[0]) / (b[0] - a[0]);
  return { tint: blend(a[1], b[1], t), dark: mix(a[2], b[2], t), glow: mix(a[3], b[3], t), glowColor: blend(a[4], b[4], t) };
}

const MORNING = 8 * 60;
/** Часы города: сутки занимают ровно игровой день, а глухая ночь проходит быстрее — темно, смотреть не на что. */
export class CityClock {
  private sinceDay = 0; private hurry = 0;
  constructor(public minutes: number, private readonly daySeconds: number) {}
  /** Настал новый игровой день. Если город отстал — он плавно догоняет до утра, а на большой скорости живёт в своём темпе. */
  newDay() {
    const gap = ((MORNING - this.minutes) % 1440 + 1440) % 1440;
    if (gap > 30 && gap < 1410 && this.sinceDay > this.daySeconds * .4) this.hurry = gap;
    this.sinceDay = 0;
  }
  step(dt: number) {
    this.sinceDay += dt;
    const h = this.minutes / 60 % 24, night = h >= 23 || h < 5;
    // 18 часов дня и 6 часов ночи: ночью втрое быстрее.
    let add = dt * (20 * 60 / this.daySeconds) * (night ? 3 : 1);
    if (this.hurry > 0) { const run = Math.min(this.hurry, dt * 420); add += run; this.hurry -= run + (add - run); }
    this.minutes += add;
  }
  /** Сон: за это время проходит ночь до утра. */
  sleep(dt: number, secondsLeft: number) {
    const gap = ((MORNING - 45 - this.minutes) % 1440 + 1440) % 1440;
    if (gap < 1380) this.minutes += Math.min(gap, gap * dt / Math.max(dt, secondsLeft));
    this.hurry = 0; this.sinceDay = 0;
  }
}
