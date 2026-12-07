// Друг-сооснователь: открыть компанию вдвоём — как в жизни. Доля, работа на полдня и на полный день,
// настроение, уход с заработанной частью доли.
import { describe, expect, it } from 'vitest';
import { content } from '../src/content';
import { applyCommand, cofounderView, dailyLeaveChance, foundersShare, fundingBlock, tick, vestedPart, type GameContent, type GameState, type MonthReport } from '../src/core';
import { launchedGame, newGame, run } from './helpers';

const cfg = content.config.cofounder;
const quiet: GameContent = { ...content, events: [], milestones: [] };
const month = (n: number, revenue: number): MonthReport => ({ month: n, revenue, expenses: 0, profit: revenue, sideIncome: 0, users: 1000, paying: 100, cash: 0 });
const days = (s: GameState, n: number, c: GameContent = quiet): GameState => {
  for (let i = 0; i < n; i++) s = tick({ ...s, energy: 100 }, c);
  return s;
};

describe('начало: один или вдвоём', () => {
  it('один — как раньше; поровну — у каждого половина; 60 на 40 — у друга 40%', () => {
    const solo = newGame();
    expect(solo.cofounder).toBeUndefined();
    expect(newGame({ cofounder: 'solo' }).cofounder).toBeUndefined();
    const equal = newGame({ cofounder: 'equal' });
    expect(equal.founderShare).toBe(0.5);
    expect(equal.cofounder).toMatchObject({ share: 0.5, fullTime: false, leftDay: null, mood: cfg.startMood });
    const major = newGame({ cofounder: 'major' });
    expect(major.founderShare).toBeCloseTo(0.6, 9);
    expect(foundersShare(major)).toBeCloseTo(1, 9);
    // Стартовые деньги у всех одни: друг денег не приносит и сначала ничего не стоит.
    expect(equal.cash).toBe(solo.cash);
    expect(cofounderView(equal, content)).toMatchObject({ salaryPerMonth: 0, fullTime: false, cliffInDays: cfg.cliffDays });
  });

  it('доля зарабатывается четыре года, первый год — ничего', () => {
    expect(vestedPart(0, cfg)).toBe(0);
    expect(vestedPart(cfg.cliffDays - 1, cfg)).toBe(0);
    expect(vestedPart(cfg.cliffDays, cfg)).toBeCloseTo(0.25, 2);
    expect(vestedPart(cfg.vestingDays * 2, cfg)).toBe(1);
  });
});

describe('друг работает', () => {
  it('до запуска разговаривает с клиентами: продукт лучше попадает в рынок, разговоры общие с основателем', () => {
    const plain = days(newGame(), 30);
    const together = days(newGame({ cofounder: 'equal' }), 30);
    expect(together.market.fit).toBeGreaterThan(plain.market.fit * 1.1);
    expect(together.founderDay!.interviews).toBe(Math.min(content.config.founderDay.interviewsMax, Math.ceil(30 / cfg.interviewEveryDays)));
    expect(together.news!.some((n) => n.kind === 'cofounder' && n.id === 'interviews')).toBe(true);
    // Больше заданного числа разговоров не бывает ни у кого.
    expect(days(together, 60).founderDay!.interviews).toBe(content.config.founderDay.interviewsMax);
  });

  it('после запуска приводит людей, как маркетолог на полставки', () => {
    const solo = launchedGame();
    const withFriend: GameState = { ...solo, cofounder: newGame({ cofounder: 'equal' }).cofounder, founderShare: 0.5 };
    expect(tick(withFriend, quiet).lastDay.organic).toBeGreaterThan(tick(solo, quiet).lastDay.organic * 1.05);
    expect(cofounderView(withFriend, content)!.marketingPct).toBeCloseTo(cfg.skill * cfg.partTime * content.config.team.marketingPerPoint * 100, 0);
  });

  it('выходит на полный день, когда доход вдвое больше жизни в городе, — и компания платит ему на жизнь', () => {
    const base: GameState = { ...launchedGame({ cofounder: 'equal' }), cash: 100_000 };
    const poor = tick({ ...base, months: [month(0, base.livingCostPerMonth)] }, quiet);
    expect(poor.cofounder!.fullTime).toBe(false);
    const rich = tick({ ...base, months: [month(0, base.livingCostPerMonth * cfg.fullTimeRevenue)] }, quiet);
    expect(rich.cofounder!.fullTime).toBe(true);
    expect(rich.news!.some((n) => n.kind === 'cofounder' && n.id === 'fullTime')).toBe(true);
    const next = tick(rich, quiet);
    const solo = tick({ ...rich, cofounder: undefined }, quiet);
    expect(next.lastDay.salaryCost - solo.lastDay.salaryCost).toBeCloseTo(rich.livingCostPerMonth / 30, 6);
    expect(cofounderView(next, content)!.marketingPct).toBeGreaterThan(cofounderView(poor, content)!.marketingPct * 1.5);
  });
});

