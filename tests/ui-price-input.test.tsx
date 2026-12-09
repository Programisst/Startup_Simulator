// @vitest-environment jsdom
// Поле цены применяет цену по Enter, а не на каждой цифре: иначе стёртая и набранная заново цифра
// считалась бы подорожанием, и подписчики уходили бы зря.
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, expect, it } from 'vitest';
import '../src/ui/i18n';
import { Product } from '../src/ui/screens/Product';
import { useStore } from '../src/ui/store';
import { launchedGame } from './helpers';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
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

/** Набрать значение в поле так, как это делает React. */
function type(input: HTMLInputElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
  act(() => {
    setter.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

it('цифры меняют только поле; цена и подписчики меняются по Enter', () => {
  const s = launchedGame({ businessModel: 'subscription' });
  useStore.setState({ game: { ...s, price: 20, users: 5000, paying: 1000 }, tutorial: false });
  act(() => root.render(<Product />));
  const input = container.querySelector<HTMLInputElement>('[data-price-input]')!;
  type(input, '2');
  type(input, '20');
  expect(useStore.getState().game!.paying).toBe(1000);
  type(input, '25');
  expect(useStore.getState().game!.price).toBe(20);
  act(() => input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })));
  expect(useStore.getState().game!.price).toBe(25);
});
