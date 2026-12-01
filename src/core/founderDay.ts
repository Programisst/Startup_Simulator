// Дела дня основателя: вместо кода можно потратить день на другое — как в жизни.
// Поговорить с будущими клиентами, сделать страницу со списком ожидания, сходить на встречу основателей,
// взять срочный заказ. Каждое дело стоит дня работы основателя над продуктом и сил; исход виден заранее.
// Описание — docs/02-economy.md, раздел 39.

import { clamp } from './formulas';
import { energyOf } from './founder';
import type { FounderDayConfig, FounderDayId, FounderDayState, GameContent, GameState, NewsItem } from './types';

const cents = (x: number): number => Math.round(x * 100) / 100;

/** Состояние дел; до первого дела его нет. */
export function founderDayOf(s: GameState): FounderDayState {
  return s.founderDay ?? { day: -1, done: null, interviews: 0, lastMeetup: -999, lastGig: -999, waitlist: null };
}

/** Основатель сегодня занят делом дня: над продуктом он не работает. */
export function busyWithDayAction(s: GameState): boolean {
  return s.founderDay?.day === s.day;
}

export type FounderDayBlock = 'done' | 'resting' | 'energy' | 'cash' | 'limit' | 'cooldown' | 'launched' | 'already';

function cost(cfg: FounderDayConfig, id: FounderDayId): number {
  if (id === 'landing') return cfg.landingCost;
  if (id === 'meetup') return cfg.meetupCost;
  return 0;
}

function energyCost(cfg: FounderDayConfig, id: FounderDayId): number {
  return cfg.energy[id];
}

/** Сколько принесёт срочный заказ: дневной заработок на подработке, умноженный на надбавку за срочность. */
export function gigPay(s: GameState, cfg: FounderDayConfig): number {
  return Math.round((s.sideJobIncomePerMonth / 30) * cfg.gigMultiplier);
}

function block(s: GameState, cfg: FounderDayConfig, id: FounderDayId): FounderDayBlock | null {
  const st = founderDayOf(s);
  if (s.status !== 'running') return 'done';
  if (st.day === s.day) return 'done';
  if (s.resting) return 'resting';
  if (energyOf(s) < energyCost(cfg, id)) return 'energy';
  if (s.cash < cost(cfg, id)) return 'cash';
  if (id === 'interviews' && st.interviews >= cfg.interviewsMax) return 'limit';
  if (id === 'landing' && st.waitlist !== null) return 'already';
  if (id === 'landing' && s.launched) return 'launched';
  if (id === 'meetup' && s.day - st.lastMeetup < cfg.meetupCooldownDays) return 'cooldown';
  if (id === 'gig' && s.day - st.lastGig < cfg.gigCooldownDays) return 'cooldown';
  return null;
}

/** Сделать дело дня. Возвращает null, если сегодня нельзя. */
export function doDayAction(s: GameState, content: GameContent, id: FounderDayId): GameState | null {
  const cfg = content.config.founderDay;
  if (!(id in cfg.energy)) return null;
  if (block(s, cfg, id) !== null) return null;
  const st = founderDayOf(s);
  const next: GameState = {
    ...s,
    cash: cents(s.cash - cost(cfg, id)),
    energy: clamp(energyOf(s) - energyCost(cfg, id), 0, 100),
    founderDay: { ...st, day: s.day, done: id },
  };
  const news = (value?: number): NewsItem[] => [...(s.news ?? []), { day: s.day, kind: 'founderDay' as const, id, ...(value !== undefined ? { value } : {}) }].slice(-40);
  if (id === 'interviews') {
    // Разговоры с клиентами: продукт лучше попадает в то, что людям нужно. Отдача убывает: первые разговоры дают больше.
    const gain = cfg.interviewFit * Math.pow(cfg.interviewDecay, st.interviews);
    next.market = { ...s.market, fit: s.market.fit * (1 + gain) };
    next.founderDay = { ...next.founderDay!, interviews: st.interviews + 1 };
    next.news = news(Math.round(gain * 1000) / 10);
  } else if (id === 'landing') {
    next.founderDay = { ...next.founderDay!, waitlist: 0 };
    next.news = news();
  } else if (id === 'meetup') {
    // Встреча основателей: о вас узнают, и кто-то из знакомых советует людей — список кандидатов обновляется сразу.
    next.reputation = clamp(s.reputation + cfg.meetupReputation, 0, 100);
    next.founderDay = { ...next.founderDay!, lastMeetup: s.day };
    if (s.team) next.team = { ...s.team, refreshedDay: s.day - content.config.team.candidatesEveryDays };
    next.news = news(cfg.meetupReputation);
  } else {
    const pay = gigPay(s, cfg);
    next.cash = cents(next.cash + pay);
    next.founderDay = { ...next.founderDay!, lastGig: s.day };
    next.news = news(pay);
  }
  return next;
}

