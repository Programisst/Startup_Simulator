export type Point = { x: number; y: number };
export type Action = 'computer' | 'coffee' | 'bed';
export type Pose = 'idle' | 'walking' | 'pullingChair' | 'sittingDown' | 'sitting' | 'standingUp' | 'leavingChair' | 'brewing' | 'drinking' | 'sittingOnBed' | 'lyingDown' | 'sleeping' | 'finishingCoffee';
export const SPOTS = {
  computer: { entry: { x: 1020, y: 710 }, at: { x: 1105, y: 690 } },
  coffee: { entry: { x: 660, y: 630 }, at: { x: 660, y: 630 } },
  bed: { entry: { x: 470, y: 720 }, at: { x: 230, y: 580 } },
} satisfies Record<Action, { entry: Point; at: Point }>;

const DURATIONS: Partial<Record<Pose, number>> = {
  pullingChair: 1, sittingDown: 2.2, standingUp: 2.2, leavingChair: .8,
  brewing: 2.3, drinking: 3, finishingCoffee: .7, sittingOnBed: 1.1, lyingDown: 3.2,
};
const SPEED = 170;
const ACCELERATION = 650;
const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
const blend = (from: Point, to: Point, t: number): Point => ({ x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t });
const approach = (from: number, to: number, delta: number) => from + clamp(to - from, -delta, delta);
const floorPoint = (point: Point): Point => ({ x: clamp(point.x, 470, 1400), y: clamp(point.y, 720, 790) });

/** Небольшие закругления позволяют пройти поворот без остановки на каждом участке. */
function roundedPath(points: Point[]): Point[] {
  const result: Point[] = [];
  for (let i = 1; i < points.length - 1; i++) {
    const previous = points[i - 1]!, corner = points[i]!, next = points[i + 1]!;
    const before = distance(previous, corner), after = distance(corner, next);
    if (before < 1 || after < 1) continue;
    const radius = Math.min(24, before / 2, after / 2);
    const start = blend(corner, previous, radius / before);
    const end = blend(corner, next, radius / after);
    result.push(start);
    for (let step = 1; step <= 6; step++) {
      const t = step / 6;
      result.push(blend(blend(start, corner, t), blend(corner, end, t), t));
    }
  }
  result.push(points.at(-1)!);
  return result;
}

/** Маршрут, инерция и фазы действий общие для клавиатуры, мыши и обучения. */
export class SideMotion {
  at: Point = { x: 1140, y: 760 };
  pose: Pose = 'idle';
  facing = 1;
  stride = 0;
  private path: Point[] = [];
  private action: Action | 'floor' = 'floor';
  private destination: Point = this.at;
  private elapsed = 0;
  private from: Point = this.at;
  private transitionEnd: Point = this.at;
  private speed = 0;
  private velocity = 0;
  private manual = false;

  get progress() { return Math.min(1, this.elapsed / (DURATIONS[this.pose] ?? 1)); }
  get chairOut() {
    if (this.pose === 'pullingChair') { const pull = clamp((this.progress - .25) / .75, 0, 1); return pull * pull * (3 - 2 * pull); }
    const seat = this.pose === 'standingUp' ? 1 - this.progress : this.progress;
    if (this.pose === 'sittingDown' || this.pose === 'standingUp') { const r = clamp((seat - .72) / .28, 0, 1); return 1 - r * r * (3 - 2 * r); }
    if (this.pose === 'leavingChair') { const pull = clamp((1 - this.progress - .25) / .75, 0, 1); return pull * pull * (3 - 2 * pull); }
    return 0;
  }

  get gait() { const t = this.pose === 'walking' ? Math.min(1, (this.manual ? Math.abs(this.velocity) : this.speed) / SPEED) : 0; return t * t * (3 - 2 * t); }

  get busy() { return this.pose === 'walking' || this.pose in DURATIONS; }
  get committed() { return ['sittingOnBed', 'lyingDown', 'sleeping', 'brewing', 'drinking', 'finishingCoffee'].includes(this.pose); }

  go(action: Action | 'floor', point?: Point) {
    if (this.committed) return;
    if (action === 'computer' && ['sitting', 'sittingDown', 'pullingChair'].includes(this.pose)) return;
    this.action = action;
    this.destination = action === 'floor' ? floorPoint(point ?? this.at) : { ...SPOTS[action].entry };
    this.manual = false;
    this.velocity = 0;
    if (this.pose === 'sitting' || this.pose === 'sittingDown' || this.pose === 'standingUp') {
      const seated = this.pose === 'sitting' ? 1 : this.pose === 'sittingDown' ? this.progress : 1 - this.progress;
      this.begin('standingUp', SPOTS.computer.entry);
      this.from = { ...SPOTS.computer.at };
      this.elapsed = (1 - seated) * DURATIONS.standingUp!;
    } else if (this.pose === 'pullingChair' || this.pose === 'leavingChair') {
      const pulled = this.pose === 'pullingChair' ? this.progress : 1 - this.progress;
      this.begin('leavingChair', SPOTS.computer.entry);
      this.elapsed = (1 - pulled) * DURATIONS.leavingChair!;
    } else {
      this.walkToDestination();
    }
  }

