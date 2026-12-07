// Силы основателя: работа утомляет, усталый работает медленнее, отдых и кофе меняют темп.
// Описание — в docs/02-economy.md, раздел 19.

import { postedToday } from './social';
import { clamp } from './formulas';
import { featuresOf } from './features';
import type { FounderConfig, GameConfig, GameContent, GameState, Task } from './types';

/** Силы основателя; в старых сохранениях поля нет — считаем, что он полон сил. */
export const energyOf = (s: GameState): number => s.energy ?? 100;

/** Во сколько раз медленнее работает уставший основатель: 1 — в полную силу. */
export function energyFactor(energy: number, cfg: FounderConfig): number {
  if (energy >= cfg.tiredBelow) return 1;
  return cfg.minFactor + (1 - cfg.minFactor) * (Math.max(0, energy) / cfg.tiredBelow);
}

/** Сосредоточенность 0…1: её даёт набор кода самим игроком. */
export const focusOf = (s: GameState): number => clamp(s.focus ?? 0, 0, 1);

/** Какую долю дневной работы игрок уже добавил набором кода сегодня (0 — ещё не печатал). */
export const typedTodayOf = (s: GameState): number => (s.typedDay === s.day ? (s.typedToday ?? 0) : 0);

/**
 * Какую задачу начнёт набор кода, если очередь пуста: игроку не нужно идти в «Продукт», чтобы работа пошла.
 * Сначала основа продукта, затем следующая несделанная функция по списку, а когда готово всё — улучшение продукта.
 * null — задача уже есть или работать сейчас нельзя.
 */
export function taskForTyping(s: GameState, content: GameContent): Task | null {
  if (s.tasks.length > 0 || s.resting || s.status !== 'running') return null;
  const defs = featuresOf(s, content);
  const core = defs.find((f) => f.core);
  const next = core && !s.doneFeatures.includes(core.id) ? core : defs.find((f) => !s.doneFeatures.includes(f.id));
  return next ? { kind: 'feature', featureId: next.id, progress: 0 } : { kind: 'polish', progress: 0 };
}

export const coffeeActive = (s: GameState): boolean => (s.coffeeUntilDay ?? -1) > s.day;
export const coffeeReady = (s: GameState): boolean => s.day >= (s.coffeeReadyDay ?? 0);

/** Сколько работы над продуктом основатель делает сегодня (без команды и без спешки). */
export function founderWorkPerDay(s: GameState, cfg: GameConfig): number {
  // Отдыхает или занят делом дня — над продуктом не работает.
  if (s.resting || s.founderDay?.day === s.day) return 0;
  const coffee = coffeeActive(s) ? cfg.founder.coffeeBoost : 1;
  const focus = 1 + cfg.founder.focusBonus * focusOf(s);
  // Снимал ролик — над продуктом полдня.
  const filming = postedToday(s) ? cfg.social.workShareOnPostDay : 1;
  return cfg.founderSkill * (1 - s.sideJobShare) * energyFactor(energyOf(s), cfg.founder) * coffee * focus * filming;
}

/** Был ли у основателя сегодня рабочий день: есть задачи или подработка. */
export function founderBusy(s: GameState): boolean {
  if (s.resting) return false;
  return s.sideJobShare > 0 || (s.tasks.length > 0 && s.sideJobShare < 1);
}

/** Силы на конец дня. busy — работал ли основатель сегодня (считается до того, как задачи закрылись). */
export function energyAfterDay(s: GameState, cfg: FounderConfig, busy: boolean): number {
  const energy = energyOf(s);
  if (s.resting) return clamp(energy + cfg.restGain, 0, 100);
  if (!busy) return clamp(energy + cfg.idleRecovery, 0, 100);
  return clamp(energy - cfg.drainPerDay * (s.rush ? cfg.rushDrain : 1), 0, 100);
}
