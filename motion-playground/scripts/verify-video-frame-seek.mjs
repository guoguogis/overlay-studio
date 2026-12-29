import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import os from 'node:os';
import {cameraSeekStart} from './video-frame-seek.mjs';
import {rangeFilter} from './video-frame-ranges.mjs';
const out=fs.mkdtempSync(path.join(os.tmpdir(),'video-seek-'));
try {
const run=args=>{const start=performance.now();const r=spawnSync('ffmpeg',['-v','error','-y',...args],{maxBuffer:128*1024*1024});assert.equal(r.status,0,r.stderr?.toString());return {bytes:r.stdout,ms:performance.now()-start};};
const results=[];
for(const mode of ['cfr','vfr','offset']) {
 const source=path.join(out,`${mode}.mp4`);
 run(['-f','lavfi','-i','testsrc2=size=320x180:rate=24','-t','40',...(mode==='vfr'?['-vf',"select='not(eq(mod(n,7),0))'",'-fps_mode','vfr']:[]),'-c:v','libx264','-g','120','-bf','3',...(mode==='offset'?['-output_ts_offset','5']:[]),source]);
 for(const arg of ['30','30000/1001','60']) {
  const fps=arg==='30000/1001'?30000/1001:+arg;
  const ranges=[[Math.floor(28*fps),Math.ceil(28.5*fps)],[Math.floor(32*fps),Math.ceil(32.5*fps)]];
  const streamProbe=JSON.parse(spawnSync('ffprobe',['-v','error','-show_format','-show_streams','-of','json',source],{encoding:'utf8'}).stdout);
  const frameRanges=ranges.map(([start,end])=>({start,end}));
  const seekStart=cameraSeekStart(frameRanges,fps,streamProbe);assert.ok(seekStart>=5);
  const buffers=[],stats=[];
  for(const seek of [false,true]) {
   const dir=path.join(out,`${mode}-${arg.replace('/','_')}-${seek}`);fs.mkdirSync(dir,{recursive:true});
   const filter=rangeFilter(arg,frameRanges,seek);
   const {ms}=run([...(seek?['-copyts','-start_at_zero','-ss',String(seekStart),'-t',String(33-seekStart)]:['-t','33']),'-i',source,'-t','33','-vf',filter,'-q:v','4','-fps_mode','passthrough',path.join(dir,'f_%05d.jpg')]);
   buffers.push(run(['-framerate',arg,'-i',path.join(dir,'f_%05d.jpg'),'-f','rawvideo','-pix_fmt','rgb24','-']).bytes);
   stats.push({seek,ms,frames:fs.readdirSync(dir).length});
  }
  const equal=buffers[0].equals(buffers[1]);results.push({mode,arg,equal,stats});console.log(JSON.stringify(results.at(-1)));
 }
}
assert.ok(results.every(r=>r.equal));
} finally {fs.rmSync(out,{recursive:true,force:true});}
