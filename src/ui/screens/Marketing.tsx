import { useTranslation } from 'react-i18next';
import { campaignsView, marketingView } from '../../core';
import { content } from '../../content';
import { GrowthPanel } from '../components/GrowthPanel';
import { PaybackPanel } from '../components/PaybackPanel';
import { dec, money, num } from '../format';
import { useStore } from '../store';

// Простой рабочий экран каналов. Нужно оформление.
const PRESETS = [0, 10, 25, 50, 100, 250];

export function Marketing() {
  const { t } = useTranslation();
  const game = useStore((s) => s.game)!;
  const dispatch = useStore((s) => s.dispatch);
  const b = game.lastDay;
  const view = marketingView(game, content.config);
  const campaigns = campaignsView(game, content.config);
  const campaignName = (id: string) => t(`marketing.campaigns.items.${id}.name`);

  return (
    <div className="screen">
      {!game.launched && <p className="notice">{t('marketing.notLaunched')}</p>}

      <section className="panel">
        <h3>{t('marketing.channelsTitle')}</h3>
        <p className="muted">{t('marketing.channelsLead')}</p>
        <p>{t('marketing.total', { day: money(view.totalPerDay), month: money(view.totalPerMonth) })}</p>
      </section>

      <PaybackPanel />

      <GrowthPanel />

      {/* Акции: карточки с полосой «провал / сработает / выстрелит» — как решения на экране «Финансы». */}
      <section className="panel mk-campaigns" data-campaigns>
        <h3>{t('marketing.campaigns.title')}</h3>
        <p className="muted fin-small">{t('marketing.campaigns.lead')}</p>
        {campaigns.active && <p className="notice">{t('marketing.campaigns.active', { name: campaignName(campaigns.active.id), days: campaigns.active.daysLeft })}</p>}
        {!campaigns.active && campaigns.last && (
          <p className={`fin-last ${campaigns.last.outcome === 'fail' ? 'negative' : 'positive'}`}>{t(`marketing.campaigns.last.${campaigns.last.outcome}`, { name: campaignName(campaigns.last.id) })}</p>
        )}
        <div className="fin-investors mk-list">
          {campaigns.list.map((c) => (
            <div className="fin-term mk-campaign" key={c.id} data-campaign={c.id}>
              <div>
                <b className="mk-name">{campaignName(c.id)}</b>
                <div className="fin-small mk-cost">
                  {c.cost > 0 ? t('marketing.campaigns.cost', { cost: money(c.cost) }) : t('marketing.campaigns.free', { energy: c.energyCost })} · {t('marketing.campaigns.days', { days: c.days })}
                </div>
              </div>
              <span className="muted fin-small">{t(`marketing.campaigns.items.${c.id}.hint`)}</span>
              <div>
                <div className="fin-odds mk-odds" aria-hidden="true">
                  <i style={{ flex: c.odds.fail, background: '#c9483d' }} />
                  <i style={{ flex: c.odds.ok, background: '#d49a1f' }} />
                  <i style={{ flex: c.odds.hit, background: '#3f9a4f' }} />
                </div>
                <b className="fin-small">{t('marketing.campaigns.odds', c.odds)}</b>
              </div>
              <span className="muted fin-small">
                {t('marketing.campaigns.okLine', { pct: c.results.ok.boostPct, days: c.results.ok.days })}
                <br />
                {t('marketing.campaigns.hitLine', { pct: c.results.hit.boostPct, days: c.results.hit.days })}
                {c.results.fail.reputation < 0 && (
                  <>
                    <br />
                    {t('marketing.campaigns.failLine', { rep: c.results.fail.reputation })}
                  </>
                )}
              </span>
              {c.fit !== 'ok' && <span className={`fin-small ${c.fit === 'poor' ? 'negative' : 'positive'}`}>{t(`marketing.campaigns.fit.${c.fit}`)}</span>}
              <button className="primary" disabled={c.blocked !== null} onClick={() => dispatch({ type: 'runCampaign', campaignId: c.id })}>
                {t('marketing.campaigns.run')}
              </button>
              {c.blocked && <span className="muted fin-small">{t(`marketing.campaigns.blocked.${c.blocked}`, { days: c.cooldownDaysLeft, value: c.minQuality })}</span>}
            </div>
          ))}
        </div>
      </section>

      <div className="two">
        {view.channels.map((c) => (
          <section className="panel" key={c.id} data-channel={c.id}>
            <h3>{t(`marketing.channels.${c.id}.name`)}</h3>
            <p className="muted">{t(`marketing.channels.${c.id}.hint`)}</p>
            <label>
              <input
                type="number"
                min={0}
                step={5}
                value={c.spendPerDay}
                aria-label={t(`marketing.channels.${c.id}.name`)}
                onChange={(e) => dispatch({ type: 'setChannelSpend', channel: c.id, perDay: Number(e.target.value) })}
              />{' '}
              {t('marketing.perDay')}
            </label>
            <div className="speeds">
              {PRESETS.map((p) => (
                <button
                  key={p}
                  className={p === c.spendPerDay ? 'active' : ''}
                  data-coach-target={c.id === 'search' && p === 10 ? 'ads10' : undefined}
                  onClick={() => dispatch({ type: 'setChannelSpend', channel: c.id, perDay: p })}
                >
                  {money(p)}
                </button>
              ))}
            </div>
            {c.kind === 'direct' ? (
              <>
                <p>
                  {c.costPerUser !== null
                    ? t('marketing.brings', { users: dec(c.usersPerDay), cost: money(c.costPerUser) })
                    : t('marketing.price', { cost: money(c.baseCostPerUser ?? 0) })}
                </p>
                <p className={c.fit === 'poor' ? 'negative' : 'muted'}>{t(`marketing.fit.${c.fit}`)}</p>
                {c.unpredictable && <p className="muted">{t('marketing.unpredictable')}</p>}
              </>
            ) : (
              <p>
                {view.contentBoost > 0.005
                  ? t('marketing.content.stock', { pct: num(view.contentBoost * 100), cap: num(view.contentCap * 100) })
                  : t('marketing.content.empty')}
              </p>
            )}
            {c.spendPerDay > 0 && c.efficiency < 0.6 && <p className="negative">{t('marketing.heated', { pct: num(c.efficiency * 100) })}</p>}
          </section>
        ))}
      </div>

      <section className="panel">
        <h3>{t('marketing.sources')}</h3>
        <table>
          <tbody>
            <tr><td>{t('sources.paid')}</td><td>+{dec(b.paid)}</td></tr>
            <tr><td>{t('sources.organic')}</td><td>+{dec(b.organic)}</td></tr>
            <tr><td>{t('sources.viral')}</td><td>+{dec(b.viral)}</td></tr>
            <tr><td>{t('sources.churned')}</td><td className="negative">−{dec(b.churned)}</td></tr>
          </tbody>
        </table>
        <p className="muted">{t('marketing.reputation', { value: num(game.reputation) })}</p>
        {game.modifiers.length > 0 && (
          <ul className="log">
            {game.modifiers.map((m, i) => (
              <li key={i}>
                {t(`marketing.modifier.${m.target}`, {
                  pct: `${m.factor >= 1 ? '+' : '−'}${num(Math.abs(m.factor - 1) * 100)}%`,
                  days: m.untilDay - game.day,
                })}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
