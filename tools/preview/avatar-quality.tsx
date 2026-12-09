import { useEffect, useRef } from 'react';
import { createRoot } from 'react-dom/client';
import { useTranslation } from 'react-i18next';
import '../../src/ui/i18n';
import '../../src/ui/styles.css';
import { DEFAULT_APPEARANCE, normalizeAppearance, type AvatarAppearance } from '../../src/ui/avatar/model';
import { createSideRaster } from '../../src/ui/sideview/raster';
import { SideMotion, SPOTS } from '../../src/ui/sideview/motion';
import './avatar-quality.css';
const actions = ['idle', 'computer', 'bed'] as const;
function Sample({ appearance, action }: { appearance: AvatarAppearance; action: typeof actions[number] }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const { t } = useTranslation();
  useEffect(() => {
    let dead = false;
    void createSideRaster().then(async raster => {
      await raster.prepareAppearance(appearance); if (dead || !canvas.current) return;
      const element = canvas.current, ctx = element.getContext('2d')!, motion = new SideMotion();
      motion.pose = action === 'bed' ? 'sleeping' : action === 'computer' ? 'sitting' : 'idle';
      motion.at = action === 'idle' ? { x: 900, y: 760 } : { ...SPOTS[action].at };
      const focus = action === 'bed' ? { x: 260, y: 565 } : action === 'computer' ? { x: 1235, y: 520 } : { x: 900, y: 590 };
      const ratio = 1.5, width = element.clientWidth, height = element.clientHeight, zoom = height / 420;
      element.width = Math.round(width * ratio); element.height = Math.round(height * ratio);
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0); ctx.translate(width / 2 - focus.x * zoom, height / 2 - focus.y * zoom); ctx.scale(zoom, zoom);
      raster.draw(ctx, motion, 0, false, true, appearance); element.dataset.ready = 'true';
    });
    return () => { dead = true; };
  }, [appearance, action]);
  return <figure><figcaption>{t('room.creator.values.gender.' + appearance.gender)} · {t('room.creator.actions.' + action)}</figcaption><canvas ref={canvas} aria-hidden="true" /></figure>;
}
function Review() {
  const { t } = useTranslation();
  const parameters = Object.fromEntries(new URLSearchParams(location.search));
  const people = [normalizeAppearance({ ...DEFAULT_APPEARANCE, ...parameters }), normalizeAppearance({ ...DEFAULT_APPEARANCE, gender: 'female', hair: 'bob', shirt: 'teal', ...parameters })];
  return <main className="avatar-quality"><h1>{t('room.creator.preview')}</h1><div>{people.flatMap((appearance, i) => actions.map(action => <Sample key={i + action} appearance={appearance} action={action} />))}</div></main>;
}
if (import.meta.env.DEV) createRoot(document.getElementById('root')!).render(<Review />);
