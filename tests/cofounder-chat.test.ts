// Переписка с другом-сооснователем: итог недели, срочное, вопросы с выбором, поручения.
import { describe, expect, it } from 'vitest';
import { content } from '../src/content';
import { applyCommand, cofounderView, featuresOf, friendChatView, openAsk, tick, type FriendMsg, type GameContent, type GameState } from '../src/core';
import { launchedGame, newGame, run } from './helpers';

const cfg = content.config.cofounderChat;
const quiet: GameContent = { ...content, events: [], milestones: [] };
/** Друг спрашивает каждый день, как только можно, — чтобы проверять ответы, не дожидаясь случая. */
const chatty: GameContent = { ...quiet, config: { ...quiet.config, cofounderChat: { ...cfg, askEveryDays: 0, askChancePerDay: 1 } } };
const days = (s: GameState, n: number, c: GameContent = quiet): GameState => {
  for (let i = 0; i < n; i++) s = tick({ ...s, energy: 100 }, c);
  return s;
};
const inbox = (s: GameState): FriendMsg[] => s.cofounder?.inbox ?? [];
/** Подкладывает вопрос друга, как будто он его задал. */
const withAsk = (s: GameState, msg: Omit<FriendMsg, 'id' | 'day'>): GameState => ({
  ...s,
  cofounder: { ...s.cofounder!, seq: 1, inbox: [{ id: 1, day: s.day, untilDay: s.day + cfg.answerDays, ...msg }] },
});

describe('друг пишет сам', () => {
  it('одному никто не пишет; вдвоём — итог каждую неделю', () => {
    expect(friendChatView(days(newGame(), 8), content)).toBeNull();
    const s = days(newGame({ cofounder: 'equal' }), 15);
    const reports = inbox(s).filter((m) => m.kind === 'report');
    expect(reports.map((m) => m.day)).toEqual([7, 14]);
    expect(reports[0]!.topic).toBe('weekPre');
    expect(reports[0]!.values).toHaveLength(3);
  });

  it('о важном пишет срочно — и не повторяется каждый день', () => {
    const s = launchedGame({ cofounder: 'equal' });
    const over: GameState = { ...s, capacity: 10, users: 5 };
    let next = tick({ ...over, users: 100 }, quiet);
    next = { ...next, news: [...(next.news ?? []), { day: next.day, kind: 'overload' }] };
    const before = inbox(next).filter((m) => m.topic === 'overload').length;
    // Перегрузка была вчера — сегодня тот же повод не повторяется.
    const again = tick({ ...next, news: [...(next.news ?? []), { day: next.day, kind: 'overload' }] }, quiet);
    expect(inbox(again).filter((m) => m.kind === 'urgent' && m.topic === 'overload').length).toBe(Math.max(1, before));
  });

  it('время от времени спрашивает совета — с вариантами ответа; пока ждёт ответа, новых вопросов нет', () => {
    let s: GameState = { ...launchedGame({ cofounder: 'equal' }), cash: 1e6 };
    s = days(s, 3, chatty);
    const asks = inbox(s).filter((m) => m.kind === 'ask' && m.answer === undefined);
    expect(asks).toHaveLength(1);
    expect(asks[0]!.options!.length).toBeGreaterThanOrEqual(2);
    expect(openAsk(s)).not.toBeNull();
  });
});

describe('ответы', () => {
  it('согласился на рекламу — бюджет поставлен, друг доволен', () => {
    const s = withAsk({ ...launchedGame({ cofounder: 'equal' }), cash: 1e5 }, { kind: 'ask', topic: 'ads', values: [40, 20], options: ['yes', 'half', 'no'] });
    const mood = s.cofounder!.mood;
    const yes = run(s, { type: 'friendAnswer', msgId: 1, option: 'yes' });
    expect(yes.adChannels?.feeds).toBe(40);
    expect(yes.cofounder!.mood).toBe(mood + cfg.mood.agree);
    expect(openAsk(yes)).toBeNull();
    const half = run(s, { type: 'friendAnswer', msgId: 1, option: 'half' });
    expect(half.adChannels?.feeds).toBe(20);
    // Отказал — ничего не потрачено, но друг расстроен.
    const no = run(s, { type: 'friendAnswer', msgId: 1, option: 'no' });
    expect(no.adChannels?.feeds ?? 0).toBe(0);
    expect(no.cofounder!.mood).toBe(mood + cfg.mood.refuse);
    // Дважды не ответить; чужого варианта нет.
    expect(applyCommand(no, { type: 'friendAnswer', msgId: 1, option: 'yes' }, content).ok).toBe(false);
    expect(applyCommand(s, { type: 'friendAnswer', msgId: 1, option: 'maybe' }, content).ok).toBe(false);
  });

  it('цена, найм, функция: согласие выполняется обычной командой', () => {
    const base = { ...launchedGame({ cofounder: 'equal', businessModel: 'subscription' }), cash: 1e5 };
    const price = run(withAsk(base, { kind: 'ask', topic: 'price', values: [base.price, 11], options: ['yes', 'no'] }), { type: 'friendAnswer', msgId: 1, option: 'yes' });
    expect(price.price).toBe(11);
    const feature = featuresOf(base, content).map((f) => f.id).find((f) => !base.doneFeatures.includes(f))!;
    const queued = run(withAsk(base, { kind: 'ask', topic: 'feature', ref: feature, options: ['yes', 'no'] }), { type: 'friendAnswer', msgId: 1, option: 'yes' });
    expect(queued.tasks.some((t) => t.kind === 'feature' && t.featureId === feature)).toBe(true);
    const candidate = base.team!.candidates[0]!;
    const hired = run(withAsk(base, { kind: 'ask', topic: 'hire', ref: String(candidate.id), options: ['yes', 'no'] }), { type: 'friendAnswer', msgId: 1, option: 'yes' });
    expect(hired.team!.employees.some((e) => e.id === candidate.id)).toBe(true);
  });

  it('просит отдыха: отпустил — три дня не работает и возвращается бодрым; не отпустил — обида сильнее обычной', () => {
    const s = withAsk({ ...launchedGame({ cofounder: 'equal' }), cash: 1e5 }, { kind: 'ask', topic: 'rest', values: [3], options: ['yes', 'no'] });
    const yes = run(s, { type: 'friendAnswer', msgId: 1, option: 'yes' });
    expect(cofounderView(yes, content)!.marketingPct).toBe(0);
    const back = days(yes, cfg.taskDays.rest);
    expect(cofounderView(back, content)!.marketingPct).toBeGreaterThan(0);
    expect(inbox(back).some((m) => m.kind === 'done' && m.topic === 'rest')).toBe(true);
    const no = run(s, { type: 'friendAnswer', msgId: 1, option: 'no' });
    expect(no.cofounder!.mood).toBe(s.cofounder!.mood + cfg.mood.refuseRest);
  });

  it('не ответил в срок — друг обижается и пишет об этом', () => {
    const s = withAsk({ ...launchedGame({ cofounder: 'equal' }), cash: 1e5 }, { kind: 'ask', topic: 'ads', values: [40, 20], options: ['yes', 'half', 'no'] });
    const later = days(s, cfg.answerDays + 1);
    expect(inbox(later).find((m) => m.id === 1)!.answer).toBe('ignored');
    expect(inbox(later).some((m) => m.kind === 'urgent' && m.topic === 'ignored')).toBe(true);
    const answered = days(run(s, { type: 'friendAnswer', msgId: 1, option: 'half' }), cfg.answerDays + 1);
    expect(later.cofounder!.mood).toBeLessThan(answered.cofounder!.mood - 5);
  });
});

