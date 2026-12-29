import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {EventEmitter} from 'node:events';
import {overlayFile} from '../vite-plugins/overlay-file';
test('handoff rejects stale writes, cross-project INI mixing and stale archive without touching files',async()=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'handoff-'));const handlers=new Map<string,Function>();
 (overlayFile().configureServer as Function)({config:{root},middlewares:{use:(route:string,fn:Function)=>handlers.set(route,fn)}});
 const request=(route:string,body?:unknown)=>new Promise<{status:number;data:any}>(resolve=>{
  const req=Object.assign(new EventEmitter(),{method:body?'POST':'GET',headers:{}});const res={statusCode:200,setHeader(){},end(raw:string){resolve({status:this.statusCode,data:JSON.parse(raw)});}};
  handlers.get(route)!(req,res);if(body){req.emit('data',JSON.stringify(body));req.emit('end');}
 });
 try{
 const doc={version:1,projectId:'a',cards:[{id:'a',kind:'blur-text',start:0,end:1,params:{text:'Original'}}],srt:[]};
 const first=await request('/api/overlay',{doc,srt:'original',expectedMtime:null});assert.equal(first.status,200);
 const current=path.join(root,'exports','当前编排.json'),initial=path.join(root,'exports','INI.json'),subtitle=path.join(root,'exports','当前字幕.srt');
 const snapshot=()=>[current,initial,subtitle].map(p=>fs.readFileSync(p,'utf8'));
 const saved=snapshot();
 assert.equal((await request('/api/overlay',{doc:{...doc,projectId:'b'},srt:'wrong',expectedMtime:first.data.mtime})).status,409);assert.deepEqual(snapshot(),saved);
 assert.equal((await request('/api/overlay',{doc,srt:'wrong',expectedMtime:-1})).status,409);assert.deepEqual(snapshot(),saved);
 assert.equal((await request('/api/overlay-archive',{name:'test',projectId:'a',expectedMtime:-1})).status,409);assert.deepEqual(snapshot(),saved);
 const next=await request('/api/overlay',{doc,srt:null,expectedMtime:first.data.mtime});assert.equal(next.status,200);assert.equal(fs.existsSync(subtitle),false);assert.equal(fs.readFileSync(initial,'utf8'),saved[1]);
 const archived=await request('/api/overlay-archive',{name:'test',projectId:'a',expectedMtime:next.data.mtime});assert.equal(archived.status,200);assert.equal(fs.existsSync(current),false);assert(fs.existsSync(path.join(archived.data.dest,'INI.json')));
 }finally{fs.rmSync(root,{recursive:true,force:true});}
});

function handoffFixture() {
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'交接-中文 空格-'));
 const handlers=new Map<string,Function>();
 (overlayFile().configureServer as Function)({config:{root},middlewares:{use:(route:string,fn:Function)=>handlers.set(route,fn)}});
 const request=(route:string,body?:unknown)=>new Promise<{status:number;data:any}>(resolve=>{
  const req=Object.assign(new EventEmitter(),{method:body?'POST':'GET',headers:{}});
  const res={statusCode:200,setHeader(){},end(raw:string){resolve({status:this.statusCode,data:JSON.parse(raw)});}};
  handlers.get(route)!(req,res);if(body){req.emit('data',JSON.stringify(body));req.emit('end');}
 });
 const file=(name:string)=>path.join(root,'exports',name);
 return {root,request,file,cleanup:()=>fs.rmSync(root,{recursive:true,force:true})};
}

