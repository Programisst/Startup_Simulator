// @vitest-environment jsdom
import { afterEach, expect, it } from 'vitest';
import { DEFAULT_APPEARANCE, normalizeAppearance, appearanceOf } from '../src/ui/avatar/model';
import { useStore } from '../src/ui/store';

afterEach(() => { localStorage.clear(); useStore.setState({ game: null, speed: 0 }); });

it('старые партии и повреждённая внешность получают безопасный исходный облик', () => {
  expect(normalizeAppearance(null)).toEqual(DEFAULT_APPEARANCE);
  expect(normalizeAppearance({ gender: 'female', hair: 'long', skin: 'invalid', shirt: { evil: true } })).toMatchObject({ gender: 'female', hair: 'long', skin: DEFAULT_APPEARANCE.skin, shirt: DEFAULT_APPEARANCE.shirt });
  expect(normalizeAppearance({ ...DEFAULT_APPEARANCE, unknown: 'discard' })).not.toHaveProperty('unknown');
});

it('внешность переносится вместе с партией через команды, следующий день и сохранение', () => {
  const appearance = normalizeAppearance({ gender: 'female', hair: 'bob', hairColor: 'red', skin: 'tan', eyes: 'green', shirt: 'teal', pants: 'olive', pattern: 'stripe', face: 'round', glasses: 'round' });
  useStore.getState().start({ seed: 42, companyName: 'Компания', productType: 'saas', audienceId: 'smallBusiness', businessModel: 'subscription', goal: 'sandbox', difficulty: 'normal' }, appearance);
  useStore.getState().dispatch({ type: 'queueFeature', featureId: 'core' });
  useStore.getState().step();
  expect(appearanceOf(useStore.getState().game)).toEqual(appearance);
  expect(useStore.getState().save()).toBe(true);
  useStore.setState({ game: null });
  expect(useStore.getState().load()).toBe(true);
  expect(appearanceOf(useStore.getState().game)).toEqual(appearance);
  const raw = JSON.parse(localStorage.getItem('startup-simulator.save.v1')!);
  expect(raw.state.appearance).toEqual(appearance);
});