describe('поручения', () => {
  it('«Придумай рекламу»: на следующий день — три идеи из акций, выбрал — акция пошла', () => {
    const s: GameState = { ...launchedGame({ cofounder: 'equal' }), cash: 1e5, quality: 80 };
    const asked = run(s, { type: 'friendTask', task: 'pitch' });
    expect(inbox(asked).at(-1)).toMatchObject({ kind: 'me', topic: 'pitch' });
    expect(friendChatView(asked, content)!.task).toMatchObject({ id: 'pitch' });
    // Пока друг занят, второе поручение не дать.
    expect(applyCommand(asked, { type: 'friendTask', task: 'clients' }, content).ok).toBe(false);
    const next = tick(asked, quiet);
    const pitch = openAsk(next)!;
    expect(pitch.topic).toBe('pitch');
    expect(pitch.options!.length).toBeGreaterThanOrEqual(2);
    expect(pitch.options!.at(-1)).toBe('no');
    const idea = pitch.options![0]!;
    const started = run(next, { type: 'friendAnswer', msgId: pitch.id, option: idea });
    expect(started.campaigns!.active!.id).toBe(idea);
    expect(started.cash).toBeLessThan(next.cash);
  });

  it('«Найди клиентов»: неделю друг приводит в несколько раз больше людей, но устаёт', () => {
    const s: GameState = { ...launchedGame({ cofounder: 'equal' }), cash: 1e5 };
    const busy = run(s, { type: 'friendTask', task: 'clients' });
    expect(cofounderView(busy, content)!.marketingPct).toBeCloseTo(cofounderView(s, content)!.marketingPct * content.config.cofounder.clientsFactor * 0.94, 0);
    expect(busy.cofounder!.mood).toBe(s.cofounder!.mood + cfg.mood.clientsTask);
    expect(tick(busy, quiet).lastDay.organic).toBeGreaterThan(tick(s, quiet).lastDay.organic);
    const done = days(busy, cfg.taskDays.clients);
    expect(inbox(done).some((m) => m.kind === 'done' && m.topic === 'clients')).toBe(true);
    expect(friendChatView(done, content)!.task).toBeNull();
  });

  it('«Поговори с клиентами» — только до запуска; разговор засчитывается в общий счёт', () => {
    const s = newGame({ cofounder: 'equal' });
    expect(friendChatView(launchedGame({ cofounder: 'equal' }), content)!.tasks.find((t) => t.id === 'talk')!.blocked).toBe('launched');
    expect(friendChatView(s, content)!.tasks.find((t) => t.id === 'pitch')!.blocked).toBe('notLaunched');
    const talked = days(run(tick(s, quiet), { type: 'friendTask', task: 'talk' }), cfg.taskDays.talk);
    expect(inbox(talked).some((m) => m.kind === 'done' && m.topic === 'talk')).toBe(true);
    expect(talked.founderDay!.interviews).toBeGreaterThanOrEqual(2);
  });

  it('пока друг ждёт ответа на вопрос, поручение не дать', () => {
    const s = withAsk({ ...launchedGame({ cofounder: 'equal' }), cash: 1e5 }, { kind: 'ask', topic: 'ads', values: [40, 20], options: ['yes', 'half', 'no'] });
    expect(friendChatView(s, content)!.tasks.every((t) => t.blocked !== null)).toBe(true);
  });
});

describe('совместимость', () => {
  it('партия с другом, начатая до переписки, открывается: сообщения начинают приходить', () => {
    const s = newGame({ cofounder: 'equal' });
    const old: GameState = { ...s, cofounder: { ...s.cofounder!, inbox: undefined, seq: undefined, task: undefined, lastAsk: undefined } };
    expect(friendChatView(old, content)!.messages).toEqual([]);
    expect(inbox(days(old, 8)).length).toBeGreaterThan(0);
  });
});
