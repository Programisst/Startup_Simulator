// @vitest-environment jsdom
// События в квартире приходят в телефон: друг пишет, что случилось, ответ — кнопками; прошлые события остаются в переписке.
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import '../src/ui/i18n';
import { content } from '../src/content';
import type { GameState } from '../src/core';
import { Phone } from '../src/ui/components/Phone';
import { useStore } from '../src/ui/store';
import { launchedGame } from './helpers';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const missing = (text: string | null) => text?.match(/\b(events|friendChat|phone)\.[a-z][A-Za-z0-9_.]+/g) ?? [];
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

const withEvent = (s: GameState, id: string): GameState => ({ ...s, pendingEvent: id, eventLog: [...s.eventLog, { day: s.day, eventId: id, choiceId: null, chanceResults: [] }] });

describe('события в телефоне', () => {
  it('событие открывает телефон само: рассказ и ответы кнопками; ответ снимает паузу и остаётся в переписке', () => {
    const def = content.events.find((e) => e.id === 'angelOffer')!;
    useStore.setState({ game: withEvent({ ...launchedGame(), cash: 1e5 }, def.id), tutorial: false });
    act(() => root.render(<Phone step={null} />));
    expect(container.querySelector('.ph')!.classList.contains('open')).toBe(true);
    const pending = container.querySelector('[data-phone-event-pending="angelOffer"]')!;
    expect(pending.textContent).toContain('В вас поверили');
    expect(pending.querySelector('.win')).not.toBeNull();
    const choices = container.querySelectorAll<HTMLButtonElement>('[data-event-choice]');
    expect(choices).toHaveLength(def.choices.length);
    expect(missing(container.textContent)).toEqual([]);
    const answer = choices[0]!.textContent!;
    act(() => choices[0]!.click());
    expect(useStore.getState().game!.pendingEvent).toBeNull();
    expect(container.querySelector('[data-phone-event-pending]')).toBeNull();
    const past = container.querySelector('[data-phone-event="angelOffer"]')!;
    expect(past.textContent).toContain('В вас поверили');
    expect(past.textContent).toContain(answer);
  });

  it('пока событие ждёт ответа, другие кнопки телефона спрятаны', () => {
    const base = launchedGame({ cofounder: 'equal' });
    useStore.setState({ game: withEvent({ ...base, cash: 1e5 }, 'angelOffer'), tutorial: false });
    act(() => root.render(<Phone step={null} />));
    expect(container.querySelectorAll('[data-event-choice]').length).toBeGreaterThan(0);
    expect(container.querySelector('[data-friend-task]')).toBeNull();
  });
});
