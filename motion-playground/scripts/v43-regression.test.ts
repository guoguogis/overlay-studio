import test from 'node:test';
import assert from 'node:assert/strict';
import {parseOverlay} from '../src/overlay/types';
import {parseSrtDetailed} from '../src/overlay/srt';
import {withSrtCaptionTrack,buildExportJob,visibleCards,projectDocument} from '../src/overlay/project';
import {localTextColor,nextTextColorRevision} from '../src/overlay/localTextColor';
import {EFFECTS} from '../src/effects/registry';
const card=(id:string,start=0)=>({id,kind:'quote-lockup',start,end:5,params:{quote:'正文',author:'署名'}});
test('project roundtrip preserves SRT text, line styles, fonts and intentional stacking',()=>{
 const doc={version:1 as const,projectName:'测试',layerOrder:'manual' as const,ratio:'v' as const,cards:[card('later-below',1),card('earlier-above',0)],srt:[{start:0,end:2,text:'中文\nEnglish',style:{textColor:'#00ff00',__textColorRev:8}}],fontAssets:[{family:'test',url:'/_projects/a/assets/test.woff2'}]};
 const first=parseOverlay(JSON.stringify(doc)).doc!;assert(first);assert.deepEqual(first.cards.map(c=>c.id),['later-below','earlier-above']);assert.deepEqual(first.srt,doc.srt);assert.deepEqual(parseOverlay(JSON.stringify(first)).doc,first);
});
test('SRT-only projects export and library exports inherit the complete document appearance',()=>{
 const srt=[{start:0,end:2,text:'多行\n字幕'}];const input={doc:{version:1 as const,ratio:'v' as const,inkColor:'#ff0000',font:'测试字体',glow:true,skin:'rose',cards:[]},srt,library:false,effectId:'quote-lockup',params:{quote:'内容',sfx:'ding'},seconds:3,speed:1};
 const job=buildExportJob(input);assert.equal(job.doc.cards.length,1);assert.deepEqual(job.doc.cards[0].params.__srtCues,[{start:0,end:2,zh:'多行\n字幕',en:''}]);
 const single=buildExportJob({...input,library:true});assert.equal(single.doc.ratio,'v');assert.equal(single.doc.inkColor,'#ff0000');assert.equal(single.doc.font,'测试字体');assert.equal(single.doc.glow,true);assert.equal(single.doc.cards[0].params.sfx,'ding');
});
test('partial caption cards exclude only their intervals, hidden captions do not reach export/audio',()=>{
 const doc={version:1 as const,cards:[{id:'a',kind:'caption-bounce',start:4,end:5,params:{title:'强调'}}]};const rendered=withSrtCaptionTrack(doc,[{start:0,end:6,text:'整段字幕'}]);assert.equal(rendered.cards.length,2);assert.deepEqual(rendered.cards[1].params.__excludeIntervals,[[4,5]]);assert.equal(visibleCards({...doc,captionsVisible:false}).length,0);
});
test('bad parameter types and invalid clocks are rejected before rendering',()=>{
 for(const params of [{quote:42},{quote:null},{quote:[]}])assert(parseOverlay({version:1,cards:[{...card('bad'),params}]}).error);
 for(const [start,end] of [[-1,3],[0,Infinity],[0,NaN],[4,3],[0,86401]])assert(parseOverlay({version:1,cards:[{...card('bad'),start,end}]}).error);
 assert(parseOverlay({cards:[null]}).error);
});
test('valid defaults of every registered card remain importable',()=>{
 for(const effect of EFFECTS){const r=parseOverlay({version:1,cards:[{id:effect.id,kind:effect.id,start:0,end:5,params:effect.defaults}]});assert(!r.error,effect.id+': '+r.error);}
});
test('SRT reports rejected blocks and preserves line breaks',()=>{
 const r=parseSrtDetailed('1\n00:00:00,000 --> 00:00:02,000\n中文\nEnglish\n\n2\n00:00:05,000 --> 00:00:03,000\n反向');assert.equal(r.lines[0].text,'中文\nEnglish');assert.equal(r.warnings.length,1);
});
test('subtitle edits and global edits follow a single revision order, including a white reset',()=>{
 const p={textColor:'#00ff00',__textColorRev:2};assert.equal(localTextColor(p,{textColor:'#ffffff'},'#ff0000',1),'#00ff00');assert.equal(localTextColor(p,{textColor:'#ffffff'},'#ff0000',3),undefined);
 assert.equal(localTextColor({textColor:'#ffffff',__textColorRev:4},{textColor:'#ffffff'},'#ff0000',3),'#ffffff');const future=Date.now()+9999;assert(nextTextColorRevision({srt:[{style:{__textColorRev:future}}]})>future);
});
test('JSON contains subtitle state and project identity',()=>{const doc=projectDocument({version:1,cards:[]},[{start:0,end:1,text:'only subtitle'}]);assert(doc.projectId);assert.equal(doc.srt?.length,1);});

test('downloaded recovery envelopes preserve legacy subtitles and video references',()=>{
 const result=parseOverlay({overlay:{version:1,cards:[]},srt:[{start:0,end:1,text:'recovery'}],videoUrl:'/_media/a.mp4'});assert.equal(result.doc?.srt?.[0].text,'recovery');assert.equal(result.doc?.previewVideo,'/_media/a.mp4');
});
test('clearing video removes old reference and last legal cue stays exportable',()=>{
 assert.equal(projectDocument({version:1,cards:[],previewVideo:'/_media/old.mp4'},null,null).previewVideo,undefined);
 const job=buildExportJob({doc:{version:1,cards:[]},srt:[{start:86399,end:86400,text:'last'}],library:false,effectId:'',params:{},seconds:1,speed:1});assert.equal(job.duration,86400);
});
