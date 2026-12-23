const fs=require('fs'),vm=require('vm'),assert=require('assert');
const html=fs.readFileSync('worker/page.html','utf8');
class Element{
 constructor(id=''){this.id=id;this.width=900;this.height=740;this.parentElement={classList:{toggle(){}},style:{setProperty(){}}};this.textContent='';this.value='';this.style={};this.dataset={};this.options=[];this.children=[];this.listeners={};this.classList={toggle(){},add(){},remove(){}};this.disabled=false;}
 setAttribute(){} append(...o){this.children.push(...o)} replaceChildren(...children){this.options=children;this.children=children} addEventListener(e,fn){const before=this.listeners[e];this.listeners[e]=before?(...a)=>{before(...a);fn(...a)}:fn}
 showModal(){this.open=true} close(){this.open=false;this.listeners.close?.()} click(){this.onclick?.()} focus(){document.activeElement=this} setPointerCapture(){} getBoundingClientRect(){return{left:0,top:0,width:this.width,height:this.height}}
 getContext(){return ctx} toBlob(cb){cb({})}
}
const frames=[],imageDraws=[];let mat=[1,0,0,1,0,0],stack=[];
const ctx=new Proxy({
  measureText:t=>({width:t.length*8}),drawImage:(...args)=>imageDraws.push(args),
  save:()=>stack.push([...mat]),restore:()=>{mat=stack.pop()},
  translate:(x,y)=>{const [a,b,c,d,e,f]=mat;mat=[a,b,c,d,e+a*x+c*y,f+b*x+d*y]},
  rotate:r=>{const [a,b,c,d,e,f]=mat,k=Math.cos(r),l=Math.sin(r);mat=[a*k+c*l,b*k+d*l,c*k-a*l,d*k-b*l,e,f]},
  fillText:(text,x,y)=>{const [a,b,c,d,e,f]=mat;frames.push({text,x:a*x+c*y+e,y:b*x+d*y+f,angle:Math.atan2(b,a)})}
},{get(o,k){return k in o?o[k]:()=>{}}});
const elements={};for(const m of html.matchAll(/id="([^"]+)"/g))elements[m[1]]=new Element(m[1]);
const progresses=[0,25,50,75,99,100].map(value=>Object.assign(new Element(),{dataset:{progress:String(value)}}));
const tools=['select','pen','arrow','erase'].map(tool=>Object.assign(new Element(),{dataset:{tool}}));
const document={activeElement:null,querySelectorAll:q=>q==='[data-progress]'?progresses:q==='[data-tool]'?tools:[],getElementById:id=>elements[id],createElement:()=>new Element()};
const store={};const context=vm.createContext({document,window:{addEventListener(){}},localStorage:{setItem:(k,v)=>store[k]=v,getItem:k=>store[k]},Option:class{constructor(text,value){this.text=text;this.value=value}},Image:class{constructor(){this.complete=true;this.naturalWidth=1000}set src(s){this.data=s}},Math,Date,JSON,Number,performance,console,URL:{createObjectURL:()=>'',revokeObjectURL(){}},setTimeout:f=>f(),confirm:()=>true});
vm.runInContext(html.match(/<script>([\s\S]*?)<\/script>/)[1],context);
const evaluate=s=>vm.runInContext(s,context),get=id=>elements[id];

const board=get('board'),ev=(x,y)=>({button:0,clientX:x,clientY:y,pointerId:1,shiftKey:false,preventDefault(){}});
get('map').value='blank';get('map').onchange();board.getBoundingClientRect=()=>({left:0,top:0,width:900,height:740});
const minis=get('survivorLayer').children;assert.equal(minis.length,4);assert(minis.every(x=>x.hidden));
get('players').children[0].click();board.listeners.pointerdown(ev(170,180));board.listeners.pointerup(ev(170,180));
assert(!minis[0].hidden);assert(minis[1].hidden);
const m=minis[0],health=m.children[0],menu=m.children[1],g=m.children[2],hook=g.children[0],meter=g.children[1];
assert.equal(health.textContent,'▽');assert(menu.hidden);health.onclick();assert(!menu.hidden);menu.children[1].onclick();assert(menu.hidden);
assert.equal(evaluate('scene.survivorStates.s1.health'),'injured');
assert(g.hidden);m.children[3].onclick();assert(!g.hidden);assert(meter.hidden);m.children[3].onclick();assert(g.hidden);m.children[3].onclick();assert(!g.hidden);assert.equal(hook.children.length,3);hook.onchange({target:{value:'1'}});assert(!meter.hidden);assert.equal(evaluate('scene.survivorStates.s1.hookRemaining'),100);assert.equal(Number(meter.value),100);meter.oninput({target:{value:43}});meter.onchange();
assert.equal(evaluate('scene.survivorStates.s1.hookRemaining'),43);hook.onchange({target:{value:'2'}});assert.equal(evaluate('scene.survivorStates.s1.hookRemaining'),100);assert.equal(Number(meter.value),100);hook.onchange({target:{value:'1'}});assert.equal(evaluate('scene.survivorStates.s1.hookRemaining'),100);meter.oninput({target:{value:43}});meter.onchange();
assert(!g.hidden);m.children[3].onclick();assert(g.hidden);m.children[3].onclick();assert(!g.hidden);assert.equal(evaluate('scene.survivorStates.s1.hookRemaining'),43);assert.equal(g.className,'survivor-mini-gauge');assert(g.style.top.endsWith('px'));