  steer(direction: number, seconds: number) {
    if (this.committed) return;
    if (['sitting', 'sittingDown', 'standingUp', 'pullingChair', 'leavingChair'].includes(this.pose)) {
      if (!['standingUp', 'leavingChair'].includes(this.pose)) this.go('floor', { x: this.at.x + direction * 80, y: 760 });
      this.step(seconds);
      return;
    }
    const dt = clamp(seconds, 0, .1);
    this.path = [];
    this.manual = true;
    this.action = 'floor';
    this.pose = 'walking';
    this.velocity = approach(this.velocity, direction * SPEED, ACCELERATION * dt);
    this.moveManual(dt);
  }

  private moveManual(dt: number) {
    const previous = this.at;
    this.at = { x: clamp(previous.x + this.velocity * dt, 470, 1400), y: approach(previous.y, 760, SPEED * dt) };
    this.stride += distance(previous, this.at);
    if (Math.abs(this.velocity) > 1) this.facing = Math.sign(this.velocity);
  }

  private walkToDestination() {
    this.pose = 'walking';
    this.speed = Math.abs(this.velocity);
    this.path = roundedPath([this.at, { x: this.at.x, y: 760 }, { x: this.destination.x, y: 760 }, this.destination]);
  }

  private begin(pose: Pose, target: Point) {
    this.pose = pose;
    this.elapsed = 0;
    this.from = { ...this.at };
    this.transitionEnd = { ...target };
    this.speed = 0;
  }

  private walk(dt: number) {
    let remaining = 0, from = this.at;
    for (const point of this.path) { remaining += distance(from, point); from = point; }
    const desired = Math.min(SPEED, Math.sqrt(2 * ACCELERATION * remaining));
    this.speed = approach(this.speed, desired, ACCELERATION * dt);
    let budget = this.speed * dt;
    while (this.path.length && budget > 0) {
      const target = this.path[0]!;
      const length = distance(this.at, target);
      const amount = Math.min(length, budget);
      if (Math.abs(target.x - this.at.x) > .1) this.facing = Math.sign(target.x - this.at.x);
      this.at = length ? blend(this.at, target, amount / length) : { ...target };
      this.stride += amount;
      budget -= amount;
      if (length <= amount + .001) this.path.shift();
    }
    if (this.path.length && remaining < .25) { this.at = { ...this.destination }; this.path = []; }
  }

  step(seconds: number): Action | null {
    const dt = clamp(seconds, 0, .1);
    if (dt === 0) return null;
    if (this.manual) {
      this.velocity = approach(this.velocity, 0, ACCELERATION * dt);
      this.moveManual(dt);
      if (this.velocity === 0) { this.manual = false; this.pose = 'idle'; }
      return null;
    }
    if (this.pose === 'walking') {
      this.walk(dt);
      if (this.path.length) return null;
      if (this.action === 'computer') this.begin('pullingChair', SPOTS.computer.entry);
      else if (this.action === 'bed') this.begin('sittingOnBed', this.at);
      else if (this.action === 'coffee') { this.facing = -1; this.begin('brewing', this.at); }
      else this.pose = 'idle';
      return null;
    }
    if (!(this.pose in DURATIONS)) return null;
    this.elapsed += dt;
    const progress = this.progress;
    const previous = this.at;
    this.at = blend(this.from, this.transitionEnd, progress * progress * (3 - 2 * progress));
    if (this.pose === 'pullingChair' || this.pose === 'leavingChair') this.stride += distance(previous, this.at);
    if (progress < 1) return null;
    if (this.pose === 'standingUp') { this.begin('leavingChair', SPOTS.computer.entry); return null; }
    if (this.pose === 'leavingChair') { this.walkToDestination(); return null; }
    if (this.pose === 'pullingChair') { this.facing = 1; this.begin('sittingDown', SPOTS.computer.at); return null; }
    if (this.pose === 'sittingOnBed') { this.begin('lyingDown', SPOTS.bed.at); return null; }
    if (this.pose === 'brewing') { this.begin('drinking', this.at); return null; }
    if (this.pose === 'drinking') { this.begin('finishingCoffee', this.at); return null; }
    const event = this.pose === 'sittingDown' ? 'computer' : this.pose === 'finishingCoffee' ? 'coffee' : 'bed';
    this.pose = event === 'computer' ? 'sitting' : event === 'bed' ? 'sleeping' : 'idle';
    return event;
  }

  wake() {
    this.at = { ...SPOTS.bed.entry };
    this.pose = 'idle';
    this.path = [];
    this.facing = 1;
    this.velocity = 0;
    this.speed = 0;
    this.manual = false;
  }
}

export function roomCamera(width: number, height: number, focus: number) {
  const scale = Math.max(width / 1672, height / 941);
  return {
    scale,
    x: clamp(width / 2 - focus * scale, width - 1672 * scale, 0),
    y: (height - 941 * scale) / 2,
  };
}
