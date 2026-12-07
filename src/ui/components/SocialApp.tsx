// Вкладка «Соцсети» в телефоне: подписчики и прирост за день на каждой площадке, последние ролики и комментарии.
// Простой рабочий вид — нужно оформление.
import { useTranslation } from 'react-i18next';
import { content } from '../../content';
import { socialView, type GameState, type SocialPost } from '../../core';
import { num } from '../format';
import { useStore } from '../store';

/** Тон комментариев — по тому, каков продукт сейчас: до запуска ждут, потом хвалят или ругают. */
function tone(game: GameState): 'pre' | 'good' | 'mixed' | 'bad' {
  if (!game.launched) return 'pre';
  if (game.bugs > 8 || game.quality < 35) return 'bad';
  if (game.quality < 65) return 'mixed';
  return 'good';
}

export function SocialApp() {
  const { t } = useTranslation();
  const game = useStore((s) => s.game)!;
  const dispatch = useStore((s) => s.dispatch);
  const view = socialView(game, content);
  const comments = t(`social.comments.${tone(game)}`, { returnObjects: true }) as string[];
  const sign = (n: number) => (n > 0 ? '+' : n < 0 ? '−' : '');
  const comment = (p: SocialPost) => (p.comments >= 1 ? comments[p.id % comments.length] : null);

  return (
    <div className="ph-social" data-social-app>
      <p className="ph-social-lead">{t('social.lead')}</p>
      {view.platforms.map((p) => (
        <section key={p.id} className={`ph-social-card${p.on ? '' : ' off'}`} data-social-platform={p.id}>
          <header>
            <b>{t(`social.platforms.${p.id}.name`)}</b>
            <label>
              <input type="checkbox" checked={p.on} onChange={(e) => dispatch({ type: 'socialToggle', platform: p.id, on: e.target.checked })} data-social-toggle={p.id} />
              {t('social.on')}
            </label>
          </header>
          <small>{t(`social.platforms.${p.id}.what`)}</small>
          <p>
            {t('social.followers', { count: p.followers })}{' '}
            <span className={p.today.followers < 0 ? 'negative' : p.today.followers > 0 ? 'positive' : 'muted'} data-social-delta={p.today.followers}>
              {t('social.delta', { sign: sign(p.today.followers), count: Math.abs(p.today.followers) })}
            </span>
          </p>
          <small>{t('social.todayLine', { views: num(p.today.views), likes: num(p.today.likes), comments: num(p.today.comments), clicks: num(p.today.clicks) })}</small>
          <small>{t('social.totalLine', { views: num(p.views), er: num(p.engagementPct) })}</small>
        </section>
      ))}
      <p className="ph-social-lead">{t('social.regular', { count: view.regular, pct: view.regularPct, users: num(view.usersTotal) })}</p>
      <h4>{t('social.posts')}</h4>
      {view.posts.length === 0 && <p className="ph-social-lead">{t('social.empty')}</p>}
      {view.posts.slice(0, 8).map((p) => (
        <div key={p.id} className="ph-social-post" data-social-post={p.platform}>
          <small>
            {t('social.post', { platform: t(`social.platforms.${p.platform}.name`), format: t(`social.formats.${p.format}`), day: p.day + 1 })}
            {p.viral && ` · ${t('social.viralBadge')}`}
            {p.by === 'friend' && ` · ${t('social.byFriend')}`}
          </small>
          <span>{t('social.postStats', { views: num(p.views), likes: num(Math.round(p.likes)), comments: num(Math.round(p.comments)) })}</span>
          {comment(p) && <q>{comment(p)}</q>}
        </div>
      ))}
    </div>
  );
}
