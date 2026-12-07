import type { GameState } from '../../core';

export const PALETTES = {
  hairColor: { chestnut: '#845337', black: '#353333', brunette: '#54382d', walnut: '#6b4530', honey: '#b5824a', blond: '#cba36a', platinum: '#e6d8b4', red: '#a65835', copper: '#c4703c', silver: '#b7b2aa', white: '#e8e4dc', rose: '#c9798a', violet: '#7b6aa3', azure: '#5b8fae', mint: '#6fae93' },
  skin: { porcelain: '#f8dfcd', light: '#edc2a1', peach: '#f3cdb0', warm: '#d9a780', honey: '#cb9468', tan: '#bd875f', olive: '#b08a60', brown: '#946443', umber: '#7d5238', deep: '#68452f', ebony: '#4e3427' },
  eyes: { brown: '#604132', dark: '#34272a', hazel: '#8a744c', amber: '#a8742f', green: '#4d7560', emerald: '#2f8a68', blue: '#5d859e', sky: '#4f9ad0', gray: '#8b9093', violet: '#7a63a5' },
  shirt: { cream: '#e9dfcb', white: '#f4f1ea', sand: '#cdb48c', mustard: '#d9a441', terracotta: '#b87357', coral: '#d9776a', red: '#a8413f', pink: '#dba3ab', plum: '#826279', lavender: '#a298c4', blue: '#647e9c', sky: '#8db4cf', navy: '#3c4a6b', teal: '#52786b', mint: '#9cc4ac', olive: '#7a7d52', graphite: '#515458', black: '#34333a' },
  layer: { denim: '#587396', navy: '#37435f', graphite: '#4b4e55', black: '#33323a', camel: '#b48858', brown: '#7a543d', forest: '#446353', olive: '#6e7050', wine: '#7b3f4c', mustard: '#cc9638', cream: '#e0d3bb', lilac: '#9088b4' },
  pants: { navy: '#3e465f', denim: '#5a7396', sky: '#8aa4bd', charcoal: '#44464a', black: '#302f36', olive: '#60634e', sand: '#a28f72', brown: '#6f5140', wine: '#6e3d48', cream: '#d8cbb4' },
  shoesColor: { white: '#f0ece3', cream: '#dccbaa', brown: '#7a4f35', black: '#34313a', red: '#b8483f', blue: '#4d77a8', green: '#5b8a6a', yellow: '#dfae43' },
  hatColor: { navy: '#3b4468', black: '#35333b', red: '#b04a43', mustard: '#d19f42', forest: '#4b6b57', plum: '#7a5878', cream: '#e3d8c2', orange: '#d27b45' },
  accessoryColor: { red: '#b8483f', navy: '#3f4d78', forest: '#4a7058', mustard: '#d6a543', plum: '#80597e', brown: '#8a5d3d', black: '#35333b', cream: '#e8dcc4' },
} as const;
const colors = <K extends keyof typeof PALETTES>(key: K) => Object.keys(PALETTES[key]) as (keyof typeof PALETTES[K] & string)[];

export const AVATAR_OPTIONS = {
  gender: ['male', 'female'],
  body: ['regular', 'slim', 'strong', 'soft'],
  height: ['regular', 'short', 'tall'],
  skin: colors('skin'),
  face: ['soft', 'round', 'defined', 'square'],
  eyes: colors('eyes'),
  eyeShape: ['round', 'almond', 'sleepy', 'wide'],
  brows: ['soft', 'straight', 'thick', 'arched'],
  nose: ['small', 'straight', 'strong'],
  mouth: ['calm', 'smile', 'grin', 'smirk'],
  mark: ['none', 'freckles', 'mole', 'blush', 'scar'],
  hair: ['short', 'side', 'quiff', 'messy', 'buzz', 'undercut', 'mohawk', 'curls', 'afro', 'pixie', 'bob', 'wavy', 'long', 'ponytail', 'bun', 'braids', 'bald'],
  hairColor: colors('hairColor'),
  beard: ['none', 'stubble', 'mustache', 'goatee', 'beard', 'full'],
  top: ['sweatshirt', 'tee', 'tank', 'polo', 'longsleeve', 'shirt', 'turtleneck', 'sweater', 'hoodie', 'zip', 'cardigan', 'jacket', 'denim', 'leather', 'puffer', 'blazer', 'coat', 'vest', 'dress'],
  shirt: colors('shirt'),
  layer: colors('layer'),
  pattern: ['plain', 'stripe', 'wide', 'check', 'dots', 'block', 'half', 'bolt', 'heart', 'star', 'code', 'rocket'],
  bottom: ['trousers', 'jeans', 'ripped', 'cargo', 'joggers', 'track', 'wide', 'leggings', 'shorts', 'skirt', 'midi'],
  pants: colors('pants'),
  shoes: ['sneakers', 'runners', 'hightops', 'boots', 'loafers', 'sandals', 'slippers', 'socks'],
  shoesColor: colors('shoesColor'),
  glasses: ['none', 'round', 'square', 'shades', 'aviator'],
  hat: ['none', 'cap', 'capBack', 'beanie', 'bucket', 'headband', 'headphones'],
  hatColor: colors('hatColor'),
  neck: ['none', 'chain', 'pendant', 'tie', 'bowtie', 'scarf', 'badge'],
  wrist: ['none', 'watch', 'smart', 'bracelet', 'beads'],
  ears: ['none', 'studs', 'hoops', 'airpods'],
  bag: ['none', 'backpack', 'crossbody', 'waist'],
  accessoryColor: colors('accessoryColor'),
} as const;
type Field = keyof typeof AVATAR_OPTIONS;
export type AvatarAppearance = { [K in Field]: typeof AVATAR_OPTIONS[K][number] };
export const AVATAR_FIELDS = Object.keys(AVATAR_OPTIONS) as Field[];
/** Внешность принадлежит интерфейсу. Состояние сохраняется целиком, ядро это поле не использует. */
export type PlayerGame = GameState & { appearance?: AvatarAppearance };
export const DEFAULT_APPEARANCE: AvatarAppearance = {
  gender: 'male', body: 'regular', height: 'regular', skin: 'light', face: 'soft', eyes: 'brown', eyeShape: 'round', brows: 'soft', nose: 'small', mouth: 'smile', mark: 'none',
  hair: 'short', hairColor: 'chestnut', beard: 'none', top: 'sweatshirt', shirt: 'cream', layer: 'denim', pattern: 'plain', bottom: 'trousers', pants: 'navy', shoes: 'sneakers', shoesColor: 'white',
  glasses: 'none', hat: 'none', hatColor: 'navy', neck: 'none', wrist: 'none', ears: 'none', bag: 'none', accessoryColor: 'red',
};

