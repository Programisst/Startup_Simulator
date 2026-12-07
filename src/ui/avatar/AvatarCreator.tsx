import { useMemo, useState, type CSSProperties } from 'react';
import { useTranslation } from 'react-i18next';
import { AVATAR_OPTIONS, DEFAULT_APPEARANCE, fieldMatters, PALETTES, randomAppearance, withChoice, type AvatarAppearance } from './model';
import { AvatarPreview, type PreviewAction, type PreviewView } from './AvatarPreview';
import { AvatarThumb } from './AvatarThumb';
import './creator.css';

type Props = { initial: AvatarAppearance; onDone: (appearance: AvatarAppearance) => void; onBack: () => void };
type Tab = 'look' | 'face' | 'hair' | 'clothes' | 'legs' | 'details';
const TABS: Tab[] = ['look', 'face', 'hair', 'clothes', 'legs', 'details'];
const VIEWS: [PreviewView, string][] = [['figure', 'figureView'], ['face', 'faceView'], ['room', 'fullBody']];
const FIELDS: Record<Tab, (keyof AvatarAppearance)[]> = {
  look: ['gender', 'body', 'height', 'skin'],
  face: ['face', 'eyes', 'eyeShape', 'brows', 'nose', 'mouth', 'mark'],
  hair: ['hair', 'hairColor', 'beard'],
  clothes: ['top', 'shirt', 'layer', 'pattern'],
  legs: ['bottom', 'pants', 'shoes', 'shoesColor'],
  details: ['glasses', 'hat', 'hatColor', 'neck', 'wrist', 'ears', 'bag', 'accessoryColor'],
};
const ACTIONS: PreviewAction[] = ['idle', 'walk', 'coffee', 'computer', 'bed'];
const ICONS = {
  look: 'M12 14a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-7 7v-2a7 7 0 0 1 14 0v2',
  face: 'M12 21a8 8 0 0 0 8-8v-2a8 8 0 0 0-16 0v2a8 8 0 0 0 8 8ZM9 11v1m6-1v1m-6 4q3 2 6 0',
  hair: 'M5 15V9a7 7 0 0 1 14 0v6M5 11c5 0 8-2 9-6 0 4 2 6 5 6M8 16c0 3 2 5 4 5s4-2 4-5',
  clothes: 'm8 3-6 4 3 5 3-2v11h8V10l3 2 3-5-6-4c0 4-8 4-8 0Z',
  legs: 'M6 3h12v18h-5l-1-11-1 11H6Z',
  details: 'M2 12h3m14 0h3M5 10h5v5H5Zm9 0h5v5h-5Zm-4 2h4',
};
const CLOSE: (keyof AvatarAppearance)[] = ['face', 'eyes', 'eyeShape', 'brows', 'nose', 'mouth', 'mark', 'hair', 'hairColor', 'beard', 'glasses', 'hat', 'hatColor', 'ears'];
function Icon({ tab }: { tab: Tab }) { return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="square" strokeLinejoin="miter" shapeRendering="crispEdges" aria-hidden="true"><path d={ICONS[tab]} /></svg>; }

