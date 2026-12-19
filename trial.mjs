import {Range,H,v} from './sim.mjs'
export function play(seed=73,verbose=false){
 let r=new Range(3,seed),run=s=>{for(let i=0;i<s/H&&!r.end;i++)r.tick()}
 r.live=true;r.guard();r.lock(r.targets[0]);r.order('face',r.selected.tr.p);run(1)
 r.launch(null,2)
 for(let n=0;n<4;n++){run(1.1);if(r.targets[0].hp>0)r.shoot()}
 if(verbose)console.log('first',r.time,r.ship.hp,r.targets.map(e=>e.hp))
 r.lock(r.targets[1]);r.order('face',r.targets[1].tr.p);run(2);r.launch()
 for(let n=0;n<6;n++){run(1.15);if(r.targets[1].hp>0)r.shoot()}
 if(verbose)console.log('second',r.time,r.ship.hp,r.targets.map(e=>e.hp))
 r.lock(r.targets[2]);r.launch(r.pins[0]);run(2);r.launch(r.pins[0]);run(10)
 if(r.targets[0].hp>0){r.lock(r.targets[0]);r.order("face",r.selected.tr.p);r.sweep();run(2);for(let i=0;i<10&&r.targets[0].hp>0;i++){if(!r.ship.mount)r.fix("mount");r.shoot();run(1.4)}};run(7)
 if(verbose)console.log(r.ship.hp,r.targets.map(e=>e.hp),r.events.map(e=>e.time.toFixed(1)+' '+e.text))
 return r
}
if(process.argv[1]?.endsWith('trial.mjs'))console.log(play(73,true).end)
