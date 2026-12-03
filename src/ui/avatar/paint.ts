import maleShort from './male_short.webp?inline';
import maleCurls from './male_curls.webp?inline';
import maleBob from './male_bob.webp?inline';
import maleLong from './male_long.webp?inline';
import femaleShort from './female_short.webp?inline';
import femaleCurls from './female_curls.webp?inline';
import femaleBob from './female_bob.webp?inline';
import femaleLong from './female_long.webp?inline';
import { PALETTES, type AvatarAppearance } from './model';

const URLS = { male: { short: maleShort, curls: maleCurls, bob: maleBob, long: maleLong }, female: { short: femaleShort, curls: femaleCurls, bob: femaleBob, long: femaleLong } };
type RGB = [number, number, number];
type Rect = { x: number; y: number; w: number; h: number };
type HeadSource = { canvas: HTMLCanvasElement; frames: Rect[]; necks: { x: number; y: number }[]; skinMask: Uint8ClampedArray };
const headSources = new Map<string, Promise<HeadSource>>();
const rgb = (hex: string): RGB => [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];
const skinPixel = (r: number, g: number, b: number) => r > 165 && g > 110 && b > 75 && r - g > 25 && g - b > 10;
const clothPixel = (r: number, g: number, b: number) => r > 70 && g > 65 && b > 50 && r >= g && r - g < 55 && g - b > -5 && r - b < 110;
const pantsPixel = (r: number, g: number, b: number) => b > r * 1.12 && b > g * .98 && r < 110 && g < 130 && Math.max(r, g, b) > 65;
function recolor(pixels: Uint8ClampedArray, index: number, target: RGB, base: RGB) {
  for (let channel = 0; channel < 3; channel++) pixels[index + channel] = Math.min(255, pixels[index + channel]! * target[channel]! / base[channel]!);
}
function copy(image: CanvasImageSource & { width: number; height: number }) {
  const canvas = document.createElement('canvas'); canvas.width = image.width; canvas.height = image.height;
  canvas.getContext('2d')!.drawImage(image, 0, 0);
  return canvas;
}