hook.onchange({target:{value:'0'}});assert(meter.hidden);assert(g.hidden);m.children[3].onclick();assert(meter.hidden);hook.onchange({target:{value:'1'}});assert(!meter.hidden);assert.equal(Number(meter.value),100);meter.oninput({target:{value:43}});meter.onchange();
const old=m.style.left;board.listeners.pointerdown(ev(170,180));board.listeners.pointermove(ev(250,200));board.listeners.pointerup(ev(250,200));assert.notEqual(m.style.left,old);
frames.length=0;evaluate('draw(true)');assert(!frames.some(f=>f.text==='サバイバー1'));assert(get('players').children.slice(0,4).every(b=>b.children.length===1&&b.children[0].className==='survivor-portrait'));assert(get('perkTeam').children.every(row=>row.children[0].children.length===1&&row.children[0].children[0].className==='survivor-portrait'));assert.equal(get('genPalette').children.concat(get('items').children).length,9);assert(get('genPalette').children.concat(get('items').children).every(b=>b.innerHTML.startsWith('<svg ')&&b.innerHTML.endsWith('</svg>')&&b.title&&!b.innerHTML.includes(b.title)));assert.equal(new Set(get('genPalette').children.concat(get('items').children).map(b=>b.innerHTML)).size,9);assert(get('genPalette').children.concat(get('items').children).every(b=>b.innerHTML.includes('viewBox="0 0 32 32"')));assert(evaluate("(itemShapes.gen.match(/<circle/g)||[]).length===2&&itemShapes.totem.includes('M18 12a6')&&itemShapes.hook.includes('M8 8v7')&&itemShapes.pallet.includes('#508c8b')&&itemShapes.hatch.includes('#090d12')&&itemShapes.chest.includes('#d6b56a')"));assert.equal(get('players').children[0].children[0].className,'survivor-portrait');
frames.length=0;evaluate('draw(false)');assert(frames.some(f=>f.text==='吊1  43%'));
assert(evaluate('sampleTween({from:{x:0,y:0},to:{x:100,y:50},start:0,end:100},50).x')===50);
assert(evaluate('(()=>{const o=scene.objects.find(o=>o.type==="s1");remoteDisplay.set(o.id,{x:470,y:300});const v=visualObject(o);remoteDisplay.clear();return v.x===470&&o.x!==470})()'));
assert(!html.includes('presenceTrail'));assert(!html.includes('t.trailTick'));
console.log('PASS: only miniature arrow, explicit menu, hook 0–2, gauge slider, moves with marker, no on-map name, export, interpolated visual position without mutating board.');

