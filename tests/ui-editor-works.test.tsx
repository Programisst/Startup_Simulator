// @vitest-environment jsdom
// Редактор кода в игровом компьютере работает как настоящий: разделы слева, поиск по проекту,
// быстрое открытие файла, изменения и коммит, запуск тестов, расширения, вкладки нижней панели.
import { describe, expect, it } from 'vitest';
import { act, useSyncExternalStore } from 'react';
import { createRoot } from 'react-dom/client';
import '../src/ui/i18n';
import { Actions } from '../src/ui/apartment/laptop/actions';
import { EditorWindow } from '../src/ui/apartment/laptop/EditorWindow';
import { matchFiles, outlineOf, searchProject } from '../src/ui/apartment/laptop/logic';
import { PROJECT_FILES } from '../src/ui/apartment/laptop/project';
import { LaptopStore } from '../src/ui/apartment/laptop/store';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const missing = (text: string | null) => text?.match(/\blaptop\.[a-z][A-Za-z0-9_.]+/g) ?? [];
const key = (k: string, mod = false) => ({ key: k, code: k.length === 1 ? `Key${k.toUpperCase()}` : k, metaKey: mod, ctrlKey: false }) as KeyboardEvent;

function setup() {
  const store = new LaptopStore();
  const actions = new Actions(store);
  store.set({ manual: true, focus: 'editor' });
  function Host() {
    const s = useSyncExternalStore(store.subscribe, store.get);
    return <EditorWindow s={s} actions={actions} height={640} scrollable />;
  }
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  act(() => root.render(<Host />));
  const click = (selector: string) => act(() => (container.querySelector(selector) as HTMLElement).click());
  const type = (text: string) => act(() => { for (const ch of text) actions.handleKey(key(ch)); });
  return { store, actions, container, click, type, close: () => { act(() => root.unmount()); container.remove(); } };
}

describe('правила редактора', () => {
  it('поиск по проекту находит строки во всех файлах и не ищет по одной букве', () => {
    const texts = PROJECT_FILES.map((f) => f.code);
    expect(searchProject(texts, 'a')).toEqual([]);
    const found = searchProject(texts, 'import');
    expect(found.length).toBeGreaterThan(3);
    expect(new Set(found.map((m) => m.file)).size).toBeGreaterThan(1);
    for (const m of found) expect(texts[m.file]!.split('\n')[m.line]!.toLowerCase()).toContain('import');
    expect(searchProject(texts, 'такого-слова-нет')).toEqual([]);
  });

  it('структура файла — его функции и константы с номерами строк', () => {
    const outline = outlineOf(PROJECT_FILES[0]!.code);
    expect(outline.map((o) => o.name)).toEqual(expect.arrayContaining(['SESSION_TTL_DAYS', 'createSession', 'readSession', 'revokeAll']));
    expect(outline.find((o) => o.name === 'createSession')!.line).toBe(8);
  });

  it('быстрое открытие подбирает файлы по буквам подряд', () => {
    const names = PROJECT_FILES.map((f) => f.name);
    expect(matchFiles(names, 'bill').map((i) => names[i])).toEqual(['billing.ts']);
    expect(matchFiles(names, 'dsh').map((i) => names[i])).toEqual(['Dashboard.tsx']);
    expect(matchFiles(names, '')).toHaveLength(names.length);
  });
});

