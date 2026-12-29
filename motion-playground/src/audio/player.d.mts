import type { SoundEvent } from './events.mjs';
export class CardAudioPlayer {
  constructor(createAudio?: (file:string)=>HTMLAudioElement);
  stop(): void;
  update(events: SoundEvent[], t:number, enabled:boolean, token?:number): void;
}
