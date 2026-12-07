// Квартира основателя, привязанная к партии: главный вид игры.
// Если браузер не умеет рисовать на холсте или квартира сломалась, игра показывает обычное меню сбоку.
import { Component, lazy, Suspense, useRef, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { content } from '../../content';
import { FORMATS, founderDaysView, milestoneView, roomView, socialView, typedTodayOf, type FounderDayId, type GameState, type SocialFormat } from '../../core';
import { sceneForOffice } from '../isometric/state';
import type { RoomLink } from '../apartment/link';
import { useFeedText } from '../components/Feed';
import { money, num } from '../format';
import { usePersonName } from '../names';
import { useStore, type ScreenId } from '../store';
import type { TutorialStep } from '../tutorial';
import { appearanceOf } from '../avatar/model';
import { CompanyApp } from './CompanyApp';
import { RoomControls } from './RoomControls';

// Квартира со всей графикой подгружается отдельным файлом: первый экран игры открывается быстрее.
const IsometricOffice = lazy(() => import('../isometric/IsometricOffice').then(m => ({ default: m.IsometricOffice })));
const SideApartment = lazy(() => import('../sideview/SideApartment').then(m => ({ default: m.SideApartment })));
const Apartment = lazy(() => import('../apartment/Apartment').then((m) => ({ default: m.Apartment })));

/** Сколько набранных знаков кода уходит в расчёт одной пачкой. */
const TYPED_BATCH = 3;

/**
 * Сколько знаков засчитывается за одно нажатие. На быстрой скорости игровой день короче,
 * поэтому нажатие весит больше: прибавка от набора зависит от того, как игрок печатает, а не от скорости игры.
 */
export const typedWeight = (speed: number): number => Math.max(1, speed);

/**
 * Дневная норма набора уже сделана, а игрок печатает дальше: столько нажатий заканчивают день.
 * Так набором можно работать быстрее любой скорости игры — и он никогда не упирается в «предел».
 */
export const KEYS_TO_END_DAY = 15;

/**
 * Очередное нажатие в редакторе: сколько нажатий «сверх нормы» накопилось и пора ли заканчивать день.
 * Сверх нормы считается только при настоящей работе: партия идёт, есть задача, игра не ждёт ответа на событие.
 */
export function overtimeAfterKey(overtime: number, game: GameState | null): { overtime: number; endDay: boolean } {
  const full = !!game && game.status === 'running' && game.pendingEvent === null && !game.resting && game.tasks.length > 0 && typedTodayOf(game) >= content.config.founder.typeBonusCap;
  if (!full) return { overtime: 0, endDay: false };
  return overtime + 1 >= KEYS_TO_END_DAY ? { overtime: 0, endDay: true } : { overtime: overtime + 1, endDay: false };
}

/** Какой раздел «Компании» открывает значок нижней панели компьютера. */
const DOCK_SCREENS: Record<string, ScreenId> = {
  files: 'overview',
  messenger: 'feed',
  mail: 'mail',
  notes: 'goals',
  bank: 'bank',
  settings: 'settings',
};

/** Умеет ли браузер рисовать на холсте (в тестах — нет). */
export function canDraw(): boolean {
  if (typeof CanvasRenderingContext2D === 'undefined') return false;
  try {
    return document.createElement('canvas').getContext('2d') !== null;
  } catch {
    return false;
  }
}

/** Квартира сломалась на ходу — сообщаем игре, чтобы она вернула обычное меню. */
export class RoomGuard extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch() {
    useStore.setState({ roomBroken: true, computerOpen: false });
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

export function GameRoom({ step }: { step: TutorialStep | null }) {
  const { t } = useTranslation();
  const nameOf = usePersonName();
  const game = useStore((s) => s.game)!;
  const speed = useStore((s) => s.speed);
  const stepDay = useStore((s) => s.step);
  const yesterday = useStore((s) => s.yesterday);
  const setComputerOpen = useStore((s) => s.setComputerOpen);
  const dispatch = useStore((s) => s.dispatch);
  const setScreen = useStore((s) => s.setScreen);
  // Набранные знаки копятся и уходят в расчёт пачками, чтобы игра не пересчитывалась на каждую клавишу.
  const typed = useRef(0);
  const overtime = useRef(0);
  const view = roomView(game, content);
  const feedText = useFeedText();
  const scene = sceneForOffice(view.team.office.id);

  const featureName = (id: string) => (id === 'core' ? t(`productTypes.${game.productType}.core`) : t(`features.${id}`));
  const thought =
    view.activity === 'building' && view.task
      ? view.task.kind === 'feature'
        ? t('office.bubble.feature', { name: featureName(view.task.featureId ?? '') })
        : t(`office.bubble.${view.task.kind}`)
      : t(`office.bubble.${view.activity === 'building' ? 'idle' : view.activity}`);

  // Глава и цель для сцены: напарник решает, как их показать (стикер на доске, смена обстановки).
  const goals = milestoneView(game, content);
  const goalDef = goals.current ? content.milestones.find((m) => m.id === goals.current!.id) : undefined;
  const asMoney = goalDef?.progress?.metric === 'revenue30';
  const showValue = (x: number) => (asMoney ? money(x) : num(x));
  const goalForScene = goals.current
    ? {
        id: goals.current.id,
        title: t(`goalsLadder.items.${goals.current.id}.title`),
        hint: t(`goalsLadder.items.${goals.current.id}.hint`),
        share: goalDef?.progress ? goals.current.share : 0,
        progress: goalDef?.progress ? t('goalsLadder.progress', { value: showValue(Math.min(goals.current.value, goals.current.target)), target: showValue(goals.current.target) }) : '',
        reward: t('goalsLadder.reward', { value: goals.current.cashReward > 0 ? money(goals.current.cashReward) : t('goalsLadder.rewardFame') }),
      }
    : null;

  const link: RoomLink = {
    date: { year: view.calendar.year, month: view.calendar.month, day: view.calendar.dayOfMonth },
    weekday: view.calendar.weekday,
    cash: game.cash,
    daysToBankruptcy: view.alerts.daysToBankruptcy,
    controls: <RoomControls />,
    activity: view.activity,
    thought,
    status: t(`office.status.${view.activity}`),
    timeRuns: view.timeRuns && speed > 0,
    locked: !view.timeRuns,
    sleep: () => {
      dispatch({ type: 'rest' });
      stepDay();
    },
    energy: view.founder.energy,
    tired: view.founder.tired,
    fatigue: view.founder.fatigue,
    pace: view.founder.pace,
    chapter: { ...goals.chapter, title: t(`goalsLadder.chapters.${goals.chapter.id}`) },
    goal: goalForScene,
    coffee: () => {
      if (!view.founder.coffeeReady) return false;
      dispatch({ type: 'coffee' });
      return true;
    },
    companyApp: <CompanyApp />,
    onTyped: () => {
      typed.current += typedWeight(speed);
      if (typed.current >= TYPED_BATCH) {
        dispatch({ type: 'typeCode', chars: typed.current });
        typed.current = 0;
      }
      // Норма дня напечатана — следующие нажатия заканчивают день. Пока игра ждёт ответа на событие, день не идёт.
      const after = overtimeAfterKey(overtime.current, useStore.getState().game);
      overtime.current = after.overtime;
      if (after.endDay) stepDay();
    },
    onDockApp: (item) => {
      const target = DOCK_SCREENS[item];
      if (target) setScreen(target);
    },
    // Плашка в редакторе: игрок видит, как его набор двигает задачу прямо сейчас.
    focusText: view.task
      ? t(view.founder.typedBoost >= view.founder.typedCap ? 'founderCare.typingMax' : 'founderCare.typing', { pct: num(view.task.progress * 100), boost: num(view.founder.typedBoost * 100) })
      : t(view.founder.typingStarts?.kind === 'feature' ? 'founderCare.typingStart' : view.founder.typingStarts ? 'founderCare.typingPolish' : 'founderCare.typingIdle'),
    onComputer: setComputerOpen,
    dayActions: founderDaysView(game, content)
      .actions.filter((a) => a.id !== 'landing')
      .map((a) => ({
        id: a.id as string,
        place: a.id === 'interviews' ? ('window' as const) : ('door' as const),
        title: t(`founderDay.items.${a.id}.name`),
        detail: [t('founderDay.cost', { energy: a.energy }), a.cost > 0 ? money(a.cost) : a.id === 'gig' ? `+${money(a.value)}` : ''].filter(Boolean).join(' · '),
        blocked: a.blocked === null ? null : a.blocked === 'done' ? t('room.dayAction.doneToday') : t(`founderDay.blocked.${a.blocked}`, { days: a.waitDays }),
        away: t(`room.dayAction.away.${a.id}`),
      }))
      // У окна светло — здесь же снимают ролики для своего канала. Ролик выходит на все включённые площадки.
      .concat(
        FORMATS.map((format) => {
          const social = socialView(game, content);
          return {
            id: `post:${format}`,
            place: 'window' as const,
            title: t('room.dayAction.post', { format: t(`social.formats.${format}`) }),
            detail: t('room.dayAction.postDetail', { energy: social.energy, hint: t(`social.formatHints.${format}`) }),
            blocked: social.blocked === null ? null : social.blocked === 'done' ? t('room.dayAction.doneToday') : t(`social.blocked.${social.blocked}`),
            away: t('room.dayAction.postAway'),
          };
        }),
      ),
    doDayAction: (id) => {
      const before = useStore.getState().game;
      const post = id.startsWith('post:') ? (id.slice(5) as SocialFormat) : null;
      dispatch(post ? { type: 'socialPost', format: post } : { type: 'dayAction', action: id as FounderDayId });
      const after = useStore.getState().game;
      const done = post ? after?.social?.lastPostDay === before?.day : after?.founderDay?.day === before?.day;
      if (!before || !after || after === before || !done) return null;
      const item = after.news?.at(-1);
      const text = item?.kind === 'founderDay' || item?.kind === 'social' ? feedText(item) : '';
      // Дело заняло весь день — наступает следующий.
      stepDay();
      return text;
    },
    lastDay: yesterday ? { day: yesterday.day, delta: yesterday.delta, text: `${yesterday.delta < 0 ? '−' : '+'}${money(Math.abs(yesterday.delta))}` } : undefined,
    pointAtDesk: step === 'goToComputer' || step === 'backToComputer' || step === 'openMarketing' || step === 'openFinance',
    // Команда для сцены: кто на каком месте, занят ли, в каком настроении. Как это нарисовать, решает напарник.
    team: {
      office: { ...view.team.office, title: t(`office.tiers.${view.team.office.id}`) },
      people: view.team.people.map((p) => ({
        id: p.id,
        name: nameOf(p.nameSeed),
        nameSeed: p.nameSeed,
        role: p.role,
        roleTitle: t(`team.roles.${p.role}`),
        seat: p.seat,
        busy: p.busy,
        mood: p.mood,
        leaving: p.leaving,
        star: p.star,
        quote: t(`team.quotes.${p.driver}.${p.mood}`),
      })),
      freeSeats: view.team.freeSeats,
    },
  };

  return (
    <RoomGuard>
      <Suspense fallback={<p className="muted office-loading">{t('office.loading')}</p>}>
        {scene === 'home' ? <SideApartment link={link} appearance={appearanceOf(game)} /> : scene === 'apartment' ? <Apartment link={link} /> : <IsometricOffice key={scene} office={scene} link={link} />}
      </Suspense>
    </RoomGuard>
  );
}
