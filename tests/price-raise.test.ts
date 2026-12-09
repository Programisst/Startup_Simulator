// Цена подписки как в жизни: подняли цену — кому она не по карману, отменяют подписку сразу,
// а не платят новую цену ещё месяц. Раньше цена $9 999 давала миллионы за пару минут.
import { describe, expect, it } from 'vitest';
import { content } from '../src/content';
import { keepOnPriceRaise, tick, type GameContent, type GameState } from '../src/core';
import { launchedGame, run } from './helpers';

const quiet: GameContent = { ...content, events: [], milestones: [] };
/** Запущенная подписка с тысячей платящих по цене рынка. */
const subscribed = (): GameState => {
  const s = launchedGame({ businessModel: 'subscription' });
  return { ...s, price: s.market.priceRef, users: 5000, paying: 1000, capacity: 10_000 };
};
const days = (s: GameState, n: number): GameState => {
  for (let i = 0; i < n; i++) s = tick({ ...s, energy: 100 }, quiet);
  return s;
};

describe('подняли цену подписки', () => {
  it('цена в 1000 раз выше рынка: подписку отменяют почти все сразу, денег за день — копейки', () => {
    const s = subscribed();
    const greedy = run(s, { type: 'setPrice', price: s.market.priceRef * 1000 });
    expect(greedy.paying).toBeLessThan(1);
    expect(greedy.users).toBe(s.users);
    expect(greedy.news!.at(-1)).toMatchObject({ kind: 'price', value: 1000 });
    // За неделю такая цена приносит меньше, чем обычная.
    const week = (x: GameState) => days(x, 7).cash - x.cash;
    expect(week(greedy)).toBeLessThan(week(s));
  });

  it('вдвое дороже рынка остаётся примерно треть; +10% — теряется около десятой части; снизили — не уходит никто', () => {
    const ref = 10;
    expect(keepOnPriceRaise(ref, ref * 2, ref)).toBeCloseTo(Math.exp(-1), 5);
    expect(keepOnPriceRaise(ref, ref * 1.1, ref)).toBeGreaterThan(0.88);
    expect(keepOnPriceRaise(ref, ref * 1.1, ref)).toBeLessThan(0.92);
    expect(keepOnPriceRaise(ref * 2, ref, ref)).toBe(1);
    expect(keepOnPriceRaise(ref * 0.5, ref, ref)).toBe(1);
  });

  it('по шагам не обойти: десять подорожаний по чуть-чуть теряют столько же, сколько одно большое', () => {
    const s = subscribed();
    let steps = s;
    for (let i = 1; i <= 10; i++) steps = run(steps, { type: 'setPrice', price: s.market.priceRef * (1 + i * 0.2) });
    const once = run(s, { type: 'setPrice', price: s.market.priceRef * 3 });
    expect(steps.paying).toBeCloseTo(once.paying, 6);
  });

  it('разовая покупка и до первых платящих цена меняется без потерь', () => {
    const one = launchedGame({ businessModel: 'oneTime' });
    expect(run(one, { type: 'setPrice', price: 9999 }).news?.at(-1)?.kind).not.toBe('price');
    const s = { ...subscribed(), paying: 0 };
    expect(run(s, { type: 'setPrice', price: 9999 }).paying).toBe(0);
  });
});
