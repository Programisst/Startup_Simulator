import backgroundUrl from './apartment.webp?inline';
import chairUrl from './chair.webp?inline';
import walkUrl from './walk.webp?inline';
import seatUrl from './seat.webp?inline';
import bedUrl from './bed.webp?inline';
import coffeeUrl from './coffee.webp?inline';
import sleepUrl from './sleep.webp?inline';
import workingUrl from './working.webp?inline';
import studioUrl from '../avatar/pixel-studio.webp?inline';
import { findNeck } from '../avatar/neck';
import { ACTOR_FOOT, ACTOR_PIXEL, AvatarPainter } from '../avatar/paint';
import { DEFAULT_APPEARANCE, type AvatarAppearance } from '../avatar/model';
import { SPOTS, type Point, type SideMotion } from './motion';

export const WORLD = { width: 1672, height: 941 };
export const TARGETS = {
  computer: { x: 1200, y: 370, w: 190, h: 130 },
  coffee: { x: 530, y: 325, w: 110, h: 110 },
  bed: { x: 150, y: 490, w: 320, h: 230 },
};
type Rect = { x: number; y: number; w: number; h: number };
type Frame = { rect: Rect; foot: Point; head: Point; neck: Point };
type Atlas = { image: HTMLImageElement; frames: Frame[]; scale: number };
const clamp = (value: number) => Math.max(0, Math.min(1, value));
const smooth = (value: number) => { const t = clamp(value); return t * t * (3 - 2 * t); };
const mix = (a: Point, b: Point, t: number): Point => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
const load = (url: string) => new Promise<HTMLImageElement>((resolve, reject) => {
  const image = new Image();
  image.onload = () => resolve(image);
  image.onerror = () => reject(new Error('Apartment art could not load'));
  image.src = url;
});