/** Настройки старых партий дополняются исходными; рубашка с воротником раньше считалась рисунком ткани. */
export function normalizeAppearance(value: unknown): AvatarAppearance {
  const source: Record<string, unknown> = value && typeof value === 'object' ? { ...value } : {};
  if (source.pattern === 'collar') { source.pattern = 'plain'; source.top ??= 'shirt'; }
  const pick = (field: Field) => {
    const list = AVATAR_OPTIONS[field] as readonly string[], given = source[field];
    return typeof given === 'string' && list.includes(given) ? given : DEFAULT_APPEARANCE[field];
  };
  return Object.fromEntries(AVATAR_FIELDS.map(field => [field, pick(field)])) as AvatarAppearance;
}

export function appearanceOf(game: GameState | null): AvatarAppearance {
  return normalizeAppearance((game as PlayerGame | null)?.appearance);
}

/** Меняя облик, не оставляем чужую причёску, если игрок её ещё не выбирал. */
export function withChoice(look: AvatarAppearance, field: Field, value: string): AvatarAppearance {
  const next = { ...look, [field]: value } as AvatarAppearance;
  if (field === 'gender' && value !== look.gender) {
    if (value === 'female') { if (look.hair === 'short') next.hair = 'wavy'; next.beard = 'none'; }
    else if (look.hair === 'wavy') next.hair = 'short';
  }
  return next;
}
/** Верх из двух слоёв: снизу футболка или рубашка, сверху вещь своего цвета. */
export const LAYERED: readonly string[] = ['zip', 'cardigan', 'jacket', 'denim', 'leather', 'puffer', 'blazer', 'coat', 'vest'];
/** Какие настройки сейчас на что-то влияют: цвет шапки без шапки не показываем. */
export function fieldMatters(field: Field, look: AvatarAppearance): boolean {
  if (field === 'layer') return LAYERED.includes(look.top);
  if (field === 'bottom') return look.top !== 'dress';
  if (field === 'hatColor') return look.hat !== 'none';
  if (field === 'accessoryColor') return ['tie', 'bowtie', 'scarf', 'badge', 'pendant'].includes(look.neck) || look.bag !== 'none' || look.wrist !== 'none';
  if (field === 'hairColor') return look.hair !== 'bald' || look.beard !== 'none';
  return true;
}

/** Случайный, но похожий на живого человека: редкие вещи выпадают редко. */
export function randomAppearance(random: () => number = Math.random): AvatarAppearance {
  const any = <T>(list: readonly T[]): T => list[Math.floor(random() * list.length)]!;
  const look = Object.fromEntries(AVATAR_FIELDS.map(field => [field, any(AVATAR_OPTIONS[field] as readonly string[])])) as AvatarAppearance;
  const woman = look.gender === 'female';
  const natural = ['chestnut', 'black', 'brunette', 'walnut', 'honey', 'blond', 'red', 'copper', 'silver'] as const;
  if (random() < .8) look.hairColor = any(natural);
  look.hair = woman ? any(['pixie', 'curls', 'afro', 'bob', 'wavy', 'long', 'ponytail', 'bun', 'braids'] as const) : any(['short', 'side', 'quiff', 'messy', 'buzz', 'undercut', 'curls', 'afro', 'bun', random() < .3 ? 'mohawk' : 'short', random() < .4 ? 'bald' : 'side'] as const);
  if (woman || random() < .5) look.beard = 'none';
  if (!woman && (look.bottom === 'skirt' || look.bottom === 'midi' || look.bottom === 'leggings')) look.bottom = 'jeans';
  if (!woman && look.top === 'dress') look.top = 'hoodie';
  if (random() < .6) look.glasses = 'none';
  if (random() < .65) look.hat = 'none';
  for (const field of ['neck', 'wrist', 'ears', 'bag'] as const) if (random() < .6) look[field] = 'none';
  if (random() < .6) look.mark = 'none';
  if (random() < .5) look.pattern = 'plain';
  return look;
}
