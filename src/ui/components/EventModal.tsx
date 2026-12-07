// Событие окном посреди экрана — только там, где квартиру нарисовать нельзя. В квартире события приходят в телефон.
import { useTranslation } from 'react-i18next';
import { content } from '../../content';
import type { EventLogEntry, GameState } from '../../core';
import { usePersonName } from '../names';
import { useStore } from '../store';

/** Тексты события: имя сотрудника и функция в работе подставляются в заголовок, рассказ и ответы. */
export function useEventText(): (game: GameState, entry: Pick<EventLogEntry, 'eventId' | 'subjectNameSeed'>) => { title: string; body: string; choice: (id: string) => string } {
  const { t } = useTranslation();
  const nameOf = usePersonName();
  return (game, entry) => {
    const name = entry.subjectNameSeed === undefined ? '' : nameOf(entry.subjectNameSeed);
    // Развилка в разработке: подставляется название функции, над которой идёт работа.
    const task = game.tasks[0];
    const feature = task?.kind === 'feature' ? (task.featureId === 'core' ? t(`productTypes.${game.productType}.core`) : t(`features.${task.featureId}`)) : '';
    const id = entry.eventId;
    return {
      title: t(`events.${id}.title`, { name, feature }),
      body: t(`events.${id}.body`, { name, feature }),
      choice: (c) => t(`events.${id}.choices.${c}`, { name, feature }),
    };
  };
}

export function EventModal() {
  const game = useStore((s) => s.game)!;
  const dispatch = useStore((s) => s.dispatch);
  const eventText = useEventText();
  const def = content.events.find((e) => e.id === game.pendingEvent);
  if (!def) return null;
  const text = eventText(game, { eventId: def.id, subjectNameSeed: game.eventLog[game.eventLog.length - 1]?.subjectNameSeed });

  return (
    <div className={def.mood === 'good' ? 'overlay win' : 'overlay'}>
      {def.mood === 'good' && <div className="confetti" aria-hidden="true">{Array.from({ length: 28 }, (_, i) => <i key={i} />)}</div>}
      <div className={def.mood === 'good' ? 'modal win' : 'modal'}>
        <h2>{text.title}</h2>
        <p>{text.body}</p>
        <div className="choices">
          {def.choices.map((c) => (
            <button key={c.id} onClick={() => dispatch({ type: 'chooseEvent', choiceId: c.id })}>
              {text.choice(c.id)}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
