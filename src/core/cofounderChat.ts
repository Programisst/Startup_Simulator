// Переписка с другом-сооснователем: он пишет в телефон, основатель отвечает и даёт поручения — как в жизни.
// Раз в неделю — итог; срочное — когда случилось важное; время от времени — спор или совет с выбором.
// Спорить можно: несогласие стоит настроения друга, молчание — ещё дороже. Описание — docs/02-economy.md, раздел 41.
// Числа считает только этот код: от друга приходят предложения из заданных вариантов.

import { activeCofounder } from './cofounder';
import { campaignBlock, campaignCost } from './campaigns';
import { featuresOf } from './features';
import { clamp } from './formulas';
import { founderDayOf } from './founderDay';
import { officeOf } from './office';
import { makePost, postBlock } from './social';
import { nextFloat, nextInt } from './rng';
import { teamOf } from './team';
import type { Command, CofounderState, FriendAskId, FriendMsg, FriendTaskId, GameContent, GameState } from './types';

const INBOX_MAX = 60;

function push(c: CofounderState, s: GameState, msg: Omit<FriendMsg, 'id' | 'day'>): CofounderState {
  const id = (c.seq ?? 0) + 1;
  return { ...c, seq: id, inbox: [...(c.inbox ?? []), { id, day: s.day, ...msg }].slice(-INBOX_MAX) };
}

const withMood = (c: CofounderState, delta: number): CofounderState => ({ ...c, mood: clamp(c.mood + delta, 0, 100) });

/** Вопрос друга, который ждёт ответа; null — ничего не ждёт. */
export function openAsk(s: GameState): FriendMsg | null {
  const c = activeCofounder(s);
  return c?.inbox?.find((m) => m.kind === 'ask' && m.answer === undefined) ?? null;
}

/** Деньги за последние 30 дней — по ним друг прикидывает суммы. */
const revenue30 = (s: GameState) => s.recentDays.slice(-30).reduce((sum, d) => sum + d.revenue, 0);

// ─── Вопросы и споры ──────────────────────────────────────────────────────────

/** Можно ли сейчас задать этот вопрос и с какими числами. null — нельзя. */
function askFor(s: GameState, content: GameContent, id: FriendAskId): Omit<FriendMsg, 'id' | 'day'> | null {
  const cfg = content.config.cofounderChat;
  const c = activeCofounder(s)!;
  const opts = (...o: string[]) => ({ options: o, untilDay: s.day + cfg.answerDays });
  switch (id) {
    case 'ads': {
      // Реклама в ленте: друг предлагает сумму, которую компания потянет полгода.
      const perDay = Math.max(10, Math.round((revenue30(s) / 30) * cfg.adsShare / 5) * 5);
      if (!s.launched || (s.adChannels?.feeds ?? 0) > 0 || s.cash < perDay * cfg.adsRunwayDays) return null;
      return { kind: 'ask', topic: id, values: [perDay, Math.round(perDay / 2)], ...opts('yes', 'half', 'no') };
    }
    case 'price': {
      if (!s.launched || s.paying < cfg.priceMinPaying || (s.businessModel !== 'subscription' && s.businessModel !== 'oneTime')) return null;
      const now = s.price;
      return { kind: 'ask', topic: id, values: [now, Math.round(now * (1 + cfg.priceStep) * 100) / 100], ...opts('yes', 'no') };
    }
    case 'hire': {
      const team = teamOf(s, content);
      const salary = content.config.team.salaryBase.marketer;
      const candidate = team.candidates.find((k) => k.role === 'marketer');
      if (!s.launched || !c.fullTime || !candidate || team.employees.some((e) => e.role === 'marketer') || s.cash < candidate.salaryAsk * cfg.hireRunwayMonths || salary <= 0) return null;
      if (team.employees.length >= officeOf(s, content.config).seats) return null;
      return { kind: 'ask', topic: id, values: [candidate.salaryAsk, candidate.nameSeed], ref: String(candidate.id), ...opts('yes', 'no') };
    }
    case 'rest':
      if (c.mood >= cfg.restBelowMood && !s.rush) return null;
      return { kind: 'ask', topic: id, values: [cfg.restDays], ...opts('yes', 'no') };
    case 'feature': {
      // Клиенты просят функцию, которой ещё нет: друг хочет поставить её следующей.
      const feature = featuresOf(s, content).map((f) => f.id).find((f) => f !== 'core' && !s.doneFeatures.includes(f) && !s.tasks.some((t) => t.kind === 'feature' && t.featureId === f));
      if (!feature || founderDayOf(s).interviews === 0) return null;
      return { kind: 'ask', topic: id, ref: feature, ...opts('yes', 'no') };
    }
    default:
      return null;
  }
}

const ASKS: FriendAskId[] = ['ads', 'price', 'hire', 'rest', 'feature'];

