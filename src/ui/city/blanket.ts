// Одеяло: ткань ложится по спящему, дышит вместе с ним, откидывается и натягивается.
import { BLANKET } from './layout';

const COLS = 44, ROWS = 60;
const TOP = ['#aab8ba', '#98a7aa', '#82959c', '#6b808c', '#586c7d'], FOLD = ['#dbe2df', '#c6cfcd', '#b2bebf', '#9aaab0', '#8798a2'];
const bell = (x: number, w: number) => Math.exp(-(x / w) * (x / w));

/** start — где начинается одеяло: 0 у подушки, 1 — снято; body — есть ли под ним человек (0…1). */
export function drawBlanket(ctx: CanvasRenderingContext2D, start: number, body: number, time: number, sheet = true) {
  const { x, y, across, down, drop } = BLANKET;
  const at = (u: number, v: number, lift = 0): [number, number] => [x + across.x * u + down.x * v, y + across.y * u + down.y * v - lift];
  const area = (points: [number, number][], color: string) => { ctx.fillStyle = color; ctx.beginPath(); points.forEach(p => ctx.lineTo(...p)); ctx.fill(); };
  const side = (v: number) => drop + v * -4;
  if (sheet && start > .005) {
    const open = Math.min(1, start + .02);
    area([at(0, -.01), at(1, -.01), at(1, open), at(0, open)], '#efd5bd');
    const a = at(1, -.01), b = at(1, open);
    area([a, b, [b[0], b[1] + side(open)], [a[0], a[1] + side(0)]], '#cfb3a6');
    ctx.strokeStyle = '#fff4e4'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(...a); ctx.lineTo(...b); ctx.stroke();
  }
  const breath = Math.sin(time * 1.2) * .9;
  const height = (u: number, v: number): number => {
    const roll = bell(v - start - .05, .07) * (3 + start * 9);
    const torso = bell(u - .5, .26) * (15 + breath) * (1 - Math.max(0, Math.min(1, (v - .02) / .26)) * .45);
    const legs = (bell(u - .42, .13) + bell(u - .58, .13)) * 6.5, feet = bell(u - .5, .21) * 10 * bell(v - .4, .075);
    const along = v < .12 ? 1 : 0, mixT = Math.max(0, Math.min(1, (v - .08) / .14)), tail = v < .42 ? 1 : bell(v - .42, .14);
    const bump = (torso * (1 - mixT) + Math.max(legs, torso * .35) * mixT) * (along ? 1 : tail) + feet;
    const crease = Math.sin(u * 17 + v * 9) * Math.sin(v * 13 - u * 4) * 1.1;
    const pinned = Math.min(1, u * 9, (1 - u) * 9, (1 - v) * 8);
    return roll * Math.min(1, (1 - start) * 6) + (bump + crease) * body * pinned;
  };
  for (let r = 0; r < ROWS; r++) {
    const v = start + (1 - start) * (r + .5) / ROWS;
    for (let c = 0; c < COLS; c++) {
      const u = (c + .5) / COLS, h = height(u, v);
      const du = (height(u + .02, v) - h) / .02, dv = (height(u, v + .015) - h) / .015;
      // Свет слева сверху: склон к подушке и к стене светлее.
      const lit = -du / 121 * .95 - dv / 136 * .3, band = v - start < .13 * (1 - start * .4);
      const tones = band ? FOLD : TOP, tone = lit > .3 ? 0 : lit > -.2 ? 1 : lit > -.55 ? 2 : lit > -1 ? 3 : 4;
      const stitch = !band && (Math.abs(v - .42) < .007 || Math.abs(v - .76) < .007) && c % 3 !== 0, hem = Math.abs(v - start - .13 * (1 - start * .4)) < .012;
      ctx.fillStyle = stitch ? '#c3cdcc' : hem ? '#e8eeea' : tones[tone]!;
      const [px, py] = at(u, v, h);
      ctx.fillRect(Math.round(px - 3), Math.round(py - 2), 6, 5 + Math.ceil(Math.abs(dv) / 136 * 3));
    }
  }
  // Ближний край свисает.
  for (let r = 0; r < ROWS; r++) {
    const v = start + (1 - start) * (r + .5) / ROWS, [px, py] = at(1, v, height(.985, v)), band = v - start < .13 * (1 - start * .4);
    ctx.fillStyle = band ? '#6d8798' : (r * 7) % 11 < 3 ? '#4c647c' : '#526b83';
    ctx.fillRect(Math.round(px - 2), Math.round(py), 4, side(v));
    ctx.fillStyle = '#d4dedf'; ctx.fillRect(Math.round(px - 2), Math.round(py) - 1, 4, 2);
  }
}
