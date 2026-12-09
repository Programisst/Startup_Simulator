// @vitest-environment jsdom
// Экран «Маркетинг» отвечает, окупится ли трата: ценность человека, каналы и акции с итогом.
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, expect, it } from 'vitest';
import '../src/ui/i18n';
import { content } from '../src/content';
import { tick, type GameContent, type GameState } from '../src/core';
import { Marketing } from '../src/ui/screens/Marketing';
import { useStore } from '../src/ui/store';
import { launchedGame, newGame } from './helpers';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const quiet: GameContent = { ...content, events: [], milestones: [] };
const missing = (text: string | null) => text?.match(/\bmarketing\.[a-z][A-Za-z0-9_.]+/g) ?? [];
let container: HTMLDivElement;
let root: ReturnType<typeof createRoot>;
beforeEach(() => {
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

it('до запуска панели нет; после первых денег — ценность человека, каналы и акции с выводом', () => {
  useStore.setState({ game: newGame(), tutorial: false });
  act(() => root.render(<Marketing />));
  expect(container.querySelector('[data-payback]')).toBeNull();

  let s: GameState = { ...launchedGame({ businessModel: 'subscription' }), cash: 1e5, users: 300, paying: 20, capacity: 5000 };
  for (let i = 0; i < 30; i++) s = tick({ ...s, energy: 100 }, quiet);
  act(() => useStore.setState({ game: s }));
  const panel = container.querySelector('[data-payback]')!;
  expect(panel).not.toBeNull();
  expect(panel.querySelector('[data-payback-person]')!.textContent).toMatch(/\$/);
  expect(panel.querySelectorAll('[data-payback-channel]').length).toBe(3);
  expect(panel.querySelectorAll('[data-payback-campaign]').length).toBe(content.config.marketing.campaigns.length);
  expect(panel.querySelectorAll('[data-verdict]').length).toBeGreaterThan(0);
  expect(missing(container.textContent)).toEqual([]);
});
