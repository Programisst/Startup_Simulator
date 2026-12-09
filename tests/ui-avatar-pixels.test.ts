import { expect, it } from 'vitest';
import { headInk, headPalette } from '../src/ui/avatar/pixelPalette';
import { DEFAULT_APPEARANCE, PALETTES } from '../src/ui/avatar/model';

it('пиксельная палитра различает лицо, волосы и контур без геометрических масок', () => {
  expect(headInk(246, 185, 153, 255)).toBe('skin');
  expect(headInk(126, 78, 63, 255)).toBe('hair');
  expect(headInk(39, 27, 29, 255)).toBe('outline');
  expect(headInk(255, 0, 0, 4)).toBe('transparent');
  expect(headInk(255, 0, 0, 255)).toBe('transparent');
});

it('серебристые волосы не меняют выбранную кожу и контур', () => {
  const dark = headPalette({ ...DEFAULT_APPEARANCE, skin: 'deep', hairColor: 'silver' });
  const red = headPalette({ ...DEFAULT_APPEARANCE, skin: 'deep', hairColor: 'red' });
  expect(dark.skin).toBe(PALETTES.skin.deep);
  expect(dark.hair).toBe(PALETTES.hairColor.silver);
  expect(red.skin).toBe(dark.skin);
  expect(red.outline).toBe(dark.outline);
  expect(red.hair).not.toBe(dark.hair);
  expect(dark.skinLight).not.toBe('#ffffff');
});

it('шея берётся из кадра, а руки и светлый воротник не удлиняют её', async () => {
  const { findNeck } = await import('../src/ui/avatar/neck');
  const width = 24, pixels = new Uint8ClampedArray(width * 60 * 4);
  const fill = (x0: number, x1: number, y0: number, y1: number, color: number[]) => {
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) pixels.set(color, (y * width + x) * 4);
  };
  fill(7, 17, 13, 20, [246, 185, 153, 255]);
  fill(10, 14, 20, 24, [246, 185, 153, 255]);
  fill(7, 17, 24, 42, [233, 223, 203, 255]);
  fill(2, 5, 28, 40, [246, 185, 153, 255]);
  fill(19, 22, 28, 40, [246, 185, 153, 255]);
  expect(findNeck(pixels, width, { x: 0, y: 0, w: 24, h: 60 }, 12)).toEqual({ x: 11.5, y: 24 });
});
