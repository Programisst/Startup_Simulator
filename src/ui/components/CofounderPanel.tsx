// Друг-сооснователь: доля, настроение, чем занят. Простой рабочий вид — нужно оформление.
import { useTranslation } from 'react-i18next';
import { content } from '../../content';
import { cofounderView } from '../../core';
import { money, num } from '../format';
import { useStore } from '../store';

export function CofounderPanel() {
  const { t } = useTranslation();
  const game = useStore((s) => s.game)!;
  const view = cofounderView(game, content);
  if (!view) return null;

  if (!view.active) {
    return (
      <section className="panel" data-cofounder="left">
        <h3>{t('cofounder.title')}</h3>
        <p>{t(view.leftWhy === 'life' ? 'cofounder.leftLife' : 'cofounder.left', { kept: num(view.sharePct) })}</p>
      </section>
    );
  }

  return (
    <section className="panel" data-cofounder="active">
      <h3>{t('cofounder.title')}</h3>
      <p className="muted">{t(view.fullTime ? 'cofounder.fullTime' : 'cofounder.partTime', { salary: money(view.salaryPerMonth) })}</p>
      <div className="two">
        <p>
          {t('cofounder.share', { share: num(view.sharePct), start: num(view.startSharePct) })}
          <br />
          <span className="muted fin-small">
            {view.cliffInDays > 0 ? t('cofounder.cliff', { days: view.cliffInDays }) : t('cofounder.vested', { pct: num(view.vestedPct) })}
          </span>
        </p>
        <p data-cofounder-mood={view.mood}>
          {t('cofounder.mood', { mood: view.mood, target: view.moodTarget })}
          <br />
          <span className="muted fin-small">{view.reasons.map((r) => t(`cofounder.reasons.${r}`)).join(' · ')}</span>
        </p>
      </div>
      <p className="fin-small">{t(game.launched ? 'cofounder.doesMarketing' : 'cofounder.doesInterviews', { pct: num(view.marketingPct) })}</p>
      {view.leavingInDays !== null && <p className="notice negative" data-cofounder-leaving>{t('cofounder.leaving', { days: view.leavingInDays })}</p>}
    </section>
  );
}
