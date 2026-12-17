const fs=require('fs'),vm=require('vm'),assert=require('assert/strict');
const src=fs.readFileSync('worker/presence.js','utf8');
const f=vm.runInNewContext(src.slice(src.indexOf('function updateTween'),src.indexOf('function receivePeers'))+'\n({updateTween,sampleTween,smoothPeerPoint})');
const {updateTween,sampleTween,smoothPeerPoint}=f;
let old={from:{x:0,y:0},to:{x:0,y:0},start:0,end:0,lastT:0,receivedAt:0,interval:95};
let t=updateTween(old,{x:100,y:0},120,null,[{x:20,y:0,t:10},{x:80,y:0,t:80},{x:100,y:0,t:100}]);
assert(t.end-t.start>=120);
let prev=sampleTween(t,120).x;
for(let now=136;now<=240;now+=16){const p=sampleTween(t,now).x;assert(p>prev,'constant forward motion without a gap');prev=p}
let u=updateTween(t,{x:200,y:0},240,null,[{x:100,y:0,t:100},{x:150,y:0,t:150},{x:200,y:0,t:200}]);
assert.equal(sampleTween(u,240).x,sampleTween(t,240).x,'no jump at packet boundaries');
assert.equal(u.points.length,3,'duplicate endpoints and old samples are excluded');
for(let now=256;now<=350;now+=16)assert(sampleTween(u,now).x>sampleTween(u,now-16).x);
assert.equal(sampleTween(u,u.end).x,200);
let heartbeat=updateTween(u,{x:200,y:0},360,null,[{x:200,y:0,t:200}]);
assert.equal(heartbeat.start,u.start,'heartbeat does not restart animation');
let corner=updateTween(u,{x:200,y:100},400,null,[{x:200,y:20,t:300},{x:200,y:100,t:400}]);
assert.equal(sampleTween(corner,corner.end).y,100);
let visual=smoothPeerPoint(null,{x:0,y:0},0);
visual=smoothPeerPoint(visual,{x:60,y:0},16);
assert(visual.x>0&&visual.x<60,'frame smoothing reduces abrupt movement');
for(let now=32;now<=200;now+=16){const before=visual.x;visual=smoothPeerPoint(visual,{x:60,y:0},now);assert(visual.x>=before&&visual.x<=60,'filter converges without overshooting')}
assert.equal(visual.x,60,'settles to exact cursor position');
assert(!src.includes('presenceTrail')&&!src.includes('t.trailTick'),'no visible motion trail');
console.log('PASS: adaptive packet pacing, continuous interpolation, no jumps, no duplicated endpoints, heartbeat stability, no cursor trail.');
