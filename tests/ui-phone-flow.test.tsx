// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import '../src/ui/i18n';
import { Phone } from '../src/ui/components/Phone';
import { useStore } from '../src/ui/store';
import { newGame } from './helpers';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const originalScrollTo = Object.getOwnPropertyDescriptor(Element.prototype, 'scrollTo');
let container: HTMLDivElement;
let root: ReturnType<typeof createRoot>;
beforeEach(() => {
  vi.useFakeTimers();
  Element.prototype.scrollTo = vi.fn();
  useStore.setState({ game: newGame(), tutorial: true });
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
  vi.unstubAllGlobals();
});

it('ответ на старую подсказку не прячет новое сообщение друга', () => {
  act(() => root.render(<Phone step="goToComputer" />));
  act(() => vi.advanceTimersByTime(2400));
  act(() => vi.advanceTimersByTime(1200));
  const reply = container.querySelector<HTMLButtonElement>('.ph-chip')!;
  expect(reply).not.toBeNull();
  act(() => reply.click());
  act(() => vi.advanceTimersByTime(200));
  act(() => root.render(<Phone step="openProduct" />));
  act(() => vi.advanceTimersByTime(1200));
  expect(container.querySelector('.ph')?.classList.contains('open')).toBe(true);
  expect(container.querySelector('.ph-list')?.textContent).toContain('открой «Продукт»');
});

it('ответ без нового сообщения сворачивает телефон', () => {
  act(() => root.render(<Phone step="goToComputer" />));
  act(() => vi.advanceTimersByTime(2400));
  act(() => vi.advanceTimersByTime(1200));
  act(() => container.querySelector<HTMLButtonElement>('.ph-chip')!.click());
  act(() => vi.advanceTimersByTime(750));
  expect(container.querySelector('.ph')?.classList.contains('open')).toBe(false);
});

it('«Я сам разберусь» завершает обучение сразу и убирает телефон', () => {
  act(() => root.render(<Phone step="goToComputer" />));
  act(() => vi.advanceTimersByTime(2400));
  act(() => vi.advanceTimersByTime(1200));
  act(() => container.querySelector<HTMLButtonElement>('.ph-chip.ghost')!.click());
  expect(useStore.getState().tutorial).toBe(false);
  expect(container.querySelector('.ph')?.classList.contains('open')).toBe(false);
});
