export interface SoundCard { kind: string; start: number; end?: number; params?: Record<string, unknown> }
export interface SoundEvent { t: number; duration: number; volume: number; file: string; sfx: string; kind: string; fadeIn?: number; fadeOut?: number }
export const KIND_SFX: Record<string, string | null>;
export function cardSoundEvents(cards: SoundCard[], opts?: {breath?: boolean}): SoundEvent[];
