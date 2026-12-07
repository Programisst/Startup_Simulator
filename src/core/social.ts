// Свой канал о продукте: основатель (или друг) снимает ролики и выкладывает на площадки — как в жизни.
// Четыре площадки с разной механикой: короткие ролики (показывают чужим, бывает «залёт»), фото с роликами,
// длинные видео (просмотры идут неделями, зрители переходят охотнее) и канал в мессенджере (видят только свои).
// Почти все ролики набирают мало; изредка один «залетает». Подписчики приходят и уходят; часть зрителей переходит в продукт.
// Числа — только из этого кода и настроек. Описание — docs/02-economy.md, раздел 42.

import { clamp } from './formulas';
import { energyOf } from './founder';
import { createRng, nextFloat, type RngState } from './rng';
import type { GameContent, GameState, NewsItem, SocialAccount, SocialConfig, SocialFormat, SocialPlatformId, SocialPost, SocialState } from './types';

const SOCIAL_SEED_SALT = 0x50c1a1;
export const PLATFORMS: SocialPlatformId[] = ['shorts', 'photo', 'video', 'channel'];
export const FORMATS: SocialFormat[] = ['useful', 'fun', 'behind', 'promo'];
const POSTS_MAX = 40;

const emptyAccount = (on: boolean): SocialAccount => ({ on, followers: 0, views: 0, likes: 0, comments: 0, today: { followers: 0, views: 0, likes: 0, comments: 0, clicks: 0 } });

/** Состояние канала; до первого ролика его нет. Сначала включены короткие ролики и фото — с них обычно начинают. */
export function socialOf(s: GameState): SocialState {
  return (
    s.social ?? {
      rng: createRng(s.seed ^ SOCIAL_SEED_SALT),
      accounts: { shorts: emptyAccount(true), photo: emptyAccount(true), video: emptyAccount(false), channel: emptyAccount(false) },
      posts: [],
      seq: 0,
      lastPostDay: -999,
      usersTotal: 0,
    }
  );
}

/** Сколько роликов вышло за последние две недели: регулярность любят и площадки, и зрители. */
function recentPosts(st: SocialState, day: number): number {
  return new Set(st.posts.filter((p) => day - p.day < 14).map((p) => p.day)).size;
}

function onPlatforms(st: SocialState): SocialPlatformId[] {
  return PLATFORMS.filter((p) => st.accounts[p].on);
}

export type SocialBlock = 'done' | 'energy' | 'noPlatforms' | 'gameOver';

/** Сколько сил стоит ролик: основа плюс за каждую площадку, длинное видео — дороже. */
export function postEnergy(st: SocialState, cfg: SocialConfig): number {
  const on = onPlatforms(st);
  return cfg.energy + cfg.energyPerPlatform * Math.max(0, on.length - 1) + (on.includes('video') ? cfg.videoEnergy : 0);
}

export function postBlock(s: GameState, content: GameContent, byFriend = false): SocialBlock | null {
  const st = socialOf(s);
  if (s.status !== 'running') return 'gameOver';
  if (st.lastPostDay === s.day) return 'done';
  if (onPlatforms(st).length === 0) return 'noPlatforms';
  if (!byFriend && energyOf(s) < postEnergy(st, content.config.social)) return 'energy';
  return null;
}

/** Основатель сегодня снимал: над продуктом он работает полдня. */
export function postedToday(s: GameState): boolean {
  return s.social?.lastPostDay === s.day && s.social.lastPostBy !== 'friend';
}

/**
 * Выложить ролик на все включённые площадки. Сколько он наберёт, решает жребий сразу (свой генератор),
 * а просмотры приходят в следующие дни. byFriend — снял друг: силы основателя не тратятся.
 */