/** Шаг дня: страница со списком ожидания собирает подписчиков, пока продукт не вышел. Меняет черновик состояния. */
export function stepFounderDay(s: GameState, content: GameContent, organicToday: number): void {
  const st = s.founderDay;
  if (!st || st.waitlist === null || s.launched) return;
  s.founderDay = { ...st, waitlist: st.waitlist + organicToday * content.config.founderDay.waitlistShare };
}

/** В день запуска подписчики из списка ожидания приходят пользователями — не все, а часть. */
export function waitlistUsersAtLaunch(s: GameState, content: GameContent): number {
  const list = s.founderDay?.waitlist ?? 0;
  return Math.floor(list * content.config.founderDay.waitlistConversion);
}

export interface FounderDayView {
  id: FounderDayId;
  /** Деньги сразу и силы */
  cost: number;
  energy: number;
  blocked: FounderDayBlock | null;
  /** Что даст: для разговоров — на сколько процентов лучше попадание в рынок; для заказа — сколько заплатят */
  value: number;
  /** Сколько раз уже было и сколько можно, сколько дней ждать */
  used: number;
  max: number;
  waitDays: number;
}

export interface FounderDaysView {
  /** Что основатель делает сегодня; null — работает над продуктом */
  today: FounderDayId | null;
  actions: FounderDayView[];
  /** Список ожидания: сколько подписчиков и сколько придёт в день запуска; null — страницы нет */
  waitlist: { subscribers: number; atLaunch: number } | null;
}

/** Всё, что экрану нужно знать о делах дня. Состояние не меняет. */
export function founderDaysView(s: GameState, content: GameContent): FounderDaysView {
  const cfg = content.config.founderDay;
  const st = founderDayOf(s);
  const ids: FounderDayId[] = ['interviews', 'landing', 'meetup', 'gig'];
  return {
    today: st.day === s.day ? st.done : null,
    actions: ids.map((id) => ({
      id,
      cost: cost(cfg, id),
      energy: energyCost(cfg, id),
      blocked: block(s, cfg, id),
      value: id === 'interviews' ? Math.round(cfg.interviewFit * Math.pow(cfg.interviewDecay, st.interviews) * 1000) / 10 : id === 'gig' ? gigPay(s, cfg) : id === 'meetup' ? cfg.meetupReputation : 0,
      used: id === 'interviews' ? st.interviews : 0,
      max: id === 'interviews' ? cfg.interviewsMax : 0,
      waitDays: id === 'meetup' ? Math.max(0, cfg.meetupCooldownDays - (s.day - st.lastMeetup)) : id === 'gig' ? Math.max(0, cfg.gigCooldownDays - (s.day - st.lastGig)) : 0,
    })),
    waitlist: st.waitlist !== null ? { subscribers: Math.floor(st.waitlist), atLaunch: waitlistUsersAtLaunch(s, content) } : null,
  };
}
