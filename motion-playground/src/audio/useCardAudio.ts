import { useEffect, useMemo, useRef } from 'react';
import { cardSoundEvents, type SoundCard, type SoundEvent } from './events.mjs';
import { CardAudioPlayer } from './player.mjs';
import { previewTime, type PreviewClock } from '../effects/previewClock';

const EMPTY: SoundCard[] = [];
export function useCardAudio(cards: SoundCard[] | undefined, t: number, playing: boolean, seekToken: number, breath = false) {
  const player=useRef<CardAudioPlayer | null>(null);
  if(!player.current)player.current=new CardAudioPlayer();
  const signature=useMemo(()=>JSON.stringify(cardSoundEvents(cards??EMPTY,{breath})),[cards,breath]);
  const events=useMemo(()=>JSON.parse(signature) as SoundEvent[],[signature]);
  useEffect(()=>{const p=player.current!;p.stop();return()=>p.stop();},[events]);
  useEffect(()=>{player.current!.update(events,t,playing,seekToken);},[events,t,playing,seekToken]);
}

export function useLibraryAudio(kind: string, params: Record<string, unknown>, duration: number,
  clock: PreviewClock | null, breath = false) {
  useEffect(() => {
    if (!clock || clock.startedAt === null) return;
    const player = new CardAudioPlayer();
    const events = cardSoundEvents([{ kind, start: 0, end: duration, params }], { breath });
    let raf = 0;
    const tick = () => {
      const t = previewTime(clock) / 1000;
      player.update(events, t, t < duration);
      if (t < duration) raf = requestAnimationFrame(tick);
    };
    tick();
    return () => {
      cancelAnimationFrame(raf);
      player.stop();
    };
  }, [kind, params, duration, clock, breath]);
}
