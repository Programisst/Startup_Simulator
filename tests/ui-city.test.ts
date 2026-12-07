import { describe, expect, it } from 'vitest';
import { cityArt, COVERS, isBehind, onCity, CITY } from '../src/ui/city/layout';
import { FounderBody } from '../src/ui/city/scene';
import { CityClock, cityLight } from '../src/ui/city/light';
import { officeLayouts } from '../src/ui/isometric/layout';
import { OfficeMotion, OfficeNavigation } from '../src/ui/isometric/movement';
import { projectPoint } from '../src/ui/isometric/raster';

const home = officeLayouts.home;
describe('Квартира «Живой город»', () => {
  it('сетка пола и кнопки совпадают с картинкой', () => {
    expect(home.art).toBe(cityArt);
    for (const at of [{ x: 0, y: 124 }, { x: 100, y: 48 }]) {
      const a = onCity(at), b = projectPoint(cityArt, at);
      expect(b.x / cityArt.width * CITY.width).toBeCloseTo(a.x, 3);
      expect(b.y / cityArt.height * CITY.height).toBeCloseTo(a.y, 3);
    }
  });
  it('до стола, кофе, кровати, окна, двери, лампы и коробок можно дойти', () => {
    const nav = new OfficeNavigation(cityArt);
    for (const target of [nav.entryPoint(0), home.coffee.target, home.rest.target, ...Object.values(home.home!.extras).map(p => p.target)]) {
      expect(nav.canWalk(target)).toBe(true);
      expect(nav.route(home.spawn, target).length).toBeGreaterThan(0);
    }
  });
  it('в кухне героя прикрывает изголовье, перед кроватью — нет', () => {
    expect(isBehind({ x: 40, y: 30 }, COVERS[0]!)).toBe(true);
    expect(isBehind({ x: 55, y: 84 }, COVERS[0]!)).toBe(false);
  });
  it('герой идёт, садится и ложится без скачков', () => {
    const nav = new OfficeNavigation(cityArt), motion = new OfficeMotion(nav, 0, home.spawn), body = new FounderBody();
    let last: { x: number; y: number } | null = null, biggest = 0;
    const run = (seconds: number, sleeping = false) => {
      for (let i = 0; i < seconds * 30; i++) {
        motion.step(1 / 30);
        const { at } = body.step({ dt: 1 / 30, pose: motion.pose, typing: true, sleeping });
        if (last) biggest = Math.max(biggest, Math.hypot(at.x - last.x, at.y - last.y));
        last = at;
      }
    };
    motion.go(nav.entryPoint(0), 'computer'); run(6);
    motion.go(home.rest.target, 'rest'); run(8); run(5, true); run(4);
    expect(biggest).toBeLessThan(14);
    expect(body.rising).toBe(false);
  });
  it('сутки настоящие: днём светло, к вечеру темнеет, ночью горят фонари', () => {
    expect(cityLight(12 * 60).dark).toBe(0);
    expect(cityLight(19 * 60).dark).toBeGreaterThan(.2);
    expect(cityLight(23 * 60).dark).toBeGreaterThan(.9);
    for (let m = 0; m < 1440; m += 5) expect(Math.abs(cityLight(m).dark - cityLight(m + 5).dark)).toBeLessThan(.06);
  });
  it.each([15, 180])('игровой день в %i секунд — ровно одни сутки города', seconds => {
    const clock = new CityClock(8 * 60, seconds);
    let darkest = 0;
    for (let i = 0; i < seconds * 30; i++) { clock.step(1 / 30); darkest = Math.max(darkest, cityLight(clock.minutes).dark); }
    expect(darkest).toBe(1);
    expect(Math.abs(clock.minutes - 32 * 60)).toBeLessThan(90);
  });
  it('сон приводит к утру, а новый день не прыгает', () => {
    const clock = new CityClock(21 * 60, 15);
    for (let i = 0; i < 120; i++) clock.sleep(1 / 30, 4 - i / 30);
    expect(cityLight(clock.minutes).dark).toBeLessThan(.2);
    const fast = new CityClock(8 * 60, 15);
    for (let i = 0; i < 225; i++) fast.step(1 / 30);
    const before = fast.minutes; fast.newDay(); fast.step(1 / 30);
    expect(fast.minutes - before).toBeLessThan(30);
    for (let i = 0; i < 80; i++) fast.step(1 / 30);
    expect(cityLight(fast.minutes).dark).toBeLessThan(.2);
  });
});
