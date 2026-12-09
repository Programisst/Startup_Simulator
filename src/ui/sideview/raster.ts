import { createActorScene } from '../actor/scene';
import { actorPose, solveLimb } from '../actor/pose';
import { DEFAULT_APPEARANCE, type AvatarAppearance } from '../avatar/model';
import type { Point, SideMotion } from './motion';
export const WORLD = { width: 1672, height: 941 };
export const TARGETS = {
  computer: { x: 1280, y: 355, w: 80, h: 150 },
  coffee: { x: 530, y: 325, w: 110, h: 110 },
  bed: { x: 150, y: 490, w: 320, h: 230 },
};
async function buildRaster(){
  const scene=await createActorScene();
  return {
    prepareAppearance:scene.prepare,
    draw:(context:CanvasRenderingContext2D,motion:SideMotion,time:number,evening:boolean,reduced:boolean,appearance:AvatarAppearance=DEFAULT_APPEARANCE)=>{
      scene.draw(context,{pose:motion.pose,progress:motion.progress,at:motion.at,facing:motion.facing,stride:motion.stride,gait:motion.gait,chairOut:motion.chairOut},reduced?0:time,appearance);
      if(evening){
        context.fillStyle='#14213e80';context.fillRect(0,0,WORLD.width,WORLD.height);
        context.save();context.globalCompositeOperation='screen';const light=context.createRadialGradient(91,500,10,91,500,340);light.addColorStop(0,'#ffb65165');light.addColorStop(1,'#ffb65100');context.fillStyle=light;context.fillRect(0,220,470,600);context.restore();
      }
    },
    portrait:(context:CanvasRenderingContext2D,appearance:AvatarAppearance,neck:Point,height:number)=>{
      const p=actorPose({pose:'idle',progress:0,at:{x:0,y:160},facing:1,stride:0,gait:0,chairOut:0},0);
      p.neck={x:0,y:-104};p.head.at=p.neck;p.head.front=true;
      p.arms=[solveLimb({x:-24,y:-98},{x:-36,y:3},49,53,-1),solveLimb({x:24,y:-98},{x:36,y:3},49,53,1)];
      const scale=height/p.head.height;context.save();context.translate(neck.x,neck.y);context.scale(scale,scale);context.translate(-p.neck.x,-p.neck.y);scene.painter.draw(context,appearance,p);context.restore();
    },
  };
}
let sharedRaster:ReturnType<typeof buildRaster>|undefined;
export function createSideRaster(){sharedRaster??=buildRaster().catch(error=>{sharedRaster=undefined;throw error;});return sharedRaster;}
