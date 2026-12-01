// Потолок роста: чем больше компания, тем медленнее она растёт сама по себе.
// Маленькой компании он не мешает; выросшей — ограничивает бесплатный приток, но не рекламу.
import { describe, expect, it } from 'vitest';
import { content } from '../src/content';
import { freeInflowCap, growthBoost, growthView, referenceChurn, teamOf, tick, yearlyCeiling, type Employee, type GameContent, type GameState } from '../src/core';
import { launchedGame } from './helpers';

const cfg = content.config.growth;
const quiet: GameContent = { ...content, events: [], milestones: [] };
/** Та же игра без потолка — чтобы видеть, что именно он меняет. */
const unlimited: GameContent = { ...quiet, config: { ...quiet.config, growth: { ...cfg, freeBelow: Infinity } } };

/** Компания с отличным продуктом и users пользователями, которая последние 30 дней приносит perMonth в месяц. */
function company(perMonth: number, users = 100_000, base: GameState = launchedGame({ productType: 'social', audienceId: 'everyone', businessModel: 'ads' })): GameState {
  return {
    ...base,
    cash: 1e9,
    users,
    paying: 0,
    capacity: 100_000_000,
    reputation: 80,
    // Продукт доведён: качество близко к 100, иначе до потолка компания не достаёт.
    polish: 500,
    quality: 95,
    energy: 100,
    modifiers: [],
    recentDays: Array.from({ length: 90 }, (_, i) => ({ day: base.day - 90 + i, cash: 1e9, users, paying: 0, revenue: perMonth / 30, expenses: 0 })),
  };
}
const marketer = (id: number): Employee => ({ id, role: 'marketer', skill: 1.5, trait: 'calm', salaryAsk: 2000, salary: 2000, nameSeed: id, hiredDay: 0, motivation: 80 });
const free = (s: GameState) => s.lastDay.organic + s.lastDay.viral;

describe('потолок по размеру компании', () => {
  it('пока доход мал, потолка нет', () => {
    expect(yearlyCeiling(0, cfg)).toBe(Infinity);
    expect(yearlyCeiling(cfg.freeBelow, cfg)).toBe(Infinity);
    expect(freeInflowCap(company(cfg.freeBelow - 1), content)).toBe(Infinity);
    expect(growthView(company(1000), content)).toMatchObject({ active: false, yearlyCeiling: null, capPct: null, capped: false, startsAt: cfg.freeBelow });
  });

  it('чем больше компания, тем ниже потолок — и он никогда не выше заданного предела', () => {
    let previous = Infinity;
    for (const revenue of [3001, 5000, 10_000, 30_000, 100_000, 300_000, 1_000_000, 3_000_000, 10_000_000]) {
      const ceiling = yearlyCeiling(revenue, cfg);
      expect(ceiling, String(revenue)).toBeLessThanOrEqual(cfg.max);
      expect(ceiling, String(revenue)).toBeLessThanOrEqual(previous);
      expect(ceiling, String(revenue)).toBeGreaterThan(1);
      previous = ceiling;
    }
  });

  it('числа — между лучшей четвертью частных компаний и лучшими венчурными', () => {
    // Лучшие венчурные («тройной, тройной, двойной»): ×3 при $2–6 млн годового дохода, ×2 при $18–72 млн.
    // Обычная частная компания растёт на 22–30% в год.
    const at = (perMonth: number) => yearlyCeiling(perMonth, cfg);
    expect(at(30_000)).toBeGreaterThan(3);
    expect(at(30_000)).toBeLessThan(5);
    expect(at(170_000)).toBeGreaterThan(2);
    expect(at(170_000)).toBeLessThan(3);
    expect(at(1_500_000)).toBeGreaterThan(1.3);
    expect(at(1_500_000)).toBeLessThan(2);
    expect(at(6_000_000)).toBeGreaterThan(1.2);
    expect(at(6_000_000)).toBeLessThan(1.6);
  });

  it('маркетологи, акции и статьи поднимают потолок, но не во всю силу и не выше предела', () => {
    const base = yearlyCeiling(300_000, cfg, 1);
    const strong = yearlyCeiling(300_000, cfg, 3);
    expect(strong).toBeGreaterThan(base);
    // Втрое больший приток — далеко не втрое больший рост.
    expect(strong).toBeLessThan(base * 1.3);
    expect(yearlyCeiling(5000, cfg, 50)).toBe(cfg.max);
    // Давление угрозы (множитель меньше единицы) потолок опускает.
    expect(yearlyCeiling(300_000, cfg, 0.75)).toBeLessThan(base);
  });
});