/** Что меняет ответ: настроение друга и, если согласились, команда игре. */
function answerEffect(content: GameContent, msg: FriendMsg, option: string): { mood: number; command: Command | null; task?: FriendTaskId } {
  const m = content.config.cofounderChat.mood;
  const agree = option !== 'no';
  if (msg.topic === 'pitch') {
    if (option === 'no') return { mood: 0, command: null };
    return { mood: m.agree, command: { type: 'runCampaign', campaignId: option } };
  }
  if (!agree) return { mood: msg.topic === 'rest' ? m.refuseRest : m.refuse, command: null };
  switch (msg.topic as FriendAskId) {
    case 'ads':
      return { mood: option === 'yes' ? m.agree : 0, command: { type: 'setChannelSpend', channel: 'feeds', perDay: option === 'yes' ? msg.values![0]! : msg.values![1]! } };
    case 'price':
      return { mood: m.agree, command: { type: 'setPrice', price: msg.values![1]! } };
    case 'hire':
      return { mood: m.agree, command: { type: 'hire', candidateId: Number(msg.ref) } };
    case 'rest':
      return { mood: m.agree, command: null, task: 'rest' };
    case 'feature':
      return { mood: m.agree, command: { type: 'queueFeature', featureId: msg.ref! } };
    default:
      return { mood: 0, command: null };
  }
}

// ─── Поручения ────────────────────────────────────────────────────────────────

export type FriendTaskBlock = 'busy' | 'notLaunched' | 'launched' | 'limit' | 'asking';

function taskBlock(s: GameState, content: GameContent, id: FriendTaskId): FriendTaskBlock | null {
  const c = activeCofounder(s);
  if (!c) return 'busy';
  if (c.task && c.task.untilDay > s.day) return 'busy';
  if (openAsk(s)) return 'asking';
  if ((id === 'pitch' || id === 'clients') && !s.launched) return 'notLaunched';
  if (id === 'talk' && s.launched) return 'launched';
  if (id === 'post' && postBlock(s, content, true) !== null) return 'busy';
  if (id === 'talk' && founderDayOf(s).interviews >= content.config.founderDay.interviewsMax) return 'limit';
  return null;
}

/** Друг сейчас занят поручением: каким и до какого дня. */
export function friendTask(s: GameState): { id: FriendTaskId; untilDay: number } | null {
  const c = activeCofounder(s);
  return c?.task && c.task.untilDay > s.day ? c.task : null;
}

/** Дать другу поручение. null — сейчас нельзя. */
export function giveFriendTask(s: GameState, content: GameContent, id: FriendTaskId): GameState | null {
  const cfg = content.config.cofounderChat;
  if (!(id in cfg.taskDays)) return null;
  if (taskBlock(s, content, id) !== null) return null;
  let c = push(activeCofounder(s)!, s, { kind: 'me', topic: id });
  c = { ...c, task: { id, untilDay: s.day + cfg.taskDays[id] } };
  // Искать клиентов — тяжёлая работа; отдых, наоборот, поднимает настроение.
  if (id === 'clients') c = withMood(c, cfg.mood.clientsTask);
  return { ...s, cofounder: c };
}

/** Ответить на вопрос друга. Возвращает новое состояние и команду, которую нужно выполнить (если согласились). */
export function answerFriend(s: GameState, content: GameContent, msgId: number, option: string): { state: GameState; command: Command | null } | null {
  const c = activeCofounder(s);
  const msg = c?.inbox?.find((m) => m.id === msgId);
  if (!c || !msg || msg.kind !== 'ask' || msg.answer !== undefined || !msg.options?.includes(option)) return null;
  const effect = answerEffect(content, msg, option);
  let next: CofounderState = { ...withMood(c, effect.mood), inbox: c.inbox!.map((m) => (m.id === msgId ? { ...m, answer: option } : m)) };
  if (effect.task) next = { ...next, task: { id: effect.task, untilDay: s.day + content.config.cofounderChat.taskDays[effect.task] } };
  return { state: { ...s, cofounder: next }, command: effect.command };
}

// ─── Шаг дня ──────────────────────────────────────────────────────────────────

/** Что за неделю: сколько людей прибавилось и сколько заработали. */
function weekNumbers(s: GameState): number[] {
  const week = s.recentDays.slice(-7);
  const first = week[0];
  const users = first ? s.users - first.users : 0;
  const revenue = week.reduce((sum, d) => sum + d.revenue, 0);
  return [Math.round(users), Math.round(revenue)];
}

/** О каких новостях дня друг пишет срочно. */
function urgentTopic(s: GameState): string | null {
  for (const n of (s.news ?? []).filter((x) => x.day === s.day)) {
    if (n.kind === 'overload') return 'overload';
    if (n.kind === 'review' && n.tone === 'bad') return 'badReview';
    if (n.kind === 'threat' && n.tone === 'bad') return 'threat';
    if (n.kind === 'monthLoss') return 'monthLoss';
    if (n.kind === 'invest') return 'invest';
  }
  return null;
}

/**
 * Шаг дня, после того как день посчитан и новости собраны: друг пишет итог недели, срочное, задаёт вопрос,
 * докладывает о поручении; не ответили на вопрос в срок — обижается. Меняет черновик состояния.
 */
