let room=null,roomTimer=null,roomDue=0,roomApplying=false,roomPending=false;
function renderRoomConnection(){
 const button=$('roomButton');let message='共同編集',state='';
 if(room){
  const peers=presenceSession?.peers??0,down=room.syncFailed||presenceSession?.error;
  state=down?'error':peers?'online':'waiting';
  message=down?'共同編集・再接続中':peers?'共有中・'+(peers+1)+'人':'共有中・1人（待機）';
  button.title='ルーム末尾 '+room.code.slice(-6).toUpperCase()+'｜'+message;
  const suffix=room.code.slice(-6).toUpperCase();
  const info=down?'通信を再試行中：'+(room.syncFailed||presenceSession?.error):peers?'接続済み：'+(peers+1)+'人（自分を含む）｜ルーム '+suffix+'｜盤面・マウスを同期中':'入室済み：1人｜ルーム '+suffix+'｜フレンドの参加を待っています';
  if($('roomStatus').textContent!==info)$('roomStatus').textContent=info;
 }else button.title='招待リンクで共同編集';
 if(button.textContent!==message)button.textContent=message;
 button.dataset.state=state;
}
function showRoomStatus(msg){
 if(!room)$('roomStatus').textContent=msg;
 else if(msg)$('roomNotice').textContent=msg;
 $('roomCode').readOnly=!!room;
 if(room){$('roomCode').value=room.code;$('roomInvite').value=roomLink(room.code)}
 $('roomInvite').hidden=!room;$('roomInviteLabel').hidden=!room;$('roomCopyCode').hidden=!room;
 $('roomShare').hidden=!room;$('roomLeave').hidden=!room;$('roomCreate').disabled=!!room;$('roomJoin').disabled=!!room;
 renderRoomConnection();
}
function clearRoomTimer(){if(roomTimer!==null){clearTimeout(roomTimer);roomTimer=null;roomDue=0}}
function scheduleRoomSync(delay=600){
 if(!room||roomApplying||roomTimer!==null)return;
 roomDue=Date.now()+delay;roomTimer=setTimeout(()=>{roomTimer=null;roomDue=0;syncRoom()},delay);
}
function queueRoomSync(){
 if(!room||roomApplying||roomPending||drag)return;
 if(!same(room.base,scene)&&(roomTimer===null||roomDue>Date.now()+110)){clearRoomTimer();scheduleRoomSync(drag?150:45)}
}
async function roomFetch(path,options={}){
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),5500);
 try{
  const res=await fetch(path,{cache:'no-store',...options,signal:controller.signal,headers:{'content-type':'application/json',...(options.headers||{})}});
  let data;try{data=await res.json()}catch{throw Error('共有サーバーから応答がありません。')}
  if(!res.ok)throw Error(data.error||'共有サーバーに接続できません。');return data;
 }catch(e){if(e.name==='AbortError')throw Error('通信がタイムアウトしました。');throw e}
 finally{clearTimeout(timer)}
}
function adoptRoomScene(next){
 if(same(scene,next))return;
 roomApplying=true;
 try{
  if(fingerprint(scene)!==fingerprint(next)){
   apply(next);mode('select');
  }else{
   const oldDrag=drag?.old,dragged=drag&&scene.objects.find(o=>o.id===drag.id),oldKiller=scene.perkKiller;
   scene=clone(next);normalizePerks();normalizeSurvivors();
   if(!scene.objects.some(o=>o.id===selected))selected=null;
   if(drag&&!scene.objects.some(o=>o.id===drag.id))drag=null;
   if(drag&&dragged&&oldDrag){
    drag.old=snapshot();const old=oldDrag.objects.find(o=>o.id===drag.id),newOld=drag.old.objects.find(o=>o.id===drag.id);
    if(old&&newOld){newOld.x=old.x;newOld.y=old.y}
   }
   if(genDial){
    const before=genDial.old.objects.find(o=>o.id===genDial.id),current=scene.objects.find(o=>o.id===genDial.id);
    if(!current||!before)genDial=null;
    else{genDial.old=snapshot();genDial.old.objects.find(o=>o.id===genDial.id).progress=progressOf(before)}
   }
   if(oldKiller!==scene.perkKiller){closePerkPicker(false);$('map').value=scene.map}
  }
  // A stale full-scene undo must never overwrite a friend's changes.
  history=[];future=[];genEditBefore=null;draw();
 }finally{roomApplying=false}
}
async function syncRoom(){
 if(!room||roomPending)return;
 const session=room;roomPending=true;
 const sent=snapshot();
 // Let transient motion drive the friend's view; commit the final position
 // after release instead of writing the full room on every mouse move.
 const duringDrag=!!drag,commitDrag=duringDrag&&(presenceSession?.error||Date.now()-(session.lastDragCommit||0)>1050);
 if(drag&&!commitDrag&&fingerprint(session.base)===fingerprint(sent)){
  const before=session.base.objects.find(o=>o.id===drag.id),current=sent.objects.find(o=>o.id===drag.id);
  if(before&&current){current.x=before.x;current.y=before.y}
 }
 const patch=boardDelta(session.base,sent),headers={authorization:'Bearer '+session.code};let failed=false;
 try{
  const data=patch?await roomFetch('/api/room',{method:'POST',headers,body:JSON.stringify({patch})}):await roomFetch('/api/room?revision='+session.revision,{headers});
  if(room!==session)return;
  if(commitDrag&&patch)session.lastDragCommit=Date.now();
  if(data.state){
   const delta=boardDelta(sent,scene);
   const next=applyBoardDelta(data.state,delta)||data.state;
   session.base=clone(data.state);session.revision=data.revision;
   adoptRoomScene(next);
  }else session.revision=data.revision;
  session.syncFailed='';if(data.mapConflict)$('roomNotice').textContent='別PCでマップが変更されました。新しい盤面に同期しました。';renderRoomConnection();
 }catch(e){failed=true;if(room===session){session.syncFailed=e.message;renderRoomConnection()}}
 finally{roomPending=false;if(room===session)scheduleRoomSync(failed?650:drag||same(session.base,scene)?230:60);else if(room)scheduleRoomSync(220)}
}
function roomLink(code){return location.origin+'/join/'+code}
function parseInvite(value){
 const raw=String(value||'').trim();
 if(/^[a-f0-9]{32}$/i.test(raw))return raw.toLowerCase();
 const m=raw.match(/(?:\/join\/|[#?&]room=)([a-f0-9]{32})(?=$|[/?#&\s])/i);return m?m[1].toLowerCase():'';
}
function setRoomHash(code){if(typeof location==='undefined')return;try{historyBrowserReplace(code?'/join/'+code:'/')}catch{}}

function historyBrowserReplace(path){window.history.replaceState(null,'',path)}
function setRoomSession(code,data){
 clearRoomTimer();room={code,base:clone(data.state),revision:data.revision,lastDragCommit:Date.now(),syncFailed:''};
 roomApplying=true;try{apply(data.state);history=[];future=[];mode('select')}finally{roomApplying=false}
 $('roomCode').value=code;setRoomHash(code);newPresence(code);showRoomStatus('');$('roomNotice').textContent='';scheduleRoomSync(0);
 $('roomOverlay').hidden=true;
}
async function createRoom(){
 if(room)return;
 $('roomCreate').disabled=true;$('roomJoin').disabled=true;showRoomStatus('ルームを作成中…');$('roomCreate').disabled=true;$('roomJoin').disabled=true;
 try{const data=await roomFetch('/api/rooms',{method:'POST',body:JSON.stringify({state:snapshot()})});setRoomSession(data.code,data);$('roomOverlay').hidden=false;status('ルームを作成しました。共有リンクをフレンドへ送ってください。')}
 catch(e){showRoomStatus(e.message)}
}
async function joinRoom(code){
 if(room)return;
 code=parseInvite(code);if(!code){showRoomStatus('正しい招待リンクか32桁のルームコードを入力してください。');return}
 $('roomStatus').textContent='ルームに接続中…';$('roomCreate').disabled=true;$('roomJoin').disabled=true;
 try{const data=await roomFetch('/api/room',{headers:{authorization:'Bearer '+code}});setRoomSession(code,data);status('ルームに参加しました。')}
 catch(e){showRoomStatus(e.message);$('roomOverlay').hidden=false}
}
$('roomButton').onclick=()=>{$('roomOverlay').hidden=false;showRoomStatus(room?'':'ルームを作成するか、コードで参加できます。')};
$('roomClose').onclick=()=>{$('roomOverlay').hidden=true};
$('roomCreate').onclick=createRoom;$('roomJoin').onclick=()=>joinRoom($('roomCode').value);
$('roomCode').onkeydown=e=>{if(e.key==='Enter')joinRoom($('roomCode').value)};
async function copyRoomValue(value,field,message){
 try{await navigator.clipboard.writeText(value);$('roomNotice').textContent=message}
 catch{field.value=value;field.focus();field.select();$('roomNotice').textContent='選択した内容を Ctrl+C でコピーしてフレンドに送ってください。'}
}
$('roomShare').onclick=()=>{if(room)copyRoomValue(roomLink(room.code),$('roomInvite'),'招待リンクをコピーしました。フレンドに送ってください。')};
$('roomCopyCode').onclick=()=>{if(room)copyRoomValue(room.code,$('roomCode'),'ルームコードをコピーしました。フレンドは共同編集から参加できます。')};
$('roomInvite').onclick=()=>{$('roomInvite').select()};
$('roomLeave').onclick=()=>{const session=presenceSession;if(session)leavePresence(session);room=null;clearRoomTimer();stopPresence();draw();setRoomHash('');$('roomCode').value='';$('roomNotice').textContent='';showRoomStatus('ルームから退出しました。現在の盤面はこのPCに残ります。')};
if(typeof location!=='undefined'){
 const invitation=parseInvite(location.href);
 if(invitation){$('roomCode').value=invitation;$('roomOverlay').hidden=false;$('roomStatus').textContent='招待ルームに接続中…';setTimeout(()=>joinRoom(invitation),100)}
}