describe('редактор на экране', () => {
  it('значки слева переключают разделы, повторное нажатие прячет боковую панель', () => {
    const e = setup();
    expect(e.container.querySelector('[data-ed-sidebar-view="files"]')).not.toBeNull();
    for (const view of ['search', 'git', 'run', 'ext'] as const) {
      e.click(`[data-ed-view="${view}"]`);
      expect(e.container.querySelector(`[data-ed-sidebar-view="${view}"]`), view).not.toBeNull();
      expect(e.container.querySelector(`[data-ed-view="${view}"]`)!.className).toContain('active');
      expect(missing(e.container.textContent), view).toEqual([]);
    }
    e.click('[data-ed-view="ext"]');
    expect(e.container.querySelector('[data-ed-sidebar-view]')).toBeNull();
    e.click('[data-ed-view="files"]');
    expect(e.container.querySelector('[data-ed-sidebar-view="files"]')).not.toBeNull();
    e.close();
  });

  it('поиск: печатаем слово — видим строки; нажатие открывает файл; набор в поле не считается кодом', () => {
    const e = setup();
    const codeBefore = e.store.get().texts.join('').length;
    e.click('[data-ed-view="search"]');
    expect(e.store.get().focus).toBe('edsearch');
    e.type('import');
    expect(e.store.get().edQuery).toBe('import');
    expect(e.store.get().texts.join('').length).toBe(codeBefore);
    const results = e.container.querySelectorAll('[data-ed-result]');
    expect(results.length).toBeGreaterThan(1);
    const target = Number((results[results.length - 1] as HTMLElement).dataset.edResult);
    act(() => (results[results.length - 1] as HTMLElement).click());
    expect(e.store.get().fileIndex).toBe(target);
    expect(e.store.get().focus).toBe('editor');
    // Теперь клавиши снова печатают код.
    e.type('abc');
    expect(e.store.get().texts.join('').length).toBeGreaterThan(codeBefore);
    e.close();
  });

  it('быстрое открытие: строка команд или ⌘P, имя файла и Enter', () => {
    const e = setup();
    e.click('[data-ed-quick]');
    expect(e.container.querySelector('[data-ed-quick-list]')).not.toBeNull();
    e.type('bill');
    act(() => { e.actions.handleKey(key('Enter')); });
    expect(PROJECT_FILES[e.store.get().fileIndex]!.name).toBe('billing.ts');
    expect(e.container.querySelector('[data-ed-quick-list]')).toBeNull();
    act(() => { e.actions.handleKey(key('p', true)); });
    expect(e.store.get().quickOpen).toBe(true);
    e.close();
  });

  it('изменения: набранный код попадает в список, коммит его очищает и пишет в терминал', () => {
    const e = setup();
    e.type('abcdef');
    e.click('[data-ed-view="git"]');
    expect(e.container.querySelectorAll('[data-ed-changed]').length).toBe(PROJECT_FILES.filter((f) => !f.static).length);
    e.type('Сессии');
    expect(e.store.get().commitMsg).toBe('Сессии');
    e.click('[data-ed-commit]');
    const s = e.store.get();
    expect(s.uncommitted.some(Boolean)).toBe(false);
    expect(s.dirty.some(Boolean)).toBe(false);
    expect(s.commits).toBe(1);
    expect(s.terminal.map((l) => l.text).join('\n')).toContain('git commit -am "Сессии"');
    expect(e.container.querySelectorAll('[data-ed-changed]')).toHaveLength(0);
    expect((e.container.querySelector('[data-ed-commit]') as HTMLButtonElement).disabled).toBe(true);
    expect(e.container.textContent).toContain('Изменений нет');
    // Новый код — новое изменение.
    e.click('[data-ed-view="files"]');
    act(() => e.actions.setFocus('editor'));
    e.type('xyz');
    expect(e.store.get().uncommitted.filter(Boolean)).toHaveLength(1);
    e.close();
  });

  it('тесты запускаются кнопкой: открывается терминал и идёт прогон', () => {
    const e = setup();
    e.click('[data-ed-view="run"]');
    e.click('[data-ed-run]');
    const s = e.store.get();
    expect(s.terminalOpen).toBe(true);
    expect(s.edPanel).toBe(3);
    expect(s.termRunning).toBe(true);
    expect(s.terminal.some((l) => l.text.includes('npm test'))).toBe(true);
    e.actions.dispose();
    e.close();
  });

  it('расширения ставятся и снимаются; структура файла раскрывается; вкладки нижней панели переключаются', () => {
    const e = setup();
    e.click('[data-ed-view="ext"]');
    const before = e.store.get().extOn.length;
    e.click('[data-ed-ext="3"]');
    expect(e.store.get().extOn).toContain(3);
    e.click('[data-ed-ext="3"]');
    expect(e.store.get().extOn).toHaveLength(before);

    e.click('[data-ed-view="files"]');
    e.click('[data-ed-outline]');
    expect(e.container.querySelector('.ed-outline')!.textContent).toContain('SESSION_TTL_DAYS');

    for (const [index, text] of [[0, 'Проблем в проекте не обнаружено'], [1, 'localhost:5173'], [2, 'Запустите тесты'], [4, 'Порт 5173']] as const) {
      e.click(`[data-ed-panel="${index}"]`);
      expect(e.store.get().terminalOpen).toBe(true);
      expect(e.container.querySelector('[data-ed-panel-body]')!.textContent).toContain(text);
    }
    e.click('[data-ed-panel="3"]');
    expect(e.store.get().focus).toBe('terminal');
    expect(missing(e.container.textContent)).toEqual([]);
    e.close();
  });
});
