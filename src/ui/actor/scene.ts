import roomUrl from './room.webp?inline';
import chairUrl from './chair.webp?inline';
import bedUrl from './bed.webp?inline';
import { ActorPainter } from './paint';
import { actorPose, RIG, type ActorState } from './pose';
import { DEFAULT_APPEARANCE, type AvatarAppearance } from '../avatar/model';
const load=(url:string)=>new Promise<HTMLImageElement>((ok,fail)=>{const i=new Image();i.onload=()=>ok(i);i.onerror=fail;i.src=url;});
export async function createActorScene(){
 const [room,chair,bed]=await Promise.all([load(roomUrl),load(chairUrl),load(bedUrl)]),painter=new ActorPainter();await painter.prepare(DEFAULT_APPEARANCE);
 const draw=(c:CanvasRenderingContext2D,s:ActorState,time:number,a:AvatarAppearance)=>{
  c.imageSmoothingEnabled=false;c.drawImage(room,0,0,1672,941);
  c.save();c.beginPath();c.rect(0,440,505,340);c.clip();c.drawImage(bed,0,0,1672,941);c.restore();
  // Registration from the side-view art: cushion centre, cushion top and wheel contact.
  const scale=100/(1054-614),seatSource={x:633,y:614};
  c.drawImage(chair,1105-seatSource.x*scale-s.chairOut*60,590-seatSource.y*scale,chair.width*scale,chair.height*scale);
  const p=actorPose(s,time);
  if(!['sleeping','lyingDown','sittingOnBed'].includes(s.pose)){c.fillStyle='#322a252b';c.beginPath();c.ellipse(p.hip.x,s.at.y+2,37,7,0,0,Math.PI*2);c.fill();}
  if(!p.cup){const r=RIG.tray;c.fillStyle='#e7dbc2';c.strokeStyle='#332e30';c.lineWidth=2;c.beginPath();c.roundRect(r.x-11,r.y,22,23,3);c.fill();c.stroke();c.beginPath();c.ellipse(r.x+14,r.y+11,6,7,0,0,Math.PI*2);c.stroke();c.fillStyle='#75634d';c.fillRect(r.x-8,r.y+2,16,3);}
  painter.draw(c,a,p);
  if(p.cover){
   // Only the actual duvet surface occludes the body. Pillow, face and hands remain separate.
   c.save();c.beginPath();c.moveTo(0,561);c.lineTo(180,553);c.lineTo(285,556);c.lineTo(353,580);c.lineTo(439,606);c.lineTo(457,655);c.lineTo(390,739);c.lineTo(0,739);c.closePath();c.clip();c.drawImage(bed,0,0,1672,941);c.restore();
   if(p.overArm)painter.draw(c,a,p,true);
  }
 };
 return {draw,prepare:(a:AvatarAppearance)=>painter.prepare(a),painter};
}
