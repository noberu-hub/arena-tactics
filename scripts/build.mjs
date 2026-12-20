import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url));
const read=p=>fs.readFileSync(path.join(root,p),'utf8');
let page=read('worker/page.html');
// Locally supplied, permission-cleared images are optional and embedded only in the build.
// Never commit the resulting dist/ or the optional assets.
function localAssets(v){
 if(!v||typeof v!=='object')return;
 if(v.assetFile){
  const f=path.resolve(root,'assets',v.assetFile);
  if(!f.startsWith(path.resolve(root,'assets')+path.sep))throw Error('Invalid asset path');
  if(fs.existsSync(f)){
   const img=fs.readFileSync(f);
   if(img.toString('ascii',0,4)!=='RIFF'||img.toString('ascii',8,12)!=='WEBP')throw Error('Expected WebP: '+v.assetFile);
   if(img.length>8*1024*1024)throw Error('Image too large: '+v.assetFile);
   v.src='data:image/webp;base64,'+img.toString('base64');
  }
 }
 for(const val of Object.values(v))if(val&&typeof val==='object')localAssets(val);
}
for(const name of ['referenceMaps','perkRules','killerRules','survivorPortraits','coalPhoto','photoMaps']){
 const re=new RegExp('const '+name+'=(.*?);\\n');
 page=page.replace(re,(_,json)=>{const data=JSON.parse(json);localAssets(data);return 'const '+name+'='+JSON.stringify(data)+';\n'});
}
const output=path.join(root,'dist','server');
fs.mkdirSync(output,{recursive:true});
fs.writeFileSync(path.join(output,'index.js'),'const page='+JSON.stringify(page)+';\n'+read('worker/sync-shared.js')+'\n'+read('worker/server.js'));
console.log('Built dist/server/index.js');
