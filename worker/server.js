const LIMIT=950000;
const maps=new Set(['coal','suffocation','bloodlodge','azarov','wreckers','wretched','ormond','desert','saloon180','blank']);
const types=new Set([...roster,'gen','hook','pallet','window','wall','totem','gate','hatch','chest']);
const validPoint=o=>Number.isFinite(o.x)&&Number.isFinite(o.y)&&o.x>=0&&o.y>=0&&o.x<=5000&&o.y<=5000;
const safeTree=(v,d=0)=>d<15&&(v===null||typeof v==='string'&&v.length<LIMIT||typeof v==='boolean'||typeof v==='number'&&Number.isFinite(v)||Array.isArray(v)&&v.length<=30000&&v.every(x=>safeTree(x,d+1))||plain(v)&&Object.keys(v).length<=150&&Object.keys(v).every(k=>safeKey(k)&&safeTree(v[k],d+1)));
function validScene(s){
 try{
 if(!plain(s)||!maps.has(s.map)||!Array.isArray(s.objects)||s.objects.length>300||!Array.isArray(s.lines)||s.lines.length>500||JSON.stringify(s).length>LIMIT||!safeTree(s))return false;
 if(s.background!==null&&s.background!==undefined&&!(typeof s.background==='string'&&/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(s.background)))return false;
 if(!s.objects.every(o=>plain(o)&&typeof o.id==='string'&&o.id.length<=100&&types.has(o.type)&&validPoint(o)&&(o.progress===undefined||Number.isFinite(o.progress)&&o.progress>=0&&o.progress<=100)))return false;
 if(new Set(s.objects.map(o=>o.id)).size!==s.objects.length)return false;
 const clockBounds={coal:[740,900],suffocation:[1000,660],bloodlodge:[1000,906],azarov:[1000,709],wreckers:[1000,803],wretched:[933,1000],ormond:[981,1000],desert:[1000,960],saloon180:[1350,980],blank:[900,740]};
 const bounds=clockBounds[s.map];
 if(s.coalClock!==undefined&&(!plain(s.coalClock)||Object.entries(s.coalClock).some(([k,v])=>!/^(?:[1-9]|1[0-2])$/.test(k)||!plain(v)||!validPoint(v)||v.x>bounds[0]||v.y>bounds[1])))return false;
 if(!s.lines.every(l=>plain(l)&&['pen','arrow'].includes(l.type)&&/^#[0-9a-fA-F]{6}$|^#[0-9a-fA-F]{3}$/.test(l.color)&&Number.isFinite(l.width)&&l.width>0&&l.width<=20&&Array.isArray(l.points)&&l.points.length<=30000&&l.points.every(validPoint)))return false;
 return true;
 }catch{return false}
}
function validPatch(p){
 return plain(p)&&safeTree(p)&&(Object.hasOwn(p,'replace')?validScene(p.replace):
 typeof p.board==='string'&&['add','remove','move','changes','lineAdd','lineRemove'].every(k=>Array.isArray(p[k])&&p[k].length<=1000)&&p.changes.every(op=>plain(op)&&Array.isArray(op.path)&&op.path.length>0&&op.path.length<=9&&op.path.every(safeKey)&&roots.includes(op.path[0])&&(op.remove===true||Object.hasOwn(op,'value')))&&p.move.every(op=>plain(op)&&typeof op.id==='string'&&plain(op.fields)&&Object.keys(op.fields).every(k=>['x','y','progress'].includes(k))));
}
const json=(x,status=200)=>new Response(JSON.stringify(x),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store','referrer-policy':'no-referrer','x-content-type-options':'nosniff'}});
const keyOf=async code=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(code))),b=>b.toString(16).padStart(2,'0')).join('');
const genCode=()=>Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,'0')).join('');
async function body(req){
 if(Number(req.headers.get('content-length')||0)>LIMIT*2)throw Error('too large');
 const raw=await req.text();if(raw.length>LIMIT*2)throw Error('too large');return JSON.parse(raw);
}
async function getRoom(db,id){return db.prepare('SELECT revision,state FROM arena_rooms WHERE id=?').bind(id).first()}
// Dedicated key namespace: room and presence routes cannot resolve a plan code.
async function servePlan(req,db){
 const code=(req.headers.get('authorization')||'').replace(/^Bearer /,'');
 const paired=/^[A-Z2-9]{16}$/.test(code);
 if(!paired&&!/^[A-Z2-9]{24}$/.test(code))return json({error:'共有用の合言葉を確認してください。'},400);
 let title='';
 if(paired){
  try{title=decodeURIComponent(req.headers.get('x-plan-name')||'').trim().normalize('NFC')}catch{}
  if(!title||title.length>80)return json({error:'作戦名を入力してください。'},400);
 }
 const id=(paired?'named:':'plan:')+await keyOf(code);
 const missing=()=>json({error:'作戦名・合言葉が違うか、共有が解除されています。'},404);
 const row=await getRoom(db,id),saved=row&&JSON.parse(row.state);
 if(row&&(saved.revoked||paired&&saved.name.trim().normalize('NFC')!==title))return missing();
 if(req.method==='GET'){
  if(!row)return missing();
  const {name,state,access}=saved;
  return json({name,state,access,revision:row.revision});
 }
 if(req.method!=='POST')return json({error:'操作できません。'},405);
 const {action,owner,access,name,state,revision}=await body(req);
 const ownerHash=typeof owner==='string'&&/^[a-f0-9]{64}$/.test(owner)?await keyOf(owner):null;
 const denied=()=>json({error:'この操作は許可されていません。'},403);
 const conflict=()=>json({error:'別の人が更新しました。必要なら自分用に保存し、共有版を開き直してください。'},409);
 const validAccess=['view','edit'].includes(access);
 if(action==='create'){
  if(!ownerHash||!validAccess||typeof name!=='string'||paired&&name.trim().normalize('NFC')!==title||!name.trim()||name.length>80||!validScene(state))return json({error:'作戦名、写真サイズ、駒の数を確認してください。'},400);
  if(row)return conflict();
  await db.prepare('INSERT INTO arena_rooms(id,revision,state,updated_at) VALUES(?,0,?,?)').bind(id,JSON.stringify({ownerHash,name,state,access}),Date.now()).run();
  return json({revision:0},201);
 }
 if(!row)return missing();
 if(action==='update'){
  if(saved.access!=='edit')return denied();
  if(revision!==row.revision)return conflict();
  if(!validScene(state))return json({error:'盤面の形式やサイズを確認してください。'},400);
  saved.state=state;
 }else{
  if(!ownerHash||ownerHash!==saved.ownerHash)return denied();
  if(action==='revoke'){
   await db.prepare('UPDATE arena_rooms SET state=?,revision=revision+1,updated_at=? WHERE id=?').bind(JSON.stringify({revoked:true}),Date.now(),id).run();
   return json({removed:true});
  }
  if(action!=='permission'||!validAccess)return denied();
  saved.access=access;
 }
 const res=await db.prepare('UPDATE arena_rooms SET revision=revision+1,state=?,updated_at=? WHERE id=? AND revision=?').bind(JSON.stringify(saved),Date.now(),id,row.revision).run();
 return res.meta?.changes===1?json({revision:row.revision+1}):conflict();
}
async function serve(request,env){
 const url=new URL(request.url),path=url.pathname,method=request.method;
 if(path==='/'||/^\/join\/[a-f0-9]{32}\/?$/i.test(path))return new Response(page,{headers:{'content-type':'text/html; charset=utf-8','cache-control':'no-cache','referrer-policy':'no-referrer','x-content-type-options':'nosniff'}});
 if(!path.startsWith('/api/'))return new Response('Not found',{status:404});
 if(request.headers.get('origin')&&request.headers.get('origin')!==url.origin)return json({error:'別サイトからの操作はできません。'},403);
 try{
  if(path==='/api/plan')return await servePlan(request,env.DB);
  if(path==='/api/rooms'&&method==='POST'){
   const {state}=await body(request);if(!validScene(state))return json({error:'盤面の形式、画像サイズ、またはアイテム数が共有上限を超えています。'},400);
   const code=genCode(),id=await keyOf(code);
   await env.DB.prepare('INSERT INTO arena_rooms(id,revision,state,updated_at) VALUES(?,0,?,?)').bind(id,JSON.stringify(state),Date.now()).run();
   return json({code,revision:0,state},201);
  }
  const code=(request.headers.get('authorization')||'').replace(/^Bearer /,'').toLowerCase();
  if(!/^[a-f0-9]{32}$/.test(code))return json({error:'ルームコードを確認してください。'},401);
  const id=await keyOf(code);
  if(path==='/api/presence'&&(method==='POST'||method==='GET'||method==='DELETE')){
   // Short-lived motion only: no room-code or cursor data is exposed without the invite.
   const client=url.searchParams.get('client')||'';
   if(!/^[a-f0-9]{32}$/.test(client))return json({error:'接続IDが不正です。'},400);
   const now=Date.now();
   const peerQuery=()=>env.DB.prepare('SELECT p.client_id,p.state,p.updated_at FROM arena_rooms r LEFT JOIN arena_presence p ON r.id=p.room_id AND p.updated_at>=? AND p.client_id<>? WHERE r.id=? ORDER BY p.updated_at DESC LIMIT 16').bind(now-5000,client,id);
   let rows;
   if(method==='DELETE'){const roomRow=await env.DB.prepare('SELECT id FROM arena_rooms WHERE id=?').bind(id).first();if(!roomRow)return json({error:'ルームが見つかりません。'},404);await env.DB.prepare('DELETE FROM arena_presence WHERE room_id=? AND client_id=?').bind(id,client).run();return json({ok:true})}
   if(method==='POST'){
    const p=await body(request);
    const pos=v=>v===null||plain(v)&&validPoint(v),d=p?.drag;
    if(!plain(p)||typeof p.board!=='string'||p.board.length>100||!pos(p.cursor)||!(d===null||plain(d)&&validPoint(d)&&typeof d.id==='string'&&d.id.length<=100&&typeof d.moving==='boolean')||!Number.isSafeInteger(p.seq)||p.seq<0)return json({error:'位置情報が不正です。'},400);
    const cleanPath=v=>Array.isArray(v)?v.slice(-24).filter(q=>plain(q)&&validPoint(q)&&Number.isSafeInteger(q.t)&&q.t>=0).map(q=>({x:q.x,y:q.y,t:q.t})):[];
    const state={board:p.board,cursor:p.cursor,cursorPath:cleanPath(p.cursorPath),drag:d?{id:d.id,x:d.x,y:d.y,moving:d.moving,path:cleanPath(d.path)}:null,seq:p.seq};
    const write=env.DB.prepare('INSERT INTO arena_presence(room_id,client_id,state,updated_at) SELECT id,?,?,? FROM arena_rooms WHERE id=? ON CONFLICT(room_id,client_id) DO UPDATE SET state=excluded.state,updated_at=excluded.updated_at').bind(client,JSON.stringify(state),now,id);
    if(typeof env.DB.batch==='function'){const results=await env.DB.batch([write,peerQuery()]);rows=results[1]}else{await write.run();rows=await peerQuery().all()}
    // Clean old transient entries periodically, never remove saved boards.
    if(p.seq%40===1&&rows?.results?.length)await env.DB.prepare('DELETE FROM arena_presence WHERE room_id=? AND updated_at<?').bind(id,now-15000).run();
   }
   rows??=await peerQuery().all();if(!rows.results.length)return json({error:'ルームが見つかりません。'},404);
   return json({peers:rows.results.filter(row=>row.client_id!==null).map(row=>({id:row.client_id,age:Math.max(0,now-row.updated_at),...JSON.parse(row.state)}))});
  }
  if(path==='/api/room'&&method==='GET'){
   const row=await getRoom(env.DB,id);if(!row)return json({error:'ルームが見つかりません。'},404);
   if(url.searchParams.has('revision')&&Number(url.searchParams.get('revision'))===row.revision)return json({revision:row.revision});
   return json({revision:row.revision,state:JSON.parse(row.state)});
  }
  if(path==='/api/room'&&method==='POST'){
   const {patch}=await body(request);if(!validPatch(patch))return json({error:'盤面の変更内容が不正です。'},400);
   for(let attempt=0;attempt<6;attempt++){
    const row=await getRoom(env.DB,id);if(!row)return json({error:'ルームが見つかりません。'},404);
    const base=JSON.parse(row.state),next=applyBoardDelta(base,patch);
    if(!next)return json({revision:row.revision,state:base,mapConflict:true});
    if(!validScene(next))return json({error:'盤面が共有上限を超えています。'},400);
    if(same(base,next))return json({revision:row.revision,state:base});
    const res=await env.DB.prepare('UPDATE arena_rooms SET revision=revision+1,state=?,updated_at=? WHERE id=? AND revision=?').bind(JSON.stringify(next),Date.now(),id,row.revision).run();
    if(res.meta?.changes===1)return json({revision:row.revision+1,state:next});
   }
   return json({error:'同時更新が多いため再試行します。'},409);
  }
  return json({error:'Not found'},404);
 }catch{return json({error:'共有サーバーに接続できませんでした。時間をおいて再試行してください。'},500)}
}
export default {fetch:serve};
