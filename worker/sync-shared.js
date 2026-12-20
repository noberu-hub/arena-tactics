// Deterministic deltas: independent marker moves and slot/health edits merge.
const plain=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
function same(a,b){
 if(a===b)return true;if(a===null||b===null||typeof a!=='object'||typeof b!=='object'||Array.isArray(a)!==Array.isArray(b))return false;
 const ak=Object.keys(a),bk=Object.keys(b);return ak.length===bk.length&&ak.every(k=>Object.hasOwn(b,k)&&same(a[k],b[k]));
}
const cp=v=>JSON.parse(JSON.stringify(v));
const roster=['s1','s2','s3','s4','killer'];
const roots=['coalOrientation','coalClock','perkKiller','perkBuilds','killerLoadouts','survivorStates','saloonIntegrated','saloonLayout'];
const safeKey=k=>typeof k==='string'&&k.length<=128&&!['__proto__','prototype','constructor'].includes(k);
function fingerprint(s){
 let h=2166136261;const v=s.background||'';for(let i=0;i<v.length;i++)h=Math.imul(h^v.charCodeAt(i),16777619);
 return String(s.map)+'|'+String(s.saloonLayout||'')+'|'+(h>>>0).toString(16);
}
function diffValues(a,b,path,out){
 if(same(a,b))return;
 if(plain(a)&&plain(b)||Array.isArray(a)&&Array.isArray(b)&&a.length===b.length){
  for(const k of new Set([...Object.keys(a),...Object.keys(b)])){
   if(!Object.hasOwn(b,k))out.push({path:[...path,k],remove:true});
   else if(!Object.hasOwn(a,k))out.push({path:[...path,k],value:cp(b[k])});
   else diffValues(a[k],b[k],[...path,k],out);
  }return;
 }
 if(b===undefined)out.push({path,remove:true});else out.push({path,value:cp(b)});
}
function boardDelta(a,b){
 if(same(a,b))return null;
 if(fingerprint(a)!==fingerprint(b))return {replace:cp(b)};
 const p={board:fingerprint(a),add:[],remove:[],move:[],changes:[],lineAdd:[],lineRemove:[]};
 const before=new Map(a.objects.map(o=>[o.id,o])),after=new Map(b.objects.map(o=>[o.id,o]));
 for(const [id,o] of after){
  const prev=before.get(id);if(!prev)p.add.push(cp(o));
  else if(!same(prev,o)){
   const fields={};for(const k of ['x','y','progress'])if(!same(prev[k],o[k])&&o[k]!==undefined)fields[k]=o[k];
   if(Object.keys(fields).length)p.move.push({id,fields});
  }
 }
 for(const id of before.keys())if(!after.has(id))p.remove.push(id);
 for(const key of roots)diffValues(a[key],b[key],[key],p.changes);
 const aa=a.lines.map(x=>JSON.stringify(x)),bb=b.lines.map(x=>JSON.stringify(x));
 const old=aa.slice();for(let i=0;i<bb.length;i++){const j=old.indexOf(bb[i]);if(j<0)p.lineAdd.push(cp(b.lines[i]));else old.splice(j,1)}
 p.lineRemove=old;
 return p;
}
function applyBoardDelta(base,p){
 if(!p)return cp(base);
 if(Object.hasOwn(p,'replace'))return cp(p.replace);
 if(p.board!==fingerprint(base))return null;
 const s=cp(base);
 const removed=new Set(p.remove);s.objects=s.objects.filter(o=>!removed.has(o.id));
 for(const o of p.add){
  s.objects=s.objects.filter(v=>v.id!==o.id&&(!roster.includes(o.type)||v.type!==o.type));s.objects.push(cp(o));
 }
 for(const {id,fields} of p.move){const o=s.objects.find(x=>x.id===id);if(o)for(const key of ['x','y','progress'])if(Object.hasOwn(fields,key))o[key]=fields[key]}
 for(const str of p.lineRemove){const i=s.lines.findIndex(l=>JSON.stringify(l)===str);if(i>=0)s.lines.splice(i,1)}
 s.lines.push(...cp(p.lineAdd));
 for(const op of p.changes){
  if(!op.path.every(safeKey)||!roots.includes(op.path[0]))continue;
  let obj=s;for(const k of op.path.slice(0,-1)){if(!plain(obj[k])&&!Array.isArray(obj[k]))obj[k]={};obj=obj[k]}
  const last=op.path.at(-1);if(op.remove)delete obj[last];else obj[last]=cp(op.value);
 }
 return s;
}
