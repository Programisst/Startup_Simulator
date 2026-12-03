import { useState, type CSSProperties } from 'react';
import { useTranslation } from 'react-i18next';
import { AVATAR_OPTIONS, DEFAULT_APPEARANCE, PALETTES, type AvatarAppearance } from './model';
import { AvatarPreview, type PreviewAction } from './AvatarPreview';
import './creator.css';

type Props = { initial: AvatarAppearance; onDone: (appearance: AvatarAppearance) => void; onBack: () => void };
type Tab = 'look' | 'hair' | 'clothes' | 'details';
const TABS: Tab[] = ['look', 'hair', 'clothes', 'details'];
const FIELDS: Record<Tab, (keyof AvatarAppearance)[]> = { look: ['gender', 'face', 'skin', 'eyes'], hair: ['hair', 'hairColor'], clothes: ['shirt', 'pants', 'pattern'], details: ['glasses', 'beard'] };
const ACTIONS: PreviewAction[] = ['idle', 'walk', 'coffee', 'computer', 'bed'];
const ICONS = {
  look: 'M12 14a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-7 7v-2a7 7 0 0 1 14 0v2',
  hair: 'M5 15V9a7 7 0 0 1 14 0v6M5 11c5 0 8-2 9-6 0 4 2 6 5 6M8 16c0 3 2 5 4 5s4-2 4-5',
  clothes: 'm8 3-6 4 3 5 3-2v11h8V10l3 2 3-5-6-4c0 4-8 4-8 0Z',
  details: 'M2 12h3m14 0h3M5 10h5v5H5Zm9 0h5v5h-5Zm-4 2h4',
};
function Icon({ tab }: { tab: Tab }) { return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="square" strokeLinejoin="miter" shapeRendering="crispEdges" aria-hidden="true"><path d={ICONS[tab]} /></svg>; }

export function AvatarCreator({ initial, onDone, onBack }: Props) {
  const { t } = useTranslation();
  const [appearance, setAppearance] = useState<AvatarAppearance>(() => ({ ...initial }));
  const [tab, setTab] = useState<Tab>('look');
  const [action, setAction] = useState<PreviewAction>('idle');
  const [closeup, setCloseup] = useState(false);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const key = 'room.creator.';
  return (
    <main className="av-creator" data-avatar-creator>
      <header className="av-header">
        <button className="av-back" onClick={onBack}><span aria-hidden="true">←</span>{t(key + 'back')}</button>
        <span className="av-brand">{t(key + 'brand')}</span>
        <span className="av-chapter">{t(key + 'chapter')}</span>
      </header>
      <div className="av-layout">
        <section className="av-stage" aria-label={t(key + 'preview')}>
          <div className="av-heading"><p>{t(key + 'eyebrow')}</p><h1>{t(key + 'title')}</h1><span>{t(key + 'subtitle')}</span></div>
          <AvatarPreview appearance={appearance} action={action} closeup={closeup} onReady={() => setReady(true)} onError={() => setFailed(true)} />
          {!ready && <div className="av-loading" role="status">{t(key + (failed ? 'failed' : 'loading'))}</div>}
          <div className="av-view" role="group" aria-label={t(key + 'camera')}>
            <button aria-pressed={!closeup} onClick={() => setCloseup(false)}>{t(key + 'fullBody')}</button>
            <button aria-pressed={closeup} onClick={() => setCloseup(true)}>{t(key + 'faceView')}</button>
          </div>
          <div className="av-rehearsal"><span>{t(key + 'try')}</span><div role="group" aria-label={t(key + 'try')}>{ACTIONS.map(value => <button key={value} aria-pressed={action === value} data-avatar-action={value} onClick={() => { setAction(value); setCloseup(false); }}>{t(key + 'actions.' + value)}</button>)}</div></div>
        </section>
        <section className="av-panel" aria-label={t(key + 'customize')}>
          <div className="av-panel-heading"><span>{t(key + 'customize')}</span><button data-avatar-reset onClick={() => setAppearance({ ...DEFAULT_APPEARANCE })}>{t(key + 'reset')}</button></div>
          <div className="av-tabs" role="tablist" aria-label={t(key + 'customize')}>{TABS.map(value => <button key={value} role="tab" id={'av-tab-' + value} aria-controls="av-options" aria-selected={tab === value} onKeyDown={event => { if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return; event.preventDefault(); const next = event.key === 'Home' ? TABS[0]! : event.key === 'End' ? TABS[3]! : TABS[(TABS.indexOf(value) + (event.key === 'ArrowRight' ? 1 : 3)) % 4]!; setTab(next); document.getElementById('av-tab-' + next)?.focus(); }} data-avatar-tab={value} onClick={() => { setTab(value); if (value === 'hair' || value === 'details') { setCloseup(true); setAction('idle'); } }}>{<Icon tab={value} />}<span>{t(key + 'tabs.' + value)}</span></button>)}</div>
          <div className="av-options" id="av-options" role="tabpanel" aria-labelledby={'av-tab-' + tab} key={tab}>
            {FIELDS[tab].map(field => {
              const palette = field in PALETTES ? PALETTES[field as keyof typeof PALETTES] as Record<string, string> : null;
              return <fieldset className={'av-field av-field-' + field} key={field}><legend>{t(key + 'fields.' + field)}</legend><div className={palette ? 'av-swatches' : 'av-choices'}>{AVATAR_OPTIONS[field].map(value => {
                const selected = appearance[field] === value;
                const attrs = { ['data-avatar-' + field]: value };
                return <button key={value} {...attrs} type="button" className={palette ? 'av-swatch' : 'av-choice'} style={palette ? { '--swatch': palette[value] } as CSSProperties : undefined} aria-pressed={selected} aria-label={t(key + 'values.' + field + '.' + value)} title={t(key + 'values.' + field + '.' + value)} onClick={() => setAppearance(current => ({ ...current, [field]: value }))}>
                  {palette ? <span aria-hidden="true">{selected ? '✓' : ''}</span> : <>{field === 'hair' && <svg viewBox="0 0 60 48" aria-hidden="true"><path className="av-hair-face" d="M20 20v12c0 13 20 13 20 0V20Z" /><path className="av-hair-shape" d={value === 'short' ? 'M17 29V17Q16 3 32 5q16-2 13 18l-7-8-4 7-11-3-2 11Z' : value === 'curls' ? 'M14 30q-9-5-3-12-2-8 6-10 4-10 13-5 9-5 14 3 11 0 8 10 5 8-4 13l-8-10q-8 6-17 1l-2 12Z' : value === 'bob' ? 'M12 39V19Q12 2 31 3q18 0 18 18v18l-11 2 4-20-10-10q-4 13-12 13l4 17Z' : 'M11 45V20Q10 1 31 3q20-1 19 18l3 24H38l4-22-9-12q-6 12-13 13l3 21Z'} /></svg>}{t(key + 'values.' + field + '.' + value)}</>}
                </button>;
              })}</div>{palette && <p className="av-color-name">{t(key + 'values.' + field + '.' + appearance[field])}</p>}</fieldset>;
            })}
          </div>
          <footer className="av-footer"><p>{t(key + 'saved')}</p><button className="av-continue" data-avatar-continue onClick={() => onDone({ ...appearance })}>{t(key + 'continue')}<span aria-hidden="true">→</span></button></footer>
        </section>
      </div>
    </main>
  );
}
