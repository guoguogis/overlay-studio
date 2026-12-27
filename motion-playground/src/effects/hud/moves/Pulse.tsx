import type { EffectDef, EffectProps } from "../../types";
import { NV_BASE_DEFAULTS, clamp01, outCubic, useNvTime } from "../narrative/kit";
import { MwShell, mwControls, phase, plateInOf, type MwParams } from "./shared";

export interface PulseParams extends MwParams {
  /** 圆心那个词 */
  word: string;
  /** 舞台下那行小字 */
  sub: string;
  /** 一拍几秒 */
  period: number;
}

const RINGS = 3;

function Pulse({ params, playToken }: EffectProps<PulseParams>) {
  const { t, act } = useNvTime(params, playToken);
  const inP = plateInOf(act);
  const period = Math.max(0.9, Number(params.period) || 2);

  const p = phase(t, 0.15, period);
  // 心跳般的缩放:一拍里"紧一下"再松回来
  const beat = Math.exp(-p * 7) * Math.cos(p * 12);
  const dot = 1 + 0.1 * beat;
  const wordIn = outCubic(act(0.25, 0.6));

  return (
    <MwShell params={params} className="nv-pu" inP={inP}>
      <div className="mw-stage is-flat nv-pu-stage">
        {Array.from({ length: RINGS }, (_, i) => {
          const q = (p + i / RINGS) % 1;
          const e = outCubic(q);
          return (
            <span
              key={i}
              className="nv-pu-ring"
              style={{ transform: `scale(${(0.32 + 1.6 * e).toFixed(3)})`, opacity: 0.5 * (1 - e) }}
            />
          );
        })}
        <span className="nv-pu-dot" style={{ transform: `scale(${dot.toFixed(4)})` }} />
        <span className="nv-pu-word" style={{ opacity: clamp01(wordIn) }}>
          {params.word}
        </span>
      </div>
      {params.sub && (
        <div className="mw-cap">
          <i />
          {params.sub}
        </div>
      )}
      <div className="mw-tick">PULSE</div>
    </MwShell>
  );
}

export const pulseDef: EffectDef<PulseParams> = {
  id: "pulse",
  name: "Pulse",
  description:
    "脉动 · 圆心紧一下就松,外圈一波波荡出去、越远越淡 —— 讲「还在跳」「活着」「一直在发生」,常用来给一句短结论添呼吸",
  tags: ["聚散飞行", "生长描画"],
  defaults: {
    title: "它一直*在跳*",
    note: "紧一下,松回来,再荡一圈出去",
    word: "还活着",
    sub: "只是你看不见它在跳",
    period: 2,
    ...NV_BASE_DEFAULTS,
  },
  controls: mwControls([
    { key: "word", label: "圆心那个词", type: "text" },
    { key: "sub", label: "舞台下那行小字", type: "text" },
    { key: "period", label: "一拍几秒", type: "range", min: 0.8, max: 5, step: 0.1 },
  ]),
  Component: Pulse,
  selfPosition: true,
};
