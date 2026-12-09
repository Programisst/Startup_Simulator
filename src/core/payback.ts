// Окупится ли маркетинг: сколько приносит один человек, во что он обходится из каждого канала
// и сколько людей в среднем даст акция — с её шансами и потолком роста.
// Как в жизни: трату на привлечение считают окупившейся, если человек за своё время в продукте приносит
// хотя бы втрое больше, чем стоил (отношение LTV к CAC от 3), и возвращает её за год.
// Ничего не меняет — только считает для экрана. Описание — docs/02-economy.md, раздел 46.

import { campaignCost, campaignOdds } from './campaigns';
import { cofounderMarketing } from './cofounder';
import { revenue30 } from './events';
import { churnMonthly, conversionMonthly, organicPerDay, overload, viralPerDay } from './formulas';
import { freeInflowCapPerDay, growthBoost, growthView } from './growth';
import { channelSpend, channelUsersPerDay, contentBoost } from './marketing';
import { marketingBoost, teamOf } from './team';
import { threatPressure } from './threats';
import type { CampaignOutcome, ChannelId, GameContent, GameState } from './types';

/** Дольше этого срока человека в расчёт не берём: в жизни ценность клиента тоже считают за обозримое время. */
export const LIFETIME_MAX_MONTHS = 36;
/** «Хорошо» — человек приносит хотя бы во столько раз больше, чем стоил. */
export const GOOD_RATIO = 3;

export type PaybackVerdict = 'good' | 'ok' | 'loss';

const verdictOf = (value: number, cost: number): PaybackVerdict => (value >= cost * GOOD_RATIO ? 'good' : value >= cost ? 'ok' : 'loss');

/**
 * Сколько людей приходит в день, если приток умножить на factor (как делает акция).
 * Тот же расчёт, что в шаге дня, но без случайного разброса.
 */
export function inflowPerDay(s: GameState, content: GameContent, factor = 1): number {
  if (!s.launched) return 0;
  const cfg = content.config;
  const mk = cfg.marketing;
  let modifiers = 1;
  for (const m of s.modifiers) if (m.target === 'acquisition') modifiers *= m.factor;
  const boost = modifiers * factor * marketingBoost(teamOf(s, content), cfg.team, cofounderMarketing(s, cfg.cofounder)) * cfg.pace.acquisition * threatPressure(s, cfg).acquisition;
  const canPay = s.cash > 0;
  let paid = 0;
  for (const def of mk.channels) paid += channelUsersPerDay(s, def, mk, canPay ? channelSpend(s, def.id) : 0);
  const free = organicPerDay(s.market, s.users, s.reputation) * boost * contentBoost(s, mk) + viralPerDay(s.market, s.users, s.quality) * boost;
  const cap = freeInflowCapPerDay(s, content, growthBoost(s, content) * factor);
  return Math.min(paid * boost + Math.min(free, cap), Math.max(0, s.market.marketSize - s.users));
}

export interface ChannelPayback {
  id: ChannelId;
  /** Во что обходится человек: при нынешнем бюджете, а если канал выключен — при самом маленьком */
  costPerUser: number;
  /** За сколько месяцев человек возвращает свою цену; null — доход с человека не ежемесячный или его ещё нет */
  paybackMonths: number | null;
  verdict: PaybackVerdict | null;
}

export interface CampaignPayback {
  id: string;
  cost: number;
  /** Сколько людей сверх обычного акция даст в среднем — с её шансами */
  expectedUsers: number;
  /** Сколько они принесут; null — дохода ещё нет */
  expectedValue: number | null;
  verdict: PaybackVerdict | null;
}

export interface PaybackView {
  /** Сколько в среднем приносит один человек в месяц; null — разовая покупка или дохода ещё нет */
  perUserMonth: number | null;
  /** Сколько месяцев человек в среднем остаётся */
  lifetimeMonths: number;
  /** Сколько приносит новый человек за всё время; null — дохода ещё нет */
  userValue: number | null;
  /** Бесплатный приток упёрся в потолок роста: акции дают меньше, реклама — как обычно */
  capped: boolean;
  channels: ChannelPayback[];
  campaigns: CampaignPayback[];
}

/** Всё, что экрану нужно, чтобы ответить «окупится ли». Состояние не меняет. */
export function paybackView(s: GameState, content: GameContent): PaybackView {
  const cfg = content.config;
  const mk = cfg.marketing;
  const pressure = threatPressure(s, cfg);
  const churn = churnMonthly(s.market, s.quality, overload(s.users, s.capacity), s.bugs);
  const lifetimeMonths = Math.min(LIFETIME_MAX_MONTHS, churn > 0 ? 1 / churn : LIFETIME_MAX_MONTHS);
  // Разовая покупка: человек платит один раз, когда приходит. Остальные модели — ежемесячно, пока остаётся.
  const oneTime = s.businessModel === 'oneTime';
  const perNew = oneTime ? conversionMonthly(s.market, s.quality, s.price) * s.price * cfg.pace.revenue * pressure.revenue : null;
  const revenue = revenue30(s);
  const perUserMonth = !oneTime && revenue > 0 && s.users > 0 ? revenue / s.users : null;
  const userValue = oneTime ? (perNew! > 0 && s.launched ? perNew : null) : perUserMonth !== null ? perUserMonth * lifetimeMonths : null;

  const channels: ChannelPayback[] = mk.channels
    .filter((def) => def.kind === 'direct')
    .map((def) => {
      const spend = channelSpend(s, def.id);
      const users = channelUsersPerDay(s, def, mk, Math.max(spend, 1));
      const costPerUser = users > 0 ? Math.max(spend, 1) / users : Infinity;
      return {
        id: def.id,
        costPerUser,
        paybackMonths: perUserMonth !== null && perUserMonth > 0 ? costPerUser / perUserMonth : null,
        verdict: userValue !== null ? verdictOf(userValue, costPerUser) : null,
      };
    });

  const base = inflowPerDay(s, content);
  const campaigns: CampaignPayback[] = mk.campaigns.map((def) => {
    const odds = campaignOdds(s, def, mk);
    let expectedUsers = 0;
    for (const outcome of Object.keys(odds) as CampaignOutcome[]) {
      const r = def.results[outcome];
      if (!r?.factor || !r.days) continue;
      expectedUsers += odds[outcome] * (inflowPerDay(s, content, r.factor) - base) * r.days;
    }
    const cost = campaignCost(s, def);
    const expectedValue = userValue !== null ? expectedUsers * userValue : null;
    return { id: def.id, cost, expectedUsers, expectedValue, verdict: expectedValue !== null && cost > 0 ? verdictOf(expectedValue, cost) : null };
  });

  return {
    perUserMonth,
    lifetimeMonths,
    userValue,
    capped: s.launched && growthView(s, content).capped,
    channels,
    campaigns,
  };
}
