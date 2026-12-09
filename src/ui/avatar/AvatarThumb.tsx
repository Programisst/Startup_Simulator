import { useEffect, useRef } from 'react';
import { FigureBuffer, renderFigure } from '../figure/figure';
import { idlePose } from '../figure/poses';
import type { AvatarAppearance } from './model';

type Field = keyof AvatarAppearance;
const HEAD: Field[] = ['face', 'eyeShape', 'brows', 'nose', 'mouth', 'mark', 'hair', 'beard', 'glasses', 'hat', 'ears'];
const LEGS: Field[] = ['bottom', 'shoes'];
const WHOLE: Field[] = ['gender', 'body', 'height'];
const SIZE = 64;
/** Что показать крупно: где середина кадра над полом (в мерах тела) и насколько близко. */
function view(field: Field): { unit: number; middle: number; heading: number } {
  if (['eyeShape', 'brows', 'nose', 'mouth', 'mark'].includes(field)) return { unit: 2.7, middle: 40, heading: Math.PI / 4 };
  if (field === 'hair' || field === 'hat') return { unit: 1.75, middle: 43, heading: Math.PI / 4 - .4 };
  if (HEAD.includes(field)) return { unit: 2.1, middle: 41, heading: Math.PI / 4 - (field === 'ears' ? .6 : .15) };
  if (field === 'shoes') return { unit: 2.9, middle: 5, heading: Math.PI / 4 - .5 };
  if (LEGS.includes(field)) return { unit: 1.9, middle: 12, heading: Math.PI / 4 - .3 };
  if (field === 'wrist') return { unit: 2.4, middle: 20, heading: Math.PI / 4 + .6 };
  if (field === 'bag') return { unit: 1.5, middle: 24, heading: Math.PI / 4 + 1.6 };
  if (WHOLE.includes(field)) return { unit: .94, middle: 29, heading: Math.PI / 4 - .25 };
  return { unit: 1.8, middle: 25, heading: Math.PI / 4 - (field === 'pattern' || field === 'neck' ? 0 : .2) };
}

/** Кнопка показывает самого героя: как на нём будет смотреться эта вещь. */
export function AvatarThumb({ look, field }: { look: AvatarAppearance; field: Field }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    // Рисуем после отклика кнопки, чтобы выбор ощущался мгновенным.
    const id = requestAnimationFrame(() => {
      const context = canvas.current?.getContext('2d');
      if (!context) return;
      const { unit, middle, heading } = view(field);
      const buffer = new FigureBuffer(SIZE, SIZE, SIZE / 2, Math.round(SIZE / 2 + middle * unit * .87), unit);
      const pose = idlePose(1);
      if (field === 'wrist') pose.armL = { swing: .5, bend: 1.1, out: .2, lift: 0 };
      renderFigure(buffer, look, pose, heading);
      context.putImageData(new ImageData(buffer.rgba, SIZE, SIZE), 0, 0);
    });
    return () => cancelAnimationFrame(id);
  }, [field, look]);
  return <canvas className="av-thumb" ref={canvas} width={SIZE} height={SIZE} aria-hidden="true" />;
}
