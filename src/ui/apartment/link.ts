// Связь квартиры с партией. Без неё квартира работает сама по себе (пробная страница room.html);
// с ней — показывает настоящие деньги и дату, а сон проматывает игровой день.
import type { ReactNode } from 'react';
import type { FounderActivity } from '../../core';

export interface RoomLink {
  /** Дата партии: год, месяц, день месяца */
  date: { year: number; month: number; day: number };
  /** День недели, 0 — понедельник */
  weekday: number;
  cash: number;
  /** Сколько дней осталось до банкротства; null — счёт не в минусе */
  daysToBankruptcy: number | null;
  /** Кнопки управления временем — рисуются в правом верхнем углу квартиры */
  controls: ReactNode;
  /** Чем занят основатель по расчёту игры */
  activity: FounderActivity;
  /** Мысль героя о текущем деле — уже готовым текстом */
  thought: string;
  /** Строка состояния под часами */
  status: string;
  /** Идёт ли сейчас игровое время (не пауза, нет события, партия не окончена) */
  timeRuns: boolean;
  /** Поверх квартиры открыто окно игры (событие, конец партии): клавиши и клики не принимаются */
  locked: boolean;
  /** Лечь спать: день отдыха — силы возвращаются, работа стоит, наступает следующий день */
  sleep: () => void;
  /** Силы основателя 0…100 и признак усталости */
  energy: number;
  tired: boolean;
  /**
   * Усталость одним словом — для сцены: 'fresh' — бодр; 'tired' — устал (зевает, ходит медленнее);
   * 'exhausted' — вымотан (еле ходит, ошибается).
   */
  fatigue: 'fresh' | 'tired' | 'exhausted';
  /** Во сколько раз медленнее обычного он сейчас работает: 1 — в полную силу, 0,5 — вполсилы. Годится и как скорость ходьбы. */
  pace: number;
  /** Текущая глава пути компании: номер с нуля, сколько глав всего, готовое название, сколько целей главы пройдено */
  chapter: { id: string; index: number; total: number; title: string; goalsDone: number; goalsTotal: number };
  /** Текущая цель готовыми словами; null — все цели пройдены */
  goal: { id: string; title: string; hint: string; /** Готовность 0…1 */ share: number; progress: string; reward: string } | null;
  /** Сварить кофе. Возвращает false, если сейчас он не поможет. */
  coffee: () => boolean;
  /** Программа «Компания» — открывается на экране компьютера */
  companyApp: ReactNode;
  /** Игрок сам набрал знак кода в редакторе компьютера */
  onTyped: () => void;
  /** Игрок нажал значок программы на нижней панели компьютера */
  onDockApp: (item: string) => void;
  /** Что даёт набор кода — строка для экрана редактора */
  focusText: string;
  /** Обучение просит подойти к компьютеру: над столом прыгает стрелка */
  pointAtDesk: boolean;
  /** Игрок сел за компьютер или встал */
  onComputer: (open: boolean) => void;
  /**
   * Дела дня в сцене: что основатель может сделать в этом месте вместо кода. place — куда подойти:
   * door — выйти из дома (встреча, заказ), window — позвонить по телефону у окна.
   * Необязательное: сцены, которые его не знают, работают как раньше.
   */
  /** id — дело дня (interviews, meetup, gig) или ролик (post:<формат>) */
  dayActions?: { id: string; place: 'door' | 'window'; title: string; detail: string; blocked: string | null; away: string }[];
  /** Сделать дело дня: весь день уходит на него, и наступает следующий. Возвращает итог для облачка над героем или null, если нельзя. */
  doDayAction?: (id: string) => string | null;
  /** Чем кончился вчерашний день — для всплывающей цифры над героем. Необязательное. */
  lastDay?: { day: number; delta: number; text: string };
  /**
   * Команда и офис — чтобы сцена могла показать людей на местах.
   * office.index: 0 — комната основателя, дальше коворкинг, небольшой офис, большой офис, этаж.
   */
  team: {
    office: { id: string; index: number; seats: number; title: string };
    people: {
      id: number;
      /** Имя и число, по которому можно подобрать внешность: у человека они всегда одни и те же */
      name: string;
      nameSeed: number;
      role: 'developer' | 'marketer';
      roleTitle: string;
      /** Номер места в офисе с нуля; за человеком закреплён */
      seat: number;
      /** Занят делом прямо сейчас */
      busy: boolean;
      /** Настроение: доволен, спокоен, недоволен */
      mood: 'high' | 'mid' | 'low';
      /** Собирается уйти, если ничего не менять */
      leaving: boolean;
      /** Звезда из расчёта игры */
      star?: boolean;
      /** Что он сейчас сказал бы — готовая реплика по характеру и настроению */
      quote: string;
    }[];
    freeSeats: number[];
  };
}

/** Сколько игровых минут суток проходит в квартире за секунду, пока идёт игровое время: сутки — за две минуты. */
export const LINKED_CLOCK_RATE = 12;
/** Через сколько секунд без управления герой сам идёт работать. */
export const AUTOPILOT_IDLE_SECONDS = 5;

/** Должен ли герой сам сидеть за компьютером при таком занятии. */
export function worksAtDesk(activity: FounderActivity): boolean {
  return activity === 'building' || activity === 'sideJob';
}

/** Сколько игровых минут показывают часы квартиры после dt секунд. Стоят на паузе и пока герой спит. */
export function advanceClock(minutes: number, dt: number, o: { rate: number; paused: boolean; sleeping: boolean }): number {
  return o.paused || o.sleeping ? minutes : minutes + dt * o.rate;
}

/**
 * Сколько секунд прошло между кадрами. Отметка кадра от браузера бывает чуть раньше момента запуска цикла —
 * тогда разница отрицательная, а отрицательное время ломает анимацию героя. Долгий перерыв (вкладка в фоне) — не больше 0,1 с.
 */
export function frameSeconds(now: number, last: number): number {
  return Math.min(0.1, Math.max(0, (now - last) / 1000));
}
