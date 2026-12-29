import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {cameraFrameRanges,rangeFilter} from './video-frame-ranges.mjs';
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'video-ranges-'));
const run=args=>{const start=performance.now();const r=spawnSync('ffmpeg',['-v','error','-y',...args],{maxBuffer:128*1024*1024});assert.equal(r.status,0,r.stderr?.toString());return {buffer:r.stdout,ms:performance.now()-start};};
try {
 for(const vfr of [false,true]) {
  const source=path.join(tmp,`source-${vfr}.mp4`);
  run(['-f','lavfi','-i','testsrc2=size=320x180:rate=24','-t','12',...(vfr?['-vf',"select='not(eq(mod(n,7),0))'",'-fps_mode','vfr']:[]),'-c:v','libx264','-g','48',source]);
  for(const rate of ['30','30000/1001','60']) {
   const fps=rate==='30000/1001'?30000/1001:Number(rate);
   const ranges=cameraFrameRanges([[4,4.5],[8,8.5]],fps,9,12);
   const dirs=['full','sparse'].map(x=>path.join(tmp,`${vfr}-${rate.replace('/','_')}-${x}`));
   const times=[];
   for(let i=0;i<2;i++) {fs.mkdirSync(dirs[i]);times.push(run([...(i?['-t','9']:[]),'-i',source,'-t','9','-vf',i?rangeFilter(rate,ranges):`fps=${rate}`,'-q:v','4',...(i?['-fps_mode','passthrough']:[]),path.join(dirs[i],'f_%05d.jpg')]).ms);}
   const buffers=dirs.map(dir=>run(['-framerate',rate,'-i',path.join(dir,'f_%05d.jpg'),'-f','rawvideo','-pix_fmt','rgb24','-']).buffer);
   const frameBytes=320*180*3;let checked=0;
   for(const r of ranges)for(let n=r.start;n<=r.end;n++) {
    const dest=r.offset+n-r.start;
    assert.deepEqual(buffers[0].subarray(n*frameBytes,(n+1)*frameBytes),buffers[1].subarray(dest*frameBytes,(dest+1)*frameBytes),`VFR=${vfr} FPS=${rate} source frame ${n}`);checked++;
   }
   assert.equal(buffers[1].length,checked*frameBytes);
   const stats=dirs.map(dir=>{const names=fs.readdirSync(dir);return {frames:names.length,bytes:names.reduce((s,n)=>s+fs.statSync(path.join(dir,n)).size,0)};});
   assert.ok(stats[1].frames<stats[0].frames*0.2);
   console.log(JSON.stringify({vfr,rate,checked,stats,extractionMs:times}));
  }
 }
} finally {fs.rmSync(tmp,{recursive:true,force:true});}
