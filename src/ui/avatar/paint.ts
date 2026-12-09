import headsUrl from './pixel-heads.webp?inline';
import { PALETTES, type AvatarAppearance } from './model';
import { HEAD_COLORS, headInk, headPalette, tint, type HeadInk } from './pixelPalette';

type Rect = { x: number; y: number; w: number; h: number };
type Point = { x: number; y: number };
const W = 96, H = 88, NECK = { x: 48, y: 80 }, CROWN = 8;
type HeadFrame = { ink: HeadInk[]; raw: Uint8ClampedArray; eyes: Rect[] };
let source: Promise<HeadFrame[]> | undefined;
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
/** Индексные пиксельные головы для общего скелета персонажа. */
export class AvatarPainter {
  private heads: HeadFrame[] = [];
  private headPainted = new Map<string, HTMLCanvasElement>();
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
      else { ctx.fillStyle=palette.outline;ctx.fillRect(eye.x+Math.floor(eye.w*.15),eye.y,Math.max(2,Math.round(eye.w*.7)),eye.h);ctx.fillStyle=PALETTES.eyes[a.eyes];ctx.fillRect(eye.x+Math.floor(eye.w*.3),eye.y+Math.floor(eye.h*.45),Math.max(1,Math.round(eye.w*.4)),2); }
      if (!sleeping && a.glasses !== 'none') {
        ctx.strokeStyle = '#343136'; ctx.lineWidth = 2;
        const x = eye.x - 4, y = eye.y - 3, w = eye.w + 8, h = eye.h + 6;
        if (a.glasses === 'square') ctx.strokeRect(x, y, w, h);
        else { const r=Math.min(w,h)*.3;ctx.beginPath();ctx.moveTo(x+r,y);ctx.lineTo(x+w-r,y);ctx.lineTo(x+w,y+r);ctx.lineTo(x+w,y+h-r);ctx.lineTo(x+w-r,y+h);ctx.lineTo(x+r,y+h);ctx.lineTo(x,y+h-r);ctx.lineTo(x,y+r);ctx.closePath();ctx.stroke(); }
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
}
