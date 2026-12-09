// @vitest-environment jsdom
// Ход времени виден: номер дня, полоска дня, «пауза» и чем кончился вчерашний день.
import { describe, expect, it } from 'vitest';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import '../src/ui/i18n';
import { content } from '../src/content';
import { tick } from '../src/core';
import { RoomControls } from '../src/ui/office/RoomControls';
import { DAY_MS, useStore } from '../src/ui/store';
import { newGame } from './helpers';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const missing = (text: string | null) => text?.match(/\btop\.[a-z][A-Za-z0-9_.]+/g) ?? [];

function show() {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  act(() => root.render(<RoomControls />));
  return { container, close: () => { act(() => root.unmount()); container.remove(); } };
}

describe('ход дня у кнопок времени', () => {
  it('на паузе: номер дня, мигающая «пауза», полоска стоит', () => {
    useStore.setState({ game: newGame(), speed: 0, yesterday: null });
    const { container, close } = show();
    const card = container.querySelector('[data-day]') as HTMLElement;
    expect(card.dataset.day).toBe('1');
    expect(card.dataset.running).toBe('false');
    expect(card.textContent).toContain('День 1');
    expect(card.textContent).toContain('пауза');
    expect((container.querySelector('.lm-day-fill') as HTMLElement).style.animationPlayState).toBe('paused');
    // В первый день вчерашнего дня ещё не было.
    expect(container.querySelector('[data-day-delta]')).toBeNull();
    expect(missing(container.textContent)).toEqual([]);
    close();
  });

  it('время идёт: полоска заполняется за игровой день, на быстрой скорости — быстрее', () => {
    useStore.setState({ game: newGame(), speed: 1 });
    const { container, close } = show();
    const fill = () => container.querySelector('.lm-day-fill') as HTMLElement;
    expect(fill().style.animationPlayState).toBe('running');
    expect(fill().style.animationDuration).toBe(`${DAY_MS}ms`);
    expect(container.textContent).toContain('идёт');
    act(() => useStore.setState({ speed: 36 }));
    expect(fill().style.animationDuration).toBe(`${DAY_MS / 36}ms`);
    close();
  });

  it('новый день: номер меняется, полоска начинается заново, видно, сколько ушло за вчера', () => {
    const game = newGame();
    useStore.setState({ game, speed: 1 });
    const { container, close } = show();
    const before = container.querySelector('.lm-day-fill');
    const next = tick(game, { ...content, events: [], milestones: [] });
    // Так делает шаг дня в игре: запоминает, сколько денег прибавилось или ушло за день.
    act(() => useStore.setState({ game: next, yesterday: { day: next.day, delta: next.cash - game.cash }, dayStartCash: next.cash }));
    expect((container.querySelector('[data-day]') as HTMLElement).dataset.day).toBe('2');
    expect(container.querySelector('.lm-day-fill')).not.toBe(before);
    const delta = container.querySelector('[data-day-delta]') as HTMLElement;
    const expected = next.cash - game.cash;
    expect(Number(delta.dataset.dayDelta)).toBe(Math.round(expected));
    expect(expected).toBeLessThan(0);
    expect(delta.textContent).toMatch(/^вчера −\$\d+/);
    close();
  });

  it('пока игра ждёт решения по событию, так и написано', () => {
    useStore.setState({ game: { ...newGame(), pendingEvent: 'badReview' }, speed: 1 });
    const { container, close } = show();
    expect(container.textContent).toContain('ждёт решения');
    expect((container.querySelector('[data-day]') as HTMLElement).dataset.running).toBe('false');
    close();
  });
});

describe('сумма за вчера считается по деньгам на начало и конец дня', () => {
  it('шаг дня в игре запоминает разницу — вместе с заработком за дело дня', async () => {
    const { content: c } = await import('../src/content');
    const game = { ...newGame(), energy: 100 };
    useStore.setState({ game, yesterday: null, dayStartCash: game.cash });
    useStore.getState().dispatch({ type: 'dayAction', action: 'gig' });
    const afterGig = useStore.getState().game!;
    expect(afterGig.cash).toBeGreaterThan(game.cash);
    useStore.getState().step();
    const s = useStore.getState();
    expect(s.yesterday).toEqual({ day: 1, delta: s.game!.cash - game.cash });
    expect(s.yesterday!.delta).toBeGreaterThan(0);
    expect(s.dayStartCash).toBe(s.game!.cash);
    expect(c.config.founderDay.gigMultiplier).toBeGreaterThan(1);
  });
});
