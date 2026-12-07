// @vitest-environment jsdom
// Свой канал на экране: вкладка «Соцсети» в телефоне, выключатели площадок, ролики с комментариями; съёмка у окна в сцене.
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import '../src/ui/i18n';
import { content } from '../src/content';
import { tick, type GameState } from '../src/core';
import { FeedList } from '../src/ui/components/Feed';
import { Phone } from '../src/ui/components/Phone';
import { taskFromText } from '../src/ui/components/friendWords';
import { useStore } from '../src/ui/store';
import { launchedGame, newGame, run } from './helpers';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const missing = (text: string | null) => text?.match(/\b(social|feed|friendChat|phone)\.[a-z][A-Za-z0-9_.]+/g) ?? [];
const quiet = { ...content, events: [], milestones: [] };
const originalScrollTo = Object.getOwnPropertyDescriptor(Element.prototype, 'scrollTo');
let container: HTMLDivElement;
let root: ReturnType<typeof createRoot>;
beforeEach(() => {
  vi.useFakeTimers();
  Element.prototype.scrollTo = vi.fn();
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
  if (originalScrollTo) Object.defineProperty(Element.prototype, 'scrollTo', originalScrollTo);
  else Reflect.deleteProperty(Element.prototype, 'scrollTo');
  vi.useRealTimers();
});

const posted = (base: GameState, n: number): GameState => {
  let s = base;
  for (let i = 0; i < n; i++) s = tick(run({ ...s, energy: 100 }, { type: 'socialPost', format: i % 2 ? 'fun' : 'useful' }), quiet);
  return s;
};

describe('вкладка «Соцсети»', () => {
  it('появляется после первого ролика: площадки, подписчики за день, ролики с комментариями; площадку можно выключить', () => {
    useStore.setState({ game: newGame(), tutorial: false });
    act(() => root.render(<Phone step={null} />));
    expect(container.querySelector<HTMLElement>('.ph-wrap')!.hidden).toBe(true);
    useStore.setState({ game: posted({ ...launchedGame(), cash: 1e5, quality: 80 }, 12) });
    act(() => root.render(<Phone step={null} />));
    expect(container.querySelector<HTMLElement>('.ph-wrap')!.hidden).toBe(false);
    act(() => container.querySelector<HTMLButtonElement>('.ph-icon')!.click());
    act(() => container.querySelector<HTMLButtonElement>('[data-phone-tab="social"]')!.click());
    const app = container.querySelector('[data-social-app]')!;
    expect(app.querySelectorAll('[data-social-platform]')).toHaveLength(4);
    expect(app.querySelector('[data-social-platform="shorts"]')!.textContent).toMatch(/\d+ подписчиков/);
    expect(app.querySelectorAll('[data-social-post]').length).toBeGreaterThan(0);
    expect(app.textContent).toContain('Мигом');
    expect(missing(container.textContent)).toEqual([]);
    act(() => container.querySelector<HTMLInputElement>('[data-social-toggle="video"]')!.click());
    expect(useStore.getState().game!.social!.accounts.video.on).toBe(true);
    // Обратно к переписке.
    act(() => container.querySelector<HTMLButtonElement>('[data-phone-tab="chat"]')!.click());
    expect(container.querySelector('[data-social-app]')).toBeNull();
  });

  it('в ленте — о вышедшем ролике и о «залёте»', () => {
    const s = run({ ...newGame(), energy: 100 }, { type: 'socialPost', format: 'fun' });
    const withViral: GameState = { ...s, news: [...(s.news ?? []), { day: s.day, kind: 'social', id: 'viral', value: 12000, variant: 0 }] };
    useStore.setState({ game: withViral });
    act(() => root.render(<FeedList />));
    expect(container.textContent).toContain('Вышел ролик: «Юмор»');
    expect(container.textContent).toContain('«залетел» на «Мигом»: уже 12');
    expect(missing(container.textContent)).toEqual([]);
  });

  it('другу можно написать «сними ролик»', () => {
    expect(taskFromText('сними ролик про нас')).toBe('post');
    expect(taskFromText('сними рекламный ролик')).toBe('post');
    expect(taskFromText('придумай рекламу')).toBe('pitch');
  });
});
