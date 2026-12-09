// Связь ядра с экранами: хранит текущую партию и передаёт команды в ядро.
import { create } from 'zustand';
import { applyCommand, createGame, tick, type Command, type CommandError, type NewGameSetup } from '../core';
import { content } from '../content';
import { deleteSave, loadGame, saveGame } from '../save/storage';
import { normalizeAppearance, type AvatarAppearance, type PlayerGame } from './avatar/model';
import { markTutorialSeen, tutorialSeen } from './tutorial';

export type ScreenId = 'office' | 'overview' | 'product' | 'team' | 'marketing' | 'finance' | 'feed' | 'mail' | 'goals' | 'settings' | 'bank';
export type Speed = 0 | 1 | 6 | 36;
/**
 * Сколько настоящих миллисекунд длится игровой день на скорости ×1: три минуты — успеть разобраться и пожить в сцене.
 * ×6 — полминуты, ×36 — пять секунд (как прежняя самая быстрая). Набор кода сверх нормы заканчивает день раньше.
 */
export const DAY_MS = 180_000;

interface Store {
  game: PlayerGame | null;
  /**
   * Сколько денег прибавилось или ушло за прошлый игровой день — со всеми делами, покупками и заработками,
   * а не только с расчётом дня. Считается по деньгам на начало и конец дня. null — дней ещё не было.
   */
  yesterday: { day: number; delta: number } | null;
  /** Деньги на начало текущего дня */
  dayStartCash: number;
  speed: Speed;
  screen: ScreenId;
  lastError: CommandError | null;
  /** Игрок сидит за компьютером в квартире */
  computerOpen: boolean;
  /** Квартира не загрузилась — игра показывает обычное меню сбоку */
  roomBroken: boolean;
  /** Идёт обучение первой партии */
  tutorial: boolean;
  /** В этой партии игрок уже открывал «Финансы» (обучение не зовёт туда снова) */
  financeSeen: boolean;
  setComputerOpen: (open: boolean) => void;
  endTutorial: () => void;
  restartTutorial: () => void;
  start: (setup: NewGameSetup, appearance?: AvatarAppearance) => void;
  dispatch: (cmd: Command) => void;
  step: () => void;
  setSpeed: (speed: Speed) => void;
  setScreen: (screen: ScreenId) => void;
  save: () => boolean;
  load: () => boolean;
  quit: () => void;
}

export const useStore = create<Store>((set, get) => ({
  game: null,
  yesterday: null,
  dayStartCash: 0,
  speed: 0,
  screen: 'office',
  lastError: null,
  computerOpen: false,
  roomBroken: false,
  tutorial: false,
  financeSeen: false,

  setComputerOpen: (computerOpen) => set({ computerOpen }),
  endTutorial: () => {
    markTutorialSeen();
    set({ tutorial: false });
  },
  restartTutorial: () => set({ tutorial: true }),

  start: (setup, appearance) => set(() => {
    const created = createGame(setup, content);
    const game: PlayerGame = appearance ? { ...created, appearance: normalizeAppearance(appearance) } : created;
    return { game, yesterday: null, dayStartCash: game.cash, speed: 0 as Speed, screen: 'office' as ScreenId, lastError: null, computerOpen: false, tutorial: !tutorialSeen(), financeSeen: false };
  }),

  dispatch: (cmd) => {
    const { game } = get();
    if (!game) return;
    const result = applyCommand(game, cmd, content);
    if (result.ok) set({ game: result.state, lastError: null });
    else set({ lastError: result.error });
  },

  step: () => {
    const { game } = get();
    if (!game) return;
    const next = tick(game, content);
    if (next === game) return;
    set((s) => ({ game: next, yesterday: { day: next.day, delta: next.cash - s.dayStartCash }, dayStartCash: next.cash }));
    // Автосохранение раз в игровой месяц и в конце партии.
    if (next.day % 30 === 0 || next.status !== 'running') saveGame(next);
  },

  setSpeed: (speed) => set({ speed }),
  setScreen: (screen) => set((s) => ({ screen, financeSeen: s.financeSeen || screen === 'finance' })),

  save: () => {
    const { game } = get();
    return game ? saveGame(game) : false;
  },

  load: () => {
    const game = loadGame();
    if (!game) return false;
    set({ game, yesterday: null, dayStartCash: game.cash, speed: 0, screen: 'office', lastError: null, computerOpen: false, tutorial: false });
    return true;
  },

  quit: () => {
    deleteSave();
    set({ game: null, speed: 0, lastError: null, computerOpen: false, tutorial: false });
  },
}));