export function AvatarCreator({ initial, onDone, onBack }: Props) {
  const { t } = useTranslation();
  const [appearance, setAppearance] = useState<AvatarAppearance>(() => ({ ...initial }));
  const [tab, setTab] = useState<Tab>('look');
  const [action, setAction] = useState<PreviewAction>('idle');
  const [view, setView] = useState<PreviewView>('figure');
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const key = 'room.creator.';
  const cache = useMemo(() => new Map<string, AvatarAppearance>(), [appearance]); // eslint-disable-line react-hooks/exhaustive-deps
  const previews = (field: keyof AvatarAppearance, value: string): AvatarAppearance => {
    let look = cache.get(field + value);
    if (!look) {
      look = withChoice(appearance, field, value);
      // Под шапкой причёску не видно, под курткой — рисунок на футболке.
      if (field === 'hair') look.hat = 'none';
      if (field === 'pattern' && appearance.top !== 'dress') look.top = 'tee';
      cache.set(field + value, look);
    }
    return look;
  };
  return (
    <main className="av-creator" data-avatar-creator>
      <header className="av-header">
        <button className="av-back" onClick={onBack}><span aria-hidden="true">←</span>{t(key + 'back')}</button>
        <span className="av-brand">{t(key + 'brand')}</span>
        <span className="av-chapter">{t(key + 'chapter')}</span>
      </header>
      <div className="av-layout">
        <section className="av-stage" aria-label={t(key + 'preview')}>
          <div className="av-heading" data-small={view === 'face'}><p>{t(key + 'eyebrow')}</p><h1>{t(key + 'title')}</h1><span>{t(key + 'subtitle')}</span></div>
          <AvatarPreview appearance={appearance} action={action} view={view} onReady={() => setReady(true)} onError={() => setFailed(true)} />
          {!ready && <div className="av-loading" role="status">{t(key + (failed ? 'failed' : 'loading'))}</div>}
          {view !== 'room' && <p className="av-turn">{t(key + 'turn')}</p>}
          <div className="av-view" role="group" aria-label={t(key + 'camera')}>
            {VIEWS.map(([id, label]) => <button key={id} aria-pressed={view === id} data-avatar-view={id} onClick={() => setView(id)}>{t(key + label)}</button>)}
          </div>
          <div className="av-rehearsal"><span>{t(key + 'try')}</span><div role="group" aria-label={t(key + 'try')}>{ACTIONS.map(value => <button key={value} aria-pressed={view === 'room' && action === value} data-avatar-action={value} onClick={() => { setAction(value); setView('room'); }}>{t(key + 'actions.' + value)}</button>)}</div></div>
        </section>
        <section className="av-panel" aria-label={t(key + 'customize')}>
          <div className="av-panel-heading"><span>{t(key + 'customize')}</span><button className="av-random" data-avatar-random onClick={() => setAppearance(randomAppearance())}>{t(key + 'random')}</button><button data-avatar-reset onClick={() => setAppearance({ ...DEFAULT_APPEARANCE })}>{t(key + 'reset')}</button></div>
          <div className="av-tabs" role="tablist" aria-label={t(key + 'customize')}>{TABS.map(value => <button key={value} role="tab" id={'av-tab-' + value} aria-controls="av-options" aria-selected={tab === value} onKeyDown={event => { if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return; event.preventDefault(); const next = event.key === 'Home' ? TABS[0]! : event.key === 'End' ? TABS[3]! : TABS[(TABS.indexOf(value) + (event.key === 'ArrowRight' ? 1 : TABS.length - 1)) % TABS.length]!; setTab(next); document.getElementById('av-tab-' + next)?.focus(); }} data-avatar-tab={value} onClick={() => { setTab(value); setAction('idle'); setView(value === 'face' || value === 'hair' ? 'face' : 'figure'); }}>{<Icon tab={value} />}<span>{t(key + 'tabs.' + value)}</span></button>)}</div>
          <div className="av-options" id="av-options" role="tabpanel" aria-labelledby={'av-tab-' + tab} key={tab}>
            {FIELDS[tab].filter(field => fieldMatters(field, appearance)).map(field => {
              const palette = field in PALETTES ? PALETTES[field as keyof typeof PALETTES] as Record<string, string> : null;
              return <fieldset className={'av-field av-field-' + field} key={field}><legend>{t(key + 'fields.' + field)}</legend><div className={palette ? 'av-swatches' : 'av-choices'}>{AVATAR_OPTIONS[field].map(value => {
                const selected = appearance[field] === value;
                const attrs = { ['data-avatar-' + field.toLowerCase()]: value };
                return <button key={value} {...attrs} type="button" className={palette ? 'av-swatch' : 'av-choice'} style={palette ? { '--swatch': palette[value] } as CSSProperties : undefined} aria-pressed={selected} aria-label={t(key + 'values.' + field + '.' + value)} title={t(key + 'values.' + field + '.' + value)} onClick={() => { setAppearance(current => withChoice(current, field, value)); if (view !== 'room') setView(CLOSE.includes(field) ? 'face' : 'figure'); }}>
                  {palette ? <span aria-hidden="true">{selected ? '✓' : ''}</span> : <><AvatarThumb field={field} look={previews(field, value)} /><span>{t(key + 'values.' + field + '.' + value)}</span></>}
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
