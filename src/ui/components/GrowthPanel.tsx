// Потолок роста: насколько быстро компания может расти сама по себе. Простой рабочий вид — нужно оформление.
import { useTranslation } from 'react-i18next';
import { content } from '../../content';
import { growthView } from '../../core';
import { dec, money } from '../format';
import { useStore } from '../store';

export function GrowthPanel() {
  const { t } = useTranslation();
  const game = useStore((s) => s.game)!;
  if (!game.launched) return null;
  const view = growthView(game, content);

  if (!view.active) {
    return (
      <section className="panel" data-growth="free">
        <h3>{t('marketing.growth.title')}</h3>
        <p className="muted">{t('marketing.growth.free', { value: money(view.startsAt) })}</p>
      </section>
    );
  }

  return (
    <section className="panel" data-growth={view.capped ? 'capped' : 'open'}>
      <h3>{t('marketing.growth.title')}</h3>
      <p>
        <b>{t('marketing.growth.lead', { times: dec(view.yearlyCeiling ?? 0) })}</b>{' '}
        {view.yearlyCeilingBase !== null && view.yearlyCeilingBase !== view.yearlyCeiling && t('marketing.growth.boost', { base: dec(view.yearlyCeilingBase) })}
      </p>
      <p className={view.capped ? '' : 'muted'}>
        {t(view.capped ? 'marketing.growth.capped' : 'marketing.growth.notCapped', { natural: dec(view.naturalPct), cap: dec(view.capPct ?? 0) })}
      </p>
      <p className="muted">{t('marketing.growth.paid', { pct: view.paidSharePct })}</p>
    </section>
  );
}
