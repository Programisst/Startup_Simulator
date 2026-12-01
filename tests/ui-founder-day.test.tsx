// @vitest-environment jsdom
// Простая панель «Дела дня» на экране «Продукт»: четыре дела, цена, исход, что сегодня занято.
import { describe, expect, it } from 'vitest';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import '../src/ui/i18n';
import { FeedList } from '../src/ui/components/Feed';
import { FounderDayPanel } from '../src/ui/components/FounderDayPanel';
import { Product } from '../src/ui/screens/Product';
import { useStore } from '../src/ui/store';
import { newGame } from './helpers';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const missing = (text: string | null) => text?.match(/\b(founderDay|feed|errors|product)\.[a-z][A-Za-z0-9_.]+/g) ?? [];

function show(node: React.ReactNode) {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  act(() => root.render(node));
  return { container, close: () => { act(() => root.unmount()); container.remove(); } };
}

describe('панель «Дела дня»', () => {
  it('на экране «Продукт» четыре дела с ценой и тем, что они дадут', () => {
    useStore.setState({ game: { ...newGame(), energy: 100 } });
    const { container, close } = show(<Product />);
    const panel = container.querySelector('[data-founder-day]')!;
    expect(panel.querySelectorAll('[data-day-action]')).toHaveLength(4);
    expect(panel.querySelector('[data-day-action="interviews"]')!.textContent).toMatch(/продукт лучше попадёт в рынок — на 5%/);
    expect(panel.querySelector('[data-day-action="interviews"]')!.textContent).toContain('было 0 из 6');
    expect(panel.querySelector('[data-day-action="landing"]')!.textContent).toMatch(/\$40/);
    expect(panel.querySelector('[data-day-action="gig"]')!.textContent).toMatch(/Заплатят \$35 сразу/);
    expect(missing(container.textContent)).toEqual([]);
    close();
  });

  it('нажали — день занят: остальные дела гаснут, видно, чем занят основатель; страница копит подписчиков; в ленте запись', () => {
    useStore.setState({ game: { ...newGame(), energy: 100 } });
    const { container, close } = show(<FounderDayPanel />);
    act(() => (container.querySelector('[data-day-action-do="landing"]') as HTMLButtonElement).click());
    expect(container.querySelector('[data-founder-day-today]')!.textContent).toContain('Страница со списком ожидания');
    for (const b of container.querySelectorAll('[data-day-action-do]')) expect((b as HTMLButtonElement).disabled).toBe(true);
    expect(container.querySelector('[data-waitlist]')!.textContent).toMatch(/В списке ожидания 0 человек/);
    expect(missing(container.textContent)).toEqual([]);
    close();
    const feed = show(<FeedList />);
    expect(feed.container.textContent).toContain('Готова страница со списком ожидания');
    expect(missing(feed.container.textContent)).toEqual([]);
    feed.close();
  });

  it('без сил дело не сделать, и это написано', () => {
    useStore.setState({ game: { ...newGame(), energy: 5 } });
    const { container, close } = show(<FounderDayPanel />);
    expect((container.querySelector('[data-day-action-do="gig"]') as HTMLButtonElement).disabled).toBe(true);
    expect(container.textContent).toContain('Не хватает сил.');
    close();
  });
});