function loadHeads(appearance: AvatarAppearance): Promise<HeadSource> {
  const key = appearance.gender + appearance.hair;
  let pending = headSources.get(key);
  if (!pending) {
    pending = new Promise((resolve, reject) => {
      const image = new Image();
      image.onload = () => {
        const canvas = copy(image), context = canvas.getContext('2d')!;
        const data = context.getImageData(0, 0, canvas.width, canvas.height), pixels = data.data;
        // Ненатуральная цветная кайма генерации не попадает в игровой рисунок.
        for (let i = 0; i < pixels.length; i += 4) {
          if ((pixels[i]! > 200 && pixels[i + 1]! < 85 && pixels[i + 2]! < 85) || (pixels[i]! > 220 && pixels[i + 1]! > 175 && pixels[i + 2]! < 65)) pixels[i + 3] = 0;
        }
        context.putImageData(data, 0, 0);
        const frames: Rect[] = [], necks: { x: number; y: number }[] = [];
        for (let frame = 0; frame < 8; frame++) {
          const left = Math.round(frame % 4 * canvas.width / 4), top = Math.round(Math.floor(frame / 4) * canvas.height / 2);
          const right = Math.round((frame % 4 + 1) * canvas.width / 4), bottom = Math.round((Math.floor(frame / 4) + 1) * canvas.height / 2);
          let x0 = right, x1 = left, y0 = bottom, y1 = top;
          for (let y = top; y < bottom; y++) for (let x = left; x < right; x++) {
            if (pixels[(y * canvas.width + x) * 4 + 3]! < 96) continue;
            x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
          }
          frames.push({ x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 });
          necks.push({ x: (left + right) / 2, y: top + (bottom - top) * .9 });
        }
        // Геометрическая маска отделяет лицо от волос целой формой, а не пятнами цвета.
        const mask = document.createElement('canvas'); mask.width = canvas.width; mask.height = canvas.height;
        const mc = mask.getContext('2d')!;
        for (let frame = 0; frame < 8; frame++) {
          if (frame === 3) continue;
          const box = frames[frame]!;
          mc.save(); mc.translate(box.x, box.y); mc.scale(box.w, box.h); mc.fillStyle = '#fff';
          const front = frame === 2 || frame >= 5;
          let shape: Path2D;
          if (front) {
            const hairline = appearance.hair === 'short' || appearance.hair === 'curls' ? 'M.23 .43 Q.25 .32 .38 .36 Q.45 .41 .55 .33 Q.62 .4 .76 .38' : 'M.23 .43 Q.5 .38 .65 .2 Q.8 .28 .83 .5';
            shape = new Path2D(hairline + ' Q.89 .5 .87 .63 Q.85 .72 .78 .71 Q.78 .85 .63 .92 L.8 1 L.25 1 L.46 .92 Q.31 .86 .28 .73 Q.17 .73 .17 .61 Q.16 .51 .27 .53Z');
          } else {
            shape = new Path2D('M.65 .33 Q.73 .4 .88 .44 L.9 .52 Q.89 .56 .98 .61 L.92 .64 Q.91 .69 .94 .72 Q.94 .79 .85 .83 L.71 .87 L.7 1 L.46 1 L.5 .76 Q.36 .73 .38 .61 Q.39 .5 .52 .57 Q.58 .45 .65 .33Z');
          }
          mc.fill(shape); mc.restore();
        }
        const soft = document.createElement('canvas'); soft.width = canvas.width; soft.height = canvas.height;
        const sc = soft.getContext('2d')!; sc.filter = 'blur(3px)'; sc.drawImage(mask, 0, 0);
        resolve({ canvas, frames, necks, skinMask: sc.getImageData(0, 0, canvas.width, canvas.height).data });
      };
      image.onerror = () => reject(new Error('Avatar art could not load'));
      image.src = URLS[appearance.gender][appearance.hair];
    });
    headSources.set(key, pending);
  }
  return pending;
}

type Palette = { skin: RGB; hair: RGB; eyes: RGB; shirt: RGB; pants: RGB };
const paletteOf = (a: AvatarAppearance): Palette => ({ skin: rgb(PALETTES.skin[a.skin]), hair: rgb(PALETTES.hairColor[a.hairColor]), eyes: rgb(PALETTES.eyes[a.eyes]), shirt: rgb(PALETTES.shirt[a.shirt]), pants: rgb(PALETTES.pants[a.pants]) });

/** Один художник лица и одна палитра используются сценой, редактором, работой и сном. */
export class AvatarPainter {
  private heads = new Map<string, HeadSource>();
  private headPainted = new Map<string, { key: string; canvas: HTMLCanvasElement }>();
  private bodies = new WeakMap<HTMLImageElement, { key: string; canvas: HTMLCanvasElement }>();
  private scenes = new WeakMap<HTMLImageElement, { key: string; canvas: HTMLCanvasElement }>();

  async prepare(appearance: AvatarAppearance) {
    const source = await loadHeads(appearance);
    this.heads.set(appearance.gender + appearance.hair, source);
  }