export function makePost(s: GameState, content: GameContent, format: SocialFormat, byFriend = false): GameState | null {
  const cfg = content.config.social;
  if (!FORMATS.includes(format) || postBlock(s, content, byFriend) !== null) return null;
  let st = socialOf(s);
  let rng: RngState = st.rng;
  const regular = 1 + cfg.regularBonus * Math.min(recentPosts(st, s.day), cfg.regularMax);
  const fame = 0.7 + (s.reputation / 100) * 0.6;
  const business = content.config.marketing.businessTypes.includes(s.productType);
  const fmt = cfg.formats[format];
  const posts: SocialPost[] = [];
  let seq = st.seq;
  for (const platform of onPlatforms(st)) {
    const p = cfg.platforms[platform];
    const acc = st.accounts[platform];
    // Свои видят часть ролика; чужим площадка показывает по своему разумению — почти всегда немного, изредка много.
    const g1 = nextFloat(rng);
    const g2 = nextFloat(g1.next);
    const v = nextFloat(g2.next);
    rng = v.next;
    const gauss = Math.sqrt(-2 * Math.log(Math.max(1e-9, g1.value))) * Math.cos(2 * Math.PI * g2.value);
    const viral = v.value < p.viralChance * fmt.viral;
    const discovery = p.discovery * Math.exp(p.sigma * gauss - (p.sigma * p.sigma) / 2) * (viral ? p.viralMult : 1);
    const audience = business ? p.business : 1;
    const total = Math.round((acc.followers * p.followerReach + discovery * regular * fame) * fmt.views * audience);
    seq += 1;
    posts.push({ id: seq, day: s.day, platform, format, total, views: 0, likes: 0, comments: 0, followers: 0, clicks: 0, viral, by: byFriend ? 'friend' : 'founder' });
  }
  // Реклама в лоб раздражает: часть подписчиков уходит сразу.
  const accounts = { ...st.accounts };
  if (fmt.unfollow > 0) {
    for (const platform of onPlatforms(st)) {
      const acc = accounts[platform];
      const lost = Math.round(acc.followers * fmt.unfollow);
      accounts[platform] = { ...acc, followers: acc.followers - lost, today: { ...acc.today, followers: acc.today.followers - lost } };
    }
  }
  st = { ...st, rng, seq, accounts, posts: [...st.posts, ...posts].slice(-POSTS_MAX), lastPostDay: s.day, lastPostBy: byFriend ? 'friend' : 'founder' };
  const news: NewsItem[] = [...(s.news ?? []), { day: s.day, kind: 'social' as const, id: byFriend ? 'friendPosted' : 'posted', variant: FORMATS.indexOf(format) }].slice(-40);
  return {
    ...s,
    ...(byFriend ? {} : { energy: clamp(energyOf(s) - postEnergy(socialOf(s), cfg), 0, 100) }),
    social: st,
    news,
  };
}

/** Включить или выключить площадку: новые ролики выходят только на включённые. Подписчики остаются. */
export function togglePlatform(s: GameState, platform: SocialPlatformId, on: boolean): GameState | null {
  if (!PLATFORMS.includes(platform)) return null;
  const st = socialOf(s);
  return { ...s, social: { ...st, accounts: { ...st.accounts, [platform]: { ...st.accounts[platform], on } } } };
}

/**
 * Шаг дня: ролики добирают просмотры, приходят лайки, комментарии и подписчики, часть зрителей переходит в продукт.
 * Возвращает, сколько людей пришло в продукт сегодня (после запуска — пользователями). Меняет черновик состояния.
 */
