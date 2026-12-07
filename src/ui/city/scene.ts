import type { AvatarAppearance } from '../avatar/model';
import { FigureBuffer, renderFigure } from '../figure/figure';
import { bedPose, blendPose, coffeePose, ease, idlePose, sitPose, walkPose, type FigurePose } from '../figure/poses';
import type { Point, Pose } from '../isometric/raster';
import { drawBlanket } from './blanket';
import { BED, chairShift, CITY, COVERS, INSIDE, isBehind, onCity, SCREEN, SKYLINE } from './layout';
import { CityLife, WINDOWS } from './life';
import { cityLight } from './light';

/** Сколько точек картинки в одной мере тела. */
const CELL = 2.12;
const STRIDE = Math.PI * 2 / 15;
const TO_DESK = -Math.PI / 2, TO_COUNTER = Math.PI, IN_BED = Math.PI / 2, TO_ROOM = Math.PI / 3;
export const COFFEE_SECONDS = 4.6, LIE_SECONDS = 4.2, RISE_SECONDS = 2.6;

export interface CityFrame {
  dt: number; pose: Pose; appearance: AvatarAppearance;
  typing: boolean; sleeping: boolean; /** Время суток в минутах */ minutes: number; lamp: boolean;
  /** Не показывать основателя: ушёл по делам. */
  away?: boolean; still?: boolean;
}

const near = (from: number, to: number, speed: number, dt: number) => from + (to - from) * (1 - Math.exp(-speed * dt));
const turnTo = (from: number, to: number, speed: number, dt: number) => {
  const gap = Math.atan2(Math.sin(to - from), Math.cos(to - from));
  return from + gap * (1 - Math.exp(-speed * dt));
};

/** Движения основателя между точками расчёта: разгон шага, поворот корпуса, посадка, кофе, сон. */
export class FounderBody {
  heading = Math.PI / 4;
  private face: number | null = null;
  private last: Point | null = null;
  private walk = 0; private phase = 0; private sit = 0; private time = 0;
  private lie = 0;
  private coffee = 0;

  /** Кофе наливается, герой встаёт с кровати — в это время управление ждёт. */
  get rising(): boolean { return this.lie > 0; }
  get drinking(): number { return this.coffee ? this.coffee / COFFEE_SECONDS : 0; }
  drink() { this.coffee = .0001; this.face = TO_COUNTER; }
  lookAt(angle: number) { this.face = angle; }

  step({ dt, pose, typing, sleeping }: Pick<CityFrame, 'dt' | 'pose' | 'typing' | 'sleeping'>): { pose: FigurePose; heading: number; at: Point; sit: number; lie: number } {
    this.time += dt;
    const { at } = pose, previous = this.last ?? at;
    const dx = at.x - previous.x, dy = at.y - previous.y, moved = Math.hypot(dx, dy);
    this.last = { ...at };
    const seated = pose.kind === 'sit';
    const stepping = pose.kind === 'walk' && moved > .001 && moved < 12;
    if (stepping) { this.face = null; this.coffee = 0; }
    this.walk = near(this.walk, stepping ? 1 : 0, stepping ? 10 : 12, dt);
    this.phase += stepping ? moved * STRIDE : 0;
    this.sit = this.last === null ? +seated : near(this.sit, seated ? 1 : Math.min(1, pose.sink / 6), 9, dt);
    if (this.sit < .01) this.sit = seated ? this.sit : 0;
    this.lie = Math.max(0, Math.min(1, this.lie + (sleeping ? dt / LIE_SECONDS : -dt / RISE_SECONDS)));
    if (this.coffee) { this.coffee += dt; if (this.coffee >= COFFEE_SECONDS) this.coffee = 0; }

    const wanted = this.lie > 0 ? (this.lie < .32 ? 0 : IN_BED) : seated || pose.sink > 0 ? TO_DESK : this.coffee && this.drinking > .27 && this.drinking < .84 ? TO_ROOM : stepping ? Math.atan2(dy, dx) : this.face;
    if (wanted !== null) this.heading = turnTo(this.heading, wanted, stepping ? 13 : this.lie > 0 ? 5.5 : 8, dt);

    let body = blendPose(idlePose(this.time), walkPose(this.phase, 1), this.walk);
    if (this.coffee) body = blendPose(body, coffeePose(this.coffee / COFFEE_SECONDS), Math.min(1, this.coffee / .3, (COFFEE_SECONDS - this.coffee) / .3) > .5 ? 1 : 0);
    if (this.sit > 0) body = blendPose(body, sitPose(this.time, typing), ease(this.sit));
    let place = onCity(at);
    if (this.sit > 0) place = { x: place.x - 2 * ease(this.sit), y: place.y - 11 * ease(this.sit) };
    if (this.lie > 0) {
      body = bedPose(body, this.lie, this.time);
      const edge = onCity(BED.edge), bed = onCity(BED.hip), sits = ease((this.lie - .06) / .24), inside = ease((this.lie - .32) / .26);
      const start = { x: place.x + (edge.x - place.x) * sits, y: place.y + (edge.y - place.y) * sits };
      place = { x: start.x + (bed.x - start.x) * inside, y: start.y + (bed.y - start.y) * inside };
    }
    return { pose: body, heading: this.heading, at: place, sit: this.sit, lie: this.lie };
  }
}

