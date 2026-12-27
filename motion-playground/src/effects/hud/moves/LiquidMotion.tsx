import type { EffectDef, EffectProps } from "../../types";
import { NV_BASE_DEFAULTS, outCubic, useNvTime } from "../narrative/kit";
import { breathAt, MwShell, mwControls, plateInOf, type MwParams } from "./shared";

export interface LiquidMotionParams extends MwParams {
  /** 液体里那行字 */
  word: string;
  /** 舞台下那行小字 */
  sub: string;
  /** 流动快慢 */
  speed: number;
}

function LiquidMotion({ params, playToken }: EffectProps<LiquidMotionParams>) {
  const { t, act } = useNvTime(params, playToken);
  const inP = plateInOf(act);
  const speed = Math.max(0.4, Number(params.speed) || 1.2);

  // 四个角的半径各自呼吸,同一个圆角框就在"流动"
  const a = breathAt(t * speed, 1.45);
  const b = breathAt(t * speed, 1.1, 2.2);
  const c = breathAt(t * speed, 1.85, 4.1);
  const d = breathAt(t * speed, 1.3, 1.1);
  const radius = `${(46 + 10 * a).toFixed(1)}% ${(54 - 9 * b).toFixed(1)}% ${(56 + 8 * c).toFixed(1)}% ${(44 - 7 * d).toFixed(1)}% / ${(50 - 8 * b).toFixed(1)}% ${(57 + 7 * a).toFixed(1)}% ${(43 - 9 * c).toFixed(1)}% ${(52 + 6 * d).toFixed(1)}%`;

  const wordIn = outCubic(act(0.3, 0.7));

  return (
    <MwShell params={params} className="nv-lm" inP={inP}>
      <div className="mw-stage is-flat nv-lm-stage">
        <span className="nv-lm-blob" style={{ borderRadius: radius, transform: `rotate(${(-4 + 8 * a).toFixed(2)}deg)` }} />
        <span
          className="nv-lm-drop nv-lm-drop--a"
          style={{ transform: `translate(${(70 + 10 * b).toFixed(1)}px, ${(-34 + 9 * c).toFixed(1)}px)`, borderRadius: `${(48 + 12 * c).toFixed(1)}% ${(52 - 12 * c).toFixed(1)}% 50% 50%` }}
        />
        <span
          className="nv-lm-drop nv-lm-drop--b"
          style={{ transform: `translate(${(-78 + 8 * c).toFixed(1)}px, ${(28 + 10 * a).toFixed(1)}px)`, borderRadius: `50% ${(46 + 14 * a).toFixed(1)}% ${(54 - 14 * a).toFixed(1)}% 50%` }}
        />
        <span className="nv-lm-word" style={{ opacity: wordIn, transform: `scale(${(0.92 + 0.08 * wordIn).toFixed(3)})` }}>
          {params.word}
        </span>
      </div>
      {params.sub && (
        <div className="mw-cap">
          <i />
          {params.sub}
        </div>
      )}
      <div className="mw-tick">LIQUID</div>
    </MwShell>
  );
}

export const liquidMotionDef: EffectDef<LiquidMotionParams> = {
  id: "liquid-motion",
  name: "LiquidMotion",
  description:
    "液态流动 · 一块液体自己在变形,角一直换位置,旁边两滴跟着晃 —— 讲「正在变化中」「说不清但确实在动」,给抽象趋势、情绪、不确定性一个形状",
  tags: ["聚散飞行", "玻璃虚化"],
  defaults: {
    title: "它*正在变*,还没定",
    note: "形状一直在流,但始终是同一块",
    word: "还在长",
    sub: "现在下结论都太早",
    speed: 1.2,
    ...NV_BASE_DEFAULTS,
  },
  controls: mwControls([
    { key: "word", label: "液体里那行字", type: "text" },
    { key: "sub", label: "舞台下那行小字", type: "text" },
    { key: "speed", label: "流动快慢", type: "range", min: 0.4, max: 3, step: 0.1 },
  ]),
  Component: LiquidMotion,
  selfPosition: true,
};
