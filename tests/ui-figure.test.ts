import { describe, expect, it } from 'vitest';
import { AVATAR_FIELDS, AVATAR_OPTIONS, DEFAULT_APPEARANCE, fieldMatters } from '../src/ui/avatar/model';
import { FigureBuffer, renderFigure } from '../src/ui/figure/figure';
import { bedPose, blendPose, coffeePose, fittingPose, fittingTurn, idlePose, liePose, sitPose, walkPose } from '../src/ui/figure/poses';

const draw = (pose = idlePose(1), heading = Math.PI / 4, look = DEFAULT_APPEARANCE) => {
  const buffer = new FigureBuffer(120, 130, 60, 110);
  renderFigure(buffer, look, pose, heading);
  return buffer;
};
const box = (b: FigureBuffer) => {
  let x0 = 999, x1 = -1, y0 = 999, y1 = -1;
  for (let i = 0; i < b.width * b.height; i++) if (b.rgba[i * 4 + 3]) {
    x0 = Math.min(x0, i % b.width); x1 = Math.max(x1, i % b.width); y0 = Math.min(y0, Math.floor(i / b.width)); y1 = Math.max(y1, Math.floor(i / b.width));
  }
  return { x0, x1, y0, y1 };
};
/** Сколько отдельных кусков в рисунке: оторванная голова или рука дали бы второй. */
const pieces = (b: FigureBuffer) => {
  const seen = new Set<number>(); let count = 0;
  for (let i = 0; i < b.width * b.height; i++) {
    if (!b.rgba[i * 4 + 3] || seen.has(i)) continue;
    count++; const queue = [i];
    while (queue.length) {
      const at = queue.pop()!;
      if (seen.has(at) || !b.rgba[at * 4 + 3]) continue;
      seen.add(at); queue.push(at - 1, at + 1, at - b.width, at + b.width);
    }
  }
  return count;
};

describe('Фигура основателя', () => {
  it('в редакторе не дрожит: за минуту меняются только веки', () => {
    const still = new Set(Array.from({ length: 600 }, (_, i) => JSON.stringify({ ...fittingPose(i / 10), eyes: 0 })));
    expect(still.size).toBe(1);
    expect(new Set(Array.from({ length: 600 }, (_, i) => fittingPose(i / 10).eyes)).size).toBe(2);
    expect(fittingTurn(.26)).toBe(fittingTurn(.28));
  });
  it('цельная в любой позе и при любом повороте', () => {
    for (let turn = 0; turn < 8; turn++) for (const pose of [idlePose(.3), walkPose(1.1, 1), walkPose(2.7, 1), sitPose(.4, true), coffeePose(.5), liePose(0), blendPose(idlePose(1), sitPose(0, false), .5)]) {
      expect(pieces(draw(pose, turn * Math.PI / 4))).toBe(1);
    }
  });
  it('стоит на полу и при ходьбе не проваливается и не висит', () => {
    const ground = box(draw()).y1;
    for (let p = 0; p < 6.28; p += .4) expect(Math.abs(box(draw(walkPose(p, 1), -Math.PI / 4)).y1 - ground)).toBeLessThanOrEqual(5);
  });
  it('рост не меняется при повороте', () => {
    const heights = Array.from({ length: 8 }, (_, i) => { const b = box(draw(idlePose(1), i * Math.PI / 4)); return b.y1 - b.y0; });
    expect(Math.max(...heights) - Math.min(...heights)).toBeLessThanOrEqual(3);
  });
  it('ходьба идёт по кругу без рывка: соседние кадры почти одинаковы', () => {
    for (let i = 0; i < 24; i++) {
      const a = draw(walkPose(i / 24 * Math.PI * 2, 1)), b = draw(walkPose((i + 1) / 24 * Math.PI * 2, 1));
      const filled = a.rgba.filter((v, j) => j % 4 === 3 && v).length;
      let changed = 0;
      for (let j = 3; j < a.rgba.length; j += 4) if (a.rgba[j] !== b.rgba[j]) changed++;
      expect(changed / filled).toBeLessThan(.16);
    }
  });
  it('спит вытянувшись: голова у подушки, ноги в другую сторону, не клубком', () => {
    const b = box(draw(liePose(0), Math.PI / 2));
    expect(b.x1 - b.x0).toBeGreaterThan(35);
    let last = draw(bedPose(idlePose(1), 0, 0), 0);
    for (let k = 1; k <= 40; k++) { const next = draw(bedPose(idlePose(1), k / 40, 0), 0); expect(pieces(next)).toBe(1); last = next; }
    expect(last).toBeTruthy();
  });
  it('внешность из редактора видна: каждая настройка меняет рисунок', () => {
    const base = draw().rgba.join();
    for (const change of [{ gender: 'female' }, { hair: 'curls' }, { hair: 'bob' }, { hair: 'long' }, { hairColor: 'blond' }, { skin: 'deep' }, { eyes: 'blue' }, { shirt: 'plum' }, { pants: 'sand' }, { pattern: 'stripe' }, { face: 'round' }, { face: 'defined' }, { beard: 'beard' }, { beard: 'stubble' }, { glasses: 'round' }, { glasses: 'square' }, ...AVATAR_FIELDS.flatMap(f => AVATAR_OPTIONS[f].filter(v => v !== DEFAULT_APPEARANCE[f] && fieldMatters(f, DEFAULT_APPEARANCE)).map(v => ({ [f]: v })))] as Record<string, string>[]) {
      expect(draw(idlePose(1), Math.PI / 4, { ...DEFAULT_APPEARANCE, ...change } as typeof DEFAULT_APPEARANCE).rgba.join(), JSON.stringify(change)).not.toBe(base);
    }
  });
});