  private coloredHeads(a: AvatarAppearance) {
    const sourceKey = a.gender + a.hair, source = this.heads.get(sourceKey);
    if (!source) return null;
    const key = [a.hairColor, a.skin, a.eyes, a.beard].join('/');
    const cached = this.headPainted.get(sourceKey);
    if (cached?.key === key) return { source, canvas: cached.canvas };
    const canvas = copy(source.canvas), context = canvas.getContext('2d')!, data = context.getImageData(0, 0, canvas.width, canvas.height);
    const pixels = data.data, colors = paletteOf(a);
    for (let frame = 0; frame < 8; frame++) {
      const box = source.frames[frame]!, neck = source.necks[frame]!;
      const faceHeight = neck.y - box.y;
      for (let y = box.y; y < box.y + box.h; y++) for (let x = box.x; x < box.x + box.w; x++) {
        const index = (y * canvas.width + x) * 4;
        if (pixels[index + 3]! < 40) continue;
        const r = pixels[index]!, g = pixels[index + 1]!, b = pixels[index + 2]!;
        const nx = (x - box.x) / box.w, ny = (y - box.y) / faceHeight;
        const front = frame === 2 || frame >= 5;
        const eyeRegion = frame !== 3 && frame !== 5 && frame !== 6 && ny > .48 && ny < .68 && (front ? nx > .25 && nx < .76 : nx > .65 && nx < .94);
        const edgeSkin = Math.max(0, Math.min(1, (g / Math.max(1, r) - .68) / .1)) * Math.max(0, Math.min(1, (r - 160) / 45));
        const skinWeight = Math.max(source.skinMask[index + 3]! / 255, edgeSkin);
        if (eyeRegion && r > 45 && r < 140 && g > 25 && g < 110 && b < 100) recolor(pixels, index, colors.eyes, [105, 74, 49]);
        else {
          const hairBase = [132, 86, 57], skinBase = [237, 194, 161];
          for (let c = 0; c < 3; c++) {
            const ratio = colors.skin[c]! / skinBase[c]! * skinWeight + colors.hair[c]! / hairBase[c]! * (1 - skinWeight);
            pixels[index + c] = Math.min(255, pixels[index + c]! * ratio);
          }
          const jaw = ny > .73 && ny < .94 && (front ? nx > .33 && nx < .75 : nx > .68 && nx < .94);
          if (a.beard !== 'none' && jaw && skinWeight > .65 && (a.beard === 'beard' || (x + y) % 3 === 0)) {
            for (let c = 0; c < 3; c++) pixels[index + c] = pixels[index + c]! * .4 + colors.hair[c]! * .6;
          }
        }
      }
    }
    context.putImageData(data, 0, 0);
    this.headPainted.set(sourceKey, { key, canvas });
    return { source, canvas };
  }

  head(context: CanvasRenderingContext2D, a: AvatarAppearance, neck: { x: number; y: number }, height: number, frame = 0, sleeping = false) {
    const art = this.coloredHeads(a);
    if (!art) return;
    const box = art.source.frames[frame]!, origin = art.source.necks[frame]!;
    const scale = height / (origin.y - box.y);
    const width = a.face === 'round' ? 1.07 : a.face === 'defined' ? .94 : 1;
    context.save(); context.translate(neck.x, neck.y); context.scale(width, 1);
    context.imageSmoothingEnabled = true;
    context.drawImage(art.canvas, box.x, box.y, box.w, box.h, (box.x - origin.x) * scale, (box.y - origin.y) * scale, box.w * scale, box.h * scale);
    if (!sleeping && a.glasses !== 'none' && frame !== 3) {
      context.strokeStyle = '#363c3c'; context.lineWidth = Math.max(1.2, height * .013);
      const top = -height, h = height * .075, w = height * .12;
      const front = frame === 2 || frame === 7;
      const centers = front ? [-height * .17, height * .13] : [height * .24];
      for (const x of centers) {
        context.beginPath();
        if (a.glasses === 'round') context.ellipse(x, top + height * .59, w, h, 0, 0, Math.PI * 2);
        else context.roundRect(x - w, top + height * .59 - h, w * 2, h * 2, height * .02);
        context.stroke();
      }
      context.beginPath(); context.moveTo(-height * .05, top + height * .59); context.lineTo(height * .04, top + height * .59); context.stroke();
    }
    context.restore();
  }

