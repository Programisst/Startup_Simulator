import { createActorScene } from '../../src/ui/actor/scene';
import { DEFAULT_APPEARANCE, normalizeAppearance } from '../../src/ui/avatar/model';
import { SideMotion } from '../../src/ui/sideview/motion';
import type { ActorState } from '../../src/ui/actor/pose';
if(import.meta.env.DEV){
 const canvas=document.querySelector('canvas')!,c=canvas.getContext('2d')!,scene=await createActorScene();
 let state:ActorState={pose:'sitting',progress:1,at:{x:1105,y:690},facing:1,stride:0,gait:0,chairOut:0};
 const a=normalizeAppearance({...DEFAULT_APPEARANCE,...Object.fromEntries(new URLSearchParams(location.search))});await scene.prepare(a);
 const draw=(s:Partial<ActorState>={},time=0)=>{state={...state,...s};scene.draw(c,state,time,a);canvas.dataset.ready='true';};
 const sample=(action:'computer'|'coffee'|'bed',seconds:number)=>{const m=new SideMotion();m.go(action);for(let i=0;i<2400&&m.pose==='walking';i++)m.step(1/60);for(let t=0;t<seconds;t+=1/60)m.step(1/60);draw({pose:m.pose,progress:m.progress,at:m.at,facing:m.facing,stride:m.stride,gait:m.gait,chairOut:m.chairOut},seconds);return m.pose;};
 Object.assign(window,{actorLab:{draw,sample}});draw();
}