test('first AI composition becomes the learning baseline after an empty subtitle project',async()=>{
 const f=handoffFixture();
 try{
  const empty={version:1,projectId:'episode',cards:[],srt:[{start:0,end:1,text:'字幕'}]};
  assert.equal((await f.request('/api/overlay',{doc:empty,srt:'1\n00:00:00,000 --> 00:00:01,000\n字幕',expectedMtime:null})).status,200);
  assert.equal(fs.existsSync(f.file('INI.json')),false,'empty setup is not an AI composition');
  const ai={...empty,cards:[{id:'a',kind:'blur-text',start:0,end:1,params:{text:'AI selection'}}]};
  fs.writeFileSync(f.file('当前编排.json'),JSON.stringify(ai));
  const pull=await f.request('/api/overlay');assert.equal(pull.status,200);
  assert.deepEqual(JSON.parse(fs.readFileSync(f.file('INI.json'),'utf8')),ai);
  const final={...ai,cards:[{...ai.cards[0],params:{text:'User final'}}]};
  const sync=await f.request('/api/overlay',{doc:final,srt:null,expectedMtime:pull.data.mtime});assert.equal(sync.status,200);
  const done=await f.request('/api/overlay-archive',{name:'中文 第一期',projectId:'episode',expectedMtime:sync.data.mtime});
  assert.equal(done.status,200);assert.equal(done.data.learnLog,true);
  const logs=fs.readdirSync(f.file('review-logs'));assert.equal(logs.length,1);
  const log=JSON.parse(fs.readFileSync(path.join(f.file('review-logs'),logs[0]),'utf8'));
  assert.deepEqual(log.origin,ai);assert.deepEqual(log.final,final);
  assert.equal(fs.existsSync(f.file('当前编排.json')),false);
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(done.data.dest,'INI.json'),'utf8')),ai);
 }finally{f.cleanup();}
});

test('finishing a file written directly by AI preserves its baseline, and archive names never collide',async()=>{
 const f=handoffFixture();
 try{
  fs.mkdirSync(f.file(''),{recursive:true});
  const doc={version:1,projectId:'direct',cards:[{id:'a',kind:'blur-text',start:0,end:1,params:{text:'Direct AI'}}]};
  const destinations=[];
  for(let i=0;i<2;i++){
   fs.writeFileSync(f.file('当前编排.json'),JSON.stringify(doc));
   const status=await f.request('/api/overlay-status');
   const archived=await f.request('/api/overlay-archive',{name:'同名',expectedMtime:status.data.current.mtime});
   assert.equal(archived.status,200);assert.equal(archived.data.learnLog,false);
   assert.deepEqual(JSON.parse(fs.readFileSync(path.join(archived.data.dest,'INI.json'),'utf8')),doc);
   destinations.push(archived.data.dest);
  }
  assert.notEqual(destinations[0],destinations[1]);
 }finally{f.cleanup();}
});

for (const damaged of ['当前编排.json', 'INI.json']) {
 test(`invalid ${damaged} is preserved and blocks sync/archive`,async()=>{
  const f=handoffFixture();
  try {
   fs.mkdirSync(f.file(''),{recursive:true});
   const doc={version:1,projectId:'old',cards:[{id:'a',kind:'blur-text',start:0,end:1,params:{text:'Keep'}}]};
   fs.writeFileSync(f.file('当前编排.json'),JSON.stringify(doc));
   const broken='{"version":1,"projectId":"AI-project","cards":[';
   fs.writeFileSync(f.file(damaged),broken);
   fs.writeFileSync(f.file('当前字幕.srt'),'keep subtitle');
   const status=await f.request('/api/overlay-status');
   assert.equal(status.data.current.exists,true);
   assert.equal(typeof status.data.current.mtime,'number');
   if(damaged==='当前编排.json') {
    const pull=await f.request('/api/overlay');
    assert.equal(pull.status,409);assert.match(pull.data.error,/无法解析/);assert.equal(pull.data.empty,undefined);
   }
   const before=fs.readdirSync(f.file('')).sort().map(n=>[n,fs.readFileSync(f.file(n),'utf8')]);
   for(const expectedMtime of [null,status.data.current.mtime]) {
    assert.equal((await f.request('/api/overlay',{doc:{...doc,projectId:'new'},srt:'replacement',expectedMtime})).status,409);
    assert.equal((await f.request('/api/overlay-archive',{name:'test',expectedMtime})).status,409);
   }
   assert.deepEqual(fs.readdirSync(f.file('')).sort().map(n=>[n,fs.readFileSync(f.file(n),'utf8')]),before);
  } finally {f.cleanup();}
 });
}