describe('потолок в ходе партии', () => {
  it('маленькая компания растёт как раньше: день в день', () => {
    let a = launchedGame();
    let b = a;
    for (let i = 0; i < 120; i++) {
      a = tick({ ...a, energy: 100 }, quiet);
      b = tick({ ...b, energy: 100 }, unlimited);
    }
    expect(a.users).toBe(b.users);
    expect(a.cash).toBe(b.cash);
    expect(a.lastDay.inflowCapped).toBeUndefined();
  });

  it('у выросшей компании бесплатный приток упирается в потолок, а доли «нашли сами» и «по совету» сохраняются', () => {
    const s = company(300_000);
    const capped = tick(s, quiet);
    const open = tick(s, unlimited);
    expect(capped.lastDay.inflowCapped).toBe(true);
    expect(free(capped)).toBeLessThan(free(open) * 0.7);
    expect(capped.lastDay.organic / capped.lastDay.viral).toBeCloseTo(open.lastDay.organic / open.lastDay.viral, 6);
    // Приток за день — не больше потолка (с дневным разбросом ±10%).
    const perDay = (s.users * freeInflowCap(s, content)) / 30;
    expect(free(capped)).toBeGreaterThan(perDay * 0.89);
    expect(free(capped)).toBeLessThan(perDay * 1.11);
  });

  it('потолок — это уход у образцового продукта плюс разрешённый прирост', () => {
    const s = company(300_000);
    const ceiling = yearlyCeiling(300_000, cfg, growthBoost(s, content));
    expect(freeInflowCap(s, content)).toBeCloseTo(referenceChurn(s, content) + Math.log(ceiling) / 12, 9);
    // Образец не зависит от рынка партии: просьбы пользователей, снизившие уход, остаются выигрышем.
    const better: GameState = { ...s, market: { ...s.market, churnBase: s.market.churnBase * 0.7 } };
    expect(referenceChurn(better, content)).toBe(referenceChurn(s, content));
    expect(tick(better, quiet).lastDay.churned).toBeLessThan(tick(s, quiet).lastDay.churned * 0.75);
    expect(free(tick(better, quiet))).toBeCloseTo(free(tick(s, quiet)), 6);
  });

  it('реклама потолком не ограничена: это способ расти быстрее', () => {
    const s: GameState = { ...company(300_000), adSpendPerDay: 5000 };
    const capped = tick(s, quiet);
    const open = tick(s, unlimited);
    expect(capped.lastDay.paid).toBeGreaterThan(0);
    expect(capped.lastDay.paid).toBe(open.lastDay.paid);
    expect(capped.lastDay.inflowCapped).toBe(true);
  });

  it('плохой продукт потолок не спасает: люди уходят чаще, а приходит столько же', () => {
    const good = tick(company(300_000), quiet);
    const buggy = tick({ ...company(300_000), bugs: 20 }, quiet);
    expect(buggy.lastDay.churned).toBeGreaterThan(good.lastDay.churned * 1.5);
    expect(free(buggy)).toBeLessThanOrEqual(free(good) * 1.001);
  });

  it('спад рынка бьёт в полную силу: уход растёт, потолок не поднимается следом', () => {
    const calm = company(300_000);
    const hit: GameState = { ...calm, threats: { active: { kind: 'downturn', startDay: calm.day - 10, untilDay: calm.day + 300, response: null, success: null, paid: 0 }, endedDay: null, last: null, count: 1 } };
    const a = tick(calm, quiet).lastDay;
    const b = tick(hit, quiet).lastDay;
    expect(b.churned).toBeGreaterThan(a.churned * 1.4);
    expect(b.organic + b.viral).toBeLessThan(a.organic + a.viral);
  });

  it('команда маркетологов поднимает потолок', () => {
    const alone = company(300_000);
    const withTeam: GameState = { ...alone, team: { ...teamOf(alone, content), employees: [1, 2, 3, 4].map(marketer) } };
    expect(growthBoost(withTeam, content)).toBeGreaterThan(growthBoost(alone, content) * 1.5);
    expect(freeInflowCap(withTeam, content)).toBeGreaterThan(freeInflowCap(alone, content));
    expect(free(tick(withTeam, quiet))).toBeGreaterThan(free(tick(alone, quiet)));
  });

  it('старое сохранение большой компании открывается: потолок просто начинает действовать', () => {
    const old = company(5_000_000, 2_000_000);
    const next = tick(old, quiet);
    expect(next.status).toBe('running');
    expect(next.lastDay.inflowCapped).toBe(true);
    expect(next.users).toBeGreaterThan(0);
  });
});

describe('сводка для экрана', () => {
  it('выросшей компании показывает потолок, сколько пришло бы без него и долю рекламы', () => {
    const s = tick({ ...company(300_000), adSpendPerDay: 5000 }, quiet);
    const view = growthView(s, content);
    expect(view.active).toBe(true);
    expect(view.yearlyCeiling).toBeGreaterThan(1.5);
    expect(view.yearlyCeiling).toBeLessThan(3);
    expect(view.yearlyCeilingBase).toBeLessThanOrEqual(view.yearlyCeiling!);
    expect(view.capped).toBe(true);
    expect(view.naturalPct).toBeGreaterThan(view.capPct!);
    expect(view.paidSharePct).toBeGreaterThan(0);
    expect(view.paidSharePct).toBeLessThan(100);
  });

  it('если продукт слаб, до потолка компания не достаёт — экран это говорит', () => {
    const weak: GameState = { ...company(300_000, 100_000, launchedGame()), polish: 0, quality: 20, reputation: 10 };
    const view = growthView(weak, content);
    expect(view.active).toBe(true);
    expect(view.capped).toBe(false);
    expect(view.naturalPct).toBeLessThan(view.capPct!);
  });
});
