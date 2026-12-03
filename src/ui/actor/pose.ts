import type { Point, Pose } from '../sideview/motion';
export type ActorState = { pose: Pose; progress: number; at: Point; facing: number; stride: number; gait: number; chairOut: number };
export type Limb = { root: Point; joint: Point; end: Point };
export const WORKSTATION = { seat: { x: 1105, y: 590 }, keyboard: { x: 1198, y: 500 }, monitor: { x: 1316, y: 415 }, floor: 690, entry: { x: 1020, y: 710 } };
export const RIG = { arm: [49, 53], leg: [76, 80], torso: 102, head: 86, tray: { x: 582, y: 386 } } as const;
export const smooth = (v: number) => { const t=Math.max(0,Math.min(1,v)); return t*t*(3-2*t); };
export const mix = (a: Point,b: Point,t: number): Point => ({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t});
const add=(a:Point,b:Point):Point=>({x:a.x+b.x,y:a.y+b.y});
const rotate=(p:Point,t:number):Point=>({x:p.x*Math.cos(t)-p.y*Math.sin(t),y:p.x*Math.sin(t)+p.y*Math.cos(t)});
/** Analytical IK clamps the target, never stretches the limb. */
export function solveLimb(root:Point,target:Point,upper:number,lower:number,bend:number):Limb {
  const dx=target.x-root.x,dy=target.y-root.y,d=Math.hypot(dx,dy),reach=Math.max(Math.abs(upper-lower)+.0001,Math.min(upper+lower-.0001,d));
  const angle=Math.atan2(dy,dx),along=(upper*upper-lower*lower+reach*reach)/(2*reach),height=Math.sqrt(Math.max(0,upper*upper-along*along));
  return {root,joint:{x:root.x+Math.cos(angle)*along-Math.sin(angle)*height*bend,y:root.y+Math.sin(angle)*along+Math.cos(angle)*height*bend},end:{x:root.x+Math.cos(angle)*reach,y:root.y+Math.sin(angle)*reach}};
}
function seatTargets(value:number) {
  const t=Math.max(0,Math.min(1,value)),step=smooth(t/.28),lower=smooth((t-.28)/.44),roll=smooth((t-.72)/.28);
  const standing=mix({x:1020,y:550},{x:1095,y:530},step);
  const hip=add(mix(standing,{x:1045,y:576},lower),{x:60*roll,y:0});
  const feet=[0,1].map(i=>({x:1020+(i?11:-11)+75*smooth((t-(i?.07:0))/.21)+60*smooth((t-.72-(i?.06:0))/.22),y:702-20*step-10*Math.sin(Math.PI*smooth((t-(i?.07:0))/.21))}));
  const lean=.06+.02*lower,shoulder=add(hip,rotate({x:0,y:-RIG.torso},lean));
  const hands=[0,1].map(i=>{
    const neutral=add(shoulder,{x:i?3:-4,y:(i?3:0)+101.999});
    const released=mix({x:i?973:965,y:i?492:489},neutral,smooth(t/.15));
    const rest={x:1045+60*roll+(i?30:14),y:555};
    return t<.28?released:mix(mix(neutral,rest,smooth((t-.28)/.44)),{x:1198+(i?7:-7),y:500},roll);
  });
  return {hip,feet,hands,lean};
}
export function actorPose(s:ActorState,time:number) {
  const p=s.progress,f=s.facing<0?-1:1,cycle=s.stride/120*Math.PI*2,gait=Math.min(1,Math.max(0,s.gait));
  let facing=f,hip={x:s.at.x,y:s.at.y-160},lean=f*.015,angle=0,front=false,cover=0,overArm=false;
  let feet=[0,1].map(i=>{const phase=((s.stride/120+i*.5)%1+1)%1,walk=phase<.5?30-120*phase:-30+60*smooth((phase-.5)*2),lift=phase<.5?0:15*Math.sin((phase-.5)*Math.PI*2);return {x:s.at.x+f*((i?11:-11)*(1-gait)+walk*gait),y:s.at.y-8-lift*gait};});
  hip.y-=Math.cos(cycle*2)*1.5*gait;
  let hands:Point[]|undefined,cup:{rim:Point;grip:Point}|null=null;
  const seated=['sittingDown','standingUp','sitting'].includes(s.pose);
  if(seated){const t=s.pose==='sitting'?1:s.pose==='standingUp'?1-p:p;const a=seatTargets(t);hip=a.hip;feet=a.feet;hands=a.hands;lean=a.lean;facing=1;}
  if(s.pose==='pullingChair'||s.pose==='leavingChair') {
    const t=s.pose==='pullingChair'?p:1-p;hip={x:1020,y:550};feet=[{x:1009,y:702},{x:1031,y:702}];lean=f*.015*(1-smooth(t))+.06*smooth(t);facing=t<.2?f:1;front=t>.08&&t<.3;
    const pull=smooth((t-.25)/.75);hands=[0,1].map(i=>mix({x:1020+f*(i?8:-8),y:552},{x:1025+(i?8:0)-60*pull,y:489+(i?3:0)},smooth(t/.25)));
  }
  if(['sittingOnBed','lyingDown','sleeping'].includes(s.pose)) {
    const sit=s.pose==='sittingOnBed'?smooth(p):1,lie=s.pose==='lyingDown'?smooth(p):s.pose==='sleeping'?1:0;
    hip=mix(mix({x:470,y:560},{x:442,y:638},sit),{x:163,y:590},lie);lean=1.04*lie;angle=-.95*lie;front=lie>.55;facing=1;
    feet=[mix(mix({x:459,y:712},{x:490,y:732},sit),{x:99,y:685},lie),mix(mix({x:481,y:712},{x:512,y:732},sit),{x:105,y:695},lie)];
    hands=[mix(mix({x:466,y:560},{x:480,y:636},sit),{x:236,y:596},lie),mix(mix({x:473,y:563},{x:490,y:645},sit),{x:335,y:584},lie)];cover=lie;overArm=s.pose!=='sittingOnBed';
  }
  if(s.pose==='brewing'||s.pose==='drinking'||s.pose==='finishingCoffee') {hip={x:660,y:470};feet=[{x:649,y:622},{x:671,y:622}];facing=-1;lean=-.045;}
  if(s.pose==='sitting')hip.y+=Math.sin(time*1.7)*.5;
  const shoulder=add(hip,rotate({x:0,y:-RIG.torso},lean)),neck=add(shoulder,rotate({x:4*facing,y:-2},lean));
  const eye=add(neck,rotate({x:24*facing,y:-38},angle)),mouth=add(neck,rotate({x:30*facing,y:-18},angle));
  if(s.pose==='brewing'){
    const reach=smooth(p/.2)*(1-smooth((p-.7)/.3));hands=[mix(add(shoulder,{x:0,y:101}),{x:562,y:349},reach),mix(add(shoulder,{x:-5,y:101}),add(RIG.tray,{x:15,y:12}),smooth((p-.8)/.2))];
    cup={rim:RIG.tray,grip:add(RIG.tray,{x:15,y:12})};
  }
  if(s.pose==='drinking') {
    const chest={x:610,y:420},sip=add(mouth,{x:-8,y:1});
    const rim=p<.2?mix(RIG.tray,chest,smooth(p/.2)):p<.3?mix(chest,sip,smooth((p-.2)/.1)):p<.55?sip:p<.75?mix(sip,chest,smooth((p-.55)/.2)):mix(chest,RIG.tray,smooth((p-.75)/.25));
    cup={rim,grip:add(rim,{x:15,y:10})};hands=[add(shoulder,{x:8,y:101}),cup.grip];
  }
  if(s.pose==='finishingCoffee'){const t=smooth(p);hands=[add(shoulder,{x:8,y:101}),mix(add(RIG.tray,{x:15,y:10}),add(shoulder,{x:-7,y:101}),t)];cup={rim:RIG.tray,grip:add(RIG.tray,{x:15,y:10})};}
  if(s.pose==='sitting'&&hands)hands=hands.map((h,i)=>({...h,y:h.y+Math.sin(time*9+i*2)*.7}));
  hands??=[0,1].map(i=>add(shoulder,{x:facing*(Math.sin(cycle+i*Math.PI)*18*gait+(i?3:-4)),y:(i?3:0)+101.999-10*gait}));
  const arms=hands.map((hand,i)=>solveLimb(add(shoulder,{x:(i?3:-4)*facing,y:i?3:0}),hand,...RIG.arm,(['pullingChair','leavingChair'].includes(s.pose)||(seated&&(s.pose==='sitting'?1:s.pose==='standingUp'?1-p:p)<.15))?-1:facing));
  const legs=feet.map((foot,i)=>solveLimb(add(hip,{x:(i?5:-5)*facing,y:0}),foot,...RIG.leg,-facing));
  const target=seated?WORKSTATION.monitor:add(eye,{x:facing*200,y:0}),d=Math.hypot(target.x-eye.x,target.y-eye.y);
  return {hip,shoulder,neck,eye,mouth,gaze:{x:(target.x-eye.x)/d,y:(target.y-eye.y)/d},arms,legs,feet:legs.map(l=>({at:l.end})),head:{at:neck,angle,height:RIG.head,sleeping:s.pose==='sleeping',front,facing},lean,cup,cover,overArm,facing};
}
export type ActorPose=ReturnType<typeof actorPose>;
