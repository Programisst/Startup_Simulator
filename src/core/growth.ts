// Потолок роста: чем больше компания, тем труднее ей расти самой по себе.
// Бесплатный приток — люди, которые нашли продукт сами или пришли по совету («сарафанное радио»).
// Пока компания мала, он ничем не ограничен — первый год партии идёт как раньше.
// Дальше он не может растить базу быстрее потолка, который падает с размером компании:
// так растут настоящие компании. Всё сверх потолка приходится добывать решениями —
// рекламой, покупкой компаний, сильным маркетингом.
// Описание и сверка с жизнью — docs/02-economy.md, раздел 38.

import { revenue30 } from './events';
import { themeOf } from './features';
import { DAYS_IN_MONTH, churnMonthly, organicPerDay, viralPerDay } from './formulas';
import { cofounderMarketing } from './cofounder';
import { contentBoost } from './marketing';
import { marketingBoost, teamOf } from './team';
import { threatPressure } from './threats';
import type { GameContent, GameState, GrowthConfig } from './types';

/**
 * Во сколько раз за год бесплатный приток может вырастить компанию с таким месячным доходом.
 * boost — общий множитель притока от маркетологов, акций, обновлений и статей: он поднимает потолок, но не во всю силу
 * и не выше cfg.max. Infinity — компания ещё мала, потолка нет.
 */
export function yearlyCeiling(revenue: number, cfg: GrowthConfig, boost = 1): number {
  if (revenue <= cfg.freeBelow) return Infinity;
  const base = 1 + cfg.k * Math.pow(revenue / cfg.scale, -cfg.power);
  return Math.min(cfg.max, Math.pow(base, Math.pow(Math.max(0, boost), cfg.boostPower)));
}

/**
 * Общий множитель притока, которым игрок (и мир) двигает потолок: маркетологи, акции и обновления,
 * накопленные статьи, давление угроз. Тот же, что применяется к самому притоку в шаге дня.
 */
export function growthBoost(s: GameState, content: GameContent): number {
  const cfg = content.config;
  let modifiers = 1;
  for (const m of s.modifiers) if (m.target === 'acquisition') modifiers *= m.factor;
  return modifiers * marketingBoost(teamOf(s, content), cfg.team, cofounderMarketing(s, cfg.cofounder)) * threatPressure(s, cfg).acquisition * contentBoost(s, cfg.marketing);
}

/**
 * Уход пользователей у образцового продукта этого типа: качество 100, серверы справляются, ошибок нет.
 * Берётся из данных типа, темы и сложности, а не из рынка партии: всё, чем партия лучше или хуже образца
 * (везение с рынком, качество, ошибки, спад, просьбы пользователей), остаётся её выигрышем или потерей.
 */
export function referenceChurn(s: GameState, content: GameContent): number {
  const type = content.productTypes[s.productType];
  const harshness = content.difficulties[s.difficulty]?.marketHarshness ?? 1;
  const theme = themeOf(s.themeId, content)?.market?.churn ?? 1;
  return churnMonthly({ ...s.market, churnBase: type.churnBase * harshness * theme }, 100, 0, 0);
}

/**
 * Сколько людей в месяц может приходить бесплатно самое большее, в долях от базы:
 * уход у образцового продукта плюс разрешённый прирост. Infinity — потолка нет.
 */
export function freeInflowCap(s: GameState, content: GameContent, boost = growthBoost(s, content)): number {
  const ceiling = yearlyCeiling(revenue30(s), content.config.growth, boost);
  if (!Number.isFinite(ceiling)) return Infinity;
  return referenceChurn(s, content) + Math.log(ceiling) / 12;
}

/** То же в пользователях за день. */
export function freeInflowCapPerDay(s: GameState, content: GameContent, boost = growthBoost(s, content)): number {
  const cap = freeInflowCap(s, content, boost);
  return Number.isFinite(cap) ? (s.users * cap) / DAYS_IN_MONTH : Infinity;
}

export interface GrowthView {
  /** Доход за последние 30 дней, по которому считается потолок */
  revenue30: number;
  /** С какого дохода потолок появляется */
  startsAt: number;
  /** Потолок уже есть: компания выросла */
  active: boolean;
  /** Во сколько раз за год бесплатный приток может вырастить компанию сейчас; null — потолка нет */
  yearlyCeiling: number | null;
  /** То же без маркетологов, акций и статей — чтобы было видно, что они дают */
  yearlyCeilingBase: number | null;
  /** Сколько процентов базы в месяц пришло бы бесплатно без потолка и сколько приходит самое большее */
  naturalPct: number;
  capPct: number | null;
  /** Бесплатный приток упёрся в потолок */
  capped: boolean;
  /** Сколько процентов притока за последний день дала реклама: она потолком не ограничена */
  paidSharePct: number;
}

/** Всё, что экрану нужно знать о потолке роста. Состояние не меняет. */
export function growthView(s: GameState, content: GameContent): GrowthView {
  const boost = growthBoost(s, content);
  const cfg = content.config.growth;
  const revenue = revenue30(s);
  const ceiling = yearlyCeiling(revenue, cfg, boost);
  const base = yearlyCeiling(revenue, cfg, 1);
  const cap = freeInflowCap(s, content, boost);
  const perDay = (organicPerDay(s.market, s.users, s.reputation) + viralPerDay(s.market, s.users, s.quality)) * content.config.pace.acquisition * boost;
  const natural = s.users > 0 ? (perDay / s.users) * DAYS_IN_MONTH : 0;
  const round1 = (x: number) => Math.round(x * 10) / 10;
  return {
    revenue30: revenue,
    startsAt: cfg.freeBelow,
    active: Number.isFinite(ceiling),
    yearlyCeiling: Number.isFinite(ceiling) ? round1(ceiling) : null,
    yearlyCeilingBase: Number.isFinite(base) ? round1(base) : null,
    naturalPct: round1(natural * 100),
    capPct: Number.isFinite(cap) ? round1(cap * 100) : null,
    capped: Number.isFinite(cap) && natural > cap,
    paidSharePct: s.lastDay.newUsers > 0 ? Math.round((s.lastDay.paid / (s.lastDay.paid + s.lastDay.organic + s.lastDay.viral || 1)) * 100) : 0,
  };
}