// Generator ring: clockwise from 0 to 100; reverse across top clamps, not wraps.
// The marker stays at the same coordinates while its repair progress changes.
evaluate("scene.objects=[{id:'dial-test',type:'gen',x:450,y:350,progress:0}];mode('select');draw()");
assert.equal(evaluate('genMetersVisible'),false);frames.length=0;evaluate('draw()');assert(imageDraws.some(args=>args[0]===evaluate('generatorImage()')));assert(evaluate("decodeURIComponent(generatorImage().data.split(',')[1])===itemArt('gen')"));assert(!frames.some(f=>/^発\d+$/.test(f.text)));assert(!frames.some(f=>/^G\d+$/.test(f.text)));assert.equal(get('genSelect').options[0].text,'発電機1');assert(!frames.some(f=>/^\d+%$/.test(f.text)));assert.equal(evaluate('dialHit({x:450,y:330})'),null);
get('genMeterToggle').click();assert.equal(evaluate('genMetersVisible'),true);assert.equal(get('genMeterToggle').textContent,'ON');frames.length=0;evaluate('draw()');assert(frames.some(f=>f.text==='0%'));
board.listeners.pointerdown(ev(450,330));
board.listeners.pointermove(ev(470,350));
assert.equal(evaluate("genList()[0].progress"),25);
board.listeners.pointermove(ev(450,370));
assert.equal(evaluate("genList()[0].progress"),50);
board.listeners.pointermove(ev(430,350));
assert.equal(evaluate("genList()[0].progress"),75);
board.listeners.pointermove(ev(450,330));
assert.equal(evaluate("genList()[0].progress"),100);
board.listeners.pointermove(ev(454,330));
assert.equal(evaluate("genList()[0].progress"),100);
board.listeners.pointerup(ev(454,330));
assert.equal(evaluate("genList()[0].x"),450);
assert.equal(evaluate("genList()[0].y"),350);
assert.equal(get('genPercent').textContent,'100%');assert.equal(get('genSelect').options[0].text,'発電機1');frames.length=0;evaluate('draw()');assert(!frames.some(f=>/^G\d+$/.test(f.text)||f.text==='✓'));get('genMeterToggle').click();assert.equal(get('genMeterToggle').textContent,'OFF');frames.length=0;evaluate('draw()');assert(!frames.some(f=>f.text==='100%'));assert.equal(evaluate('genList()[0].progress'),100);get('genMeterToggle').click();
get('undo').click();assert.equal(evaluate("genList()[0].progress"),0);
board.listeners.pointerdown(ev(450,350));
board.listeners.pointermove(ev(480,380));
board.listeners.pointerup(ev(480,380));
assert.equal(evaluate("genList()[0].x"),480);
assert.equal(evaluate("genList()[0].progress"),0);
assert.equal(evaluate("perkCatalog.find(p=>p[0]==='For the People')[1]"),'人々のために');
assert(evaluate("perkCatalog.find(p=>p[0]==='For the People')[2].includes('80／70／60')"));
assert.equal(evaluate("cleanMapGeometry.desert.tiles.filter(t=>t[6]==='板2枚').length"),2);
// Terrain rectangles are unobstructed; requested landmark artwork replaces their names;
// the board coordinate size and default generator positions remain unchanged.
for(const key of ['suffocation','bloodlodge','azarov','wreckers','wretched','ormond','desert','saloon180']){
 frames.length=0;get('map').value=key;get('map').onchange();
 assert.equal(evaluate("genList().length"),7);
 assert(frames.some(f=>f.text.includes(evaluate('referenceMaps[scene.map].name'))),key+': map title');
 assert(!frames.some(f=>/岩場|木箱|板[0-9０-９]|板 0|板2枚|ランダム生成|廃棄物|貯水タンク|重機|土管|ジャングル/.test(f.text)),key+': no terrain text');
 assert(evaluate("cleanMapGeometry[scene.map].outline.length>=4"));assert(!frames.some(f=>/^[a-zA-Z]{1,2}$/.test(f.text)),key+': coordinate axes hidden');for(let n=1;n<=12;n++)assert(frames.some(f=>f.text===String(n)),key+': number '+n);
}
const targets={suffocation:2,bloodlodge:2,azarov:2,wreckers:2,wretched:2,ormond:2,desert:0,saloon180:0};
for(const [key,expected] of Object.entries(targets)){
 assert.equal(evaluate('cleanMapGeometry['+JSON.stringify(key)+'].tiles.filter(t=>landmarkKind(t[5])).length'),expected,key+' illustration count');
}
assert.equal(evaluate("landmarkKind('貯水タンク／丸太')"),'logs');
assert.equal(evaluate("landmarkKind('重機／黄バス')"),'machine');
assert.equal(evaluate("landmarkKind('土管')"),'pipe');
// Instrument the actual rendering path, not only the metadata.
evaluate("var renderedLandmarks=[];var originalLandmarkArt=landmarkArt;landmarkArt=function(kind,...args){if(kind)renderedLandmarks.push(kind);originalLandmarkArt(kind,...args)}");
for(const [key,expected,kind] of [['coal',1,'logs'],['suffocation',2,'logs'],['bloodlodge',2,'machine'],['azarov',2,'machine'],['wreckers',2,'machine'],['wretched',2,'machine'],['ormond',2,'pipe'],['desert',0,null],['saloon180',0,null]]){
 get('map').value=key;get('map').onchange();evaluate("renderedLandmarks=[];draw()");
 assert.equal(evaluate("renderedLandmarks.filter(k=>k==='shack').length"),1,key+': illustrated shack');
 assert.equal(evaluate("renderedLandmarks.filter(k=>k!=='shack').length"),expected,key+': rendered landmarks');
 assert(evaluate("renderedLandmarks.filter(k=>k!=='shack').every(k=>k==="+JSON.stringify(kind)+')'),key+': rendered icon kind');
 frames.length=0;imageDraws.length=0;evaluate('draw(false)');
 assert(!frames.some(f=>f.text==='小屋'),key+': no shack text in diagram');
 assert(imageDraws.some(args=>args[0]===evaluate("landmarkRasterImage('shack')")),key+': original shack raster painted');
 if(key==='ormond')assert.equal(imageDraws.filter(args=>args[0]===evaluate("landmarkRasterImage('pipe')")).length,2,key+': both pipe stacks painted');
}
evaluate('landmarkArt=originalLandmarkArt');

