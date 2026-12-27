import type { EffectDef, EffectProps } from "../../types";
import { NV_BASE_DEFAULTS, clamp01, outBack, px, useNvTime } from "../narrative/kit";
import { MwShell, mwControls, plateInOf, type MwParams } from "./shared";

export interface WiggleParams extends MwParams {
  /** 挂着摆的那个词 */
  word: string;
  /** 舞台下那行小字 */
  sub: string;
  /** 摆在几度以内 */
  deg: number;
}

function Wiggle({ params, playToken }: EffectProps<WiggleParams>) {
  const { t, act } = useNvTime(params, playToken);
  const inP = plateInOf(act);
  const deg = Math.max(1, Math.min(20, Number(params.deg) || 7));

  // 两个频率不同的正弦叠在一起,摆动就不会像节拍器一样死板
  const swing = (Math.sin(t * 2.05) * 0.72 + Math.sin(t * 3.6 + 1.2) * 0.28) * deg;
  const wordIn = outBack(act(0.25, 0.55), 1.6);

  return (
    <MwShell params={params} className="nv-wg" inP={inP}>
      <div className="mw-stage is-flat nv-wg-stage">
        <span className="nv-wg-pin" />
        <span className="nv-wg-string" style={{ transform: `rotate(${swing.toFixed(2)}deg)` }} />
        <div className="nv-wg-pivot" style={{ transform: `rotate(${swing.toFixed(2)}deg)` }}>
          <span className="nv-wg-card" style={{ opacity: clamp01(wordIn), transform: `translateY(${px(10 * (1 - wordIn))})` }}>
            {params.word}
          </span>
        </div>
      </div>
      {params.sub && (
        <div className="mw-cap">
          <i />
          {params.sub}
        </div>
      )}
      <div className="mw-tick">WIGGLE</div>
    </MwShell>
  );
}

export const wiggleDef: EffectDef<WiggleParams> = {
  id: "wiggle",
  name: "Wiggle",
  description:
    "摇摆 · 一块牌子挂在钉子上,一直轻轻晃,幅度不大但永远不停,像被风吹着 —— 讲「还不稳」「悬着」「随时会变」,也可以让静态画面别太死",
  tags: ["翻转轮换", "聚散飞行"],
  defaults: {
    title: "还*悬着*呢",
    note: "两个频率叠在一起,晃得不生硬",
    word: "没定下来",
    sub: "谁都不敢先松手",
    deg: 7,
    ...NV_BASE_DEFAULTS,
  },
  controls: mwControls([
    { key: "word", label: "挂着摆的那个词", type: "text" },
    { key: "sub", label: "舞台下那行小字", type: "text" },
    { key: "deg", label: "摆在几度以内", type: "range", min: 1, max: 20, step: 1 },
  ]),
  Component: Wiggle,
  selfPosition: true,
};
