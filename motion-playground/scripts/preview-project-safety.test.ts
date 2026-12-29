import assert from 'node:assert/strict';
import {test} from 'node:test';
import {parseOverlay, type OverlayDoc} from '../src/overlay/types';
import {projectDocument,withSrtCaptionTrack,visibleCards} from '../src/overlay/project';
import {cardSoundEvents} from '../src/audio/events.mjs';
const card=(id:string,start=0,params:Record<string,unknown>={quote:'正文',author:'署名'})=>({id,kind:'quote-lockup',start,end:5,params});
test('a legacy card with invalid parameters does not discard other valid cards',()=>{
 const result=parseOverlay({version:1,cards:[card('bad',0,{quote:[]}),card('good')]});
 assert(result.doc,result.error);assert.deepEqual(result.doc.cards.map(c=>c.id),['good']);assert.equal(result.dropped?.[0].n,1);
});
test('legacy imports retain chronological stacking while newly saved manual layers roundtrip',()=>{
 const raw:OverlayDoc={version:1,cards:[card('later',2),card('earlier',0)]};
 assert.deepEqual(parseOverlay(raw).doc?.cards.map(c=>c.id),['earlier','later']);
 const saved=projectDocument(raw,null);assert.deepEqual(parseOverlay(saved).doc?.cards.map(c=>c.id),['later','earlier']);
});
test('pin board sounds use the same legacy times precedence as the picture',()=>{
 const events=cardSoundEvents([{kind:'pin-board',start:0,end:8,params:{items:'甲|乙',times:'0|3',itemTimes:'0|1',sfx:'ding',sfxSync:'steps'}}]);
 assert.deepEqual(events.map(e=>e.t),[0,3]);
});

test('legacy SRT stays reference-only without hiding its existing caption cards',()=>{
 const raw={version:1,cards:[{id:'caption',kind:'caption-track',start:0,end:5,params:{lines:'0|5|原字幕'}}]};
 const doc=parseOverlay(raw).doc!; const lines=[{index:1,start:0,end:5,text:'参考字幕'}];
 assert.equal(doc.autoSrt,false);assert.equal(visibleCards(withSrtCaptionTrack(doc,lines)).length,1);
 assert.equal(withSrtCaptionTrack({...doc,autoSrt:true},lines).cards.length,2);
});
test('review origin and explicit caption choice survive file and browser documents',()=>{
 const doc:OverlayDoc={version:1,projectId:'stable',captionsVisible:true,autoSrt:true,cards:[card('later',2),card('early')]};
 const saved=projectDocument(doc,null,null,{...doc,cards:[card('origin')]});
 const restored=parseOverlay(JSON.stringify(saved)).doc!;
 assert.equal(restored.projectId,'stable');assert.equal(restored.autoSrt,true);assert.equal(restored.reviewOrigin?.cards[0].id,'origin');
 assert.deepEqual(restored.cards.map(c=>c.id),['later','early']);
});
