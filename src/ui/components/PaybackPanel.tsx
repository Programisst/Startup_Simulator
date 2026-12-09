// «Окупится ли»: сколько приносит один человек, во что он обходится из каждого канала и что в среднем даст акция.
// Простой рабочий экран. Нужно оформление.
import { useTranslation } from 'react-i18next';
import { content } from '../../content';
import { paybackView, type PaybackVerdict } from '../../core';
import { money, num } from '../format';
import { useStore } from '../store';

export function PaybackPanel() {
  const { t } = useTranslation();
  const game = useStore((s) => s.game);
  if (!game || !game.launched) return null;
  const v = paybackView(game, content);
  const verdict = (x: PaybackVerdict | null) =>
    x && (
      <b className={x === 'loss' ? 'negative' : x === 'good' ? 'positive' : ''} data-verdict={x}>
        {' '}
        — {t(`marketing.payback.verdict.${x}`)}
      </b>
    );
  const oneTime = game.businessModel === 'oneTime';

  return (
    <section className="panel" data-payback>
      <h3>{t('marketing.payback.title')}</h3>
      <p className="muted fin-small">{t('marketing.payback.lead')}</p>
      <p data-payback-person>
        {v.userValue === null
          ? t('marketing.payback.noRevenue')
          : oneTime
            ? t('marketing.payback.personOneTime', { value: money(v.userValue) })
            : t('marketing.payback.person', { month: money(v.perUserMonth ?? 0), months: num(v.lifetimeMonths), value: money(v.userValue) })}
      </p>

      <h4>{t('marketing.payback.channelsTitle')}</h4>
      <ul className="log">
        {v.channels.map((c) => {
          const name = t(`marketing.channels.${c.id}.name`);
          const cost = money(c.costPerUser);
          const text =
            v.userValue === null
              ? t('marketing.payback.channelNoRevenue', { name, cost })
              : t('marketing.payback.channel', { name, cost, value: money(v.userValue) });
          return (
            <li key={c.id} data-payback-channel={c.id}>
              {text}
              {verdict(c.verdict)}
            </li>
          );
        })}
      </ul>

      <h4>{t('marketing.payback.campaignsTitle')}</h4>
      {v.capped && <p className="notice">{t('marketing.payback.capped')}</p>}
      <ul className="log">
        {v.campaigns.map((c) => {
          const name = t(`marketing.campaigns.items.${c.id}.name`);
          const users = num(c.expectedUsers);
          const cost = c.cost > 0 ? money(c.cost) : t('marketing.campaigns.free', { energy: content.config.marketing.campaigns.find((d) => d.id === c.id)?.energyCost ?? 0 });
          return (
            <li key={c.id} data-payback-campaign={c.id}>
              {c.expectedValue !== null ? t('marketing.payback.campaign', { name, cost, users, value: money(c.expectedValue) }) : t('marketing.payback.campaignNoValue', { name, cost, users })}
              {verdict(c.verdict)}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
