import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { DEFAULT_APPEARANCE, type AvatarAppearance } from '../avatar/model';
import type { OpeningLink } from '../apartment/Apartment';
import { advanceClock, frameSeconds, LINKED_CLOCK_RATE, worksAtDesk, type RoomLink } from '../apartment/link';
import { Laptop } from '../apartment/laptop/Laptop';
import { money } from '../format';
import { roomCamera, SideMotion, SPOTS, type Action, type Point } from './motion';
import { createSideRaster, TARGETS } from './raster';
import '../apartment/apartment.css';
import './sideview.css';

type Props = { link?: RoomLink; opening?: OpeningLink; appearance?: AvatarAppearance };
const ACTIONS: Action[] = ['bed', 'coffee', 'computer'];
const KEYS = { KeyA: -1, ArrowLeft: -1, KeyD: 1, ArrowRight: 1 } as Record<string, number>;

export function SideApartment({ link, opening, appearance = DEFAULT_APPEARANCE }: Props) {
  const { t } = useTranslation();
  const live = useRef({ link, opening, t, appearance });
  live.current = { link, opening, t, appearance };
  const [motion] = useState(() => {
    const actor = new SideMotion();
    if (opening) { actor.at = { ...SPOTS.computer.at }; actor.pose = 'sitting'; }
    return actor;
  });
  const canvas = useRef<HTMLCanvasElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const thought = useRef<HTMLDivElement>(null);
  const targets = useRef(new Map<Action, HTMLButtonElement>());
  const arrow = useRef<HTMLDivElement>(null);
  const camera = useRef({ scale: 1, x: 0, y: 0 });
  const keys = useRef(new Set<string>());
  const automatic = useRef(false);
  const requested = useRef(false);
  const computerRef = useRef(false);
  const sleeping = useRef(false);
  const timers = useRef(new Set<ReturnType<typeof setTimeout>>());
  const [computer, setComputer] = useState<'closed' | 'open' | 'closing'>('closed');
  const [origin, setOrigin] = useState({ x: 0, y: 0 });
  const clock = useRef(opening ? 1290 : 480);
  const [minutes, setMinutes] = useState(clock.current);
  const dayKey = useRef('');
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const [resting, setResting] = useState(false);
  const [bubble, setBubble] = useState('');
  const [committed, setCommitted] = useState(false);
  const bubbleTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const later = useCallback((callback: () => void, delay: number) => {
    const timer = setTimeout(() => { timers.current.delete(timer); callback(); }, delay);
    timers.current.add(timer);
    return timer;
  }, []);
  const say = useCallback((text: string) => {
    setBubble(text);
    clearTimeout(bubbleTimer.current);
    bubbleTimer.current = setTimeout(() => setBubble(''), 3500);
  }, []);
  const open = useCallback(() => {
    const cam = camera.current;
    setOrigin({ x: 1295 * cam.scale + cam.x, y: 430 * cam.scale + cam.y });
    computerRef.current = true;
    setComputer('open');
    keys.current.clear();
  }, []);
  const go = useCallback((action: Action | 'floor', point?: Point) => {
    if (live.current.link?.locked || live.current.opening || computerRef.current || sleeping.current || motion.committed) return;
    automatic.current = false;
    keys.current.clear();
    requested.current = action === 'computer';
    if (action === 'computer' && motion.pose === 'sitting') open();
    else motion.go(action, point);
  }, [motion, open]);
  const onComputer = link?.onComputer;
  useEffect(() => {
    onComputer?.(computer !== 'closed');
    return () => onComputer?.(false);
  }, [computer, onComputer]);
  const finished = opening?.finished ?? false;
  useEffect(() => { if (finished) setComputer(phase => phase === 'open' ? 'closing' : phase); }, [finished]);
  const closeComputer = useCallback(() => {
    computerRef.current = false;
    keys.current.clear();
    setComputer('closed');
    if (live.current.opening?.finished) motion.go('bed');
  }, [motion]);
  const activity = link?.activity;
  const previousActivity = useRef(activity);
  useEffect(() => {
    if (activity !== previousActivity.current && link) say(link.thought);
    previousActivity.current = activity;
  }, [activity, link, say]);

  useEffect(() => {
    const element = canvas.current;
    if (!element) return;
    const context = element.getContext('2d');
    if (!context) { setError(new Error('Canvas unavailable')); return; }
    let disposed = false, raf = 0;
    let last = performance.now(), time = 0, idle = 0;
    let currentCamera: ReturnType<typeof roomCamera> | null = null;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    let painted = false;
    createSideRaster().then(async raster => {
      await raster.prepareAppearance(live.current.appearance);
      if (disposed) return;
      const tick = (now: number) => {
        if (disposed) return;
        raf = requestAnimationFrame(tick);
        const dt = frameSeconds(now, last);
        last = now;
        const current = live.current;
        const game = current.link;
        const runs = !!game?.timeRuns && !game.locked;
        if (!reduced.matches) time += dt;
        if (game) {
          const day = [game.date.year, game.date.month, game.date.day].join('.');
          if (dayKey.current && dayKey.current !== day) clock.current = 480;
          dayKey.current = day;
        }
        clock.current = advanceClock(clock.current, dt, { rate: LINKED_CLOCK_RATE, paused: !runs, sleeping: sleeping.current });
        const minute = Math.floor(clock.current) % 1440;
        setMinutes(previous => previous === minute ? previous : minute);
        // Полноэкранный компьютер закрывает комнату — её графику в это время не перерисовываем.
        if (computerRef.current) return;
        if (!computerRef.current && !game?.locked && !sleeping.current) {
          const direction = [...keys.current].reduce((sum, key) => sum + (KEYS[key] ?? 0), 0);
          let arrival: Action | null = null;
          if (direction && !current.opening && !motion.committed) {
            automatic.current = false;
            requested.current = false;
            motion.steer(Math.sign(direction), dt * (game?.pace ?? 1));
          } else {
            arrival = motion.step((automatic.current && !runs ? 0 : dt) * (game?.pace ?? 1));
          }
          if (arrival === 'computer' && (requested.current || current.opening)) {
            requested.current = false;
            open();
          }
          if (arrival === 'coffee') say(current.t(game?.coffee() ? 'room.bubble.coffeeBoost' : 'room.bubble.coffeeTooSoon'));
          if (arrival === 'bed') {
            sleeping.current = true;
            setBubble('');
            // Сначала виден герой под одеялом, затем наступает утро.
            later(() => setResting(true), 1400);
            later(() => {
              if (live.current.opening) { live.current.opening.onSlept(); return; }
              if (!live.current.link?.locked) live.current.link?.sleep();
              motion.wake();
              sleeping.current = false;
              setResting(false);
              say(live.current.t(live.current.appearance.gender === 'female' ? 'room.bubble.wakeRestedFemale' : 'room.bubble.wakeRested'));
            }, 2800);
          }
          const wantsDesk = runs && game && worksAtDesk(game.activity);
          if (automatic.current && !wantsDesk && motion.pose === 'sitting') {
            automatic.current = false;
            motion.go('floor', SPOTS.computer.entry);
          }
          if (!motion.busy && motion.pose === 'idle' && wantsDesk && !direction) idle += dt;
          else idle = 0;
          if (idle > 5) { idle = 0; automatic.current = true; motion.go('computer'); }
        }
        setCommitted(previous => previous === motion.committed ? previous : motion.committed);
        const width = element.clientWidth, height = element.clientHeight;
        const ratio = Math.min(window.devicePixelRatio || 1, 1.5);
        if (element.width !== Math.round(width * ratio) || element.height !== Math.round(height * ratio)) {
          element.width = Math.round(width * ratio); element.height = Math.round(height * ratio);
        }
        const desired = roomCamera(width, height, motion.at.x);
        if (!currentCamera || reduced.matches || currentCamera.scale !== desired.scale) currentCamera = desired;
        else currentCamera = { ...desired, x: currentCamera.x + (desired.x - currentCamera.x) * Math.min(1, dt * 5) };
        camera.current = currentCamera;
        const cam = currentCamera;
        context.setTransform(ratio, 0, 0, ratio, 0, 0);
        context.clearRect(0, 0, width, height);
        context.translate(cam.x, cam.y);
        context.scale(cam.scale, cam.scale);
        raster.draw(context, motion, time, !!current.opening || minute >= 1080 || minute < 360, reduced.matches, current.appearance);
        if (!painted) {
          painted = true; setReady(true);
          if (current.opening) later(open, 1100);
        }
        for (const [action, target] of targets.current) {
          const box = TARGETS[action];
          Object.assign(target.style, { left: `${box.x * cam.scale + cam.x}px`, top: `${box.y * cam.scale + cam.y}px`, width: `${box.w * cam.scale}px`, height: `${box.h * cam.scale}px` });
        }
        if (arrow.current) {
          arrow.current.style.left = `${1295 * cam.scale + cam.x}px`;
          arrow.current.style.top = `${355 * cam.scale + cam.y}px`;
        }
        if (thought.current) {
          thought.current.style.left = `${motion.at.x * cam.scale + cam.x}px`;
          thought.current.style.top = `${(motion.at.y - 245) * cam.scale + cam.y}px`;
        }
        if (stage.current) {
          stage.current.dataset.pose = motion.pose;
          stage.current.dataset.heroX = String(Math.round(motion.at.x));
        }
      };
      raf = requestAnimationFrame(tick);
    }).catch(reason => { if (!disposed) setError(reason instanceof Error ? reason : new Error(String(reason))); });
    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      timers.current.forEach(clearTimeout);
      timers.current.clear();
      clearTimeout(bubbleTimer.current);
    };
  }, [later, motion, open, say]);

  useEffect(() => {
    const down = (event: KeyboardEvent) => {
      const element = event.target as HTMLElement | null;
      if (element?.closest('input,textarea,select,[contenteditable=true]') || live.current.opening) return;
      if (computerRef.current) {
        if (event.key === 'Escape') setComputer('closing');
        return;
      }
      if (live.current.link?.locked || sleeping.current) return;
      if (KEYS[event.code]) { event.preventDefault(); keys.current.add(event.code); return; }
      if (event.repeat || element?.closest('button') || !['KeyE', 'Space', 'Enter'].includes(event.code)) return;
      const nearest = ACTIONS.map(action => ({ action, distance: Math.hypot(motion.at.x - SPOTS[action].entry.x, motion.at.y - SPOTS[action].entry.y) }))
        .sort((a, b) => a.distance - b.distance)[0];
      if (nearest && (nearest.distance < 160 || motion.pose === 'sitting')) {
        event.preventDefault(); go(motion.pose === 'sitting' ? 'computer' : nearest.action);
      }
    };
    const up = (event: KeyboardEvent) => keys.current.delete(event.code);
    const blur = () => keys.current.clear();
    window.addEventListener('keydown', down); window.addEventListener('keyup', up); window.addEventListener('blur', blur);
    return () => { window.removeEventListener('keydown', down); window.removeEventListener('keyup', up); window.removeEventListener('blur', blur); };
  }, [go, motion]);

  if (error) throw error;
  const weekdays = t('room.hud.weekdays', { returnObjects: true }) as string[];
  const label = (action: Action) => t(`room.prompt.${action}`);
  const locked = link?.locked || !!opening || resting || committed || computer !== 'closed';
  return <div ref={stage} className={`lm-page side-page${ready ? ' ready' : ''}${link ? ' embedded' : ''}`} data-scene="home" data-ready={ready} data-view="side" data-opening={!!opening}>
    <canvas ref={canvas} className="side-canvas" aria-label={t('room.title')} onPointerDown={event => {
      if (event.button !== 0) return;
      const cam = camera.current;
      const point = { x: (event.clientX - cam.x) / cam.scale, y: (event.clientY - cam.y) / cam.scale };
      if (point.y >= 670 && point.x <= 1420) go('floor', point);
    }} />
    {!opening && (Object.keys(TARGETS) as Action[]).map(action => <button key={action} type="button" className="side-target" data-spot={action === 'bed' ? 'rest' : action}
      ref={element => { if (element) targets.current.set(action, element); else targets.current.delete(action); }}
      aria-label={label(action)} disabled={locked} onClick={() => go(action)} />)}
    {link?.pointAtDesk && computer === 'closed' && !resting && <div ref={arrow} className="lm-arrow show side-arrow" aria-hidden="true"><svg viewBox="0 0 14 16" width="28" height="32" shapeRendering="crispEdges"><path d="M4 0h6v8h4l-7 8-7-8h4z" fill="#f6c34a" stroke="#26324a" strokeWidth="1.4" /></svg></div>}
    <div ref={thought} className="side-thought" role="status">{bubble}</div>
    {link && <>
      <div className="side-hud">
        <div className="lm-card"><div><div className="lm-date">{t('top.date', link.date)}</div><div className="lm-sub">{weekdays[link.weekday]} · {link.team.office.title}</div></div></div>
        <div className="lm-card"><div><div className="lm-cash">{money(link.cash)}</div><div className="lm-sub">{link.daysToBankruptcy !== null ? t('top.crisis', { days: link.daysToBankruptcy }) : link.status}</div></div></div>
      </div>
      {computer === 'closed' && <div className="side-time">{link.controls}</div>}
      {computer === 'closed' && <nav className="side-actions" aria-label={t('room.side.actions')}>
        {ACTIONS.map(action => <button key={action} type="button" disabled={locked} onClick={() => go(action)} data-room-action={action}>
          <svg viewBox="0 0 20 20" aria-hidden="true"><path d={action === 'computer' ? 'M2 3h16v11H2zM7 14v3m6-3v3M5 18h10' : action === 'coffee' ? 'M3 7h11v8l-2 2H5l-2-2zM14 8h3v5h-3M5 2v3m4-3v3' : 'M3 8v9m0-4h14v4M3 9h14v4M5 6h4v3H5z'} /></svg>{label(action)}
        </button>)}
      </nav>}
      {computer === 'closed' && <p className="side-hint">{t('room.side.controls')}</p>}
    </>}
    {!ready && <p className="side-loading">{t('office.loading')}</p>}
    {resting && <div className="side-rest"><div>{t(opening ? 'opening.dayTitle' : 'room.sleep.title')}</div><small>{t(opening ? 'opening.morning' : 'room.sleep.restDay')}</small></div>}
    {computer !== 'closed' && <Laptop fullscreen minutes={minutes} weekday={weekdays[link?.weekday ?? 0] ?? ''} origin={origin}
      closing={computer === 'closing'} onClosed={closeComputer} company={opening?.app ?? link?.companyApp} onTyped={link?.onTyped} onDockApp={link?.onDockApp}
      focusText={link?.focusText} controls={link?.controls} appTitle={opening?.title} canLeave={!opening} />}
  </div>;
}
