import type { GameState } from '../../core';

export const AVATAR_OPTIONS = {
  gender: ['male', 'female'],
  hair: ['short', 'curls', 'bob', 'long'],
  hairColor: ['chestnut', 'black', 'blond', 'red', 'silver', 'rose'],
  skin: ['porcelain', 'light', 'warm', 'tan', 'brown', 'deep'],
  eyes: ['brown', 'hazel', 'green', 'blue', 'gray'],
  shirt: ['cream', 'teal', 'blue', 'terracotta', 'plum', 'graphite'],
  pants: ['navy', 'charcoal', 'olive', 'sand'],
  pattern: ['plain', 'stripe', 'collar'],
  face: ['soft', 'round', 'defined'],
  beard: ['none', 'stubble', 'beard'],
  glasses: ['none', 'round', 'square'],
} as const;
export type AvatarAppearance = { [K in keyof typeof AVATAR_OPTIONS]: typeof AVATAR_OPTIONS[K][number] };
/** Внешность принадлежит интерфейсу. Состояние сохраняется целиком, ядро это поле не использует. */
export type PlayerGame = GameState & { appearance?: AvatarAppearance };
export const DEFAULT_APPEARANCE: AvatarAppearance = {
  gender: 'male', hair: 'short', hairColor: 'chestnut', skin: 'light', eyes: 'brown', shirt: 'cream', pants: 'navy', pattern: 'plain', face: 'soft', beard: 'none', glasses: 'none',
};
export const PALETTES = {
  hairColor: { chestnut: '#845337', black: '#353333', blond: '#cba36a', red: '#a65835', silver: '#b7b2aa', rose: '#ad707c' },
  skin: { porcelain: '#f5d6c1', light: '#edc2a1', warm: '#d9a780', tan: '#bd875f', brown: '#946443', deep: '#68452f' },
  eyes: { brown: '#604132', hazel: '#8a744c', green: '#4d7560', blue: '#5d859e', gray: '#8b9093' },
  shirt: { cream: '#e9dfcb', teal: '#52786b', blue: '#647e9c', terracotta: '#b87357', plum: '#826279', graphite: '#515458' },
  pants: { navy: '#3e465f', charcoal: '#44464a', olive: '#60634e', sand: '#a28f72' },
} as const;

function choice<T extends string>(value: unknown, values: readonly T[], fallback: T): T {
  return typeof value === 'string' && values.includes(value as T) ? value as T : fallback;
}

export function normalizeAppearance(value: unknown): AvatarAppearance {
  const source = value && typeof value === 'object' ? value as Record<string, unknown> : {};
  return {
    gender: choice(source.gender, AVATAR_OPTIONS.gender, DEFAULT_APPEARANCE.gender),
    hair: choice(source.hair, AVATAR_OPTIONS.hair, DEFAULT_APPEARANCE.hair),
    hairColor: choice(source.hairColor, AVATAR_OPTIONS.hairColor, DEFAULT_APPEARANCE.hairColor),
    skin: choice(source.skin, AVATAR_OPTIONS.skin, DEFAULT_APPEARANCE.skin),
    eyes: choice(source.eyes, AVATAR_OPTIONS.eyes, DEFAULT_APPEARANCE.eyes),
    shirt: choice(source.shirt, AVATAR_OPTIONS.shirt, DEFAULT_APPEARANCE.shirt),
    pants: choice(source.pants, AVATAR_OPTIONS.pants, DEFAULT_APPEARANCE.pants),
    pattern: choice(source.pattern, AVATAR_OPTIONS.pattern, DEFAULT_APPEARANCE.pattern),
    face: choice(source.face, AVATAR_OPTIONS.face, DEFAULT_APPEARANCE.face),
    beard: choice(source.beard, AVATAR_OPTIONS.beard, DEFAULT_APPEARANCE.beard),
    glasses: choice(source.glasses, AVATAR_OPTIONS.glasses, DEFAULT_APPEARANCE.glasses),
  };
}

export function appearanceOf(game: GameState | null): AvatarAppearance {
  return normalizeAppearance((game as PlayerGame | null)?.appearance);
}
