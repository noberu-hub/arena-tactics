// Transient peer motion is separate from the durable board. The local pointer
// stays immediate; peers receive sampled motion and interpolate between points.
let presenceTimer=null,presenceSession=null,presenceCursor=null,presenceEnd=null,presenceFrame=0,lastPresencePaint=0;
const peerTracks=new Map(),remoteDisplay=new Map();
let cursorPath=[],dragPath=[],dragPathId=null;
let presenceBoardCache=null;
function presenceFingerprint(){
 const {map,saloonLayout,background}=scene;
 if(!presenceBoardCache||presenceBoardCache.map!==map||presenceBoardCache.saloonLayout!==saloonLayout||presenceBoardCache.background!==background)presenceBoardCache={map,saloonLayout,background,key:fingerprint(scene)};
 return presenceBoardCache.key;
}
function recordPoint(path,x,y){const last=path.at(-1);if(!last||Math.hypot(x-last.x,y-last.y)>1){path.push({x,y,t:Math.round(performance.now())});if(path.length>24)path.splice(0,path.length-24)}}
const peerColors=['#ff9263','#70e3cc','#e9a0ff','#ffdf72','#7fbaff','#ff7aa5'];
function visualObject(o){
 if(drag?.id===o.id)return o;
 const p=remoteDisplay.get(o.id);return p?{...o,x:p.x,y:p.y}:o;
}
function noteDragEnd(o){if(!room)return;recordPoint(dragPath,o.x,o.y);presenceEnd={id:o.id,x:o.x,y:o.y,path:dragPath.slice(),moving:false,until:Date.now()+650};wakePresence()}
function motionPoint(e){
 const r=c.getBoundingClientRect();
 return {x:Math.max(0,Math.min(logicalW,(e.clientX-r.left)*logicalW/r.width)),y:Math.max(0,Math.min(logicalH,(e.clientY-r.top)*logicalH/r.height))};
}
function trackPointer(e){if(!room)return;presenceCursor=motionPoint(e);recordPoint(cursorPath,presenceCursor.x,presenceCursor.y);if(drag){if(dragPathId!==drag.id){dragPath=[];dragPathId=drag.id}const o=scene.objects.find(o=>o.id===drag.id);if(o)recordPoint(dragPath,o.x,o.y)}wakePresence()}
c.addEventListener('pointermove',trackPointer);
c.addEventListener('pointerdown',trackPointer);
c.addEventListener('pointerup',trackPointer);
c.addEventListener('pointerleave',()=>{if(!drag){presenceCursor=null;cursorPath=[];wakePresence()}});
window.addEventListener('blur',()=>{presenceCursor=null;cursorPath=[];wakePresence()});
function newPresence(code){
 stopPresence();
 const id=Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,'0')).join('');
 presenceSession={code,id,seq:0,lastSent:0,lastSignature:'',pending:false,due:0,peers:0};
 schedulePresence(0);
}
function leavePresence(session){fetch('/api/presence?client='+session.id,{method:'DELETE',headers:{authorization:'Bearer '+session.code},keepalive:true}).catch(()=>{})}
function stopPresence(){
 if(presenceTimer!==null){clearTimeout(presenceTimer);presenceTimer=null}
 presenceSession=null;presenceCursor=null;presenceEnd=null;cursorPath=[];dragPath=[];dragPathId=null;
 for(const t of peerTracks.values())t.el.remove();
 peerTracks.clear();remoteDisplay.clear();
 if(presenceFrame&&typeof cancelAnimationFrame==='function')cancelAnimationFrame(presenceFrame);
 presenceFrame=0;
}
function schedulePresence(delay){
 const session=presenceSession;if(!session||presenceTimer!==null||session.pending)return;
 session.due=Date.now()+delay;
 presenceTimer=setTimeout(()=>{presenceTimer=null;pollPresence()},delay);
}
function wakePresence(){
 const session=presenceSession;if(!session||session.pending)return;
 const delay=Math.max(0,45-(Date.now()-session.lastSent));
 if(presenceTimer!==null&&session.due>Date.now()+delay+12){clearTimeout(presenceTimer);presenceTimer=null}
 schedulePresence(delay);
}
async function pollPresence(){
 const session=presenceSession;if(!session||session.pending)return;session.pending=true;const started=Date.now();
 const dragged=drag&&scene.objects.find(o=>o.id===drag.id);
 if(dragged){if(dragPathId!==dragged.id){dragPath=[];dragPathId=dragged.id}recordPoint(dragPath,dragged.x,dragged.y)}
 const motion=dragged?{id:dragged.id,x:dragged.x,y:dragged.y,path:dragPath.slice(),moving:true}:presenceEnd&&presenceEnd.until>Date.now()?{id:presenceEnd.id,x:presenceEnd.x,y:presenceEnd.y,path:presenceEnd.path,moving:false}:null;
 const board=presenceFingerprint(),sample={board,cursor:presenceCursor,cursorPath:cursorPath.filter(p=>performance.now()-p.t<550),drag:motion},signature=JSON.stringify(sample);
 const changed=signature!==session.lastSignature||Date.now()-session.lastSent>1800;
 const headers={authorization:'Bearer '+session.code};
 let failed=false;
 try{
  if(changed){session.lastSent=Date.now();sample.seq=++session.seq}
  const data=await roomFetch('/api/presence?client='+session.id,changed?{method:'POST',headers,body:JSON.stringify(sample)}:{headers});
  if(presenceSession!==session)return;
  if(changed)session.lastSignature=signature;
  session.peers=data.peers.length;session.error='';receivePeers(data.peers);renderRoomConnection();
 }catch(e){failed=true;session.lastSignature='';session.error=e.message;renderRoomConnection()}
 finally{
  session.pending=false;
  if(presenceSession===session)schedulePresence(failed?650:Math.max(8,(drag||session.peers?60:450)-(Date.now()-started)));
 }
}
function peerColor(id){let n=0;for(const ch of id)n=(n*31+ch.charCodeAt(0))>>>0;return peerColors[n%peerColors.length]}
// Match the interpolation window to observed packet intervals instead of
// racing to each position in a fixed 85 ms and then waiting for the next packet.
// Use the actual intermediate samples but weight segments by distance, so
// duplicated endpoints or uneven mouse sampling cannot cause a visible pause.
function updateTween(prev,target,now,initial,path=[]){
 if(!target)return null;
 const latest=path.at(-1)?.t??prev?.lastT??-1;
 const fresh=path.filter(p=>Number.isFinite(p.t)&&(prev?p.t>(prev.lastT??-1):p.t>=latest-130)).slice(-12);
 if(prev&&Math.hypot(target.x-prev.to.x,target.y-prev.to.y)<.01&&!fresh.some(p=>Math.hypot(p.x-target.x,p.y-target.y)>1))return {...prev,lastT:Math.max(latest,prev.lastT??-1)};
 const elapsed=prev?.receivedAt===undefined?0:now-prev.receivedAt;
 const measured=elapsed>0&&elapsed<450?Math.max(55,Math.min(220,elapsed)):95;
 const interval=elapsed>0&&elapsed<450?((prev?.interval??95)*.50+measured*.50):95;
 const duration=Math.max(95,Math.min(235,Math.max(interval,measured)+23));
 const from=prev?sampleTween(prev,now):initial||fresh[0]||target;
 const points=[{x:from.x,y:from.y}];
 for(const p of [...fresh,target]){
  const last=points.at(-1);if(Math.hypot(p.x-last.x,p.y-last.y)>.01)points.push({x:p.x,y:p.y});
 }
 if(points.length===1)points.push({x:target.x,y:target.y});
 const lengths=[0];for(let i=1;i<points.length;i++)lengths.push(lengths.at(-1)+Math.hypot(points[i].x-points[i-1].x,points[i].y-points[i-1].y));
 return {from:points[0],to:{x:target.x,y:target.y},start:now,end:now+duration,points,lengths,interval,receivedAt:now,lastT:Math.max(latest,prev?.lastT??-1)};
}
function sampleTween(t,now){
 const f=Math.max(0,Math.min(1,(now-t.start)/(t.end-t.start||1)));
 if(f===1)return {x:t.to.x,y:t.to.y};
 if(t.points&&t.lengths){
  const distance=f*t.lengths.at(-1);let i=1;
  while(i<t.lengths.length-1&&t.lengths[i]<distance)i++;
  const a=t.points[i-1],b=t.points[i],u=(distance-t.lengths[i-1])/(t.lengths[i]-t.lengths[i-1]||1);
  return {x:a.x+(b.x-a.x)*u,y:a.y+(b.y-a.y)*u};
 }
 // Old/simple tweens used by existing callers and tests.
 const points=[t.from,...(t.waypoints||[]),t.to],n=points.length-1,k=Math.min(n-1,Math.floor(f*n)),u=f*n-k,a=points[k],b=points[k+1];
 return {x:a.x+(b.x-a.x)*u,y:a.y+(b.y-a.y)*u};
}
// A lightweight, time-based filter only for the remote visual coordinates.
// It softens velocity changes without drawing any trails or writing the
// interpolated position back into the actual shared scene.
function smoothPeerPoint(prev,target,now){
 if(!prev||!Number.isFinite(prev.at)||now-prev.at>350)return {x:target.x,y:target.y,at:now};
 const dx=target.x-prev.x,dy=target.y-prev.y,d=Math.hypot(dx,dy);
 if(d<.25)return {x:target.x,y:target.y,at:now};
 const dt=Math.max(0,Math.min(45,now-prev.at));
 const tau=18-Math.min(8,d/10),a=1-Math.exp(-dt/tau);
 return {x:prev.x+dx*a,y:prev.y+dy*a,at:now};
}
function receivePeers(peers){
 const now=performance.now(),board=presenceFingerprint(),ids=new Set();
 for(const p of peers){
  if(p.board!==board)continue;ids.add(p.id);
  let t=peerTracks.get(p.id);
  if(!t){
   const el=document.createElement('div');el.className='remote-cursor';el.style.setProperty('--peer-color',peerColor(p.id));const tag=document.createElement('span');tag.textContent='フレンド';el.append(tag);$('presenceLayer').append(el);
   t={el,tag,seq:-1,board,cursor:null,drag:null};peerTracks.set(p.id,t);
  }
  t.seen=now-p.age;
  if(t.seq===p.seq)continue;t.seq=p.seq;
  const oldCursor=t.cursor;t.cursor=updateTween(t.cursor,p.cursor,now,null,p.cursorPath||[]);
  if(t.cursor&&(!oldCursor||t.cursor.start!==oldCursor.start))t.motionUntil=now+650;
  if(p.drag){
   const o=scene.objects.find(o=>o.id===p.drag.id),old=t.drag?.id===p.drag.id?t.drag.tween:null;
   t.drag={id:p.drag.id,moving:p.drag.moving,tween:updateTween(old,p.drag,now,o,p.drag.path||[]),visual:t.drag?.id===p.drag.id?t.drag.visual:null,expires:now+(p.drag.moving?2800:1000)};
  }else if(t.drag&&t.drag.moving){t.drag.moving=false;t.drag.expires=now+500}
  t.tag.textContent=p.drag?.moving?'フレンド・移動中':'フレンド';
 }
 for(const [id,t] of peerTracks){if(!ids.has(id)){t.el.remove();peerTracks.delete(id)}}
 if(!presenceFrame)presenceFrame=requestAnimationFrame(paintPresence);
}
function paintPresence(now){
 presenceFrame=0;
 if(!presenceSession)return;
 const r=c.getBoundingClientRect(),board=presenceFingerprint(),next=new Map();
 let animating=false;
 
 for(const [id,t] of peerTracks){
  if(t.board!==board||now-t.seen>5000){t.el.remove();peerTracks.delete(id);continue}
  if(t.cursor){const target=sampleTween(t.cursor,now),p=t.cursorVisual=smoothPeerPoint(t.cursorVisual,target,now);t.el.hidden=false;t.el.style.transform='translate3d('+p.x*r.width/logicalW+'px,'+p.y*r.height/logicalH+'px,0)';animating ||= now<t.cursor.end||now<(t.motionUntil||0)||Math.hypot(target.x-p.x,target.y-p.y)>.25}
  else{t.el.hidden=true;t.cursorVisual=null}
  if(t.drag&&now<t.drag.expires&&drag?.id!==t.drag.id){
   const o=scene.objects.find(o=>o.id===t.drag.id);
   if(o){
    const tween=t.drag.tween,target=sampleTween(tween,now),p=t.drag.visual=smoothPeerPoint(t.drag.visual,target,now);
    const done=!t.drag.moving&&now>=tween.end&&Math.hypot(target.x-p.x,target.y-p.y)<.25&&Math.hypot(o.x-p.x,o.y-p.y)<1.5;
    if(!done){next.set(o.id,{x:p.x,y:p.y});animating ||= now<tween.end||!t.drag.moving||Math.hypot(target.x-p.x,target.y-p.y)>.25}
    else t.drag=null;
   }
  }else t.drag=null;
 }
 if(now-lastPresencePaint>=15){
  let changed=remoteDisplay.size!==next.size;
  for(const [id,p] of next){const prev=remoteDisplay.get(id);if(!prev||Math.hypot(p.x-prev.x,p.y-prev.y)>.15)changed=true}
  if(changed){remoteDisplay.clear();for(const [id,p] of next)remoteDisplay.set(id,p);draw(true,true)}
  lastPresencePaint=now;
 }else animating=true;
 if(animating)presenceFrame=requestAnimationFrame(paintPresence);
}