frames.length=0;get('map').value='coal';get('map').onchange();for(let n=1;n<=12;n++)assert(frames.some(f=>f.text===String(n)));
assert(!frames.some(f=>/岩場|木箱|板 0|貯水タンク|ジャングル/.test(f.text)));
console.log('PASS: all schematic terrain labels removed; special landmark icon counts and kinds preserved.');
const beforeStyle=evaluate('JSON.stringify(scene)');get('coalView').value='photo';frames.length=0;get('coalView').onchange();assert.equal(evaluate('JSON.stringify(scene)'),beforeStyle);assert.equal(evaluate('coalPhotoActive()'),true);for(let n=1;n<=12;n++)assert(frames.some(f=>f.text===String(n)));
board.getBoundingClientRect=()=>({left:0,top:0,width:740,height:900});const cp=evaluate('clockPosition(12)');const orig=evaluate('JSON.stringify(scene.objects)');board.listeners.pointerdown(ev(cp.x,cp.y));board.listeners.pointermove(ev(cp.x+60,cp.y+60));board.listeners.pointerup(ev(cp.x+60,cp.y+60));assert(Math.abs(evaluate('clockPosition(12).x')-cp.x-60)<1);assert.equal(evaluate('JSON.stringify(scene.objects)'),orig);get('undo').click();assert.equal(evaluate('clockPosition(12).x'),cp.x);get('redo').click();assert(Math.abs(evaluate('clockPosition(12).x')-cp.x-60)<1);get('coalView').value='diagram';get('coalView').onchange();assert.equal(evaluate('JSON.stringify(scene.objects)'),orig);frames.length=0;evaluate('draw()');for(let n=1;n<=12;n++)assert(frames.some(f=>f.text===String(n)));get('coalView').value='photo';get('coalView').onchange();assert(Math.abs(evaluate('clockPosition(12).x')-cp.x-60)<1);get('coalView').value='diagram';get('coalView').onchange();board.getBoundingClientRect=()=>({left:0,top:0,width:900,height:740});
console.log('PASS: independent Coal Tower map style, 12 draggable clock markers, undo/redo, preserved board coordinates and hidden 0-hook meter.');
for(const key of ['suffocation','bloodlodge','azarov','wreckers','wretched','saloon180','ormond','desert']){
 get('map').value=key;get('map').onchange();const [w,h]=evaluate('boardSize()');board.getBoundingClientRect=()=>({left:0,top:0,width:w,height:h});
 assert.equal(get('coalView').hidden,['ormond','desert'].includes(key),key+' picker');
 const p=evaluate('clockPosition(12)'),objects=evaluate('JSON.stringify(scene.objects)');
 assert(evaluate('clockHit(clockPosition(12))')===12,key+' hit');
 // Use the visible part of marker 12; move it inward.
 const dx=p.x>w/2?-22:22,dy=p.y>h/2?-22:22;
 board.listeners.pointerdown(ev(p.x,p.y));assert(evaluate('coalClockDrag?.n')===12,key+' drag');
 board.listeners.pointermove(ev(p.x+dx,p.y+dy));board.listeners.pointerup(ev(p.x+dx,p.y+dy));
 assert(Math.abs(evaluate('clockPosition(12).x')-p.x-dx)<1,key+' moved');
 const saved=evaluate('JSON.stringify(scene)');assert.equal(evaluate('JSON.stringify(scene.objects)'),objects);
 if(!get('coalView').hidden){get('coalView').value='photo';get('coalView').onchange();assert.equal(evaluate('JSON.stringify(scene)'),saved,key+' unchanged photo switch');frames.length=0;evaluate('draw(false)');for(let n=1;n<=12;n++)assert(frames.some(f=>f.text===String(n)),key+' PNG number');get('coalView').value='diagram';get('coalView').onchange();assert.equal(evaluate('JSON.stringify(scene)'),saved);}
 get('undo').click();assert(Math.abs(evaluate('clockPosition(12).x')-p.x)<1);get('redo').click();assert(Math.abs(evaluate('clockPosition(12).x')-p.x-dx)<1);
}
// All rotated photos retain label centres and render upright, including titles and legends.
const rotatedPhotoLabels={suffocation:['Mid'],bloodlodge:['Top Mid','Mid','Bot Mid'],azarov:['Top Mid','Mid','Bottom Mid'],wreckers:['Top Mid','Bot Mid'],wretched:['Right Mid','Left Mid']};
for(const [key,names] of Object.entries(rotatedPhotoLabels)){
 get('map').value=key;get('map').onchange();
 const before=evaluate('JSON.stringify(scene)');frames.length=0;
 evaluate('drawAdditionalPhoto(scene.map,new Image(),photoMaps[scene.map])');
 const layout=evaluate('photoText[scene.map]');assert.equal(layout.labels.length,names.length);
 for(const [name,x0,y0,x1,y1] of layout.labels){
  const point=evaluate(`mapPhotoPoint(scene.map,${(x0+x1)/2},${(y0+y1)/2})`);
  assert(names.includes(name));const hits=frames.filter(f=>f.text===name);
  assert.equal(hits.length,1,key+' '+name);assert(Math.abs(hits[0].angle)<1e-6,key+' upright');
  const [dx,dy]=layout.nudges?.[name]||[0,0];assert(Math.abs(hits[0].x-point.x-dx)<1e-6&&Math.abs(hits[0].y-point.y-dy)<1e-6,key+' centre or collision offset');
 }
 for(const text of [`${layout.title} • ${layout.area} sqT`,...layout.legend.map(l=>l[0])]){
  const hits=frames.filter(f=>f.text===text);assert.equal(hits.length,1,key+' '+text);assert(Math.abs(hits[0].angle)<1e-6);
 }
 assert.equal(evaluate('JSON.stringify(scene)'),before,key+' no changes to scene');
}
console.log('PASS: rotated photo labels, source title/area and legends rendered horizontally; scene unchanged.');
get('map').value='blank';get('map').onchange();assert(!evaluate('clockSupported()'));assert(get('coalView').hidden);assert.equal(evaluate('scene.coalClock'),undefined);
board.getBoundingClientRect=()=>({left:0,top:0,width:900,height:740});
console.log('PASS: 7 photo map selectors (including Coal Tower), all 9 schematic maps have 12 draggable shared labels; view independence, undo, PNG, no labels on blank map.');


