import type { EffectDef, EffectProps } from "../../types";
import { NV_BASE_DEFAULTS, clamp01, outBack, outCubic, px, useNvTime } from "../narrative/kit";
import { MwShell, mwControls, plateInOf, type MwParams } from "./shared";

export interface ImpactShakeParams extends MwParams {
  /** 被砸中的短句 */
  word: string;
  /** 舞台下那行小字 */
  sub: string;
  /** 每隔几秒砸一次 */
  period: number;
}

const HIT = 0.5;

function ImpactShake({ params, playToken }: EffectProps<ImpactShakeParams>) {
  const { t, act } = useNvTime(params, playToken);
  const inP = plateInOf(act);
  const period = Math.max(1.2, Number(params.period) || 3.2);

  // 每一次撞击都是同一条曲线:瞬间最大 → 指数衰减,没有 CSS 抖动
  const since = t - HIT;
  const local = since < 0 ? 0 : since % period;
  const live = since >= 0;
  const decay = live ? Math.exp(-local * 7.5) : 0;
  const sx = Math.sin(local * 62) * 9 * decay;
  const sy = Math.cos(local * 53) * 6 * decay;
  const ring = live ? outCubic(clamp01(local / 0.8)) : 0;
  const ring2 = live ? outCubic(clamp01((local - 0.1) / 0.9)) : 0;

  const wordIn = outBack(act(0.2, 0.5), 2);
  const subIn = outCubic(act(0.85, 0.45));

  return (
    <MwShell params={params} className="nv-is" inP={inP}>
      <div className="mw-stage is-flat nv-is-stage">
        <span className="nv-is-ring" style={{ transform: `scale(${(0.5 + 1.6 * ring).toFixed(3)})`, opacity: live ? 0.55 * (1 - ring) : 0 }} />
        <span className="nv-is-ring" style={{ transform: `scale(${(0.5 + 2.2 * ring2).toFixed(3)})`, opacity: live ? 0.3 * (1 - ring2) : 0 }} />
        <span
          className="nv-is-word"
          style={{ opacity: clamp01(wordIn), transform: `translate(${px(sx)}, ${px(sy)}) scale(${(0.86 + 0.14 * wordIn).toFixed(3)})` }}
        >
          {params.word}
        </span>
        <span className="nv-is-wedge" style={{ opacity: live ? 0.9 * decay : 0 }} />
        <span className="nv-is-sub" style={{ opacity: subIn, transform: `translateY(${px(8 * (1 - subIn))})` }}>
          {params.sub}
        </span>
      </div>
      <div className="mw-tick">IMPACT SHAKE</div>
    </MwShell>
  );
}

export const impactShakeDef: EffectDef<ImpactShakeParams> = {
  id: "impact-shake",
  name: "ImpactShake",
  description:
    "撞击抖动 · 一句话先砸到位,然后每隔几秒被撞一次,画面跟着晃、冲击环往外荡一下就散 —— 讲「这一下很重」「被砸醒了」「别当没看见」,适合强结论和坏消息",
  tags: ["对撞并置", "聚散飞行"],
  defaults: {
    title: "这一下*很重*",
    note: "每撞一次,晃一下就收",
    word: "已经晚了",
    sub: "不是来不及,是没人在做",
    period: 3.2,
    ...NV_BASE_DEFAULTS,
  },
  controls: mwControls([
    { key: "word", label: "被砸中的短句", type: "text" },
    { key: "sub", label: "舞台下那行小字", type: "text" },
    { key: "period", label: "每隔几秒砸一次", type: "range", min: 1.4, max: 6, step: 0.2 },
  ]),
  Component: ImpactShake,
  selfPosition: true,
};
