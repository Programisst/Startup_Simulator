// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, expect, it, vi } from 'vitest';
import '../src/ui/i18n';
import { AvatarCreator } from '../src/ui/avatar/AvatarCreator';
import { DEFAULT_APPEARANCE, type AvatarAppearance } from '../src/ui/avatar/model';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: ReturnType<typeof createRoot> | undefined;
let container: HTMLDivElement;
afterEach(() => { if (root) act(() => root!.unmount()); root = undefined; container?.remove(); vi.restoreAllMocks(); });

it('у каждой настройки и каждого варианта есть русское название и место в редакторе', async () => {
  const { AVATAR_FIELDS, AVATAR_OPTIONS } = await import('../src/ui/avatar/model');
  const { default: i18n } = await import('i18next');
  for (const field of AVATAR_FIELDS) {
    expect(i18n.exists('room.creator.fields.' + field), field).toBe(true);
    for (const value of AVATAR_OPTIONS[field]) expect(i18n.exists(`room.creator.values.${field}.${value}`), field + '.' + value).toBe(true);
  }
});

it('редактор сохраняет сочетание внешности между разделами и передаёт его в новую игру', () => {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  let selected: AvatarAppearance | undefined;
  container = document.createElement('div'); document.body.append(container); root = createRoot(container);
  act(() => root!.render(<AvatarCreator initial={DEFAULT_APPEARANCE} onDone={value => { selected = value; }} onBack={() => {}} />));
  const click = (selector: string) => {
    const button = container.querySelector<HTMLButtonElement>(selector);
    expect(button, selector).not.toBeNull(); act(() => button!.click());
  };
  click('[data-avatar-gender="female"]');
  click('[data-avatar-skin="tan"]');
  click('[data-avatar-tab="hair"]');
  click('[data-avatar-hair="bob"]');
  click('[data-avatar-hairColor="red"]');
  click('[data-avatar-tab="clothes"]');
  click('[data-avatar-shirt="teal"]');
  click('[data-avatar-pattern="stripe"]');
  click('[data-avatar-tab="details"]');
  click('[data-avatar-glasses="round"]');
  click('[data-avatar-tab="look"]');
  expect(container.querySelector('[data-avatar-gender="female"]')?.getAttribute('aria-pressed')).toBe('true');
  click('[data-avatar-continue]');
  expect(selected).toEqual({ ...DEFAULT_APPEARANCE, gender: 'female', skin: 'tan', hair: 'bob', hairColor: 'red', shirt: 'teal', pattern: 'stripe', glasses: 'round' });
  click('[data-avatar-reset]'); click('[data-avatar-continue]');
  expect(selected).toEqual(DEFAULT_APPEARANCE);
});