assert.equal(evaluate('survivorKeys.map(k=>defs[k][0]).join(",")'),'サバイバー1,サバイバー2,サバイバー3,サバイバー4');
assert.equal(evaluate('survivorKeys.map(k=>survivorPortraits[k].assetFile).length'),4);
console.log('PASS: survivor portraits, progress meter toggle (default OFF), hidden map coordinate labels.');
console.log('PASS: generator rotary meter, 0–100 clamp, centre-drag, undo, corrected For the People, map vector labels, original desert two-pallet tiles.');

// Drag straight from the sidebar and check undo, cancellation and the click fallback.
{
 const a=get('players').children[0],b=get('genPalette').children[0];
 document.body=new Element();
 for(const source of [a,b])source.firstElementChild={cloneNode:()=>new Element()};
 Element.prototype.remove=function(){};
 const drop=(source,x,y)=>{
  source.listeners.pointerdown(ev(-120,80));source.listeners.pointermove(ev(x,y));source.listeners.pointerup(ev(x,y));
  let suppressed=false;source.listeners.click({detail:1,preventDefault(){},stopImmediatePropagation(){suppressed=true}});
  assert(suppressed);assert(!evaluate('paletteDrag'));
 };
 evaluate("scene.objects=[];scene.lines=[];mode('select')");
 drop(a,180,100);drop(a,300,200);drop(b,500,360);drop(b,-60,80);
 assert.equal(evaluate("scene.objects.map(o=>[o.type,o.x,o.y].join()).join('|')"),'s1,300,200|gen,500,360');
 assert.equal(evaluate('tool'),'select');get('undo').click();assert.equal(evaluate('genList().length'),0);
 b.listeners.pointerdown(ev(-120,80));b.listeners.pointercancel(ev(100,150));assert(!evaluate('paletteDrag'));
 b.listeners.pointerdown(ev(-120,80));b.listeners.pointerup(ev(-120,80));b.click();assert.equal(evaluate('place'),'gen');
 evaluate("mode('select')");
 for(const [i,key] of ['hook','pallet','window','wall','totem','gate','hatch','chest'].entries()){
  const source=get('items').children[i];
  source.firstElementChild={cloneNode:()=>new Element()};
  drop(source,520,360);
  assert.equal(evaluate('scene.objects.at(-1).type'),key);
  board.listeners.pointerdown(ev(520,360));board.listeners.pointermove(ev(640,420));board.listeners.pointerup(ev(640,420));
  assert.equal(evaluate('scene.objects.at(-1).x'),640);
  const art=evaluate('mapItemImage("'+key+'")');
  assert.equal(decodeURIComponent(art.data.split(',')[1]),source.innerHTML);
  for(const show of [true,false]){
   imageDraws.length=0;evaluate('draw('+show+')');assert(imageDraws.some(args=>args[0]===art));
  }
  get('undo').click();get('undo').click();
 }
 console.log('PASS: all 8 sidebar items retain identical artwork on drop, move and PNG.');
 console.log('PASS: sidebar survivor and generator drag, unique survivor, off-board cancel, undo and click fallback.');
}

