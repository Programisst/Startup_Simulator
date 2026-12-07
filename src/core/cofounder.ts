// Друг-сооснователь: можно открыть компанию не одному, а вдвоём — как в жизни.
// Друг берёт на себя клиентов и продвижение, пока основатель делает продукт. За это у него доля в компании,
// которую он зарабатывает четыре года (первый год — ничего). Сначала он работает полдня: ему тоже надо на что-то жить.
// Когда компании есть чем платить, он выходит на полный день и получает на жизнь. У него своё настроение:
// долго без денег, без запуска и в авралах он теряет веру и может уйти. Описание — docs/02-economy.md, раздел 40.

import { clamp } from './formulas';
import { founderDayOf } from './founderDay';
import { createRng, nextFloat } from './rng';
import type { CofounderConfig, CofounderSplit, CofounderState, GameContent, GameState, NewsItem } from './types';

const share4 = (x: number): number => Math.round(x * 10_000) / 10_000;
const COFOUNDER_SEED_SALT = 0x2c0f0d;

/** Друг в команде (не ушёл). */
export function activeCofounder(s: GameState): CofounderState | null {
  const c = s.cofounder;
  return c && c.leftDay === null ? c : null;
}

/** Друг в начале партии: сколько у него доли. Один — друга нет. */
export function startCofounder(split: CofounderSplit | undefined, cfg: CofounderConfig, seed = 0): CofounderState | null {
  if (!split || split === 'solo') return null;
  const share = cfg.splits[split];
  return { split, share, startShare: share, mood: cfg.startMood, fullTime: false, lowDays: 0, leftDay: null, keptShare: 0, lastInterview: -cfg.interviewEveryDays, rng: createRng(seed ^ COFOUNDER_SEED_SALT) };
}

/** Какую часть своей доли друг уже заработал: до года — ничего, потом поровну каждый день до четырёх лет. */
export function vestedPart(day: number, cfg: CofounderConfig): number {
  if (day < cfg.cliffDays) return 0;
  return Math.min(1, day / cfg.vestingDays);
}

/** Инвесторы забрали долю компании: доля друга уменьшается так же, как у основателя. */
export function diluteCofounder(s: GameState, keep: number): void {
  const c = s.cofounder;
  if (!c || c.leftDay !== null) return;
  s.cofounder = { ...c, share: share4(c.share * keep) };
}

/** Сколько компании у основателей вместе — на это смотрят инвесторы. */
export function foundersShare(s: GameState): number {
  return (s.founderShare ?? 1) + (activeCofounder(s)?.share ?? 0);
}

/** Сколько друг стоит компании в месяц: пока работает полдня — нисколько, на полном дне — на жизнь в своём городе. */
export function cofounderSalaryPerMonth(s: GameState): number {
  const c = activeCofounder(s);
  return c?.fullTime ? s.livingCostPerMonth : 0;
}

/** Сколько друг даёт продвижению — в тех же единицах, что маркетолог. Зависит от времени и настроения. */
export function cofounderMarketing(s: GameState, cfg: CofounderConfig): number {
  const c = activeCofounder(s);
  if (!c) return 0;
  return cfg.skill * (c.fullTime ? 1 : cfg.partTime) * moodFactor(c.mood, cfg) * taskFactor(s, c, cfg);
}

/** Поручение меняет, сколько друг продвигает: на отдыхе — нисколько, когда ищет клиентов — в несколько раз больше. */
function taskFactor(s: GameState, c: CofounderState, cfg: CofounderConfig): number {
  if (!c.task || c.task.untilDay <= s.day) return 1;
  if (c.task.id === 'rest') return 0;
  if (c.task.id === 'clients') return cfg.clientsFactor;
  return 1;
}

/** Вероятность, что друг уйдёт сегодня: годовая при обычном настроении, выше при плохом и ниже при хорошем. */
export function dailyLeaveChance(mood: number, cfg: CofounderConfig): number {
  const factor = Math.pow(cfg.startMood / Math.max(5, mood), cfg.moodHazardPower);
  return 1 - Math.pow(1 - Math.min(0.9, cfg.leavePerYear * factor), 1 / 365);
}

