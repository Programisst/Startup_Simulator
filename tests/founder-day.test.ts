// Дела дня основателя: вместо кода — разговоры с клиентами, страница со списком ожидания, встреча основателей, срочный заказ.
import { describe, expect, it } from 'vitest';
import { content } from '../src/content';
import { applyCommand, founderDaysView, founderWorkPerDay, gigPay, teamOf, tick, type GameContent, type GameState } from '../src/core';
import { launchedGame, newGame, run } from './helpers';

const cfg = content.config.founderDay;
const quiet: GameContent = { ...content, events: [], milestones: [] };
const act = (s: GameState, action: 'interviews' | 'landing' | 'meetup' | 'gig') => run(s, { type: 'dayAction', action });
const working = (): GameState => run({ ...newGame(), energy: 100 }, { type: 'queueFeature', featureId: 'core' });

describe('дело дня отнимает день у продукта', () => {
  it('в день дела основатель не работает над продуктом, команда работает; на следующий день — снова работает', () => {
    const s = working();
    const busy = act(s, 'interviews');
    expect(founderWorkPerDay(busy, content.config)).toBe(0);
    expect(tick(busy, quiet).tasks[0]!.progress).toBe(0);
    expect(tick(s, quiet).tasks[0]!.progress).toBeGreaterThan(0);
    const tomorrow = tick(busy, quiet);
    expect(founderWorkPerDay(tomorrow, content.config)).toBeGreaterThan(0);
  });

  it('одно дело в день; на отдыхе, без сил и после конца партии — нельзя', () => {
    const s = working();
    const done = act(s, 'interviews');
    expect(applyCommand(done, { type: 'dayAction', action: 'gig' }, content)).toEqual({ ok: false, error: 'dayActionUnavailable' });
    expect(founderDaysView(done, content).today).toBe('interviews');
    expect(founderDaysView(done, content).actions.every((a) => a.blocked === 'done')).toBe(true);
    expect(applyCommand({ ...s, resting: true }, { type: 'dayAction', action: 'interviews' }, content).ok).toBe(false);
    expect(founderDaysView({ ...s, energy: 5 }, content).actions.find((a) => a.id === 'gig')!.blocked).toBe('energy');
    expect(applyCommand({ ...s, status: 'bankrupt' }, { type: 'dayAction', action: 'gig' }, content).ok).toBe(false);
    // Силы уходят сразу.
    expect(done.energy).toBe(100 - cfg.energy.interviews);
  });
});

describe('разговоры с будущими клиентами', () => {
  it('продукт лучше попадает в рынок; каждый следующий разговор даёт меньше; не больше заданного числа', () => {
    let s = working();
    const fit0 = s.market.fit;
    const gains: number[] = [];
    for (let i = 0; i < cfg.interviewsMax; i++) {
      const before = s.market.fit;
      expect(founderDaysView(s, content).actions[0]!.value).toBeCloseTo(cfg.interviewFit * cfg.interviewDecay ** i * 100, 1);
      s = act(s, 'interviews');
      gains.push(s.market.fit / before - 1);
      s = tick({ ...s, energy: 100 }, quiet);
    }
    for (let i = 1; i < gains.length; i++) expect(gains[i]!).toBeLessThan(gains[i - 1]!);
    expect(s.market.fit / fit0).toBeLessThan(1.25);
    expect(s.market.fit / fit0).toBeGreaterThan(1.15);
    expect(founderDaysView(s, content).actions[0]!.blocked).toBe('limit');
    expect(s.news?.some((n) => n.kind === 'founderDay' && n.id === 'interviews')).toBe(true);
  });

  it('лучшее попадание — больше людей находят продукт сами', () => {
    const plain = launchedGame();
    const talked = act({ ...plain, energy: 100 }, 'interviews');
    expect(tick(talked, quiet).lastDay.organic).toBeGreaterThan(tick(plain, quiet).lastDay.organic);
  });
});

describe('страница со списком ожидания', () => {
  it('стоит денег один раз; до запуска собирает подписчиков; в день запуска часть приходит пользователями', () => {
    let s = act(working(), 'landing');
    expect(s.cash).toBe(working().cash - cfg.landingCost);
    expect(founderDaysView(s, content).waitlist).toEqual({ subscribers: 0, atLaunch: 0 });
    for (let i = 0; i < 40; i++) s = tick({ ...s, energy: 100 }, quiet);
    const view = founderDaysView(s, content).waitlist!;
    expect(view.subscribers).toBeGreaterThan(10);
    expect(view.atLaunch).toBe(Math.floor(s.founderDay!.waitlist! * cfg.waitlistConversion));
    // Вторую страницу не сделать.
    expect(founderDaysView({ ...s, day: s.day + 1 }, content).actions.find((a) => a.id === 'landing')!.blocked).toBe('already');
    const done = { ...s, doneFeatures: ['core'], tasks: [] };
    const launched = run(done, { type: 'launch' });
    expect(launched.users).toBe(done.users + view.atLaunch);
    expect(launched.founderDay!.waitlist).toBeNull();
    // После запуска страница больше не нужна и не делается.
    expect(founderDaysView({ ...launchedGame(), energy: 100 }, content).actions.find((a) => a.id === 'landing')!.blocked).toBe('launched');
  });

  it('без страницы запуск идёт как раньше', () => {
    const done = { ...working(), doneFeatures: ['core'], tasks: [] };
    expect(run(done, { type: 'launch' }).users).toBe(done.users);
  });
});

describe('встреча основателей и срочный заказ', () => {
  it('встреча: билет, репутация, свежий список кандидатов прямо сейчас; следующая — не раньше чем через две недели', () => {
    const s = { ...working(), reputation: 40 };
    const met = act(s, 'meetup');
    expect(met.cash).toBe(s.cash - cfg.meetupCost);
    expect(met.reputation).toBe(40 + cfg.meetupReputation);
    const before = teamOf(s, content).candidates.map((c) => c.id);
    const next = tick(met, quiet);
    expect(teamOf(next, content).candidates.map((c) => c.id)).not.toEqual(before);
    expect(founderDaysView(next, content).actions.find((a) => a.id === 'meetup')).toMatchObject({ blocked: 'cooldown', waitDays: cfg.meetupCooldownDays - 1 });
  });

  it('заказ: деньги сразу, полтора дневных заработка подработки; много сил; раз в неделю', () => {
    const s = working();
    const pay = gigPay(s, cfg);
    expect(pay).toBe(Math.round((s.sideJobIncomePerMonth / 30) * cfg.gigMultiplier));
    const done = act(s, 'gig');
    expect(done.cash).toBe(s.cash + pay);
    expect(done.energy).toBe(100 - cfg.energy.gig);
    expect(founderDaysView(tick(done, quiet), content).actions.find((a) => a.id === 'gig')!.blocked).toBe('cooldown');
    expect(applyCommand({ ...done, day: done.day + cfg.gigCooldownDays }, { type: 'dayAction', action: 'gig' }, content).ok).toBe(true);
    // Заказ не выгоднее подработки по времени настолько, чтобы её заменить: только раз в неделю.
    expect(cfg.gigCooldownDays).toBeGreaterThanOrEqual(7);
  });
});

describe('совместимость', () => {
  it('старое сохранение без дел дня открывается и идёт как раньше', () => {
    const old = working();
    expect(old.founderDay).toBeUndefined();
    expect(founderDaysView(old, content)).toMatchObject({ today: null, waitlist: null });
    expect(tick(old, quiet).founderDay).toBeUndefined();
  });
});
