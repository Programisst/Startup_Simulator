// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, expect, it, vi } from 'vitest';
import '../src/ui/i18n';
import { Laptop } from '../src/ui/apartment/laptop/Laptop';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: ReturnType<typeof createRoot> | undefined;
let container: HTMLDivElement;
afterEach(() => {
  if (root) act(() => root!.unmount());
  root = undefined;
  container?.remove();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it('полноэкранный компьютер сохраняет размер текста при сужении и расширении окна', () => {
  let width = 560;
  let resized = () => {};
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(() => width);
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(786);
  vi.stubGlobal('ResizeObserver', class {
    constructor(callback: () => void) { resized = callback; }
    observe() {}
    disconnect() {}
  });
  vi.stubGlobal('requestAnimationFrame', () => 1);
  vi.stubGlobal('cancelAnimationFrame', () => {});
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
  act(() => root!.render(<Laptop fullscreen company={<div>Компания</div>} minutes={540} weekday="Пн" origin={{ x: 0, y: 0 }} closing={false} onClosed={() => {}} />));
  const canvas = container.querySelector<HTMLElement>('.lp-canvas')!;
  const company = container.querySelector<HTMLElement>('.os-company')!;
  for (const nextWidth of [560, 390, 900, 1440]) {
    width = nextWidth;
    act(() => resized());
    expect(canvas.style.transform).toBe('scale(1)');
    expect(canvas.style.width).toBe(`${width}px`);
    expect(company.style.width).toBe(`${width}px`);
    const dock = container.querySelector<HTMLElement>('.os-dock')!;
    expect(parseFloat(dock.style.left)).toBeGreaterThanOrEqual(0);
    expect(parseFloat(dock.style.width)).toBeLessThanOrEqual(width);
  }
});
