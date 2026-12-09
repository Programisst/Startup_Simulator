// «Окупится ли» маркетинг: ценность человека, цена человека из канала, ожидаемый итог акции.
import { describe, expect, it } from 'vitest';
import { content } from '../src/content';
import { GOOD_RATIO, inflowPerDay, paybackView, tick, type GameContent, type GameState } from '../src/core';
import { STARTS, startGame } from '../tools/balance/exploits';
import { launchedGame } from './helpers';

const quiet: GameContent = { ...content, events: [], milestones: [] };
/** Запущенная подписка с доходом: тысяча людей, двести платят. */
const earning = (): GameState => {
  let s: GameState = { ...launchedGame({ businessModel: 'subscription' }), cash: 1e5, users: 1000, paying: 200, capacity: 5000 };
  for (let i = 0; i < 30; i++) s = tick({ ...s, energy: 100 }, quiet);
  return s;
};

describe('ценность человека', () => {
  it('до первых денег окупаемость не выдумывается', () => {
    const v = paybackView(launchedGame({ businessModel: 'subscription' }), content);
    expect(v.userValue).toBeNull();
    expect(v.channels.every((c) => c.verdict === null)).toBe(true);
  });

  it('подписка: доход за месяц на человека × сколько месяцев он остаётся (не дольше трёх лет)', () => {
    const s = earning();
    const v = paybackView(s, content);
    const revenue = s.recentDays.slice(-30).reduce((sum, d) => sum + d.revenue, 0);
    expect(v.perUserMonth).toBeCloseTo(revenue / s.users, 6);
    expect(v.lifetimeMonths).toBeGreaterThan(1);
    expect(v.lifetimeMonths).toBeLessThanOrEqual(36);
    expect(v.userValue).toBeCloseTo(v.perUserMonth! * v.lifetimeMonths, 6);
  });

  it('разовая покупка: новый человек платит один раз, помесячного дохода нет', () => {
    const v = paybackView({ ...launchedGame({ businessModel: 'oneTime' }), price: 20 }, content);
    expect(v.perUserMonth).toBeNull();
    expect(v.userValue).toBeGreaterThan(0);
    expect(v.channels.every((c) => c.paybackMonths === null)).toBe(true);
  });
});

describe('каналы', () => {
  it('человек дороже своей ценности — «не окупится»; дешевле втрое — «с запасом»', () => {
    const s = earning();
    const v = paybackView(s, content);
    for (const c of v.channels) {
      expect(c.costPerUser).toBeGreaterThan(0);
      const expected = v.userValue! >= c.costPerUser * GOOD_RATIO ? 'good' : v.userValue! >= c.costPerUser ? 'ok' : 'loss';
      expect(c.verdict, c.id).toBe(expected);
      expect(c.paybackMonths).toBeCloseTo(c.costPerUser / v.perUserMonth!, 6);
    }
  });

  it('чем больше бюджет, тем дороже человек — и тем дольше окупается', () => {
    const s = earning();
    const small = paybackView(s, content).channels.find((c) => c.id === 'search')!;
    const big = paybackView({ ...s, adSpendPerDay: 2000 }, content).channels.find((c) => c.id === 'search')!;
    expect(big.costPerUser).toBeGreaterThan(small.costPerUser);
  });
});

describe('акции', () => {
  it('приток за день считается так же, как в шаге дня (с точностью до дневного разброса ±10%)', () => {
    const s = earning();
    const next = tick(s, quiet).lastDay;
    const real = next.paid + next.organic + next.viral;
    expect(inflowPerDay(s, content)).toBeGreaterThan(real * 0.88);
    expect(inflowPerDay(s, content)).toBeLessThan(real * 1.12);
  });

  it('пока компания мала и потолка нет, акция даёт людей сверх обычного; их ценность сравнивается с ценой акции', () => {
    let small: GameState = { ...launchedGame({ businessModel: 'subscription' }), cash: 1e5, users: 300, paying: 20, capacity: 5000 };
    for (let i = 0; i < 30; i++) small = tick({ ...small, energy: 100 }, quiet);
    const v = paybackView(small, content);
    expect(v.capped).toBe(false);
    for (const c of v.campaigns) {
      expect(c.expectedUsers, c.id).toBeGreaterThan(0);
      if (c.cost > 0) expect(c.verdict, c.id).toBe(c.expectedValue! >= c.cost * GOOD_RATIO ? 'good' : c.expectedValue! >= c.cost ? 'ok' : 'loss');
    }
  });

  it('компания упёрлась в потолок роста — акция даёт мало людей, и экран честно говорит «не окупится»', () => {
    // Так сейчас устроены акции: они поднимают потолок слабо (docs/02-economy.md, раздел 46). Экран не обещает лишнего.
    const s = startGame(STARTS[1]!);
    const v = paybackView(s, content);
    expect(v.capped).toBe(true);
    const paid = v.campaigns.filter((c) => c.cost > 0);
    expect(paid.every((c) => c.verdict === 'loss')).toBe(true);
  });
});