// Both languages use the same IDs, placements, saved data and room payloads.
const originalPlan=evaluate('JSON.stringify(snapshot())');
assert.equal(evaluate("T('作戦保存')"),'作戦保存');
frames.length=0;
evaluate("english=true;mapRasterCache=null;draw(false)");
assert.equal(evaluate("T('作戦保存')"),'Save');
assert.equal(evaluate("T('「小屋」の共有')"),'Share “小屋”');
assert.equal(evaluate("T('発電機4')"),'Generator 4');
assert.equal(evaluate("T('発電機を配置')"),'Generator: place');
assert.equal(evaluate("T('発電機を7台に設定しました。配置は変更できます。')"),'Generators: 7. Drag to reposition.');
assert.equal(evaluate("T('フック 1 ・ 残り 42%')").includes('42%'),true);
assert(!frames.some(f=>/[ぁ-鿿]/.test(f.text)),JSON.stringify(frames.filter(f=>/[ぁ-鿿]/.test(f.text))));
assert(evaluate(`(()=>{
 const node={nodeValue:'共同編集'};
 localizeField(node,'');if(node.nodeValue!=='Co-op')return false;
 for(const [key,indices] of Object.entries(perkIndex)){
  for(let i=0;i<indices.length;i++)if(!valid(perkDetails(key,i)))return false;
 }
 for(const [key,rule] of Object.entries(killerRules)){
  if(!rule.index.every((_,i)=>valid(killerDetails(key,'perk',i))))return false;
  if(!rule.addons.every((_,i)=>valid(killerDetails(key,'addon',i))))return false;
 }
 english=false;localizeField(node,'');mapRasterCache=null;
 return node.nodeValue==='共同編集';
 function valid(row){return !!row[1]&&!!row[2]&&!/[ぁ-鿿]/.test(row.join(''))}
})()`));
assert.equal(evaluate('JSON.stringify(snapshot())'),originalPlan);