export function moodFactor(mood: number, cfg: CofounderConfig): number {
  return clamp(mood / cfg.startMood, 0.4, 1.3);
}

/** Сколько месяцев компания проживёт на свои деньги при нынешних расходах. */
function runwayMonths(s: GameState): number {
  const burn = Math.max(1, s.lastDay.expenses - s.lastDay.revenue - s.lastDay.sideIncome) * 30;
  return s.cash / burn;
}

/** Доход растёт: последний месяц лучше предыдущего. */
function growing(s: GameState): boolean {
  const [a, b] = s.months.slice(-2);
  return a !== undefined && b !== undefined && b.revenue > a.revenue;
}

/** Дела плохи давно: полгода без запуска или три месяца подряд падает доход. */
function stalled(s: GameState, cfg: CofounderConfig): boolean {
  if (!s.launched) return s.day >= cfg.stallDays;
  const last = s.months.slice(-4);
  return last.length === 4 && last.every((m, i) => i === 0 || m.revenue < last[i - 1]!.revenue);
}

export type MoodReason = 'launched' | 'growing' | 'fullTime' | 'noMoney' | 'lowMoney' | 'rush' | 'stalled';

/** К какому настроению друг идёт и почему. */
export function moodTarget(s: GameState, cfg: CofounderConfig): { target: number; reasons: MoodReason[] } {
  const c = activeCofounder(s);
  const m = cfg.mood;
  const reasons: MoodReason[] = [];
  let target = m.base;
  const add = (on: boolean, value: number, reason: MoodReason) => {
    if (!on) return;
    target += value;
    reasons.push(reason);
  };
  add(s.launched, m.launched, 'launched');
  add(growing(s), m.growing, 'growing');
  add(c?.fullTime ?? false, m.fullTime, 'fullTime');
  const runway = runwayMonths(s);
  add(runway < 1, m.noMoney, 'noMoney');
  add(runway >= 1 && runway < 3, m.lowMoney, 'lowMoney');
  add(s.rush, m.rush, 'rush');
  add(stalled(s, cfg), m.stalled, 'stalled');
  return { target: clamp(target, 0, 100), reasons };
}

/** Друг уходит: незаработанная часть доли гасится — у всех остальных доли становятся больше. */
function leave(s: GameState, c: CofounderState, cfg: CofounderConfig, why: 'mood' | 'life'): void {
  const kept = share4(c.share * vestedPart(s.day, cfg));
  const cancelled = c.share - kept;
  const scale = 1 / (1 - cancelled);
  s.founderShare = share4((s.founderShare ?? 1) * scale);
  // Уход основателя видят все: команда приуныла, о компании пошли разговоры.
  s.reputation = clamp(s.reputation - cfg.leaveReputationHit, 0, 100);
  if (s.team) s.team = { ...s.team, employees: s.team.employees.map((e) => ({ ...e, motivation: clamp(e.motivation - cfg.leaveMotivationHit, 0, 100) })) };
  s.cofounder = { ...c, share: share4(kept * scale), keptShare: share4(kept * scale), leftDay: s.day, fullTime: false, leftWhy: why };
}

function news(s: GameState, id: string, value?: number): NewsItem[] {
  return [...(s.news ?? []), { day: s.day, kind: 'cofounder' as const, id, ...(value !== undefined ? { value } : {}) }].slice(-40);
}

