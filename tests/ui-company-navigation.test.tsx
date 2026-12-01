// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, it } from 'vitest';
import '../src/ui/i18n';
import { CompanyApp } from '../src/ui/office/CompanyApp';
import { useStore } from '../src/ui/store';
import { newGame } from './helpers';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

it('новый раздел открывается с начала после прокрутки предыдущего', () => {
  useStore.setState({ game: newGame(), screen: 'product', lastError: null });
  const container = document.createElement('div');
  const root = createRoot(container);
  try {
    act(() => root.render(<CompanyApp />));
    container.querySelector('main')!.scrollTop = 600;
    act(() => container.querySelector<HTMLButtonElement>('[data-nav=finance]')!.click());
    expect(useStore.getState().screen).toBe('finance');
    expect(container.querySelector('main')!.scrollTop).toBe(0);
  } finally {
    act(() => root.unmount());
  }
});