const image = async (load: () => Promise<{ default: string }>) => {
  const img = new Image();
  img.src = (await load()).default;
  await img.decode();
  return img;
};
const outline = (shape: readonly number[]) => {
  const path = new Path2D();
  for (let i = 0; i < shape.length; i += 2) path.lineTo(shape[i]!, shape[i + 1]!);
  path.closePath();
  return path;
};

export async function createCity(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext('2d')!;
  canvas.width = CITY.width; canvas.height = CITY.height;
  const [back, chair, street, lights] = await Promise.all([
    image(() => import('./city.webp?inline')), image(() => import('./chair.webp?inline')),
    image(() => import('./street.webp?inline')), image(() => import('./lights.webp?inline')),
  ]);
  const body = new FounderBody(), life = new CityLife(back, street);
  const buffer = new FigureBuffer(260, 270, 130, 196, CELL);
  const sprite = document.createElement('canvas');
  sprite.width = buffer.width; sprite.height = buffer.height;
  const spriteContext = sprite.getContext('2d')!;
  const shapes = COVERS.map(({ shape }) => outline(shape)), inside = outline(INSIDE), skyline = SKYLINE.map(outline);
  // Огни далёкого города в окне: каждый загорается в своё время.
  const sparks = Array.from({ length: 30 }, (_, i) => ({ x: i % 2 ? 1275 + (i * 47 % 125) : 1180 + (i * 31 % 76), y: i % 2 ? 388 + (i * 29 % 43) : 303 + (i * 17 % 19), on: .35 + (i * 13 % 50) / 100 }));
  let time = 0, typed = 0;

  function person(look: AvatarAppearance, pose: FigurePose, heading: number, at: Point, shadow: number) {
    if (shadow > 0) {
      ctx.fillStyle = `rgba(52,34,48,${.26 * shadow})`;
      ctx.beginPath(); ctx.ellipse(at.x, at.y + 1, 25, 10, 0, 0, 7); ctx.fill();
    }
    const spot = renderFigure(buffer, look, pose, heading);
    spriteContext.putImageData(new ImageData(buffer.rgba, buffer.width, buffer.height), 0, 0);
    ctx.drawImage(sprite, Math.round(at.x - buffer.ox), Math.round(at.y - buffer.oy));
    return { x: at.x + spot.head.x * CELL, y: at.y + spot.head.y * CELL };
  }

  const inks = ['#7fc7d9', '#e7b877', '#b5d18a', '#d79ac0', '#8f98ad'];
  function drawScreen(typing: boolean, dt: number) {
    if (!typing) return;
    typed += dt * 16;
    ctx.save();
    ctx.transform(1, .5, 0, 1, SCREEN.x, SCREEN.y);
    ctx.fillStyle = '#1d2230'; ctx.fillRect(0, 0, SCREEN.width, SCREEN.height);
    ctx.fillStyle = '#272e40'; ctx.fillRect(0, 0, 14, SCREEN.height);
    const row = Math.floor(typed / 24), rows = 10;
    for (let r = 0; r < rows; r++) {
      const line = row - rows + 1 + r;
      if (line < 0) continue;
      let seed = (line * 7919) % 101, x = 18 + [0, 5, 10, 10, 5][line % 5]!;
      const end = r === rows - 1 ? x + (typed % 24) * 2 : 999;
      for (let k = 0; k < 4 && x < 70; k++) {
        const w = Math.min(5 + (seed % 5) * 3, 74 - x, end - x);
        if (w <= 0) break;
        ctx.fillStyle = inks[(seed + k) % inks.length]!; ctx.fillRect(x, 4 + r * 4.5, w, 2);
        x += w + 3; seed = (seed * 31 + 17) % 101;
      }
    }
    ctx.restore();
  }

  function glow(x: number, y: number, r: number, color: string, power: number) {
    if (power <= .01) return;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(${color},${power})`); g.addColorStop(.45, `rgba(${color},${power * .35})`); g.addColorStop(1, `rgba(${color},0)`);
    ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  const css = (c: readonly number[]) => `rgb(${c.map(Math.round).join(',')})`;
  /** Свет времени суток: улица темнеет, в квартире при лампе остаётся тепло. */
  function drawLight(minutes: number, lamp: boolean, typing: boolean) {
    const { tint, dark, glow: sun, glowColor } = cityLight(minutes);
    const warm = lamp ? Math.min(1, dark * 1.1) : 0, room = tint.map((c, i) => c + ([226, 186, 150][i]! - c) * warm * .72);
    ctx.globalCompositeOperation = 'multiply';
    ctx.save(); const outside = new Path2D(); outside.rect(0, 0, CITY.width, CITY.height); outside.addPath(inside);
    ctx.clip(outside, 'evenodd'); ctx.fillStyle = css(tint); ctx.fillRect(0, 0, CITY.width, CITY.height); ctx.restore();
    ctx.fillStyle = css(room); ctx.fill(inside);
    // Город в окне темнеет, даже когда в комнате горит лампа.
    if (warm > 0) for (const pane of skyline) { ctx.fillStyle = css(tint.map((c, i) => Math.min(255, c / room[i]! * 255))); ctx.fill(pane); }
    ctx.globalCompositeOperation = 'source-over';
    if (sun > .01) {
      ctx.globalCompositeOperation = 'soft-light'; ctx.globalAlpha = sun;
      const morning = minutes % 1440 < 720, g = morning ? ctx.createLinearGradient(1672, 0, 500, 941) : ctx.createLinearGradient(0, 100, 1300, 800);
      g.addColorStop(0, css(glowColor)); g.addColorStop(.7, `rgba(${glowColor.map(Math.round).join(',')},.1)`); g.addColorStop(1, 'rgba(90,60,120,.35)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, CITY.width, CITY.height);
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    }
    if (dark > .02) {
      // Соседи включают свет не все разом: у каждого окна свой час.
      const hour = minutes / 60 % 24, late = hour < 12 ? hour + 24 : hour;
      ctx.globalAlpha = dark; ctx.save();
      const rest = new Path2D(); rest.rect(0, 0, CITY.width, CITY.height);
      WINDOWS.forEach(w => rest.rect(w.x - 34, w.y - 46, w.w + 66, w.h + 110)); ctx.clip(rest, 'evenodd'); ctx.drawImage(lights, 0, 0); ctx.restore();
      ctx.globalCompositeOperation = 'source-over';
      WINDOWS.forEach((w, i) => {
        const on = ease((dark - .15 - i * 37 % 10 * .05) * 5) * (1 - .9 * ease((late - 22.6 - i * 53 % 10 * .42) * 4));
        if (on <= .01) return;
        ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = on * Math.min(1, dark * 1.4);
        ctx.save(); ctx.clip(outline([w.x - 1, w.y, w.x + w.w + 1, w.y + w.w * w.slope, w.x + w.w + 1, w.y + w.w * w.slope + w.h + 10, w.x - 1, w.y + w.h + 10])); ctx.drawImage(lights, 0, 0); ctx.restore();
        ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'screen';
        const tv = i % 4 === 1, flick = tv ? .7 + Math.sin(time * 7 + i) * Math.sin(time * 3.3) * .3 : 1;
        glow(w.x + w.w / 2, w.y + w.h * .6, 92, tv ? '130,170,255' : '255,178,96', .28 * on * dark * flick);
      });
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'screen';
      const flicker = 1 + Math.sin(time * 2.3) * .03, lamps = ease((dark - .3) * 4);
      glow(432, 618, 170, '255,180,92', .5 * lamps * flicker); glow(432, 850, 190, '255,180,100', .28 * lamps);
      glow(160, 395, 190, '255,176,92', .5 * dark);
      for (const [x, y, r] of [[134, 362, 20], [219, 394, 20], [432, 618, 26]] as const) glow(x, y, r, '255,236,180', .95 * dark);
      for (let k = 0; k < 3 && lamps > .5; k++) { ctx.fillStyle = 'rgba(255,240,200,.8)'; ctx.fillRect(Math.round(432 + Math.sin(time * (2.1 + k) + k * 2) * 26), Math.round(616 + Math.cos(time * (2.7 + k * .6) + k) * 20), 3, 3); }
      for (const s of sparks) if (dark > s.on) { ctx.fillStyle = `rgba(255,214,130,${.85 * Math.min(1, (dark - s.on) * 4)})`; ctx.fillRect(s.x, s.y, 2, 3); }
      if (typing) glow(1195, 420, 230, '120,170,255', .42 * dark);
      ctx.globalCompositeOperation = 'source-over';
    }
    if (lamp) {
      ctx.globalCompositeOperation = 'soft-light'; glow(650, 370, 560, '255,206,130', .3 + dark * .35);
      ctx.globalCompositeOperation = 'screen'; glow(595, 312, 330, '255,180,96', .1 + dark * .16);
      ctx.globalCompositeOperation = 'source-over';
    }
  }

  return {
    body,
    /** Где сейчас макушка основателя — над ней мысли и суммы. */
    head: { x: 0, y: 0 } as Point,
    feet: { x: 0, y: 0 } as Point,
    draw(frame: CityFrame) {
      const { dt, pose, lamp, typing, away, minutes } = frame, { dark } = cityLight(minutes);
      time += dt;
      ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
      ctx.drawImage(back, 0, 0);
      if (!frame.still) life.step(dt, dark);
      life.draw(ctx, dark);
      drawScreen(typing, dt);

      const founder = body.step(frame);
      if (body.drinking > .2 && body.drinking < .92) {
        // Чашку взяли — в кофемашине её больше нет.
        ctx.fillStyle = '#34373c';
        ctx.beginPath(); ctx.moveTo(833, 234); ctx.lineTo(846, 231); ctx.lineTo(862, 238); ctx.lineTo(865, 250); ctx.lineTo(850, 260); ctx.lineTo(834, 253); ctx.fill();
      }
      const shift = chairShift(pose.chair - 3 * ease(founder.sit)), chairAt = { x: 1030 + shift.x, y: 456 + shift.y };
      const whole = () => ctx.drawImage(chair, 0, 0, 120, 124, chairAt.x, chairAt.y, 120, 124);
      const rest = () => ctx.drawImage(chair, 120, 0, 120, 124, chairAt.x, chairAt.y, 120, 124);
      const chairFloor = { x: 104, y: 44 + pose.chair };
      const sitting = founder.sit > .5 || pose.kind === 'sit';
      const ahead = pose.at.x + pose.at.y > chairFloor.x + chairFloor.y;
      if (sitting || ahead || founder.lie > 0) whole();
      // Одеяло откидывается, пока герой садится, и натягивается, когда он уже лёг.
      const { lie } = founder, folded = .52 * ease((lie - .03) / .24) * (1 - ease((lie - .78) / .2)), tucked = ease((lie - .74) / .2);
      if (lie > 0 && lie <= .5) drawBlanket(ctx, folded, 0, time);
      else if (lie > .5) drawBlanket(ctx, .55, 0, time);
      if (!away) {
        this.head = person(frame.appearance, founder.pose, founder.heading, founder.at, Math.max(0, 1 - lie * 8) * (1 - founder.sit));
        this.feet = founder.at;
      }
      if (lie > .5) drawBlanket(ctx, folded, tucked, time, false);
      if (sitting) rest(); else if (!ahead && lie <= 0) whole();
      if (lie <= 0 && !away) COVERS.forEach((cover, i) => {
        if (!isBehind(pose.at, cover) || sitting || pose.sink > 0) return;
        ctx.save(); ctx.clip(shapes[i]!); ctx.drawImage(back, 0, 0);
        if (i === 1) { drawScreen(typing, 0); }
        ctx.restore();
      });

      if (body.drinking > 0 && body.drinking < .5) for (let k = 0; k < 4; k++) {
        const t = (time * .6 + k / 4) % 1;
        ctx.fillStyle = `rgba(255,248,236,${.5 * (1 - t) * Math.min(1, t * 5)})`;
        const s = 4 + Math.round(t * 3) * 2;
        ctx.fillRect(Math.round(846 + Math.sin(t * 7 + k * 2) * 5), Math.round(232 - t * 46), s, s);
      }
      drawLight(minutes, lamp, typing);
      if (lie >= 1) for (let k = 0; k < 3; k++) {
        const t = (time * .4 + k / 3) % 1;
        ctx.fillStyle = `rgba(250,244,230,${Math.min(1, t * 4) * (1 - t)})`;
        ctx.font = `700 ${14 + t * 14}px Rubik, sans-serif`;
        ctx.fillText('z', 762 + t * 34 + Math.sin(t * 6) * 5, 318 - t * 62);
      }
    },
  };
}
export type City = Awaited<ReturnType<typeof createCity>>;
export { TO_COUNTER, TO_DESK };