/** Шаг дня: друг работает, у него меняется настроение, он может выйти на полный день или уйти. Меняет черновик состояния. */
export function stepCofounder(s: GameState, content: GameContent): void {
  const c = activeCofounder(s);
  if (!c) return;
  const cfg = content.config.cofounder;
  let next: CofounderState = c;

  // До запуска друг разговаривает с будущими клиентами — разговоры те же, что у основателя, и их число общее.
  const resting = c.task?.id === 'rest' && c.task.untilDay > s.day;
  if (!s.launched && !resting && s.day - c.lastInterview >= cfg.interviewEveryDays) {
    const fd = founderDayOf(s);
    const dc = content.config.founderDay;
    if (fd.interviews < dc.interviewsMax) {
      const gain = dc.interviewFit * Math.pow(dc.interviewDecay, fd.interviews) * moodFactor(c.mood, cfg);
      s.market = { ...s.market, fit: s.market.fit * (1 + gain) };
      s.founderDay = { ...fd, interviews: fd.interviews + 1 };
      next = { ...next, lastInterview: s.day };
      s.news = news(s, 'interviews', Math.round(gain * 1000) / 10);
    }
  }

  // Компании есть чем платить — друг уходит с подработки и выходит на полный день.
  if (!next.fullTime) {
    const lastMonth = s.months.at(-1)?.revenue ?? 0;
    const raised = (s.funding?.rounds ?? 0) > 0;
    if (raised || lastMonth >= s.livingCostPerMonth * cfg.fullTimeRevenue) {
      next = { ...next, fullTime: true };
      s.news = news(s, 'fullTime');
    }
  }

  // Настроение медленно идёт к тому, как идут дела.
  const { target } = moodTarget(s, cfg);
  const mood = clamp(next.mood + (target - next.mood) * cfg.moodSpeed, 0, 100);
  const wasLow = next.mood < cfg.warnBelow;
  const lowDays = mood < cfg.leaveBelow ? next.lowDays + 1 : 0;
  next = { ...next, mood: Math.round(mood * 100) / 100, lowDays };
  if (!wasLow && mood < cfg.warnBelow) s.news = news(s, 'unhappy');

  // Жизнь: даже в хорошей компании сооснователь может уйти — устал, поссорились, позвали в другое место.
  // Чем хуже настроение, тем чаще; при хорошем — реже.
  const roll = nextFloat(next.rng);
  next = { ...next, rng: roll.next };
  const lifeLeaves = roll.value < dailyLeaveChance(next.mood, cfg);

  s.cofounder = next;
  if (lowDays >= cfg.leaveAfterDays || lifeLeaves) {
    leave(s, next, cfg, lowDays >= cfg.leaveAfterDays ? 'mood' : 'life');
    s.news = news(s, 'left', Math.round(s.cofounder.keptShare * 1000) / 10);
  }
}

export interface CofounderView {
  /** Друг в команде; false — ушёл */
  active: boolean;
  sharePct: number;
  startSharePct: number;
  /** Сколько из его доли уже заработано, % */
  vestedPct: number;
  /** Через сколько дней кончится первый год, после которого доля начинает зарабатываться */
  cliffInDays: number;
  mood: number;
  moodTarget: number;
  reasons: MoodReason[];
  fullTime: boolean;
  salaryPerMonth: number;
  /** Насколько он ускоряет приток людей, % */
  marketingPct: number;
  /** Сколько дней подряд он на грани ухода и сколько ещё осталось */
  leavingInDays: number | null;
  leftDay: number | null;
  leftWhy: 'mood' | 'life' | null;
}

/** Всё, что экрану нужно знать о друге. Состояние не меняет. null — основатель один. */
export function cofounderView(s: GameState, content: GameContent): CofounderView | null {
  const c = s.cofounder;
  if (!c) return null;
  const cfg = content.config.cofounder;
  const { target, reasons } = moodTarget(s, cfg);
  const active = c.leftDay === null;
  return {
    active,
    sharePct: Math.round(c.share * 1000) / 10,
    startSharePct: Math.round(c.startShare * 1000) / 10,
    vestedPct: Math.round((active ? vestedPart(s.day, cfg) : 1) * 1000) / 10,
    cliffInDays: Math.max(0, cfg.cliffDays - s.day),
    mood: Math.round(c.mood),
    moodTarget: Math.round(target),
    reasons,
    fullTime: active && c.fullTime,
    salaryPerMonth: cofounderSalaryPerMonth(s),
    marketingPct: Math.round(cofounderMarketing(s, cfg) * content.config.team.marketingPerPoint * 1000) / 10,
    leavingInDays: active && c.lowDays > 0 ? cfg.leaveAfterDays - c.lowDays : null,
    leftDay: c.leftDay,
    leftWhy: c.leftWhy ?? null,
  };
}
