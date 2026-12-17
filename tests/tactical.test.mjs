import {test} from 'node:test';
import assert from 'node:assert/strict';
import {scopeProjection} from '../src/tactical.js';
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-8);
test('tactical display maps forward, side and altitude relative to current ship heading',()=>{
 const p={p:[10,20,30],yaw:0},front=scopeProjection([10,25,-330],p,400,300,180);
 near(front.x,400);near(front.y,210);assert.equal(front.vertical,5);
 const side=scopeProjection([370,20,30],p,400,300,180);near(side.x,490);near(side.y,300);
});
test('tactical display rotates with craft yaw but does not change world drift',()=>{
 const p={p:[0,0,0],yaw:Math.PI/2},front=scopeProjection([360,0,0],p,300,300,180);
 near(front.x,300);near(front.y,210);
 const side=scopeProjection([0,0,360],p,300,300,180);near(side.x,390);near(side.y,300);
});
test('off-scope objectives and known fixes are clipped to readable circle edge',()=>{
 const p={p:[0,0,0],yaw:0},v=scopeProjection([10000,700,-10000],p,300,200,180,720,true);
 near(Math.hypot(v.x-300,v.y-200),171);assert.equal(v.vertical,700);
 assert.ok(v.distance>180);
});