export function stepCofounderChat(s: GameState, content: GameContent): void {
  const active = activeCofounder(s);
  if (!active) return;
  let c: CofounderState = active;
  const cfg = content.config.cofounderChat;

  // Не ответили на вопрос вовремя: друг решает, что его не слышат.
  const waiting = c.inbox?.find((m) => m.kind === 'ask' && m.answer === undefined && m.untilDay !== undefined && s.day >= m.untilDay);
  if (waiting) {
    c = withMood({ ...c, inbox: c.inbox!.map((m) => (m.id === waiting.id ? { ...m, answer: 'ignored' } : m)) }, cfg.mood.ignored);
    c = push(c, s, { kind: 'urgent', topic: 'ignored' });
  }

  // Поручение закончилось — друг докладывает.
  if (c.task && c.task.untilDay === s.day + 1) {
    const done = c.task.id;
    if (done === 'talk') {
      const fd = founderDayOf(s);
      const dc = content.config.founderDay;
      if (fd.interviews < dc.interviewsMax) {
        const gain = dc.interviewFit * Math.pow(dc.interviewDecay, fd.interviews);
        s.market = { ...s.market, fit: s.market.fit * (1 + gain) };
        s.founderDay = { ...fd, interviews: fd.interviews + 1 };
        c = push(c, s, { kind: 'done', topic: done, values: [Math.round(gain * 1000) / 10] });
      }
    } else if (done === 'pitch') {
      // Три идеи рекламы — из акций, которые сейчас можно запустить. Выбирает основатель.
      const ideas = content.config.marketing.campaigns.filter((d) => campaignBlock(s, d) === null).slice(0, 3);
      c =
        ideas.length > 0
          ? push(c, s, { kind: 'ask', topic: 'pitch', options: [...ideas.map((d) => d.id), 'no'], values: ideas.map((d) => campaignCost(s, d)), untilDay: s.day + cfg.answerDays })
          : push(c, s, { kind: 'done', topic: 'pitchNone' });
    } else if (done === 'post') {
      // Друг снял ролик сам: полезный — так он видит продукт. Силы основателя не тратятся.
      const posted = makePost(s, content, 'useful', true);
      if (posted) {
        s.social = posted.social;
        s.news = posted.news;
      }
      c = push(c, s, { kind: 'done', topic: posted ? 'post' : 'postNone' });
    } else if (done === 'rest') {
      c = withMood(c, cfg.mood.rested);
      c = push(c, s, { kind: 'done', topic: done });
    } else {
      c = push(c, s, { kind: 'done', topic: done });
    }
  }

  // Срочное — сразу, но об одном и том же не чаще раза в две недели.
  const urgent = urgentTopic(s);
  if (urgent && !(c.inbox ?? []).some((m) => m.kind === 'urgent' && m.topic === urgent && s.day - m.day < cfg.urgentRepeatDays)) {
    c = push(c, s, { kind: 'urgent', topic: urgent });
  }

  // Итог недели.
  if (s.day > 0 && s.day % 7 === 0) c = push(c, s, { kind: 'report', topic: s.launched ? 'week' : 'weekPre', values: [...weekNumbers(s), Math.round(c.mood)] });

  // Вопрос или спор — время от времени, если ничего не ждёт ответа и друг не занят.
  let rng = c.rng;
  const quietFor = s.day - (c.lastAsk ?? 0);
  const asking = c.inbox?.some((m) => m.kind === 'ask' && m.answer === undefined);
  if (!asking && !friendTask({ ...s, cofounder: c }) && quietFor >= cfg.askEveryDays) {
    const roll = nextFloat(rng);
    rng = roll.next;
    if (roll.value < cfg.askChancePerDay) {
      const ready = ASKS.map((id) => askFor({ ...s, cofounder: c }, content, id)).filter((a): a is NonNullable<typeof a> => a !== null);
      if (ready.length > 0) {
        const pick = nextInt(rng, 0, ready.length - 1);
        rng = pick.next;
        c = { ...push(c, s, ready[pick.value]!), lastAsk: s.day };
      }
    }
  }
  s.cofounder = { ...c, rng };
}

// ─── Для экрана ───────────────────────────────────────────────────────────────

export interface FriendChatView {
  messages: FriendMsg[];
  ask: FriendMsg | null;
  task: { id: FriendTaskId; daysLeft: number } | null;
  tasks: { id: FriendTaskId; blocked: FriendTaskBlock | null; days: number }[];
}

/** Всё, что телефону нужно знать о переписке с другом. null — друга нет или он ушёл. */
export function friendChatView(s: GameState, content: GameContent): FriendChatView | null {
  const c = activeCofounder(s);
  if (!c) return null;
  const cfg = content.config.cofounderChat;
  const task = friendTask(s);
  const ids: FriendTaskId[] = ['pitch', 'clients', 'talk', 'post', 'rest'];
  return {
    messages: c.inbox ?? [],
    ask: openAsk(s),
    task: task ? { id: task.id, daysLeft: task.untilDay - s.day } : null,
    tasks: ids.map((id) => ({ id, blocked: taskBlock(s, content, id), days: cfg.taskDays[id] })),
  };
}
