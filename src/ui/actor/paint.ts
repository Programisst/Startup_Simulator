import { AvatarPainter } from '../avatar/paint';
import { PALETTES, type AvatarAppearance } from '../avatar/model';
import { mix, type ActorPose, type Limb } from './pose';
type Point={x:number;y:number};
const OUT='#332e30';
function shade(hex:string,f:number){const n=parseInt(hex.slice(1),16);return `rgb(${[n>>16,(n>>8)&255,n&255].map(v=>Math.round(Math.min(255,v*f))).join(',')})`;}
/** One raster grid for head, neck, clothing and articulated limbs. No erased atlas heads. */
export class ActorPainter {
  private heads=new AvatarPainter();
  private canvas=document.createElement('canvas');
  constructor(){this.canvas.width=300;this.canvas.height=320;}
  prepare(a:AvatarAppearance){return this.heads.prepare(a);}
  draw(context:CanvasRenderingContext2D,a:AvatarAppearance,p:ActorPose,onlyArm=false){
    const c=this.canvas.getContext('2d')!,unit=1.5,origin={x:p.hip.x-225,y:p.hip.y-270};
    c.resetTransform();c.clearRect(0,0,300,320);c.scale(1/unit,1/unit);c.translate(-origin.x,-origin.y);c.imageSmoothingEnabled=false;
    const shirt=PALETTES.shirt[a.shirt],pants=PALETTES.pants[a.pants],skin=PALETTES.skin[a.skin],f=p.facing;
    const path=(points:Point[],color:string,stroke=true)=>{c.beginPath();points.forEach((v,i)=>i?c.lineTo(v.x,v.y):c.moveTo(v.x,v.y));c.closePath();c.fillStyle=color;c.fill();if(stroke){c.lineWidth=3;c.strokeStyle=OUT;c.lineJoin='round';c.stroke();}};
    const segment=(from:Point,to:Point,width:number,color:string,far=false)=>{
      const dx=to.x-from.x,dy=to.y-from.y,len=Math.hypot(dx,dy),nx=-dy/len,ny=dx/len;
      const points=[{x:from.x+nx*width/2,y:from.y+ny*width/2},{x:to.x+nx*width*.42,y:to.y+ny*width*.42},{x:to.x-nx*width*.42,y:to.y-ny*width*.42},{x:from.x-nx*width/2,y:from.y-ny*width/2}];
      c.save();c.lineCap='round';c.lineJoin='round';c.beginPath();c.moveTo(from.x,from.y);c.lineTo(to.x,to.y);c.strokeStyle=OUT;c.lineWidth=width+4;c.stroke();c.strokeStyle=shade(color,far?.78:1);c.lineWidth=width;c.stroke();
      c.beginPath();c.moveTo(from.x-nx*width*.21,from.y-ny*width*.21);c.lineTo(to.x-nx*width*.21,to.y-ny*width*.21);c.strokeStyle=shade(color,far?.85:1.09);c.lineWidth=width*.27;c.stroke();
      c.beginPath();c.moveTo(from.x+nx*width*.29,from.y+ny*width*.29);c.lineTo(to.x+nx*width*.29,to.y+ny*width*.29);c.strokeStyle=shade(color,.81);c.lineWidth=width*.18;c.stroke();c.restore();
      return points;
    };
    const chain=(points:Point[],width:number,color:string,far:boolean)=>{
      c.save();c.lineJoin='round';c.lineCap='round';c.beginPath();points.forEach((v,i)=>i?c.lineTo(v.x,v.y):c.moveTo(v.x,v.y));c.strokeStyle=OUT;c.lineWidth=width+4;c.stroke();c.strokeStyle=shade(color,far?.78:1);c.lineWidth=width;c.stroke();
      c.beginPath();points.forEach((v,i)=>i?c.lineTo(v.x-width*.16,v.y):c.moveTo(v.x-width*.16,v.y));c.strokeStyle=shade(color,far?.86:1.07);c.lineWidth=width*.25;c.stroke();c.restore();
    };
    const leg=(l:Limb,far:boolean)=>{
      chain([l.root,l.joint,l.end],29,pants,far);
      const ankle=l.end;path([{x:ankle.x-f*15,y:ankle.y-6},{x:ankle.x+f*11,y:ankle.y-6},{x:ankle.x+f*26,y:ankle.y+1},{x:ankle.x+f*28,y:ankle.y+7},{x:ankle.x-f*15,y:ankle.y+7}],shade('#e8e4da',far?.8:1));
      c.fillStyle='#b9b7b1';c.fillRect(ankle.x+(f>0?-13:-24),ankle.y+4,37,2);
      c.fillStyle=shade(pants,.67);c.fillRect(ankle.x-11,ankle.y-12,20,3);
    };
    const hand=(l:Limb,far:boolean)=>{
      const p1=mix(l.joint,l.end,.8);segment(p1,l.end,15,skin,far);
      c.fillStyle=shade(skin,far?.85:1.08);c.fillRect(l.end.x-3,l.end.y-4,6,6);
      c.fillStyle=shade(skin,.72);c.fillRect(l.end.x+f*4,l.end.y+2,2,4);
    };
    const arm=(l:Limb,far:boolean)=>{
      const cuff=mix(l.joint,l.end,.28);chain([l.root,l.joint,cuff],29,shirt,far);segment(cuff,l.end,17,skin,far);
      // Rolled cuff and fold, aligned with the actual forearm rather than an atlas seam.
      const dx=l.end.x-l.joint.x,dy=l.end.y-l.joint.y;c.save();c.translate(cuff.x,cuff.y);c.rotate(Math.atan2(dy,dx));c.fillStyle=shade(shirt,.79);c.fillRect(-6,-14,7,28);c.fillStyle=shade(shirt,1.12);c.fillRect(-6,-13,4,25);c.restore();
      c.strokeStyle=shade(shirt,.7);c.lineWidth=2;c.beginPath();c.moveTo(l.joint.x-9,l.joint.y+4);c.lineTo(l.joint.x+3,l.joint.y+7);c.stroke();hand(l,far);
    };
    if(!onlyArm){
      leg(p.legs[0]!,true);arm(p.arms[0]!,true);leg(p.legs[1]!,false);
      // Neck is a continuous skin column behind a shaped collar, with the same pixel scale as the head.
      segment(p.shoulder,{x:p.neck.x,y:p.neck.y-15},18,skin);
      const dx=Math.cos(p.lean),dy=Math.sin(p.lean),side=(at:Point,n:number)=>({x:at.x+dx*n,y:at.y+dy*n});
      const waist={x:p.hip.x,y:p.hip.y-8},top={x:p.shoulder.x,y:p.shoulder.y+1},female=a.gender==='female';
      path([side(top,-23),side({x:top.x,y:top.y+20},-29),side({x:waist.x,y:waist.y-20},female?-20:-25),side(waist,-27),side(waist,27),side({x:waist.x,y:waist.y-20},female?20:25),side({x:top.x,y:top.y+20},29),side(top,23)],shirt);
      c.save();c.translate(p.hip.x,p.hip.y);c.rotate(p.lean);
      path([{x:-23,y:-88},{x:-15,y:-92},{x:-12,y:-14},{x:-24,y:-11}],shade(shirt,.84),false);
      path([{x:10,y:-91},{x:19,y:-86},{x:23,y:-18},{x:11,y:-18}],shade(shirt,1.06),false);
      c.strokeStyle=shade(shirt,.7);c.lineWidth=2;c.beginPath();c.moveTo(-20,-20);c.lineTo(-8,-27);c.moveTo(20,-19);c.lineTo(9,-23);c.stroke();
      if(a.pattern==='stripe'){c.fillStyle=shade(shirt,.75);for(let y=-72;y<-20;y+=13)c.fillRect(-23,y,46,3);}
      c.fillStyle=shade(pants,.64);c.fillRect(-24,-8,48,5);c.restore();
      c.save();c.translate(p.neck.x,p.neck.y);c.rotate(p.head.angle);this.heads.head(c,a,{x:0,y:0},p.head.height,p.head.front?2:f<0?1:0,p.head.sleeping);c.restore();
      // Shirt collar overlaps the lower neck only. Never clear a rectangular area around the head.
      c.save();c.translate(p.shoulder.x,p.shoulder.y);c.rotate(p.lean);
      c.beginPath();c.moveTo(-12,-1);c.quadraticCurveTo(3,14,16,-1);c.strokeStyle=shade(shirt,.68);c.lineWidth=5;c.stroke();c.strokeStyle=shade(shirt,1.1);c.lineWidth=2;c.stroke();
      if((a.pattern as string)==='collar'){path([{x:-13,y:-3},{x:0,y:7},{x:-10,y:15},{x:-20,y:0}],shade(shirt,1.06));path([{x:12,y:-3},{x:1,y:7},{x:9,y:15},{x:19,y:0}],shade(shirt,1.02));}
      c.restore();
    }
    arm(p.arms[1]!,false);
    if(p.cup&&!onlyArm){
      const r=p.cup.rim;c.save();c.translate(r.x,r.y);c.strokeStyle=OUT;c.lineWidth=3;c.fillStyle='#e9dfc8';c.beginPath();c.roundRect(-11,0,22,23,3);c.fill();c.stroke();c.beginPath();c.ellipse(14,11,6,7,0,0,Math.PI*2);c.stroke();c.fillStyle='#78664f';c.fillRect(-8,1,16,3);c.fillStyle='#fff0d4';c.fillRect(-8,6,4,13);c.restore();hand(p.arms[1]!,false);
    }
    context.save();context.imageSmoothingEnabled=false;context.drawImage(this.canvas,origin.x,origin.y,this.canvas.width*unit,this.canvas.height*unit);context.restore();
  }
}
