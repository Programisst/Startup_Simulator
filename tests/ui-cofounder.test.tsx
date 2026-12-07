// @vitest-environment jsdom
// Простая панель «Сооснователь» на экране «Команда»: доля, настроение и почему, чем занят, уход. Записи в ленте.
import { describe, expect, it } from 'vitest';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import '../src/ui/i18n';
import { content } from '../src/content';
import { tick, type GameContent, type GameState } from '../src/core';
import { FeedList } from '../src/ui/components/Feed';
import { Team } from '../src/ui/screens/Team';
import { useStore } from '../src/ui/store';
import { launchedGame, newGame } from './helpers';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const missing = (text: string | null) => text?.match(/\b(cofounder|feed|team)\.[a-z][A-Za-z0-9_.]+/g) ?? [];
const quiet: GameContent = { ...content, events: [], milestones: [] };

function show(node: React.ReactNode) {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  act(() => root.render(node));
  return { container, close: () => { act(() => root.unmount()); container.remove(); } };
}

describe('панель «Сооснователь»', () => {
  it('одному панели нет', () => {
    useStore.setState({ game: newGame() });
    const { container, close } = show(<Team />);
    expect(container.querySelector('[data-cofounder]')).toBeNull();
    close();
  });

  it('вдвоём: доля, первый год, настроение с причинами, чем занят друг', () => {
    useStore.setState({ game: launchedGame({ cofounder: 'equal' }) });
    const { container, close } = show(<Team />);
    const panel = container.querySelector('[data-cofounder="active"]')!;
    expect(panel.textContent).toContain('Доля друга: 50%');
    expect(panel.textContent).toMatch(/начнёт зарабатываться через \d+ дн/);
    expect(panel.textContent).toContain('продукт вышел');
    expect(panel.textContent).toMatch(/людей приходит больше на \d+%/);
    expect(missing(container.textContent)).toEqual([]);
    close();
  });

  it('ушёл — видно, сколько у него осталось; в ленте запись', () => {
    const base = launchedGame({ cofounder: 'equal' });
    const s: GameState = { ...base, cofounder: { ...base.cofounder!, mood: 5, lowDays: content.config.cofounder.leaveAfterDays - 1 }, cash: 10, lastDay: { ...base.lastDay, expenses: 100 } };
    const gone = tick(s, quiet);
    useStore.setState({ game: gone });
    const { container, close } = show(<><Team /><FeedList /></>);
    expect(container.querySelector('[data-cofounder="left"]')!.textContent).toContain('осталось 0%');
    expect(container.textContent).toContain('Друг ушёл из компании');
    expect(missing(container.textContent)).toEqual([]);
    close();
  });
});