/** Общая точка стопы для всех кадров сохраняет положение человека при смене позы. */
function atlas(image: HTMLImageElement, columns = 4, rows = 2): Atlas {
  const canvas = document.createElement('canvas');
  canvas.width = image.width; canvas.height = image.height;
  const context = canvas.getContext('2d')!;
  context.drawImage(image, 0, 0);
  const pixels = context.getImageData(0, 0, image.width, image.height).data;
  const visible = (x: number, y: number) => pixels[(y * image.width + x) * 4 + 3]! >= 96;
  const frames: Frame[] = [];
  let registration: Point | undefined;
  for (let index = 0; index < columns * rows; index++) {
    const left = Math.round(index % columns * image.width / columns);
    const top = Math.round(Math.floor(index / columns) * image.height / rows);
    const right = Math.round((index % columns + 1) * image.width / columns);
    const bottom = Math.round((Math.floor(index / columns) + 1) * image.height / rows);
    let x0 = right, y0 = bottom, x1 = left, y1 = top;
    for (let y = top; y < bottom; y++) {
      for (let x = left; x < right; x++) {
        if (!visible(x, y)) continue;
        x0 = Math.min(x0, x); y0 = Math.min(y0, y);
        x1 = Math.max(x1, x); y1 = Math.max(y1, y);
      }
    }
    let headLeft = right, headRight = left;
    for (let y = y0; y < Math.min(y1, y0 + 80); y++) {
      for (let x = x0; x <= x1; x++) if (visible(x, y)) { headLeft = Math.min(headLeft, x); headRight = Math.max(headRight, x); }
    }
    if (!registration) {
      let footLeft = right, footRight = left;
      for (let y = Math.max(y0, y1 - 16); y <= y1; y++) {
        for (let x = x0; x <= x1; x++) if (visible(x, y)) { footLeft = Math.min(footLeft, x); footRight = Math.max(footRight, x); }
      }
      registration = { x: (footLeft + footRight) / 2 - left, y: y1 - top };
    }
    const rect = { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
    const neck = findNeck(pixels, image.width, rect, (headLeft + headRight) / 2);
    frames.push({ neck, rect: { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 }, foot: { x: left + registration.x, y: top + registration.y }, head: { x: neck.x, y: y0 + (neck.y - y0) * .43 } });
  }
  return { image, frames, scale: 300 / frames[0]!.rect.h };
}

/** Короткий переход между рисунками сглаживает смену фазы, сохраняя большую часть кадра чёткой. */
function drawSequence(context: CanvasRenderingContext2D, art: Atlas, frame: number, point: Point, facing = 1, anchor: 'foot' | 'head' = 'foot', opacity = 1, painter?: AvatarPainter, appearance: AvatarAppearance = DEFAULT_APPEARANCE, headView = 0) {
  const base = Math.max(0, Math.min(7, Math.floor(frame)));
  const next = (base + 1) % 8;
  const fraction = smooth(((frame - base) - .65) / .35);
  context.save();
  context.translate(Math.round(point.x), Math.round(point.y));
  context.scale(facing, 1);
  for (const [index, alpha] of [[base, 1 - fraction], [next, fraction]]) {
    if (!alpha) continue;
    const sprite = art.frames[index!]!;
    const box = sprite.rect, origin = sprite[anchor];
    context.globalAlpha = opacity * alpha!;
    if (painter) {
      const actor = painter.actor(art.image, appearance, { rect: box, foot: sprite.foot, neck: sprite.neck, scale: art.scale }, headView);
      const anchorX = ACTOR_FOOT.x + (origin.x - sprite.foot.x) * art.scale / ACTOR_PIXEL, anchorY = ACTOR_FOOT.y + (origin.y - sprite.foot.y) * art.scale / ACTOR_PIXEL;
      context.drawImage(actor, -anchorX * ACTOR_PIXEL, -anchorY * ACTOR_PIXEL, actor.width * ACTOR_PIXEL, actor.height * ACTOR_PIXEL);
    } else {
      context.drawImage(art.image, box.x, box.y, box.w, box.h, (box.x - origin.x) * art.scale, (box.y - origin.y) * art.scale, box.w * art.scale, box.h * art.scale);
    }
  }
  context.restore();
}

function paintBed(context: CanvasRenderingContext2D, image: CanvasImageSource, opacity: number) {
  context.save();
  context.globalAlpha = opacity;
  context.beginPath(); context.rect(0, 430, 505, 340); context.clip();
  context.drawImage(image, 0, 0, WORLD.width, WORLD.height);
  context.restore();
}

function coffeeFrame(progress: number): number {
  if (progress < .2) return 3 + progress / .2;
  if (progress < .45) return 4 + (progress - .2) / .25 * 2;
  if (progress < .65) return 6;
  if (progress < .9) return 6 - (progress - .65) / .25 * 3;
  return 3 * (1 - (progress - .9) / .1);
}

async function buildRaster() {
  const [background, chairImage, walkImage, seatImage, bedImage, coffeeImage, sleepingImage, workingImage, studioImage] = await Promise.all([
    load(backgroundUrl), load(chairUrl), load(walkUrl), load(seatUrl), load(bedUrl), load(coffeeUrl), load(sleepUrl), load(workingUrl), load(studioUrl),
  ]);
  const chair = atlas(chairImage, 1, 1);
  const chairBox = chair.frames[0]!.rect;
  const chairWidth = chairBox.w / chairBox.h * 190;
  const walk = atlas(walkImage), seat = atlas(seatImage), bed = atlas(bedImage), coffee = atlas(coffeeImage);
  const studio = atlas(studioImage, 2, 2);
  const painter = new AvatarPainter();
  await painter.prepare(DEFAULT_APPEARANCE);
  const draw = (context: CanvasRenderingContext2D, motion: SideMotion, time: number, evening: boolean, reduced: boolean, appearance: AvatarAppearance = DEFAULT_APPEARANCE) => {
    context.imageSmoothingEnabled = false;
    context.drawImage(background, 0, 0, WORLD.width, WORLD.height);
    const { pose, at, progress } = motion;
    const bedCover = pose === 'sleeping' ? 1 : pose === 'lyingDown' ? smooth((progress - .5) / .5) : 0;
    if (bedCover) {
      paintBed(context, painter.scene(sleepingImage, background, appearance, 'sleep'), bedCover);
      context.save(); context.globalAlpha = bedCover; context.translate(245, 538); context.rotate(-.17); painter.head(context, appearance, { x: 0, y: 0 }, 92, 5, true); context.restore();
    }

    const chairOut = motion.chairOut;
    const chairX = 1185 - chairWidth / 2 - chairOut * 30;
    const chairY = 480 + chairOut * 45;
    const drawChair = () => context.drawImage(chairImage, chairBox.x, chairBox.y, chairBox.w, chairBox.h, chairX, chairY, chairWidth, 190);
    drawChair();

    if (!['lyingDown', 'sleeping', 'sittingOnBed'].includes(pose)) {
      context.fillStyle = '#382c242e';
      context.beginPath(); context.ellipse(at.x, at.y + 2, 36, 7, 0, 0, Math.PI * 2); context.fill();
    }
    if (pose === 'walking' || pose === 'pullingChair' || pose === 'leavingChair') {
      drawSequence(context, walk, motion.stride / 17 % 8, at, motion.facing, 'foot', 1, painter, appearance);
    } else if (pose === 'sittingDown' || pose === 'standingUp' || pose === 'sitting') {
      const amount = pose === 'sitting' ? 1 : pose === 'sittingDown' ? progress : 1 - progress;
      drawSequence(context, seat, amount * 7, at, 1, 'foot', 1, painter, appearance);
    } else if (pose === 'sittingOnBed') {
      drawSequence(context, bed, progress * 2, at, 1, 'foot', 1, painter, appearance, 1);
    } else if (pose === 'lyingDown') {
      const seated = bed.frames[2]!;
      const fromHead = { x: SPOTS.bed.entry.x + (seated.head.x - seated.foot.x) * bed.scale, y: SPOTS.bed.entry.y + (seated.head.y - seated.foot.y) * bed.scale };
      const head = mix(fromHead, { x: 230, y: 495 }, smooth(progress));
      drawSequence(context, bed, 2 + progress * 5, head, 1, 'head', 1 - bedCover, painter, appearance, progress > .6 ? 7 : 1);
    } else if (pose === 'brewing') {
      drawSequence(context, coffee, progress < .35 ? progress / .35 * 2 : 2 + smooth((progress - .8) / .2), at, -1, 'foot', 1, painter, appearance);
    } else if (pose === 'drinking') {
      drawSequence(context, coffee, coffeeFrame(progress), at, -1, 'foot', 1, painter, appearance, progress > .45 && progress < .7 ? 4 : 0);
    } else if (pose !== 'sleeping') {
      drawSequence(context, seat, 0, at, motion.facing, 'foot', 1, painter, appearance);
    }

    // Герой подходит с ближней стороны стола: столешница и спинка не режут его торс.
    const working = pose === 'sitting' ? 1 : pose === 'sittingDown' ? smooth((progress - .72) / .28) : pose === 'standingUp' ? 1 - smooth(progress / .28) : 0;
    if (working) {
      context.save(); context.globalAlpha = working;
      context.beginPath(); context.rect(1075, 340, 490, 380); context.clip();
      context.drawImage(painter.scene(workingImage, background, appearance, 'work'), 0, 0, WORLD.width, WORLD.height);
      painter.head(context, appearance, { x: 1183, y: 461 }, 110);
      context.restore();
    }
    const cupPickedUp = (pose === 'brewing' && progress > .94) || (pose === 'drinking' && progress < .93);
    if (cupPickedUp) {
      context.fillStyle = '#252b2b';
      context.fillRect(563, 374, 41, 31);
      context.fillStyle = '#343a39'; context.fillRect(563, 401, 41, 4);
    }
    if (!reduced && pose === 'brewing' && progress > .25 && progress < .9) {
      context.save(); context.strokeStyle = '#fff9e885'; context.lineWidth = 2;
      for (let i = 0; i < 3; i++) {
        const y = 380 - (time * 20 + i * 10) % 35;
        const x = 583 + Math.sin(time * 2 + i) * 3;
        context.beginPath(); context.moveTo(x, y); context.quadraticCurveTo(x + 5, y - 7, x, y - 12); context.stroke();
      }
      context.restore();
    }
    if (evening) {
      context.fillStyle = '#14213e80'; context.fillRect(0, 0, WORLD.width, WORLD.height);
      context.save(); context.globalCompositeOperation = 'screen';
      const light = context.createRadialGradient(91, 500, 10, 91, 500, 340);
      light.addColorStop(0, '#ffb65165'); light.addColorStop(1, '#ffb65100');
      context.fillStyle = light; context.fillRect(0, 220, 470, 600); context.restore();
    }
  };
  return {
    draw,
    prepareAppearance: (appearance: AvatarAppearance) => painter.prepare(appearance),
    portrait: (context: CanvasRenderingContext2D, appearance: AvatarAppearance, neck: Point, height: number) => {
      const index = appearance.gender === 'female' ? 2 : 0, frame = studio.frames[index]!;
      const headHeight = (frame.neck.y - frame.rect.y) * studio.scale;
      const zoom = height / headHeight;
      context.save(); context.imageSmoothingEnabled = false; context.translate(neck.x, neck.y); context.scale(zoom, zoom);
      const foot = { x: (frame.foot.x - frame.neck.x) * studio.scale, y: (frame.foot.y - frame.neck.y) * studio.scale };
      drawSequence(context, studio, index, foot, 1, 'foot', 1, painter, appearance, 2); context.restore();
    },
  };
}


let sharedRaster: ReturnType<typeof buildRaster> | undefined;
export function createSideRaster() {
  sharedRaster ??= buildRaster().catch(error => { sharedRaster = undefined; throw error; });
  return sharedRaster;
}
