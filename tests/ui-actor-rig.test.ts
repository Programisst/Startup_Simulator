import { expect, it } from 'vitest';
import { actorPose, solveLimb, WORKSTATION, RIG, type ActorState } from '../src/ui/actor/pose';
const length = (a: {x:number;y:number}, b:{x:number;y:number}) => Math.hypot(a.x-b.x,a.y-b.y);
const state = (pose: ActorState['pose'], progress=0): ActorState => ({ pose, progress, at:{x:1190,y:690}, facing:1, stride:0, gait:0, chairOut:0 });
it('суставы сохраняют анатомию даже при недостижимой цели', () => {
  for(const end of [{x:60,y:40},{x:500,y:10},{x:1,y:0}]) {
    const limb=solveLimb({x:0,y:0},end,49,53,1);
    expect(length(limb.root,limb.joint)).toBeCloseTo(49,5);
    expect(length(limb.joint,limb.end)).toBeCloseTo(53,5);
  }
});
it('все переходы сохраняют длины рук и ног', () => {
  for(const pose of ['idle','walking','pullingChair','sittingDown','sitting','standingUp','leavingChair','brewing','drinking','sittingOnBed','lyingDown','sleeping','finishingCoffee'] as const) for(let i=0;i<=120;i++) {
    const actor=actorPose({...state(pose,i/120),stride:i,gait:pose==='walking'?1:0},i/60);
    for(const limb of actor.arms) { expect(length(limb.root,limb.joint)).toBeCloseTo(RIG.arm[0],4); expect(length(limb.joint,limb.end)).toBeCloseTo(RIG.arm[1],4); }
    for(const limb of actor.legs) { expect(length(limb.root,limb.joint)).toBeCloseTo(RIG.leg[0],4); expect(length(limb.joint,limb.end)).toBeCloseTo(RIG.leg[1],4); }
  }
});
it('за компьютером таз на кресле, обе руки на клавиатуре, взгляд направлен к экрану', () => {
  const actor=actorPose(state('sitting'),0);
  expect(Math.abs(actor.hip.y+14-WORKSTATION.seat.y)).toBeLessThanOrEqual(5);
  for(const arm of actor.arms) expect(length(arm.end,WORKSTATION.keyboard)).toBeLessThan(20);
  for(const foot of actor.feet) expect(foot.at.y+8).toBeCloseTo(WORKSTATION.floor,4);
  expect(actor.gaze.x).toBeGreaterThan(.9);
  const hitY=actor.eye.y+(WORKSTATION.monitor.x-actor.eye.x)*actor.gaze.y/actor.gaze.x;
  expect(hitY).toBeGreaterThan(WORKSTATION.monitor.y-65);
  expect(hitY).toBeLessThan(WORKSTATION.monitor.y+65);
});
it('посадка и вставание обращаются без смены тела или скачка суставов', () => {
  for(const t of [.1,.35,.55,.8,.99]) {
    const a=actorPose(state('sittingDown',t),0), b=actorPose(state('standingUp',1-t),0);
    expect(length(a.hip,b.hip)).toBeLessThan(.000001); expect(length(a.neck,b.neck)).toBeLessThan(.000001);
    a.arms.forEach((v,i)=>expect(length(v.end,b.arms[i]!.end)).toBeLessThan(.001));
  }
});
it('при глотке чашка находится у рта и связана с кистью, затем возвращается к машине', () => {
  for(const t of [.3,.4,.5]) {
    const a=actorPose(state('drinking',t),0);
    expect(a.cup).toBeTruthy(); expect(length(a.cup!.rim,a.mouth)).toBeLessThan(12);
    expect(length(a.cup!.grip,a.arms[1]!.end)).toBeLessThan(.1);
  }
  expect(actorPose(state('drinking',1),0).cup!.rim).toEqual(RIG.tray);
});
it('спящая голова лежит в области подушки, а кисть — над одеялом', () => {
  const a=actorPose(state('sleeping'),0);
  expect(a.head.sleeping).toBe(true);expect(a.head.at.x).toBeGreaterThan(210);expect(a.head.at.x).toBeLessThan(290);
  expect(a.head.at.y).toBeGreaterThan(510);expect(a.head.at.y).toBeLessThan(550);
  expect(a.cover).toBe(1);expect(a.overArm).toBe(true);
});

it('реальные последовательности не телепортируют суставы при смене фаз', async () => {
  const { SideMotion }=await import('../src/ui/sideview/motion');
  for(const action of ['computer','coffee','bed'] as const){
    const motion=new SideMotion();motion.go(action);let previous:ReturnType<typeof actorPose>|undefined;
    for(let i=0;i<1800;i++){
      motion.step(1/60);const current=actorPose({...motion,gait:motion.gait,progress:motion.progress,chairOut:motion.chairOut},i/60);
      if(previous){
        for(const [a,b] of [[previous.hip,current.hip],[previous.neck,current.neck],[previous.arms[1]!.end,current.arms[1]!.end],[previous.arms[1]!.joint,current.arms[1]!.joint]])expect(length(a!,b!),action+' '+motion.pose).toBeLessThan(12);
      }
      previous=current;
    }
  }
});

it('опорная стопа остаётся на месте, пока тело проходит над ней', () => {
  const positions=[12,18,24,30,36].map(stride=>actorPose({...state('walking'),at:{x:800+stride,y:760},stride,gait:1},0).feet[0]!.at);
  for(const foot of positions){expect(foot.x).toBeCloseTo(positions[0]!.x,4);expect(foot.y).toBeCloseTo(752,4);}
});

it('отмена на любой стадии кресла сохраняет положение тела и кистей', async () => {
 const { SideMotion }=await import('../src/ui/sideview/motion');
 for(const phase of ['pullingChair','sittingDown'] as const)for(const progress of [.15,.45,.8]){
  const m=new SideMotion();m.go('computer');for(let i=0;i<1600&&m.pose!==phase;i++)m.step(1/60);expect(m.pose).toBe(phase);for(let i=0;i<180&&m.progress<progress;i++)m.step(1/60);
  const snapshot=()=>actorPose({pose:m.pose,progress:m.progress,at:m.at,facing:m.facing,stride:m.stride,gait:m.gait,chairOut:m.chairOut},0);
  const a=snapshot(),chair=m.chairOut;m.go('coffee');const b=snapshot();
  expect(length(a.hip,b.hip)).toBeLessThan(.001);expect(length(a.arms[1]!.end,b.arms[1]!.end)).toBeLessThan(.001);expect(m.chairOut).toBeCloseTo(chair,5);
 }
});
