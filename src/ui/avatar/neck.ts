export type PixelRect = { x: number; y: number; w: number; h: number };
/** Последняя полоса кожи по оси лица. Руки сбоку и одежда не меняют точку воротника. */
export function findNeck(pixels: Uint8ClampedArray, width: number, box: PixelRect, center: number) {
  const radius = Math.max(2, Math.round(box.h * .055));
  let bottom = box.y + box.h * .34, started = false, gap = 0, neckX = center;
  for (let y = Math.floor(box.y + box.h * .17); y < box.y + box.h * .46; y++) {
    let count = 0, sum = 0;
    for (let x = Math.round(center - radius); x <= center + radius; x++) {
      const i = (y * width + x) * 4;
      if (pixels[i + 3]! > 110 && pixels[i]! > 170 && pixels[i + 1]! > 100 && pixels[i + 2]! > 65 && pixels[i]! - pixels[i + 1]! > 28 && pixels[i + 1]! - pixels[i + 2]! > 10) { count++; sum += x; }
    }
    if (count >= 2) { started = true; bottom = y + 1; neckX = sum / count; gap = 0; }
    else if (started && ++gap > Math.max(2, box.h * .014)) break;
  }
  return { x: neckX, y: bottom };
}
