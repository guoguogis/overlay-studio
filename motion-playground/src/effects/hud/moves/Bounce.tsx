import type { EffectDef, EffectProps } from "../../types";
import { NV_BASE_DEFAULTS, clamp01, outCubic, px, useNvTime } from "../narrative/kit";
import { MwShell, mwControls, phase, plateInOf, type MwParams } from "./shared";

export interface BounceParams extends MwParams {
  /** 球上那行字 */
  word: string;
  /** 舞台下那行小字 */
  sub: string;
  /** 跳一次几秒 */
  period: number;
}

const HIGH = 96;

function Bounce({ params, playToken }: EffectProps<BounceParams>) {
  const { t, act } = useNvTime(params, playToken);
  const inP = plateInOf(act);
  const period = Math.max(0.7, Number(params.period) || 1.5);

  // 抛物线:起点终点都在地上,中间高,落地时压扁
  const p = phase(t, 0.15, period);
  const h = 4 * p * (1 - p);
  const y = -HIGH * h;
  const nearGround = clamp01((1 - h) * 2.2);
  const squash = nearGround * nearGround;
  const sx = 1 + 0.26 * squash;
  const sy = 1 - 0.24 * squash;
  // 影子跟着高度缩小、变淡
  const wordIn = outCubic(act(0.2, 0.5));

  return (
    <MwShell params={params} className="nv-bo" inP={inP}>
      <div className="mw-stage nv-bo-stage">
        <span className="nv-bo-shadow" style={{ opacity: 0.3 - 0.16 * h, transform: `scaleX(${(1 - 0.4 * h).toFixed(3)})` }} />
        <span className="nv-bo-floor" />
        <span className="nv-bo-ball" style={{ transform: `translate(-50%, ${px(y)}) scale(${sx.toFixed(3)}, ${sy.toFixed(3)})` }} />
        <span className="nv-bo-word" style={{ opacity: clamp01(wordIn) }}>
          {params.word}
        </span>
        <span className="nv-bo-sub" style={{ opacity: clamp01(wordIn), transform: `translateY(${px(8 * (1 - wordIn))})` }}>
          {params.sub}
        </span>
      </div>
      <div className="mw-tick">BOUNCE</div>
    </MwShell>
  );
}

export const bounceDef: EffectDef<BounceParams> = {
  id: "bounce",
  name: "Bounce",
  description:
    "弹跳 · 球一次次落回地面,落地瞬间压扁、离地时拉回原形,影子跟着缩放 —— 讲「反复」「起起落落」「又回到原点」,也可以单纯用来撑住「一直在动」的段落",
  tags: ["翻转轮换", "聚散飞行"],
  defaults: {
    title: "起起落落,还是*那条线*",
    note: "落地压扁,弹起来又拉回原样",
    word: "再来一次",
    sub: "第 4 次了,还是不认输",
    period: 1.5,
    ...NV_BASE_DEFAULTS,
  },
  controls: mwControls([
    { key: "word", label: "球上那行字", type: "text" },
    { key: "sub", label: "舞台下那行小字", type: "text" },
    { key: "period", label: "跳一次几秒", type: "range", min: 0.6, max: 3, step: 0.1 },
  ]),
  Component: Bounce,
  selfPosition: true,
};
