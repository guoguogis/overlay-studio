/** Shared clock controls every voice; pause/seek/unmount never leave orphan audio. */
export class CardAudioPlayer {
  constructor(createAudio = file => new Audio(file)) { this.createAudio=createAudio; this.voices=new Map(); this.previous=null; this.token=null; }
  stop() { for(const {audio} of this.voices.values())audio.pause(); this.voices.clear(); this.previous=null; }
  update(events,t,enabled,token=0) {
    if(!enabled) { this.stop(); this.token=token; return; }
    if(this.token!==token || (this.previous!==null && (t<this.previous || t-this.previous>.35)))this.stop();
    this.token=token;
    const previous=this.previous;this.previous=t;
    for(const [key,voice] of this.voices) {
      const remaining=voice.event.t+voice.event.duration-t;
      if(remaining<=0) { voice.audio.pause();this.voices.delete(key); }
      else voice.audio.volume=this.gain(voice.event,t);
    }
    events.forEach((event,index)=>{
      const key=index;
      const elapsed=t-event.t;
      const due=previous===null ? elapsed>=0&&elapsed<event.duration : event.t>previous&&event.t<=t;
      if(!due||elapsed>=event.duration||this.voices.has(key))return;
      const audio=this.createAudio(event.file);
      audio.volume=this.gain(event,t);
      audio.currentTime=Math.max(0,elapsed);
      this.voices.set(key,{audio,event});
      const result=audio.play();
      result?.catch(()=>{ if(this.voices.get(key)?.audio===audio)this.voices.delete(key); });
    });
  }
  gain(event,t) {
    const elapsed=Math.max(0,t-event.t);
    const left=event.t+event.duration-t;
    const fadeIn=event.fadeIn??0,fadeOut=event.fadeOut??.05;
    return event.volume*Math.min(1,fadeIn>0?elapsed/fadeIn:1,fadeOut>0?left/fadeOut:1);
  }
}
