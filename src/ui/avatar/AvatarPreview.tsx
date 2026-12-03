import { useEffect, useRef } from 'react';
import { createSideRaster } from '../sideview/raster';
import { SideMotion, SPOTS } from '../sideview/motion';
import { DEFAULT_APPEARANCE, PALETTES, type AvatarAppearance } from './model';
export type PreviewAction = 'idle' | 'walk' | 'coffee' | 'computer' | 'bed';
type Props = { appearance: AvatarAppearance; action: PreviewAction; closeup: boolean; onReady: () => void; onError: () => void };

export function AvatarPreview(props: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const live = useRef(props); live.current = props;
  const shown = useRef(DEFAULT_APPEARANCE);
  const revision = useRef(0);
  useEffect(() => {
    const version = ++revision.current;
    if (!canvas.current?.getContext('2d')) return;
    void createSideRaster().then(async raster => {
      await raster.prepareAppearance(props.appearance);
      if (version === revision.current) shown.current = props.appearance;
    }).catch(() => live.current.onError());
  }, [props.appearance]);
  useEffect(() => {
    const element = canvas.current, context = element?.getContext('2d');
    if (!element || !context) return;
    let dead = false, raf = 0;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    const actor = new SideMotion(); actor.at = { x: 900, y: 760 };
    let action: PreviewAction | null = null, last = 0, cycle = 0, zoom = 0, camX = 900, camY = 620;
    void createSideRaster().then(async raster => {
      const initial = live.current.appearance, version = revision.current;
      await raster.prepareAppearance(initial);
      if (dead) return;
      if (version === revision.current) shown.current = initial;
      const frame = (now: number) => {
        if (dead) return;
        const dt = last ? Math.min((now - last) / 1000, .05) : 0; last = now;
        const current = live.current;
        if (action !== current.action) {
          action = current.action; cycle = 0; actor.wake(); actor.pose = 'idle';
          actor.at = action === 'coffee' ? { ...SPOTS.coffee.entry } : action === 'computer' ? { ...SPOTS.computer.entry } : action === 'bed' ? { ...SPOTS.bed.entry } : { x: 900, y: 760 };
          if (action !== 'idle' && action !== 'walk') actor.go(action);
          camX = actor.at.x; camY = actor.at.y - 145;
        }
        cycle += dt;
        if (action === 'walk') {
          if (reduced.matches) actor.pose = 'idle';
          else actor.steer(Math.sin(cycle * .65) >= 0 ? 1 : -1, dt);
        } else if (action !== 'idle') {
          if (!reduced.matches) actor.step(dt);
          else for (let i = 0; i < 160 && actor.busy; i++) actor.step(.1);
          if (!reduced.matches && cycle > 7 && (actor.pose === 'idle' || actor.pose === 'sitting' || actor.pose === 'sleeping')) { action = null; }
        }
        const targetZoom = current.closeup ? 1 : 0;
        const smoothing = reduced.matches ? 1 : 1 - Math.exp(-dt * 9);
        zoom += (targetZoom - zoom) * smoothing;
        const width = element.clientWidth, height = element.clientHeight;
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        if (element.width !== Math.round(width * dpr) || element.height !== Math.round(height * dpr)) { element.width = Math.round(width * dpr); element.height = Math.round(height * dpr); }
        context.setTransform(dpr, 0, 0, dpr, 0, 0); context.clearRect(0, 0, width, height);
        camX += (actor.at.x - camX) * smoothing;
        const targetY = action === 'bed' && actor.pose === 'sleeping' ? 565 : actor.at.y - 140;
        camY += (targetY - camY) * smoothing;
        const scale = Math.max(width / 850, height / 570);
        const offsetX = Math.min(0, Math.max(width - 1672 * scale, width / 2 - camX * scale));
        const offsetY = Math.min(0, Math.max(height - 941 * scale, height * .59 - camY * scale));
        context.save(); context.globalAlpha = 1 - zoom; context.translate(offsetX, offsetY); context.scale(scale, scale);
        raster.draw(context, actor, now / 1000, false, reduced.matches, shown.current); context.restore();
        if (zoom > .001) {
          context.save(); context.globalAlpha = zoom;
          context.fillStyle = '#e4d8c6'; context.fillRect(0, 0, width, height);
          const h = Math.min(height * .53, width * .58, 280), neck = { x: width / 2, y: height * .58 + Math.sin(now / 1700) * (reduced.matches ? 0 : 1.5) };
          context.strokeStyle = '#beaa8a'; context.lineWidth = 2; const inset = Math.max(12, width * .035); context.strokeRect(inset, inset, width - inset * 2, height - inset * 2);
          context.fillStyle = PALETTES.shirt[shown.current.shirt];
          context.beginPath(); context.moveTo(neck.x - h * .13, neck.y - 4); context.quadraticCurveTo(neck.x - h * .19, neck.y + h * .12, neck.x - h * .57, neck.y + h * .17); context.quadraticCurveTo(neck.x - h * .73, neck.y + h * .25, neck.x - h * .74, height); context.lineTo(neck.x + h * .74, height); context.quadraticCurveTo(neck.x + h * .73, neck.y + h * .25, neck.x + h * .57, neck.y + h * .17); context.quadraticCurveTo(neck.x + h * .19, neck.y + h * .12, neck.x + h * .13, neck.y - 4); context.closePath(); context.fill();
          if (shown.current.pattern === 'stripe') { context.save(); context.clip(); context.fillStyle = '#172d292a'; for (let y = neck.y + h * .18; y < height; y += h * .12) context.fillRect(0, y, width, h * .023); context.restore(); }
          if (shown.current.pattern === 'collar') { context.fillStyle = '#f1eadb'; context.beginPath(); context.moveTo(neck.x - h * .16, neck.y); context.lineTo(neck.x - h * .28, neck.y + h * .12); context.lineTo(neck.x, neck.y + h * .07); context.lineTo(neck.x + h * .28, neck.y + h * .12); context.lineTo(neck.x + h * .16, neck.y); context.closePath(); context.fill(); }
          context.strokeStyle = '#665c4a55'; context.lineWidth = 2; context.beginPath(); context.ellipse(neck.x, neck.y + h * .025, h * .2, h * .09, 0, 0, Math.PI); context.stroke();
          raster.portrait(context, shown.current, neck, h); context.restore();
        }
        element.dataset.ready = 'true'; element.dataset.pose = actor.pose;
        if (!element.dataset.painted) { element.dataset.painted = 'true'; current.onReady(); }
        raf = requestAnimationFrame(frame);
      };
      raf = requestAnimationFrame(frame);
    }).catch(() => live.current.onError());
    return () => { dead = true; cancelAnimationFrame(raf); };
  }, []);
  return <canvas className="av-canvas" ref={canvas} aria-hidden="true" />;
}
