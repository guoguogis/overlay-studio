export interface Sound { value: string; label: string; semanticHints: string; file: string }
export const SFX_SOUNDS: Sound[];
export const CAPTION_AUTO_SFX: Record<string,string>;
export function soundVolume(value: unknown, fallback?: number): number;
