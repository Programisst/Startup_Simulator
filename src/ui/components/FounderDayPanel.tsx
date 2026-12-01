// Дела дня основателя: вместо кода потратить день на другое. Простой рабочий вид — нужно оформление.
import { useTranslation } from 'react-i18next';
import { content } from '../../content';
import { founderDaysView } from '../../core';
import { money, num } from '../format';
import { useStore } from '../store';

export function FounderDayPanel() {
  const { t } = useTranslation();
  const game = useStore((s) => s.game)!;
  const dispatch = useStore((s) => s.dispatch);
  const view = founderDaysView(game, content);

  return (
    <section className="panel" data-founder-day>
      <h3>{t('founderDay.title')}</h3>
      <p className="muted">{t('founderDay.lead')}</p>
      {view.today && (
        <p className="notice" data-founder-day-today>
          {t('founderDay.today', { name: t(`founderDay.items.${view.today}.name`) })}
        </p>
      )}
      <div className="two">
        {view.actions.map((a) => (
          <div key={a.id} className="panel" data-day-action={a.id}>
            <h4>{t(`founderDay.items.${a.id}.name`)}</h4>
            <p className="fin-small">{t(`founderDay.items.${a.id}.what`, { value: a.id === 'gig' ? money(a.value) : num(a.value) })}</p>
            <p className="muted fin-small">
              {t('founderDay.cost', { energy: a.energy })}
              {a.cost > 0 && ` · ${t('founderDay.money', { cost: money(a.cost) })}`}
              {a.max > 0 && ` · ${t('founderDay.used', { used: a.used, max: a.max })}`}
            </p>
            <button className="primary" data-day-action-do={a.id} disabled={a.blocked !== null} onClick={() => dispatch({ type: 'dayAction', action: a.id })}>
              {t('founderDay.do')}
            </button>
            {a.blocked !== null && a.blocked !== 'done' && <p className="muted fin-small">{t(`founderDay.blocked.${a.blocked}`, { days: a.waitDays })}</p>}
          </div>
        ))}
      </div>
      {view.waitlist && (
        <p data-waitlist>{t(game.launched ? 'founderDay.waitlistDone' : 'founderDay.waitlist', { subscribers: num(view.waitlist.subscribers), users: num(view.waitlist.atLaunch) })}</p>
      )}
    </section>
  );
}
