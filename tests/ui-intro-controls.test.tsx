// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import '../src/ui/i18n';
import { Intro } from '../src/ui/intro/Intro';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: ReturnType<typeof createRoot>;

beforeEach(() => {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({} as CanvasRenderingContext2D);
  vi.stubGlobal('requestAnimationFrame', vi.fn(() => 1));
  vi.stubGlobal('cancelAnimationFrame', vi.fn());
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it('Enter на кнопке оставляет выбор её собственному нажатию', () => {
  act(() => root.render(<Intro hasSave onDone={() => {}} freeze={{ logoReady: true }} />));
  const button = container.querySelector('button')!;
  button.focus();
  act(() => button.dispatchEvent(new KeyboardEvent('keydown', { code: 'Enter', bubbles: true })));
  expect(container.querySelector('.in-page')?.classList.contains('flying')).toBe(false);
  act(() => button.click());
  expect(container.querySelector('.in-page')?.classList.contains('flying')).toBe(true);
});

it('скрытые кнопки исключены из управления до появления меню', () => {
  act(() => root.render(<Intro hasSave onDone={() => {}} />));
  expect(container.querySelector('.in-ui')?.hasAttribute('inert')).toBe(true);
});

it('удержание Enter не пропускает появление меню и не запускает полёт', () => {
  act(() => root.render(<Intro hasSave={false} onDone={() => {}} />));
  act(() => window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Enter', repeat: true })));
  expect(container.querySelector('.in-ui')?.classList.contains('shown')).toBe(false);
});
