import { PALETTES, type AvatarAppearance } from './model';
export const HEAD_COLORS = {
  outline: [39, 27, 29], hairDark: [82, 49, 42], hair: [126, 78, 63], hairLight: [166, 108, 79],
  skinShadow: [220, 150, 117], skin: [246, 185, 153], skinLight: [255, 207, 176],
} as const;
export type HeadInk = keyof typeof HEAD_COLORS | 'transparent';
const entries = Object.entries(HEAD_COLORS) as [keyof typeof HEAD_COLORS, readonly number[]][];
export function headInk(r: number, g: number, b: number, alpha: number): HeadInk {
  if (alpha < 110 || (r > 190 && g < 75 && b < 75) || (r > 220 && g > 170 && b < 65)) return 'transparent';
  let best: keyof typeof HEAD_COLORS = 'outline', distance = Infinity;
  for (const [ink, color] of entries) {
    const d = (r - color[0]!) ** 2 + (g - color[1]!) ** 2 + (b - color[2]!) ** 2;
    if (d < distance) { distance = d; best = ink; }
  }
  return best;
}
export function tint(hex: string, factor: number, white = 0): string {
  return '#' + [1, 3, 5].map(i => Math.round(Math.min(255, parseInt(hex.slice(i, i + 2), 16) * factor * (1 - white) + 255 * white)).toString(16).padStart(2, '0')).join('');
}
export function headPalette(a: AvatarAppearance): Record<Exclude<HeadInk, 'transparent'>, string> {
  const hair = PALETTES.hairColor[a.hairColor], skin = PALETTES.skin[a.skin];
  return { outline: '#342c31', hairDark: tint(hair, .65), hair, hairLight: tint(hair, 1, .17), skinShadow: tint(skin, .84), skin, skinLight: tint(skin, 1, .11) };
}
