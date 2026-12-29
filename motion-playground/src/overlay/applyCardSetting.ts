import { EFFECTS } from '../effects/registry';
import type { Control } from '../effects/types';
import { isCaptionCardKind } from '../captions/timing.mjs';
import { soundVolume } from '../audio/library.mjs';
import type { OverlayCard } from './types';

const placement = new Set(['offsetX', 'offsetY', 'position', 'side', 'corner', 'captionY', 'captionBottom']);
const sizes = new Set(['scale', 'fontSize', 'captionSize', 'captionEmphasis']);
const universalDefaults: Record<string, number | string> = {
  offsetX: 0, offsetY: 0, scale: 1,
  vTier: '',
};
const volumeKey = (kind: string) => kind === 'caption-track' || isCaptionCardKind(kind) ? 'captionVolume' : 'sfxVolume';

export function canApplyCardSetting(control: Control): boolean {
  return control.type === 'color' || control.key === 'accent' || placement.has(control.key) || sizes.has(control.key);
}

/** Copy one setting only. Different effect families retain their own sound and content. */
export function applyCardSetting(cards: OverlayCard[], source: OverlayCard, key: string, colorRevision?: number, targetIds?: ReadonlySet<string>): OverlayCard[] {
  const def = EFFECTS.find(d => d.id === source.kind);
  const values = { ...def?.defaults, ...source.params };
  const audio = key === 'volume';
  const control = def?.controls.find(c => c.key === key);
  if (!audio && !(key in universalDefaults) && (!control || !canApplyCardSetting(control))) return cards;
  const value = audio ? soundVolume(values[volumeKey(source.kind)]) : values[key] ?? universalDefaults[key];
  if (value === undefined) return cards;
  return cards.map(card => {
    if (targetIds && !targetIds.has(card.id)) return card;
    const targetDef = EFFECTS.find(d => d.id === card.kind);
    const target = targetDef?.controls.find(c => c.key === key);
    if (!audio && !(key in universalDefaults)) {
      if (!target || target.type !== control?.type) return card;
      if (target.type === 'select' && !target.options.some(o => o.value === value)) return card;
      if (target.type === 'range' && (typeof value !== 'number' || !Number.isFinite(value) || value < target.min || value > target.max)) return card;
    }
    const targetKey = audio ? volumeKey(card.kind) : key;
    const currentValue = card.params[targetKey] ?? (targetDef?.defaults as Record<string, unknown> | undefined)?.[targetKey];
    if (currentValue === value && !(key === "color" && card.params.__localTextColor !== true)) return card;
    const params = { ...card.params, [audio ? volumeKey(card.kind) : key]: value };
    if (key === 'color' || key === 'textColor') {
      params.__localTextColor = true;
      params.__textColorRev = colorRevision ?? Date.now();
    }
    // Legacy bottom anchoring and temporary centering otherwise override these controls.
    if (key === 'captionY') delete params.captionBottom;
    if (['captionY', 'captionBottom', 'position', 'side', 'corner'].includes(key)) params.centerOnStage = false;
    return { ...card, params };
  });
}
