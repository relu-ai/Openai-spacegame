// WebXR input mapping kept independent of the renderer for regression tests.
// Snap rotation, no headset-driven pitch/roll, and neutral re-arming after
// session visibility changes avoid unexpected motion on returning to the cockpit.
const clamp=(x,l=0,h=1)=>Math.max(l,Math.min(h,x));
export function axis(v=0){const sign=Math.sign(v),a=Math.abs(v);return a<.16?0:sign*clamp((a-.16)/.84);}
export const neutralInput=()=>({thrust:0,strafe:0,vertical:0,brake:0,yaw:0,pitch:0,radiators:false,ping:false,decoy:false,menuRight:false,menuLeft:false,recenter:false});
export class XRControls{
  constructor(){this.snapDegrees=30;this.reset();}
  reset(){this.armed=false;this.snapReady=false;this.buttons=new Map();this.handKey='';this.controllerCount=0;}
  edge(key,pressed){const prior=this.buttons.get(key)||false;this.buttons.set(key,!!pressed);return !!pressed&&!prior;}
  read(sources){
    const i=neutralInput(),pads=[];
    for(const source of sources||[]){
      const gp=source.gamepad,hand=source.handedness;if(!gp||!['left','right'].includes(hand))continue;const ax=gp.axes??[],buttons=gp.buttons??[];
      const x=axis(ax.length>=4?ax[2]:ax[0]),y=axis(ax.length>=4?ax[3]:ax[1]),trigger=clamp(buttons[0]?.value??0);
      pads.push({hand,x,y,trigger,buttons});
    }
    if(!pads.length){this.reset();return i;}
    const hands=[...new Set(pads.map(p=>p.hand))].sort();
    this.controllerCount=hands.length;
    const handKey=hands.join(',');
    // Reconnecting even one controller must never restore held thrust,
    // launch a decoy or trigger a menu action on a stale button state.
    if(this.handKey!==handKey){this.handKey=handKey;this.armed=false;this.snapReady=false;this.buttons.clear();}
    if(!this.armed){
      // Prime edge state; returning while a grip or face button is held never
      // accidentally launches a countermeasure or restarts a mission.
      for(const p of pads)for(const b of [1,4,5])this.buttons.set(p.hand+b,!!p.buttons[b]?.pressed);
      if(pads.every(p=>Math.abs(p.x)<.04&&Math.abs(p.y)<.04&&p.trigger<.08)){this.armed=true;this.snapReady=true;}
      return i;
    }
    for(const p of pads){
      const {hand,x,y,trigger,buttons}=p;
      if(hand==='right'){
        i.thrust=trigger;
        if(Math.abs(x)>.56&&this.snapReady){i.yaw=Math.sign(x)*this.snapDegrees*Math.PI/180;this.snapReady=false;}
        if(Math.abs(x)<.20)this.snapReady=true;
        i.ping=this.edge(hand+4,buttons[4]?.pressed);
        i.decoy=this.edge(hand+1,buttons[1]?.pressed);
        i.menuRight=this.edge(hand+5,buttons[5]?.pressed);
      }else if(hand==='left'){
        i.strafe=x;i.vertical=-y;i.brake=trigger;
        i.radiators=this.edge(hand+4,buttons[4]?.pressed);
        i.menuLeft=this.edge(hand+5,buttons[5]?.pressed);
        i.recenter=this.edge(hand+1,buttons[1]?.pressed);
      }
    }
    return i;
  }
}
