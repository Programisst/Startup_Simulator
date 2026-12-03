import { describe, expect, it } from 'vitest';
import { SideMotion, SPOTS, roomCamera } from '../src/ui/sideview/motion';

const advance = (motion: SideMotion, seconds: number) => {
  const events: string[] = [];
  for (let i = 0; i < seconds * 60; i++) {
    const event = motion.step(1 / 60);
    if (event) events.push(event);
  }
  return events;
};

describe('квартира сбоку', () => {
  it('идёт по проходу к столу, плавно садится и сообщает о прибытии один раз', () => {
    const motion = new SideMotion();
    motion.go('computer');
    let last = { ...motion.at };
    const events: string[] = [];
    for (let i = 0; i < 900; i++) {
      const event = motion.step(1 / 60);
      if (event) events.push(event);
      expect(Math.hypot(motion.at.x - last.x, motion.at.y - last.y)).toBeLessThan(6);
      last = { ...motion.at };
    }
    expect(motion.pose).toBe('sitting');
    expect(events).toEqual(['computer']);
    expect(motion.at.x).toBeGreaterThan(SPOTS.computer.entry.x);
  });

  it('новая цель во время посадки начинается с текущего положения', () => {
    const motion = new SideMotion();
    motion.go('computer');
    for (let i = 0; i < 900 && motion.pose !== 'sittingDown'; i++) motion.step(1 / 60);
    expect(motion.pose).toBe('sittingDown');
    motion.step(.1);
    const before = { ...motion.at };
    motion.go('coffee');
    expect(motion.at).toEqual(before);
    const events = advance(motion, 20);
    expect(events).toEqual(['coffee']);
    expect(motion.pose).toBe('idle');
  });

  it('кофе и сон завершаются один раз, цель можно сменить на ходу', () => {
    const motion = new SideMotion();
    motion.go('coffee');
    motion.step(.1);
    const before = { ...motion.at };
    motion.go('bed');
    expect(motion.at).toEqual(before);
    expect(advance(motion, 25)).toEqual(['bed']);
    expect(motion.pose).toBe('sleeping');
    expect(advance(motion, 5)).toEqual([]);
    motion.wake();
    expect(motion.pose).toBe('idle');
    expect(motion.at).toEqual(SPOTS.bed.entry);
  });

  it('нулевое время останавливает движение, большой шаг ограничен', () => {
    const motion = new SideMotion();
    motion.go('coffee');
    const before = { ...motion.at };
    motion.step(0);
    expect(motion.at).toEqual(before);
    motion.step(10);
    expect(Math.hypot(motion.at.x - before.x, motion.at.y - before.y)).toBeLessThanOrEqual(25);
  });

  it('камера покрывает экран и не показывает пустые края', () => {
    for (const [width, height] of [[390, 844], [1440, 900], [2560, 1080]]) {
      for (const x of [500, 960, 1255]) {
        const camera = roomCamera(width!, height!, x!);
        expect(camera.scale * 1672).toBeGreaterThanOrEqual(width!);
        expect(camera.scale * 941).toBeGreaterThanOrEqual(height!);
        expect(camera.x).toBeLessThanOrEqual(0);
        expect(camera.x + camera.scale * 1672).toBeGreaterThanOrEqual(width! - .01);
      }
    }
  });
});

it('перед посадкой отодвигает кресло, перед сном садится на край кровати, кофе сначала заваривает', () => {
  for (const [action, expected] of [
    ['computer', ['pullingChair', 'sittingDown', 'sitting']],
    ['bed', ['sittingOnBed', 'lyingDown', 'sleeping']],
    ['coffee', ['brewing', 'drinking', 'idle']],
  ] as const) {
    const motion = new SideMotion();
    motion.go(action);
    const poses: string[] = [];
    for (let i = 0; i < 1500; i++) {
      motion.step(1 / 60);
      if (poses.at(-1) !== motion.pose) poses.push(motion.pose);
    }
    let last = -1;
    for (const pose of expected) {
      const index = poses.indexOf(pose);
      expect(index, `${action}: ${poses.join(' → ')}`).toBeGreaterThan(last);
      last = index;
    }
  }
});

it('начинает ходьбу с разгона и мягко останавливается после отпускания клавиши', () => {
  const motion = new SideMotion();
  const start = motion.at.x;
  motion.steer(1, 1 / 60);
  expect(motion.at.x - start).toBeLessThan(1);
  for (let i = 0; i < 30; i++) motion.steer(1, 1 / 60);
  const released = motion.at.x;
  motion.step(1 / 60);
  expect(motion.at.x).toBeGreaterThan(released);
  advance(motion, 2);
  expect(motion.at.x - released).toBeLessThan(40);
  expect(motion.pose).toBe('idle');
});
