import type { EffectDef } from '../types';
import { CaptionCard, CAPTION_CARD_DEFAULTS, captionCardControls, type CaptionCardParams } from './CaptionCard';
export const captionRevealDef: EffectDef<CaptionCardParams> = {
  
  id: "caption-reveal", name: "逐字浮现", description: "柔和上浮，适合日常讲述与解释",
  addedAt: "2026-09-30",
  selfPosition: true, vTier: "still", tags: ["扫过点亮"],
  stylePack: { id: "animated-captions", component: "reveal",
    variants: [{ label: "标准字幕", value: "default" }], semanticHints: ["讲解", "叙述", "定义", "解释"] },
  defaults: { ...CAPTION_CARD_DEFAULTS, title: "把每句话讲清楚", keyword: "讲清楚", captionStyle: "reveal" },
  controls: captionCardControls,
  Component: props => <CaptionCard {...props} style="reveal" />,
};