  body(image: HTMLImageElement, a: AvatarAppearance): HTMLCanvasElement {
    const key = [a.skin, a.shirt, a.pants, a.pattern].join('/'), cached = this.bodies.get(image);
    if (cached?.key === key) return cached.canvas;
    const canvas = copy(image), context = canvas.getContext('2d')!, data = context.getImageData(0, 0, canvas.width, canvas.height);
    const colors = paletteOf(a), p = data.data;
    for (let i = 0; i < p.length; i += 4) {
      if (p[i + 3]! < 40) continue;
      const r = p[i]!, g = p[i + 1]!, b = p[i + 2]!;
      const localY = Math.floor(i / 4 / canvas.width) % (canvas.height / 2);
      const garment = localY < canvas.height / 2 * .7;
      if (garment && skinPixel(r, g, b)) recolor(p, i, colors.skin, [237, 194, 161]);
      else if (garment && clothPixel(r, g, b)) {
        recolor(p, i, colors.shirt, [233, 223, 203]);
        const y = Math.floor(i / 4 / canvas.width);
        if (a.pattern === 'stripe' && y % 25 < 5) for (let c = 0; c < 3; c++) p[i + c] = p[i + c]! * .75;
        if (a.pattern === 'collar' && y % Math.round(canvas.height / 2) < canvas.height * .28) for (let c = 0; c < 3; c++) p[i + c] = Math.min(255, p[i + c]! * 1.12);
      } else if (pantsPixel(r, g, b)) recolor(p, i, colors.pants, [62, 70, 95]);
    }
    context.putImageData(data, 0, 0); this.bodies.set(image, { key, canvas }); return canvas;
  }

  scene(image: HTMLImageElement, background: HTMLImageElement, a: AvatarAppearance, kind: 'sleep' | 'work') {
    const key = [a.skin, a.shirt, a.pants, a.pattern].join('/'), cached = this.scenes.get(image);
    if (cached?.key === key) return cached.canvas;
    const canvas = copy(image), context = canvas.getContext('2d')!, data = context.getImageData(0, 0, canvas.width, canvas.height);
    const p = data.data, colors = paletteOf(a);
    const sleevePath = new Path2D();
    sleevePath.moveTo(212, 549); sleevePath.lineTo(239, 535); sleevePath.lineTo(273, 530); sleevePath.lineTo(304, 536); sleevePath.lineTo(328, 548); sleevePath.quadraticCurveTo(340, 564, 316, 575); sleevePath.lineTo(304, 568); sleevePath.lineTo(302, 551); sleevePath.lineTo(256, 549); sleevePath.closePath();
    const region = kind === 'sleep' ? { x: 180, y: 525, w: 155, h: 75 } : { x: 1140, y: 440, w: 180, h: 240 };
    for (let y = region.y; y < region.y + region.h; y++) for (let x = region.x; x < region.x + region.w; x++) {
      const i = (y * canvas.width + x) * 4, r = p[i]!, g = p[i + 1]!, b = p[i + 2]!;
      const sleeve = kind === 'sleep' ? context.isPointInPath(sleevePath, x, y) : y < 540 && x < 1275;
      const hand = kind === 'sleep' ? x > 259 && x < 310 && y > 550 && y < 593 : x > 1210 && y > 480 && y < 515;
      if (hand && skinPixel(r, g, b)) recolor(p, i, colors.skin, [237, 194, 161]);
      else if (sleeve && clothPixel(r, g, b)) {
        recolor(p, i, colors.shirt, [233, 223, 203]);
        if (a.pattern === 'stripe' && y % 16 < 3) for (let c = 0; c < 3; c++) p[i + c] = p[i + c]! * .75;
      } else if (kind === 'work' && y > 535 && pantsPixel(r, g, b)) recolor(p, i, colors.pants, [62, 70, 95]);
    }
    context.putImageData(data, 0, 0);
    const head = kind === 'sleep' ? { x: 181, y: 445, w: 111, h: 92 } : { x: 1128, y: 347, w: 111, h: 113 };
    context.save(); context.beginPath(); context.ellipse(head.x + head.w / 2, head.y + head.h / 2, head.w / 2, head.h / 2, 0, 0, Math.PI * 2); context.clip();
    if (kind === 'sleep') context.drawImage(image, 340, head.y, 60, head.h, head.x, head.y, head.w, head.h);
    else context.drawImage(background, head.x, head.y, head.w, head.h, head.x, head.y, head.w, head.h); context.restore();
    this.scenes.set(image, { key, canvas }); return canvas;
  }
}
