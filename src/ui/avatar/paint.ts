import headsUrl from './pixel-heads.webp?inline';
import { PALETTES, type AvatarAppearance } from './model';
import { HEAD_COLORS, headInk, headPalette, tint, type HeadInk } from './pixelPalette';

type RGB = [number, number, number];
type Rect = { x: number; y: number; w: number; h: number };
type Point = { x: number; y: number };
const W = 96, H = 88, NECK = { x: 48, y: 80 }, CROWN = 8;
export const ACTOR_PIXEL = 1.5;
export const ACTOR_FOOT = { x: 128, y: 232 };
type HeadFrame = { ink: HeadInk[]; raw: Uint8ClampedArray; eyes: Rect[] };
let source: Promise<HeadFrame[]> | undefined;
const rgb = (hex: string): RGB => [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];
const skinPixel = (r: number, g: number, b: number) => r > 165 && g > 110 && b > 75 && r - g > 25 && g - b > 10;
const clothPixel = (r: number, g: number, b: number) => r > 70 && g > 65 && b > 50 && r >= g && r - g < 55 && g - b > -5 && r - b < 110;
const pantsPixel = (r: number, g: number, b: number) => b > r * 1.12 && b > g * .98 && r < 110 && g < 130 && Math.max(r, g, b) > 65;
function recolor(pixels: Uint8ClampedArray, index: number, target: RGB, base: RGB) {
  for (let channel = 0; channel < 3; channel++) pixels[index + channel] = Math.min(255, pixels[index + channel]! * target[channel]! / base[channel]!);
}
function copy(image: CanvasImageSource & { width: number; height: number }) {
  const canvas = document.createElement('canvas'); canvas.width = image.width; canvas.height = image.height;
  canvas.getContext('2d')!.drawImage(image, 0, 0); return canvas;
}
function loadHeads(): Promise<HeadFrame[]> {
  source ??= new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image(); image.onload = () => resolve(image); image.onerror = reject; image.src = headsUrl;
  }).then(image => {
    const original = copy(image), p = original.getContext('2d')!.getImageData(0, 0, image.width, image.height).data;
    const frames: HeadFrame[] = [];
    for (let frame = 0; frame < 16; frame++) {
      const left = Math.round(frame % 4 * image.width / 4), top = Math.round(Math.floor(frame / 4) * image.height / 4), right = Math.round((frame % 4 + 1) * image.width / 4), bottom = Math.round((Math.floor(frame / 4) + 1) * image.height / 4);
      let x0 = right, x1 = left, y0 = bottom, skinBottom = top;
      for (let y = top; y < bottom; y++) for (let x = left; x < right; x++) {
        const i = (y * image.width + x) * 4, ink = headInk(p[i]!, p[i + 1]!, p[i + 2]!, p[i + 3]!);
        if (ink === 'transparent') continue;
        x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y);
        if (ink.startsWith('skin')) skinBottom = Math.max(skinBottom, y);
      }
      let sum = 0, count = 0;
      for (let y = skinBottom - 3; y <= skinBottom; y++) for (let x = x0; x <= x1; x++) {
        const i = (y * image.width + x) * 4;
        if (headInk(p[i]!, p[i + 1]!, p[i + 2]!, p[i + 3]!).startsWith('skin')) { sum += x; count++; }
      }
      const neckX = count ? sum / count : (x0 + x1) / 2;
      const factor = (NECK.y - CROWN) / (skinBottom + 1 - y0);
      const canvas = document.createElement('canvas'); canvas.width = W; canvas.height = H;
      const ctx = canvas.getContext('2d')!; ctx.imageSmoothingEnabled = false;
      ctx.drawImage(image, left, top, right - left, bottom - top, NECK.x + (left - neckX) * factor, NECK.y + (top - skinBottom - 1) * factor, (right - left) * factor, (bottom - top) * factor);
      const data = ctx.getImageData(0, 0, W, H).data, ink: HeadInk[] = [];
      for (let i = 0; i < W * H; i++) {
        const at = i * 4; let color = headInk(data[at]!, data[at + 1]!, data[at + 2]!, data[at + 3]!);
        if (color !== 'transparent' && color !== 'outline' && i % W >= 40 && i % W <= 56 && Math.floor(i / W) >= 74) color = 'skinShadow';
        ink.push(color);
      }
      // Глаз — тёмный остров внутри кожи, контур головы остаётся контуром.
      const visited = new Set<number>(), eyes: Rect[] = [];
      for (let y = 32; y < 64; y++) for (let x = 16; x < 84; x++) {
        const at = y * W + x;
        if (visited.has(at) || ink[at] !== 'outline') continue;
        let skinLeft = false, skinRight = false;
        for (let d = 1; d <= 8; d++) { skinLeft ||= ink[at - d]?.startsWith('skin') ?? false; skinRight ||= ink[at + d]?.startsWith('skin') ?? false; }
        if (!skinLeft || !skinRight) continue;
        const queue = [at]; let a = x, b = y, c = x, d = y;
        while (queue.length) {
          const i = queue.pop()!; if (visited.has(i) || ink[i] !== 'outline') continue;
          const px = i % W, py = Math.floor(i / W); if (px < 16 || px >= 84 || py < 32 || py >= 64) continue;
          visited.add(i); a = Math.min(a, px); c = Math.max(c, px); b = Math.min(b, py); d = Math.max(d, py);
          queue.push(i - 1, i + 1, i - W, i + W);
        }
        if (c - a < 10 && d - b < 18) eyes.push({ x: a, y: b, w: c - a + 1, h: d - b + 1 });
      }
      frames.push({ ink, raw: data, eyes });
    }
    return frames;
  }).catch(error => { source = undefined; throw error; });
  return source;
}
type Palette = { skin: RGB; hair: RGB; eyes: RGB; shirt: RGB; pants: RGB };
const paletteOf = (a: AvatarAppearance): Palette => ({ skin: rgb(PALETTES.skin[a.skin]), hair: rgb(PALETTES.hairColor[a.hairColor]), eyes: rgb(PALETTES.eyes[a.eyes]), shirt: rgb(PALETTES.shirt[a.shirt]), pants: rgb(PALETTES.pants[a.pants]) });
export type ActorFrame = { rect: Rect; foot: Point; neck: Point; scale: number };
/** Голова и тело собираются в одном низком разрешении, затем увеличиваются одним рисунком. */
export class AvatarPainter {
  private heads: HeadFrame[] = [];
  private headPainted = new Map<string, HTMLCanvasElement>();
  private actors = new WeakMap<HTMLImageElement, { key: string; frames: Map<string, HTMLCanvasElement> }>();
  private bodies = new WeakMap<HTMLImageElement, { key: string; canvas: HTMLCanvasElement }>();
  private scenes = new WeakMap<HTMLImageElement, { key: string; canvas: HTMLCanvasElement }>();
  async prepare(_appearance: AvatarAppearance) { this.heads = await loadHeads(); }
  private headCanvas(a: AvatarAppearance, front: boolean, sleeping: boolean) {
    const key = JSON.stringify([a.gender, a.hair, a.hairColor, a.skin, a.eyes, a.face, a.beard, a.glasses, front, sleeping]);
    const cached = this.headPainted.get(key); if (cached) return cached;
    const slot = (a.gender === 'female' ? 8 : 0) + ['short', 'curls', 'bob', 'long'].indexOf(a.hair) * 2 + (front ? 0 : 1), frame = this.heads[slot];
    if (!frame) return null;
    const canvas = document.createElement('canvas'); canvas.width = W; canvas.height = H;
    const ctx = canvas.getContext('2d')!, palette = headPalette(a);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      let color = frame.ink[y * W + x]!; if (color === 'transparent') continue;
      let thinEdge = false;
      // Внешний контур такой же толщины, как у тела: внутренний тёмный ряд заменяется материалом.
      if (color === 'outline') {
        let touchesAir = false, nearAir = false; let material: Exclude<HeadInk, 'transparent' | 'outline'> | undefined;
        for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) {
          const near = frame.ink[(y + dy) * W + x + dx];
          if (near === 'transparent') { nearAir = true; if (Math.abs(dx) <= 1 && Math.abs(dy) <= 1) touchesAir = true; }
          if (Math.abs(dx) <= 1 && Math.abs(dy) <= 1 && near && near !== 'outline' && near !== 'transparent') material = near;
        }
        if (nearAir && !touchesAir && material) { color = material; thinEdge = true; }
      }
      const beard = color.startsWith('skin') && y >= 64 && y < 74 && (front ? x >= 32 && x <= 64 : x >= 52 && x <= 72);
      if (beard && a.beard !== 'none' && (a.beard === 'beard' || (x + y) % 5 === 0)) ctx.fillStyle = palette.hairDark;
      else {
        const i = (y * W + x) * 4, base = HEAD_COLORS[color];
        const light = thinEdge ? 1 : Math.max(.88, Math.min(1.12, (frame.raw[i]! + frame.raw[i + 1]! + frame.raw[i + 2]!) / (base[0] + base[1] + base[2])));
        ctx.fillStyle = tint(palette[color], light);
      }
      ctx.fillRect(x, y, 1, 1);
    }
    for (const eye of frame.eyes) {
      ctx.fillStyle = palette.skin; ctx.fillRect(eye.x - 1, eye.y - 1, eye.w + 2, eye.h + 2);
      ctx.fillStyle = sleeping ? palette.outline : tint(PALETTES.eyes[a.eyes], .6);
      if (sleeping) ctx.fillRect(eye.x - 1, eye.y + Math.floor(eye.h / 2), eye.w + 2, 2);
      else ctx.fillRect(eye.x + Math.floor(eye.w * .15), eye.y, Math.max(2, Math.round(eye.w * .7)), eye.h);
      if (!sleeping && a.glasses !== 'none') {
        ctx.strokeStyle = '#343136'; ctx.lineWidth = 2;
        const x = eye.x - 4, y = eye.y - 3, w = eye.w + 8, h = eye.h + 6;
        if (a.glasses === 'square') ctx.strokeRect(x, y, w, h);
        else { ctx.beginPath(); ctx.moveTo(x + 1, y); ctx.lineTo(x + w - 1, y); ctx.lineTo(x + w, y + 1); ctx.lineTo(x + w, y + h - 1); ctx.lineTo(x + w - 1, y + h); ctx.lineTo(x + 1, y + h); ctx.lineTo(x, y + h - 1); ctx.lineTo(x, y + 1); ctx.closePath(); ctx.stroke(); }
      }
    }
    if (!sleeping && a.glasses !== 'none' && frame.eyes.length === 2) {
      const [left, right] = [...frame.eyes].sort((a, b) => a.x - b.x); ctx.fillStyle = '#343136'; ctx.fillRect(left!.x + left!.w + 1, left!.y + 1, right!.x - left!.x - left!.w - 2, 1);
    }
    if (this.headPainted.size > 64) this.headPainted.clear(); this.headPainted.set(key, canvas); return canvas;
  }
  head(context: CanvasRenderingContext2D, a: AvatarAppearance, neck: Point, height: number, frame = 0, sleeping = false) {
    const art = this.headCanvas(a, frame === 2 || frame >= 5, sleeping); if (!art) return;
    const scale = height / (NECK.y - CROWN), width = a.face === 'round' ? 1.05 : a.face === 'defined' ? .95 : 1;
    context.save(); context.imageSmoothingEnabled = false;
    context.translate(Math.round(neck.x), Math.round(neck.y));
    if (frame === 1) context.scale(-1, 1);
    context.drawImage(art, -NECK.x * scale * width, -NECK.y * scale, W * scale * width, H * scale); context.restore();
  }
  actor(image: HTMLImageElement, a: AvatarAppearance, geometry: ActorFrame, view = 0) {
    const key = JSON.stringify([a, view]), frameKey = JSON.stringify(geometry);
    let cache = this.actors.get(image); if (cache?.key !== key) { cache = { key, frames: new Map() }; this.actors.set(image, cache); }
    const hit = cache.frames.get(frameKey); if (hit) return hit;
    const canvas = document.createElement('canvas'); canvas.width = 256; canvas.height = 256;
    const ctx = canvas.getContext('2d')!; ctx.imageSmoothingEnabled = false;
    const { rect, foot, neck, scale } = geometry, unit = scale / ACTOR_PIXEL;
    const left = ACTOR_FOOT.x + (rect.x - foot.x) * unit, top = ACTOR_FOOT.y + (rect.y - foot.y) * unit;
    ctx.drawImage(this.body(image, a), rect.x, rect.y, rect.w, rect.h, left, top, rect.w * unit, rect.h * unit);
    const nx = Math.round(ACTOR_FOOT.x + (neck.x - foot.x) * unit), ny = Math.round(ACTOR_FOOT.y + (neck.y - foot.y) * unit), h = (neck.y - rect.y) * unit;
    const x0 = Math.floor(nx - h * .8), x1 = Math.ceil(nx + h * .8);
    ctx.clearRect(x0, Math.floor(top) - 2, x1 - x0, ny - Math.floor(top) + 3);
    this.head(ctx, a, { x: nx, y: ny + 1 }, h, view);
    cache.frames.set(frameKey, canvas); return canvas;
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
      if (garment && skinPixel(r, g, b)) recolor(p, i, colors.skin, [246, 185, 153]);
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
      if (hand && skinPixel(r, g, b)) recolor(p, i, colors.skin, [246, 185, 153]);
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
