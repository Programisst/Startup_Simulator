// @vitest-environment jsdom
// Телефон с другом-сооснователем: его сообщения, ответ кнопкой, поручение кнопкой и своими словами.
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import '../src/ui/i18n';
import type { FriendMsg, GameState } from '../src/core';
import { Phone } from '../src/ui/components/Phone';
import { taskFromText } from '../src/ui/components/friendWords';
import { useStore } from '../src/ui/store';
import { launchedGame, newGame } from './helpers';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const missing = (text: string | null) => text?.match(/\b(friendChat|phone|coach)\.[a-z][A-Za-z0-9_.]+/g) ?? [];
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

const withInbox = (s: GameState, inbox: FriendMsg[]): GameState => ({ ...s, cofounder: { ...s.cofounder!, inbox, seq: inbox.length } });
const open = () => act(() => container.querySelector<HTMLButtonElement>('.ph-icon')!.click());

describe('слова другу', () => {
  it('понимает поручения своими словами', () => {
    expect(taskFromText('Придумай рекламу для нас')).toBe('pitch');
    expect(taskFromText('найди клиентов')).toBe('clients');
    expect(taskFromText('Поговори с клиентами, что им нужно')).toBe('talk');
    expect(taskFromText('иди отдохни')).toBe('rest');
    expect(taskFromText('как дела?')).toBeNull();
  });
});

describe('телефон с другом', () => {
  it('одному — телефон только для подсказок; вдвоём — переписка и значок с непрочитанным вопросом', () => {
    useStore.setState({ game: newGame(), tutorial: false });
    act(() => root.render(<Phone step={null} />));
    expect(container.querySelector<HTMLElement>('.ph-wrap')!.hidden).toBe(true);
    const s = withInbox({ ...launchedGame({ cofounder: 'equal' }), cash: 1e5 }, [
      { id: 1, day: 3, kind: 'report', topic: 'week', values: [120, 300, 70] },
      { id: 2, day: 4, kind: 'ask', topic: 'ads', values: [40, 20], options: ['yes', 'half', 'no'], untilDay: 9 },
    ]);
    useStore.setState({ game: s });
    // Новая партия — телефон заново (как при загрузке игры).
    act(() => root.unmount());
    root = createRoot(container);
    act(() => root.render(<Phone step={null} />));
    expect(container.querySelector<HTMLElement>('.ph-wrap')!.hidden).toBe(false);
    expect(container.querySelector('.ph-icon b')?.textContent).toBe('1');
    open();
    expect(container.querySelector('.ph-list')!.textContent).toContain('+120 человек');
    expect(container.querySelector('.ph-list')!.textContent).toContain('рекламу в ленте — $40 в день');
    expect(container.querySelectorAll('[data-friend-option]')).toHaveLength(3);
    expect(missing(container.textContent)).toEqual([]);
    act(() => container.querySelector<HTMLButtonElement>('[data-friend-option="yes"]')!.click());
    expect(useStore.getState().game!.adChannels?.feeds).toBe(40);
    // Ответ остаётся в переписке, а вместо вариантов — поручения.
    expect(container.querySelector('.ph-list')!.textContent).toContain('Давай, $40 в день');
    expect(container.querySelector('[data-friend-task="pitch"]')).not.toBeNull();
  });

  it('поручение своими словами; непонятное — друг говорит, что умеет', () => {
    useStore.setState({ game: { ...launchedGame({ cofounder: 'equal' }), cash: 1e5 }, tutorial: false });
    act(() => root.render(<Phone step={null} />));
    open();
    const input = container.querySelector<HTMLInputElement>('[data-friend-input]')!;
    const type = (text: string) => {
      act(() => {
        const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
        set.call(input, text);
        input.dispatchEvent(new Event('input', { bubbles: true }));
      });
      act(() => container.querySelector<HTMLFormElement>('.ph-input')!.requestSubmit());
    };
    type('как дела?');
    expect(container.querySelector('[data-friend-note]')!.textContent).toContain('Не понял');
    type('давай придумаем рекламу');
    expect(useStore.getState().game!.cofounder!.task?.id).toBe('pitch');
    expect(container.querySelector('.ph-list')!.textContent).toContain('Придумай рекламу');
    expect(container.querySelector('[data-friend-busy]')).not.toBeNull();
    expect(missing(container.textContent)).toEqual([]);
  });
});
