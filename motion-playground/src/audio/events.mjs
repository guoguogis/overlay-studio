import { captionSoundEvents, isCaptionCardKind } from '../captions/timing.mjs';
import { soundVolume } from './library.mjs';
export const KIND_SFX = {
    // 计数/数据 → 数字上升
    "stat-proof": "rise", odometer: "rise", "number-beats": "rise", "ring-metric": "rise",
    "metric-focus": "rise", "bar-race": "rise", "rank-bars": "rise", "compare-split": "rise",
    "growth-curve": "rise", "diverge-lines": "rise",
    // 盖章/落锤/爆点/巨字 → 重击
    "strike-flip": "impact", "rule-card": "impact", "win-lose": "impact", "versus-card": "impact", "icon-veto": "impact",
    "word-flank": "impact", "burst-halo": "impact", "char-assemble": "impact",
    // 满屏运镜/转场 → 嗖
    "screen-demo": "whoosh", "focus-card": "whoosh", "pip-shrink": "whoosh", "layout-shot": "whoosh", "focus-takeover": "whoosh",
    "punch-zoom": "whoosh", "cam-pan": "whoosh-soft", "doc-scroll": "whoosh-soft",
    "light-sweep": "sparkle", "glow-badges": "sparkle",
    // 照片/截图 → 快门;多图弹入 → 连环 pop
    "cover-stack": "shutter", "proof-shot": "shutter", "quote-cite": "shutter",
    "project-window": "shutter", "phone-shot": "shutter", "ui-callout": "shutter",
    "photo-halo": "pop-cluster", "magic-bento": "pop-cluster", "icon-pop": "pop", "formula-pill": "pop",
    // 打字/代码/故障
    "terminal-3d": "type", "type-shift": "type", "decrypt-text": "glitch", "letter-glitch": "glitch",
    // 结构/步骤/清单/名牌
    "chapter-bar": "chime", checklist: "ding", "step-timeline": "click", "stepper-flow": "click",
    "timeline-h": "click", "outline-tree": "click", "flow-chart": "click",
    "entity-chips": "click", "info-board": "click", "section-head": "whoosh-soft",
    // 氛围层不配音效
    "ambient-wash": null, "caption-track": null,
  };

export function cardSoundEvents(cards, opts = {}) {
 const generic=cards.filter(c=>!isCaptionCardKind(c.kind)).flatMap(c=>{
  const p=c.params||{};
  const name=p.sfx==='none'?null:(!p.sfx||p.sfx==='auto'?(c.kind in KIND_SFX?KIND_SFX[c.kind]:'pop-light'):p.sfx);
  const custom=typeof p.sfxFile==='string' && /^\/(demo|_media)\/(?!\.{1,2}(?:\?|$))[^/?#]+(?:\?v=\d+)?$/i.test(p.sfxFile) ? p.sfxFile : null;
  if(!name || (name==='custom-file'&&!custom) || (name!=='custom-file'&&!(/^[a-z0-9-]+$/).test(name)))return [];
  const offset=Math.max(-3,Math.min(3,Number(p.sfxOffset)||0));
  const rawTimes=c.kind==='pin-board' ? (p.times?.trim() ? p.times : p.itemTimes) : p.itemTimes||p.stepTimes||p.times;
  const points=p.sfxSync==='steps' && typeof rawTimes==='string' && rawTimes.trim()
    ? rawTimes.split('|').map(value=>Number(value.trim())).filter(value=>Number.isFinite(value)&&value>=0)
    : p.sfxSync==='steps' && c.kind==='pin-board'
      ? String(p.items??'').split('|').filter(Boolean).map((_,index)=>.4+index*(Number(p.stepMs)||4000)/1000)
      : [0];
  const liveBoard=c.kind==='info-board' && p.breath!==false && (p.breath===true || p.live===true || opts.breath===true);
  const rowTimes=String(p.times??'').split('|').map(v=>parseFloat(v));
  const hits=liveBoard ? String(p.rows??'').split('\n').filter(v=>v.trim()).map((_,i)=>({relative:Number.isFinite(rowTimes[i])?rowTimes[i]:i*2.5,sound:name})) : points.map(relative=>({relative,sound:name}));
  if(liveBoard && Number.isFinite(c.end))hits.push({relative:Math.max(0,c.end-c.start-.85),sound:'whoosh-soft'});
  return hits.flatMap(({relative,sound})=>{
    const t=Math.max(0,c.start+offset+relative);
    const duration=Math.min(3.2,Number.isFinite(c.end)?Math.max(0,c.end-t):3.2);
    return duration>0?[{t,duration,volume:soundVolume(p.sfxVolume),file:sound==='custom-file'?custom:'/sfx/'+sound+'.mp3',sfx:sound,kind:c.kind,
      fadeIn:Math.max(0,Math.min(duration,Number(p.sfxFadeIn)||0)),fadeOut:Math.max(0,Math.min(duration,p.sfxFadeOut==null?.05:Number(p.sfxFadeOut)||0))}]:[];
  });
 });
 return [...generic,...captionSoundEvents(cards).map(e=>({...e,duration:Math.min(3.2,e.duration)}))].sort((a,b)=>a.t-b.t);
}
