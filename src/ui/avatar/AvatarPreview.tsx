import { useEffect, useRef } from 'react';
import { createCity } from '../city/scene';
import { FigureBuffer, renderFigure } from '../figure/figure';
import { fittingPose, fittingTurn } from '../figure/poses';
import { officeLayouts } from '../isometric/layout';
import { OfficeMotion, OfficeNavigation } from '../isometric/movement';
import type { AvatarAppearance } from './model';

export type PreviewAction = 'idle' | 'walk' | 'coffee' | 'computer' | 'bed';
export type PreviewView = 'figure' | 'face' | 'room';
type Props = { appearance: AvatarAppearance; action: PreviewAction; view: PreviewView; onReady: () => void; onError: () => void };
const STROLL = [{ x: 112, y: 70 }, { x: 70, y: 100 }];

/** Примерочная: настоящая комната и настоящий герой — ровно таким он будет в игре. */
export function AvatarPreview(props: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const live = useRef(props); live.current = props;
  useEffect(() => {
    const element = canvas.current, context = element?.getContext('2d');
    if (!element || !context) return;
    let dead = false, raf = 0;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    const { art, spawn, coffee, rest } = officeLayouts.home;
    const nav = new OfficeNavigation(art), room = document.createElement('canvas');
    const full = new FigureBuffer(230, 300, 115, 268, 3.5), close = new FigureBuffer(230, 330, 115, 378, 6.4), print = document.createElement('canvas');
    const blur = document.createElement('canvas'); blur.width = 500; blur.height = 280; let blurred = false;
    let turn = -.25, spin = 0, drag: number | null = null, changed = 0, shown = live.current.appearance;
    const onDown = (e: PointerEvent) => { drag = e.clientX; element.setPointerCapture(e.pointerId); };
    const onMove = (e: PointerEvent) => { if (drag === null) return; spin = (drag - e.clientX) * .012; turn += spin; drag = e.clientX; };
    const onUp = () => { drag = null; };
    element.addEventListener('pointerdown', onDown); element.addEventListener('pointermove', onMove); element.addEventListener('pointerup', onUp); element.addEventListener('pointercancel', onUp);
    let printed: { sheet: string; look: AvatarAppearance | null } = { sheet: '', look: null };
    let motion = new OfficeMotion(nav, 0, spawn), action: PreviewAction | null = null;
    let last = 0, cycle = 0, zoom = live.current.view === 'room' ? 0 : 1, sleeping = false, leg = 0, camX = 0, camY = 0;
    void createCity(room).then(city => {
      if (dead) return;
      const frame = (now: number) => {
        if (dead) return;
        const dt = last ? Math.min((now - last) / 1000, .05) : 0; last = now;
        const current = live.current;
        if (action !== current.action) {
          action = current.action; cycle = 0; leg = 0; sleeping = false;
          if (action === 'coffee') motion.go(coffee.target, 'coffee');
          else if (action === 'bed') motion.go(rest.target, 'rest');
          else if (action === 'computer') motion.go(nav.entryPoint(0), 'computer');
          else if (action === 'idle') motion.go(spawn, 'floor');
        }
        cycle += dt;
        if (action === 'walk' && !motion.moving && !city.body.rising) motion.go(STROLL[leg++ % 2]!, 'floor');
        const arrived = city.body.rising && !sleeping ? null : motion.step(reduced.matches ? 20 : dt * .8);
        if (arrived === 'coffee') city.body.drink();
        if (arrived === 'rest') sleeping = true;
        if (arrived === 'floor' && action === 'idle') city.body.lookAt(Math.PI / 4);
        // Действие повторяется, чтобы успеть рассмотреть.
        if (action === 'coffee' && !motion.moving && !city.body.drinking && cycle > 3) { city.body.drink(); cycle = 0; }
        city.draw({ dt: reduced.matches ? Math.max(dt, .05) : dt, pose: motion.pose, appearance: current.appearance, typing: motion.pose.kind === 'sit', sleeping, minutes: 720, lamp: false, still: reduced.matches });

        const smooth = reduced.matches || !camX ? 1 : 1 - Math.exp(-dt * 5);
        zoom += ((current.view === 'room' ? 0 : 1) - zoom) * (reduced.matches ? 1 : 1 - Math.exp(-dt * 9));
        const width = element.clientWidth, height = element.clientHeight, dpr = Math.min(window.devicePixelRatio || 1, 2);
        if (element.width !== Math.round(width * dpr) || element.height !== Math.round(height * dpr)) { element.width = Math.round(width * dpr); element.height = Math.round(height * dpr); }
        context.setTransform(dpr, 0, 0, dpr, 0, 0);
        const scale = Math.max(width / 620, height / 430);
        camX += (city.feet.x - camX) * smooth; camY += (city.feet.y - 55 - camY) * smooth;
        const left = Math.min(0, Math.max(width - room.width * scale, width / 2 - camX * scale));
        const top = Math.min(0, Math.max(height - room.height * scale, height * .52 - camY * scale));
        context.imageSmoothingEnabled = true;
        context.drawImage(room, left, top, room.width * scale, room.height * scale);
        if (zoom > .01) {
          // Примерочная: герой крупно на подставке, за ним — его комната не в фокусе.
          const time = reduced.matches ? 1 : now / 1000, face = current.view === 'face', buffer = face ? close : full;
          if (shown !== current.appearance) { shown = current.appearance; changed = now; }
          if (drag === null && Math.abs(spin) > .0005) { turn += spin; spin *= Math.exp(-dt * 5); }
          // Радуется обновке одним мягким прыжком: рисунок едет целиком, точки внутри не меняются.
          const since = changed && !reduced.matches ? (now - changed) / 380 : 1, hop = since < 1 ? Math.sin(since * Math.PI) * (face ? 2 : 5) : 0;
          context.globalAlpha = zoom;
          if (!blurred) { blurred = true; const b = blur.getContext('2d')!; b.filter = 'blur(6px)'; b.drawImage(room, 420, 150, 1000, 560, -8, -8, blur.width + 16, blur.height + 16); }
          context.imageSmoothingQuality = 'high'; context.drawImage(blur, -20, -20, width + 40, height + 40);
          context.fillStyle = 'rgba(58,38,34,.34)'; context.fillRect(0, 0, width, height);
          const light = context.createRadialGradient(width / 2, height * .45, 0, width / 2, height * .45, Math.max(width, height) * .6);
          light.addColorStop(0, 'rgba(255,226,176,.55)'); light.addColorStop(1, 'rgba(255,226,176,0)'); context.fillStyle = light; context.fillRect(0, 0, width, height);
          const cell = Math.max(1, Math.floor(Math.min(width / 190, height / (face ? 290 : 330)) * dpr * 2) / 2) / dpr;
          const x = Math.round(width / 2), y = face ? Math.round(height * .5 + (buffer.oy - 112) * cell) : Math.round(height * .5 + 112 * cell);
          if (!face) for (const [rx, ry, oy, color] of [[78, 30, 14, '#5c3f2f'], [78, 30, 5, '#a87850'], [70, 26, 4, '#c08d5f'], [34, 13, 1, 'rgba(60,34,30,.4)']] as const) { context.fillStyle = color; context.beginPath(); context.ellipse(x, y + oy * cell, rx * cell, ry * cell, 0, 0, 7); context.fill(); }
          // Перерисовываем, только когда что-то изменилось: иначе край волос дрожит.
          const pose = fittingPose(time), heading = Math.PI / 4 + fittingTurn(turn), sheet = `${heading} ${pose.eyes} ${face}`;
          if (sheet !== printed.sheet || printed.look !== current.appearance) {
            printed = { sheet, look: current.appearance };
            renderFigure(buffer, current.appearance, pose, heading);
            if (print.width !== buffer.width || print.height !== buffer.height) { print.width = buffer.width; print.height = buffer.height; }
            print.getContext('2d')!.putImageData(new ImageData(buffer.rgba, buffer.width, buffer.height), 0, 0);
          }
          context.save();
          context.imageSmoothingEnabled = false;
          context.drawImage(print, x - buffer.ox * cell, y - buffer.oy * cell - Math.round(hop * cell * dpr) / dpr, buffer.width * cell, buffer.height * cell);
          context.restore(); context.globalAlpha = 1;
        }
        element.dataset.ready = 'true'; element.dataset.pose = sleeping ? 'sleeping' : motion.pose.kind;
        if (!element.dataset.painted) { element.dataset.painted = 'true'; current.onReady(); }
        raf = requestAnimationFrame(frame);
      };
      raf = requestAnimationFrame(frame);
    }).catch(() => live.current.onError());
    return () => {
      dead = true; cancelAnimationFrame(raf);
      element.removeEventListener('pointerdown', onDown); element.removeEventListener('pointermove', onMove); element.removeEventListener('pointerup', onUp); element.removeEventListener('pointercancel', onUp);
    };
  }, []);
  return <canvas className="av-canvas" ref={canvas} aria-hidden="true" />;
}
