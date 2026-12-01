// @vitest-environment jsdom
// Простая панель «Потолок роста» на экране «Маркетинг»: есть ли потолок, какой он и упёрлась ли в него компания.
import { describe, expect, it } from 'vitest';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import '../src/ui/i18n';
import type { GameState } from '../src/core';
import { GrowthPanel } from '../src/ui/components/GrowthPanel';
import { Marketing } from '../src/ui/screens/Marketing';
import { useStore } from '../src/ui/store';
import { launchedGame } from './helpers';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const missing = (text: string | null) => text?.match(/\b(marketing|errors|metrics)\.[a-z][A-Za-z0-9_.]+/g) ?? [];

function company(perMonth: number, patch: Partial<GameState> = {}): GameState {
  const base = launchedGame({ productType: 'social', audienceId: 'everyone', businessModel: 'ads' });
  return {
    ...base,
    users: 100_000,
    capacity: 100_000_000,
    reputation: 80,
    quality: 95,
    polish: 500,
    recentDays: Array.from({ length: 90 }, (_, i) => ({ day: base.day - 90 + i, cash: 1e6, users: 100_000, paying: 0, revenue: perMonth / 30, expenses: 0 })),
    ...patch,
  };
}

function show(node: React.ReactNode) {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  act(() => root.render(node));
  return { container, close: () => { act(() => root.unmount()); container.remove(); } };
}

describe('панель «Потолок роста»', () => {
  it('до выхода на рынок панели нет; маленькой компании говорит, когда потолок появится', () => {
    useStore.setState({ game: { ...company(1000), launched: false } });
    const hidden = show(<GrowthPanel />);
    expect(hidden.container.querySelector('[data-growth]')).toBeNull();
    hidden.close();

    useStore.setState({ game: company(1000) });
    const { container, close } = show(<GrowthPanel />);
    expect(container.querySelector('[data-growth="free"]')).not.toBeNull();
    expect(container.textContent).toMatch(/Когда доход превысит \$3[\s ]000 в месяц, появится потолок/);
    expect(missing(container.textContent)).toEqual([]);
    close();
  });

  it('выросшей компании с сильным продуктом говорит, что она упёрлась в потолок и чем расти дальше', () => {
    useStore.setState({ game: company(300_000) });
    const { container, close } = show(<Marketing />);
    const panel = container.querySelector('[data-growth="capped"]')!;
    expect(panel.textContent).toMatch(/Сама по себе компания сейчас может вырасти не больше чем в [\d,]+ раза за год\./);
    expect(panel.textContent).toMatch(/Вы в него упёрлись: бесплатно пришло бы [\d,]+% базы в месяц, а приходит не больше [\d,]+%\. Расти быстрее можно рекламой и покупкой компаний/);
    expect(panel.textContent).toMatch(/Реклама вчера дала \d+% новых пользователей\./);
    expect(missing(container.textContent)).toEqual([]);
    close();
  });

  it('компании со слабым продуктом говорит, что до потолка она не достаёт', () => {
    useStore.setState({ game: company(300_000, { quality: 20, polish: 0, reputation: 10 }) });
    const { container, close } = show(<GrowthPanel />);
    expect(container.querySelector('[data-growth="open"]')).not.toBeNull();
    expect(container.textContent).toMatch(/До потолка вы не достаёте/);
    expect(missing(container.textContent)).toEqual([]);
    close();
  });
});
