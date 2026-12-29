import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {prepareSfxMix} from './export-sfx.mjs';
import {videoAudioInputArgs,videoOutputArgs} from './export-codecs.mjs';
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'audio-mux-'));
const run=args=>{const r=spawnSync('ffmpeg',['-y','-v','error',...args],{maxBuffer:128*1024*1024});assert.equal(r.status,0,r.stderr?.toString());return r.stdout;};
try {
 const tone=path.join(dir,'tone.mp3');run(['-f','lavfi','-i','sine=frequency=440:duration=4','-c:a','libmp3lame',tone]);
 const cards=[0,0.35,4.8,6].map(start=>({kind:'caption-track',start,params:{sfx:'tone'}}));
 const audio=await prepareSfxMix(cards,5,dir,dir);
 // Reproduce the published mix independently, including a cue beyond the video end.
 const legacy=path.join(dir,'legacy.m4a');
 const args=['-f','lavfi','-t','5','-i','anullsrc=r=44100:cl=stereo'];
 for(const _ of cards)args.push('-i',tone);
 const chain=cards.map((c,i)=>`[${i+1}]atrim=0:3.2,afade=t=out:st=3.15:d=0.05,volume=0.45,adelay=${Math.round(c.start*1000)}|${Math.round(c.start*1000)}[s${i}]`).join(';');
 run([...args,'-filter_complex',`${chain};[0]${cards.map((_,i)=>`[s${i}]`).join('')}amix=inputs=5:duration=first:normalize=0[out]`,'-map','[out]','-c:a','aac','-b:a','192k',legacy]);
 const silent=path.join(dir,'silent.mov'),old=path.join(dir,'old.mov'),next=path.join(dir,'next.mov');
 const input=['-f','lavfi','-i','testsrc2=size=320x180:rate=30:duration=5,format=rgba,colorchannelmixer=aa=0.5'];
 run([...input,...videoOutputArgs('mov',silent)]);
 run(['-i',silent,'-i',legacy,'-map','0:v','-map','1:a','-c:v','copy','-c:a','pcm_s16le',old]);
 run([...input,...videoAudioInputArgs('mov',audio.mixFile),...videoOutputArgs('mov',next,audio.mixFile)]);
 const pcm=file=>run(['-i',file,'-map','0:a:0','-f','s16le','-c:a','pcm_s16le','-']);
 const oldPcm=pcm(old),nextPcm=pcm(next);
 assert(oldPcm.equals(nextPcm),`PCM waveform changed (${oldPcm.length} vs ${nextPcm.length} bytes)`);
 const rgba=file=>run(['-i',file,'-map','0:v:0','-f','rawvideo','-pix_fmt','rgba','-']);
 const a=rgba(old),b=rgba(next);assert.equal(a.length,150*320*180*4);assert(a.equals(b),'video pixels changed');
 for(const file of [old,next]){
 const probe=spawnSync('ffprobe',['-v','error','-show_streams','-of','json',file],{encoding:'utf8'});assert.equal(probe.status,0);
 const streams=JSON.parse(probe.stdout).streams;assert.equal(streams.find(s=>s.codec_type==='audio').codec_name,'pcm_s16le');assert.equal(streams.find(s=>s.codec_type==='video').nb_frames,'150');
 }
 console.log(JSON.stringify({frames:150,rgbaEqual:true,pcmEqual:true,pcmBytes:pcm(old).length,oldMovBytes:fs.statSync(old).size,newMovBytes:fs.statSync(next).size}));
}finally{fs.rmSync(dir,{recursive:true,force:true});}
