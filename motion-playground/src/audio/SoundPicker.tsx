import { apiUrl } from "../apiBase";
import { useEffect, useRef, useState } from 'react';
import { CAPTION_SOUNDS, isCaptionCardKind } from '../captions/timing.mjs';
import { SFX_SOUNDS } from './library.mjs';
import { cardSoundEvents } from './events.mjs';

export function SoundPicker({kind,params,onChange,onChangeMany,onApplyVolume}:{kind:string;params:Record<string,unknown>;onChange:(key:string,value:unknown)=>void;onChangeMany?:(patch:Record<string,unknown>)=>void;onApplyVolume?:()=>void}) {
  const caption=kind==='caption-track'||isCaptionCardKind(kind);
  const key=caption?'captionSound':'sfx', volumeKey=caption?'captionVolume':'sfxVolume';
  const fileKey=caption?'captionSoundFile':'sfxFile';
  const sounds=caption?CAPTION_SOUNDS:SFX_SOUNDS;
  const value=String(params[key]??'auto')||'auto';
  const volume=Number(params[volumeKey]??.45);
  const audio=useRef<HTMLAudioElement|null>(null);const timer=useRef<number|undefined>(undefined);const frame=useRef<number|undefined>(undefined);
  const [status,setStatus]=useState('');
  const [open,setOpen]=useState(false);
  const [uploading,setUploading]=useState(false);
  const upload=async(file:File|null)=>{
    if(!file)return;
    if(!/\.(mp3|wav|m4a|aac|ogg)$/i.test(file.name)){setStatus('请选择 MP3、WAV、M4A、AAC 或 OGG 音频');return;}
    setUploading(true);
    try{
      const response=await fetch(apiUrl(`/api/upload-demo?name=${encodeURIComponent(file.name)}`),{method:'POST',body:file});
      const data=await response.json();
      if(!data.ok)throw new Error(data.error||'上传失败');
      if(onChangeMany)onChangeMany({[fileKey]:data.src,[key]:'custom-file'});
      else {onChange(fileKey,data.src);onChange(key,'custom-file');}
      setStatus('已选自定义音效');
    }catch(error){setStatus(`上传失败：${String(error)}`);}finally{setUploading(false);}
  };
  const stop=()=>{audio.current?.pause();audio.current=null;clearTimeout(timer.current);cancelAnimationFrame(frame.current??0);setStatus('');};
  useEffect(()=>()=>{audio.current?.pause();clearTimeout(timer.current);cancelAnimationFrame(frame.current??0);},[kind]);
  const preview=(choice=value)=>{
    stop();
    const event=cardSoundEvents([{kind,start:0,end:3.2,params:{...params,[key]:choice,sfxOffset:0,lines:caption?'0|3.2|试听':undefined}}])[0];
    if(!event)return;
    const a=new Audio(event.file);audio.current=a;
    const tick=()=>{if(audio.current!==a)return;
      const elapsed=a.currentTime,left=event.duration-elapsed;
      a.volume=event.volume*Math.max(0,Math.min(1,event.fadeIn?elapsed/event.fadeIn:1,(event.fadeOut??.05)>0?left/(event.fadeOut??.05):1));
      frame.current=requestAnimationFrame(tick);
    };tick();
    setStatus('试听中');a.onended=()=>setStatus('');
    a.play().catch(()=>setStatus('播放失败，请重新点击试听'));
    timer.current=window.setTimeout(stop,event.duration*1000);
  };
  return <section className="pp-sec pp-disclosure sound-picker" aria-label="卡片音效">
    <button type="button" className="pp-sec-head" onClick={()=>setOpen(v=>!v)} aria-expanded={open}>
      <span>卡片音效</span><i>AUDIO</i><b className="pp-disclosure-chevron" aria-hidden="true">⌄</b>
    </button>
    {open && <div className="pp-sec-body">
      <div className="tb-prefs-hint">随卡片入场自动播放</div>
    <label className="ctrl">音效选择<select aria-label="卡片音效选择" className="ctrl-input" value={value} onChange={e=>{stop();onChange(key,e.target.value);}}>
      <option value="auto">自动搭配（按动效类型）</option><option value="none">无音效</option>
      {sounds.map(s=><option key={s.value} value={s.value}>{s.label}</option>)}
      <option value="custom-file">自定义音效</option>
    </select></label>
    {value==='custom-file' && <label className="ctrl">自定义音频文件
      <input type="file" accept="audio/*,.mp3,.wav,.m4a,.aac,.ogg" disabled={uploading} onChange={event=>upload(event.target.files?.[0]??null)} />
      <small className="ctrl-hint">{String(params[fileKey]??'请先选音频；会随工程保存并用于 MOV 混音。')}</small>
    </label>}
    <label className="ctrl">音效偏移（相对入场，秒）<input className="ctrl-input" type="number" min="-3" max="3" step="0.05" value={Number(params.sfxOffset??0)} onChange={event=>onChange('sfxOffset',Number(event.target.value))} /></label>
    <label className="ctrl">触发时机<select className="ctrl-input" value={String(params.sfxSync??'entry')} onChange={event=>onChange('sfxSync',event.target.value)}>
      <option value="entry">只在卡片入场</option><option value="steps">跟随逐项／卡点时间</option>
    </select><small className="ctrl-hint">选择逐项后读取此卡的出现秒数；字幕卡按每句字幕触发。</small></label>
    <label className="ctrl">淡入（秒）<input className="ctrl-input" type="number" min="0" max="3" step="0.05" value={Number(params.sfxFadeIn??0)} onChange={event=>onChange('sfxFadeIn',Math.max(0,Number(event.target.value)))} /></label>
    <label className="ctrl">淡出（秒）<input className="ctrl-input" type="number" min="0" max="3" step="0.05" value={Number(params.sfxFadeOut??0.05)} onChange={event=>onChange('sfxFadeOut',Math.max(0,Number(event.target.value)))} /></label>
    {onApplyVolume && <button type="button" className="apply-all-btn volume-apply" onClick={onApplyVolume}>将当前音量应用到所有卡片</button>}
  <label className="ctrl">音效音量 {Math.round(volume*100)}%<input aria-label="卡片音效音量" type="range" min="0" max="1" step="0.05" value={volume} onChange={e=>{onChange(volumeKey,Number(e.target.value));if(audio.current)audio.current.volume=Number(e.target.value);}} /></label>
    <button className="tb-btn" disabled={value==='none'||(value==='custom-file'&&!params[fileKey])} onClick={()=>preview()}>试听音效</button>{' '}
    <button className="tb-btn" onClick={stop}>停止试听</button><span role="status">{status}</span>
    </div>}
  </section>;
}