describe('инвесторы', () => {
  const fcfg = content.config.funding;
  const sure: GameContent = { ...quiet, config: { ...content.config, funding: { ...fcfg, interestMin: 0, interestMax: 1, investors: fcfg.investors.map((i) => ({ ...i, interest: 5 })) } } };
  const live = (): GameState => {
    const s = launchedGame({ cofounder: 'equal' });
    return {
      ...s,
      cash: 50_000,
      users: 1000,
      energy: 100,
      reputation: 50,
      modifiers: [],
      months: [month(0, 30_000), month(1, 30_000)],
      recentDays: Array.from({ length: 30 }, (_, i) => ({ day: s.day - 30 + i, cash: 50_000, users: 1000, paying: 0, revenue: 1000, expenses: 0 })),
    };
  };

  it('раунд уменьшает доли обоих основателей одинаково', () => {
    const s = live();
    const talking = applyCommand(s, { type: 'openRound', investorId: 'angels' }, sure);
    expect(talking.ok).toBe(true);
    const share = talking.ok ? talking.state.funding!.talks!.share : 0;
    const done = run(talking.ok ? talking.state : s, { type: 'closeRound' });
    expect(done.founderShare).toBeCloseTo(0.5 * (1 - share), 4);
    expect(done.cofounder!.share).toBeCloseTo(0.5 * (1 - share), 4);
    expect(foundersShare(done)).toBeCloseTo(1 - share, 4);
  });

  it('инвесторы смотрят на долю основателей вместе: у пары с половиной у каждого раунд не закрыт', () => {
    expect(fundingBlock(live(), content, fcfg.investors[0])).toBeNull();
  });
});

describe('настроение и уход', () => {
  it('без денег и без запуска полгода друг теряет веру и уходит без доли, если не прошло года', () => {
    let s: GameState = { ...newGame({ cofounder: 'equal' }), day: cfg.stallDays, cash: 10, rush: true };
    s = { ...s, lastDay: { ...s.lastDay, expenses: 100 } };
    let warned = false;
    for (let i = 0; i < 400 && s.cofounder!.leftDay === null; i++) {
      s = tick({ ...s, energy: 100, cash: 10, rush: true, status: 'running' }, quiet);
      if (s.news?.some((n) => n.kind === 'cofounder' && n.id === 'unhappy')) warned = true;
    }
    expect(warned).toBe(true);
    expect(s.cofounder!.leftDay).not.toBeNull();
    expect(s.cofounder!.keptShare).toBe(0);
    // Незаработанная доля погашена: основатель снова владеет всей компанией.
    expect(s.founderShare).toBe(1);
    expect(s.news!.some((n) => n.kind === 'cofounder' && n.id === 'left')).toBe(true);
    // Ушедший друг больше не работает и ничего не стоит.
    expect(cofounderView(s, content)).toMatchObject({ active: false, fullTime: false, salaryPerMonth: 0, marketingPct: 0 });
  });

  it('после первого года уходит с заработанной частью, остальная погашается', () => {
    const s: GameState = { ...newGame({ cofounder: 'equal' }), day: cfg.vestingDays / 2 };
    const c = { ...s.cofounder!, mood: 5, lowDays: cfg.leaveAfterDays - 1 };
    const gone = tick({ ...s, cofounder: c, cash: 10, rush: true, lastDay: { ...s.lastDay, expenses: 100 } }, quiet);
    expect(gone.cofounder!.leftDay).not.toBeNull();
    // Заработана половина его 50% = 25% акций; погашены ещё 25%. Из оставшихся 75% у друга треть, у основателя две трети.
    expect(gone.cofounder!.keptShare).toBeCloseTo(1 / 3, 3);
    expect(gone.founderShare).toBeCloseTo(2 / 3, 3);
  });

  it('как в жизни: при обычном настроении за год уходит около 7%, за четыре — около четверти; при плохом — чаще, при хорошем — реже', () => {
    const year = (mood: number) => 1 - Math.pow(1 - dailyLeaveChance(mood, cfg), 365);
    expect(year(cfg.startMood)).toBeCloseTo(cfg.leavePerYear, 3);
    const fourYears = 1 - Math.pow(1 - year(cfg.startMood), 4);
    expect(fourYears).toBeGreaterThan(0.2);
    expect(fourYears).toBeLessThan(0.3);
    expect(year(30)).toBeGreaterThan(year(cfg.startMood) * 3);
    expect(year(90)).toBeLessThan(year(cfg.startMood));
  });

  it('уход сооснователя бьёт по команде и репутации', () => {
    const base = launchedGame({ cofounder: 'equal' });
    const s: GameState = { ...base, reputation: 50, cofounder: { ...base.cofounder!, mood: 5, lowDays: cfg.leaveAfterDays - 1 }, cash: 10, lastDay: { ...base.lastDay, expenses: 100 } };
    const kept = tick({ ...s, cofounder: { ...s.cofounder!, lowDays: 0, mood: 90 } }, quiet);
    const gone = tick(s, quiet);
    expect(gone.cofounder!.leftDay).not.toBeNull();
    expect(gone.cofounder!.leftWhy).toBe('mood');
    expect(gone.reputation).toBeLessThan(kept.reputation - cfg.leaveReputationHit + 0.5);
  });

  it('когда дела идут — настроение хорошее, друг никуда не собирается', () => {
    const s: GameState = { ...launchedGame({ cofounder: 'equal' }), cash: 100_000, months: [month(0, 1000), month(1, 2000)] };
    const view = cofounderView(s, content)!;
    expect(view.reasons).toEqual(expect.arrayContaining(['launched', 'growing']));
    expect(view.moodTarget).toBeGreaterThan(cfg.startMood);
    expect(view.leavingInDays).toBeNull();
  });
});

describe('совместимость', () => {
  it('старое сохранение без друга открывается и идёт как раньше', () => {
    const old = newGame();
    expect(cofounderView(old, content)).toBeNull();
    const a = days(old, 20);
    expect(a.cofounder).toBeUndefined();
    expect(a.founderShare).toBeUndefined();
  });
});
