// Управление временем прямо в квартире: пауза, скорость, сохранение.
// Выглядит как остальные плашки квартиры, а не как строка меню.
import { useState, type CSSProperties } from 'react';
import { useTranslation } from 'react-i18next';
import { money } from '../format';
import { PixelIcon, type PixelIconName } from '../pixelIcons';
import { DAY_MS, useStore, type Speed } from '../store';

const SPEEDS: Speed[] = [0, 1, 6, 36];
/** Пиксельные значки вместо надписей: пауза и одна, две, три стрелки. */
const GLYPH: Record<Speed, PixelIconName> = { 0: 'pause', 1: 'play', 6: 'fast', 36: 'fastest' };

export function RoomControls() {
  const { t } = useTranslation();
  const speed = useStore((s) => s.speed);
  const setSpeed = useStore((s) => s.setSpeed);
  const save = useStore((s) => s.save);
  const [saved, setSaved] = useState(false);
  const game = useStore((s) => s.game);
  // Время идёт: партия не окончена, событие не ждёт ответа и скорость не на паузе.
  const running = !!game && game.status === 'running' && game.pendingEvent === null && speed > 0;
  const day = (game?.day ?? 0) + 1;
  // Чем кончился вчерашний день: сколько денег прибавилось или ушло — вместе с делами дня и покупками.
  const yesterday = useStore((s) => s.yesterday);
  const delta = yesterday?.delta ?? 0;

  return (
    <>
      {/* Ход дня: номер дня и полоска, которая заполняется, пока день идёт. Простой вид — нужно оформление. */}
      {game && (
        <div className={`lm-card lm-day${running ? ' running' : ' paused'}`} data-day={day} data-running={running}>
          <div className="lm-day-row">
            <b>{t('top.dayN', { day })}</b>
            <span>{running ? t('top.running') : game.pendingEvent !== null ? t('top.waitingEvent') : t('top.stopped')}</span>
          </div>
          <i className="lm-day-bar" aria-hidden="true">
            <i
              key={`${game.day}-${speed}`}
              className="lm-day-fill"
              style={{ animationDuration: `${DAY_MS / Math.max(1, speed)}ms`, animationPlayState: running ? 'running' : 'paused' } as CSSProperties}
            />
          </i>
          {yesterday && yesterday.day === game.day && (
            <span key={game.day} className={`lm-day-delta${delta < 0 ? ' minus' : ' plus'}`} data-day-delta={Math.round(delta)}>
              {t('top.dayDelta', { value: `${delta < 0 ? '−' : '+'}${money(Math.abs(delta))}` })}
            </span>
          )}
        </div>
      )}
      <div className="lm-card lm-speed" role="group" aria-label={t('top.speed')}>
        {SPEEDS.map((sp) => (
          <button
            key={sp}
            type="button"
            data-coach-target={sp === 1 ? 'speed1' : undefined}
            className={sp === speed ? 'on' : ''}
            aria-pressed={sp === speed}
            aria-label={sp === 0 ? t('top.pause') : `×${sp}`}
            title={sp === 0 ? t('top.pause') : `×${sp}`}
            onClick={() => setSpeed(sp)}
          >
            <PixelIcon name={GLYPH[sp]} />
          </button>
        ))}
      </div>
      <button
        type="button"
        className="lm-card lm-save"
        onClick={() => {
          if (!save()) return;
          setSaved(true);
          window.setTimeout(() => setSaved(false), 1600);
        }}
      >
        <PixelIcon name="disk" />
        {saved ? t('top.saved') : t('top.save')}
      </button>
    </>
  );
}