export function stepSocial(s: GameState, content: GameContent): number {
  const st0 = s.social;
  if (!st0) return 0;
  const cfg = content.config.social;
  const accounts = Object.fromEntries(PLATFORMS.map((p) => [p, { ...st0.accounts[p], today: { followers: 0, views: 0, likes: 0, comments: 0, clicks: 0 } }])) as SocialState['accounts'];
  let clicks = 0;
  let newFollowersElsewhere = 0;
  const posts = st0.posts.map((post) => {
    const p = cfg.platforms[post.platform];
    const fmt = cfg.formats[post.format];
    const left = post.total - post.views;
    if (left <= 0) return post;
    // Ролик набирает просмотры не сразу: короткие — за пару дней, длинные — неделями.
    const views = left < 2 ? left : Math.round(left * p.dailyShare);
    const likes = views * p.likeRate * fmt.likes;
    const comments = views * p.commentRate * fmt.comments;
    const followers = views * p.followRate * fmt.follow;
    const postClicks = views * p.clickRate * fmt.click;
    const acc = accounts[post.platform];
    accounts[post.platform] = {
      ...acc,
      followers: acc.followers + followers,
      views: acc.views + views,
      likes: acc.likes + likes,
      comments: acc.comments + comments,
      today: { followers: acc.today.followers + followers, views: acc.today.views + views, likes: acc.today.likes + likes, comments: acc.today.comments + comments, clicks: acc.today.clicks + postClicks },
    };
    if (post.platform !== 'channel') newFollowersElsewhere += followers;
    clicks += postClicks;
    return { ...post, views: post.views + views, likes: post.likes + likes, comments: post.comments + comments, followers: post.followers + followers, clicks: post.clicks + postClicks };
  });
  for (const platform of PLATFORMS) {
    const acc = accounts[platform];
    // Канал в мессенджере растёт из других площадок: часть новых подписчиков идёт и туда.
    const fromOthers = platform === 'channel' && acc.on ? newFollowersElsewhere * cfg.channelFromOthers : 0;
    // Кто-то отписывается каждый день; если долго ничего не выходит — быстрее.
    const quiet = s.day - st0.lastPostDay > cfg.quietDays;
    const lost = acc.followers * cfg.unfollowPerDay * (quiet ? cfg.quietUnfollow : 1);
    const followers = Math.max(0, acc.followers + fromOthers - lost);
    accounts[platform] = { ...acc, followers, today: { ...acc.today, followers: acc.today.followers + fromOthers - lost } };
  }
  // Кто перешёл: после запуска часть становится пользователями; до запуска — подписчиками списка ожидания, если страница есть.
  let users = 0;
  if (s.launched) users = clicks * cfg.signupRate;
  else if (s.founderDay?.waitlist !== null && s.founderDay?.waitlist !== undefined) s.founderDay = { ...s.founderDay, waitlist: s.founderDay.waitlist + clicks * cfg.waitlistRate };
  // Ролик «залетел» — об этом пишут в ленте один раз, когда он набрал больше половины.
  const hit = posts.find((p, i) => p.viral && p.views >= p.total / 2 && st0.posts[i]!.views < st0.posts[i]!.total / 2);
  if (hit) s.news = [...(s.news ?? []), { day: s.day, kind: 'social' as const, id: 'viral', value: hit.total, variant: PLATFORMS.indexOf(hit.platform) }].slice(-40);
  s.social = { ...st0, accounts, posts, usersTotal: st0.usersTotal + users };
  return users;
}

export interface SocialPlatformView {
  id: SocialPlatformId;
  on: boolean;
  followers: number;
  /** За сегодня (за последний посчитанный день) */
  today: { followers: number; views: number; likes: number; comments: number; clicks: number };
  views: number;
  likes: number;
  comments: number;
  /** Сколько процентов зрителей лайкают — как в отчётах площадок */
  engagementPct: number;
}

export interface SocialView {
  started: boolean;
  platforms: SocialPlatformView[];
  posts: SocialPost[];
  energy: number;
  blocked: SocialBlock | null;
  /** Роликов за две недели и прибавка охвата от регулярности, % */
  regular: number;
  regularPct: number;
  usersTotal: number;
}

/** Всё, что экрану нужно знать о канале. Состояние не меняет. */
export function socialView(s: GameState, content: GameContent): SocialView {
  const cfg = content.config.social;
  const st = socialOf(s);
  const r = Math.round;
  const regular = recentPosts(st, s.day);
  return {
    started: s.social !== undefined,
    platforms: PLATFORMS.map((id) => {
      const a = st.accounts[id];
      return {
        id,
        on: a.on,
        followers: r(a.followers),
        today: { followers: r(a.today.followers), views: r(a.today.views), likes: r(a.today.likes), comments: r(a.today.comments), clicks: r(a.today.clicks) },
        views: r(a.views),
        likes: r(a.likes),
        comments: r(a.comments),
        engagementPct: a.views > 0 ? Math.round(((a.likes + a.comments) / a.views) * 1000) / 10 : 0,
      };
    }),
    posts: [...st.posts].reverse(),
    energy: postEnergy(st, cfg),
    blocked: postBlock(s, content),
    regular,
    regularPct: Math.round(cfg.regularBonus * Math.min(regular, cfg.regularMax) * 100),
    usersTotal: Math.round(st.usersTotal),
  };
}