// Korean labels, equipment, messages, and switches must not change the shared board.
assert(evaluate(`(()=>{
 const node={nodeValue:'作戦保存'};
 korean=true;localizeField(node,'');
 if(node.nodeValue!=='작전 저장'||T('発電機を配置')!=='발전기 배치'||T('閲覧専用  ｜  小屋')!=='보기 전용 · 小屋'||T('「小屋」の共有')!=='“小屋” 공유')return false;
 const valid=row=>row.slice(1).every(x=>/[가-힣]/.test(x)&&!/[ぁ-鿿]/.test(x));
 if(!perkCatalog.every((p,i)=>valid(translatedPerk(p,i))))return false;
 for(const [key,rule] of Object.entries(killerRules)){
  if(!rule.index.every((_,i)=>valid(killerDetails(key,'perk',i))))return false;
  if(!rule.addons.every((_,i)=>valid(killerDetails(key,'addon',i))))return false;
 }
 korean=false;english=true;localizeField(node,'');if(node.nodeValue!=='Save')return false;
 english=false;localizeField(node,'');return node.nodeValue==='作戦保存';
})()`));
assert.equal(evaluate('JSON.stringify(snapshot())'),originalPlan);

// Test crypto and user isolation with a memory stand-in for IndexedDB transactions.
(async()=>{
 Object.assign(context,{crypto:require('node:crypto').webcrypto,TextEncoder,TextDecoder});
 context.localStorage.removeItem=k=>delete store[k];
 const records=new Map();
 context.memoryRecord=async(k,update)=>{if(update)records.set(k,update(records.get(k)));return records.get(k)};
 evaluate("record=memoryRecord;scene.map='blank';scene.objects=[{id:'legacy',type:'gen',x:120,y:140,progress:5}];scene.lines=[];localStorage.setItem(legacyPlanKey,JSON.stringify(snapshot()))");
 const enter=async(pass,create=false,quick=false)=>{
  get(quick?'load':'save').click();if(create)get('gateSwitch').click();
  get('passphrase').value=get('passAgain').value=pass;
  await evaluate('unlockPlans('+quick+')');
 };
 const act=a=>evaluate("changePlan('"+a+"')");
 await enter('testing-1',true);assert.equal(evaluate('vault.plans.length'),0);
 await act('migrate');assert(!store['nobel-tactics-v1']);
 evaluate("scene.objects[0].progress=25;scene.survivorStates.s1.health='injured';applyPhoto('data:image/jpeg;base64,YQ==')");
 get('players').children[0].click();board.listeners.pointerdown(ev(180,200));board.listeners.pointerup(ev(180,200));
 for(const [x,y] of [[120,140],[180,200]]){
  board.listeners.pointerdown(ev(x,y));board.listeners.pointermove(ev(x+40,y));board.listeners.pointerup(ev(x+40,y));
 }
 assert.equal(evaluate('scene.objects.map(o=>o.x).join()'),'160,220');
 get('planName').value='初動作戦';await act('create');await act('create');assert.equal(evaluate('vault.plans.length'),2);
 assert(!JSON.stringify([...records],(_,v)=>v instanceof ArrayBuffer?Buffer.from(v).toString():v).includes('初動作戦'));
 get('planClose').click();assert(!evaluate('vault'));assert.equal(get('planList').children.length,0);
 get('photoRemove').click();assert(!evaluate('scene.background'));evaluate('scene.objects[0].progress=80');
 await enter('testing-2');assert(!evaluate('vault'));get('planClose').click();
 await enter('testing-2',true);assert.equal(evaluate('vault.plans.length'),0);get('planClose').click();
 await enter('testing-1',false,true);assert(!get('planDialog').open);assert(evaluate('scene.background'));
 assert.equal(evaluate('scene.objects[0].progress'),25);assert.equal(evaluate('scene.survivorStates.s1.health'),'injured');
 get('undo').click();assert.equal(evaluate('scene.objects[0].progress'),80);
 await enter('testing-1');evaluate('activePlanId=vault.recent');await act('overwrite');
 assert.equal(evaluate('vault.plans[0].state.objects[0].progress'),80);
 get('planName').value='新しい名前';await act('rename');assert.equal(evaluate('vault.plans[0].name'),'新しい名前');
 await act('delete');assert.equal(evaluate('vault.plans.length'),1);
 evaluate('activePlanId=vault.recent');await act('load');assert.equal(evaluate('scene.objects[0].progress'),5);
 console.log('PASS: photo drag, isolated encrypted saves, legacy migration, quick resume, duplicate prevention, undo, overwrite, rename, delete, reopen.');
 get('save').click();get('planName').value='一括保存';get('gateSwitch').click();
 const generated=get('passphrase').value;
 assert.match(generated,/^[A-Z2-9]{4}(-[A-Z2-9]{4}){4}$/);
 assert.equal(generated,get('passAgain').value);
 get('rememberDevice').checked=true;await evaluate('unlockPlans()');
 assert.equal(evaluate('vault.plans[0].name'),'一括保存');
 assert.equal(records.get('device').key.extractable,false);
 const sent=[];
 context.mockShare=async(path,options)=>{
  sent.push(options);const body=JSON.parse(options.body||'{}');
  if(body.action==='create')return {revision:0};
  if(body.action==='revoke')return {removed:true};
  const first=JSON.parse(sent[0].body);return {name:first.name,state:first.state,access:'view',revision:0};
 };
 evaluate('roomFetch=mockShare');
 await evaluate('manageCode()');
 const shareCode=get('shareOutput').value;
 assert.equal(shareCode.length,19);
 assert.equal(get('pairName').value,'一括保存');
 assert.equal(decodeURIComponent(sent[0].headers['x-plan-name']),'一括保存');
 assert(!JSON.stringify(sent).includes(generated));
 assert.deepEqual(Object.keys(JSON.parse(sent[0].body)).sort(),['access','action','name','owner','state']);
 get('planClose').click();assert.equal(get('shareOutput').value,'');
 get('load').click();get('shareInput').value=shareCode;
 await evaluate("$('openCode').onclick()");
 assert(!evaluate('sharedPlan'));assert.equal(sent.length,1);
 get('shareName').value='一括保存';
 await evaluate("$('openCode').onclick()");
 assert.equal(decodeURIComponent(sent[1].headers['x-plan-name']),'一括保存');
 assert(get('boardLayout').inert);assert(get('pushChanges').hidden);
 get('copyPlan').click();await evaluate("$('useDevice').onclick()");
 assert.equal(evaluate('vault.plans.length'),2);
 assert(!evaluate('vault.plans[0].share'));
 get('planClose').click();get('closeShared').click();assert(!get('boardLayout').inert);
 get('save').click();get('planName').value='別PC用';get('makePair').checked=true;
 await evaluate("$('useDevice').onclick()");
 assert.equal(get('pairName').value,'別PC用');assert.notEqual(get('shareOutput').value,shareCode);
 assert.equal(JSON.parse(sent.at(-1).body).access,'view');
 await evaluate("manageCode(true)");assert.equal(get('shareOutput').value,'');
 get('planClose').click();
 get('load').click();await evaluate("$('forgetDevice').onclick()");assert.equal(records.get('device'),null);
 get('planClose').click();
 console.log('PASS: automatic personal phrase, single-screen save, device key, share, read-only copy and forget.');
 // A new plan needs only its title and one per-plan phrase, including shared copies.
 get('save').click();assert(get('planGate').hidden);assert(!get('singleActions').hidden);
 const one=get('singlePass').value;assert.equal(one.length,19);
 get('planName').value='練習';get('keepSingle').checked=true;get('makePair').checked=true;
 await evaluate('saveSingle()');
 assert.equal(get('singleCode').value,one);
 assert.equal(get('shareOutput').value,one);
 assert.equal(sent.at(-1).headers.authorization,'Bearer '+one.replaceAll('-',''));
 assert(!JSON.parse(sent.at(-1).body).state.singleCode);
 get('planClose').click();assert.equal(get('singleCode').value,'');
 get('load').click();assert(get('planGate').hidden);
 get('shareName').value='練習';get('shareInput').value=one;
 await evaluate('openSingle(true)');assert.equal(get('singleName').value,'練習');assert(get('migratePlans').hidden);
 assert(get('planList').hidden);assert(get('planRename').hidden);
 await evaluate('manageCode(true)');assert(get('manageShare').hidden);
 get('planClose').click();get('load').click();
 const beforeLookup=sent.length;
 get('shareName').value='練習';get('shareInput').value=one;
 await evaluate('openSingle()');assert(!get('planDialog').open);assert.equal(sent.length,beforeLookup);
 get('load').click();await evaluate('openSingle(false,true)');assert(!get('planDialog').open);
 get('load').click();await evaluate("$('clearSingle').onclick()");assert.equal(records.get('single-device'),null);
 get('oldPlans').click();assert(!get('planGate').hidden);get('passphrase').value='testing-1';
 await evaluate('unlockPlans()');assert(!get('planPanel').hidden);assert(!get('planList').hidden);
 get('planClose').click();
 console.log('PASS: single phrase for local and cross-PC access, private management, revoke, remembered device and legacy recovery.');
})().catch(e=>{console.error(e);process.exitCode=1});
