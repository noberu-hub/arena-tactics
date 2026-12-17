// Self-contained local development server: localhost only, no production credentials.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {DatabaseSync} from 'node:sqlite';
import worker from '../dist/server/index.js';

const root=fileURLToPath(new URL('../',import.meta.url));
const dir=path.join(root,'local-data');fs.mkdirSync(dir,{recursive:true});
const db=new DatabaseSync(path.join(dir,'arena.sqlite'));
db.exec('CREATE TABLE IF NOT EXISTS local_migrations (name TEXT PRIMARY KEY)');
for(const name of fs.readdirSync(path.join(root,'drizzle')).filter(v=>v.endsWith('.sql')).sort()){
 if(db.prepare('SELECT name FROM local_migrations WHERE name=?').get(name))continue;
 db.exec('BEGIN');
 try{db.exec(fs.readFileSync(path.join(root,'drizzle',name),'utf8'));db.prepare('INSERT INTO local_migrations VALUES (?)').run(name);db.exec('COMMIT')}
 catch(e){db.exec('ROLLBACK');throw e}
}
const env={DB:{prepare(sql){const stmt=db.prepare(sql);return {bind(...args){return {
 async first(){return stmt.get(...args)||null},
 async all(){return {results:stmt.all(...args)}},
 async run(){return {meta:{changes:Number(stmt.run(...args).changes)}}}
}}}}}};
const port=Number(process.env.PORT||8787),host='127.0.0.1';
const server=http.createServer(async(req,res)=>{
 try{
  const chunks=[];let size=0;
  for await(const chunk of req){size+=chunk.length;if(size>2*1024*1024){res.writeHead(413);res.end('Too large');return}chunks.push(chunk)}
  const headers=new Headers();for(const [k,v] of Object.entries(req.headers))if(v!==undefined)headers.set(k,Array.isArray(v)?v.join(', '):v);
  const method=req.method||'GET';
  const request=new Request('http://'+host+':'+port+(req.url||'/'),{method,headers,...(!['GET','HEAD'].includes(method)?{body:Buffer.concat(chunks)}:{})});
  const r=await worker.fetch(request,env);
  res.writeHead(r.status,Object.fromEntries(r.headers));res.end(Buffer.from(await r.arrayBuffer()));
 }catch(e){console.error('Local request failed:',e.message);res.writeHead(500);res.end('Local request failed')}
});
server.listen(port,host,()=>console.log('Arena TACTICS: http://'+host+':'+port+' (Ctrl+C to stop)'));
process.on('SIGINT',()=>server.close(()=>{db.close();process.exit(0)}));
