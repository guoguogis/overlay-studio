import type { EffectDef, EffectProps } from "../../types";
import { clamp01, NV_BASE_DEFAULTS, outBack, outCubic, px, useNvTime } from "../narrative/kit";
import { MwShell, mwControls, plateInOf, type MwParams } from "./shared";

export interface PopInParams extends MwParams {
  /** 弹出来的那个词 */
  word: string;
  /** 词下面那行小字 */
  sub: string;
  /** 弹起的秒 */
  times: string;
}

function PopIn({ params, playToken }: EffectProps<PopInParams>) {
  const { t, act } = useNvTime(params, playToken);
  const inP = plateInOf(act);
  // 三拍:光环先荡开 → 词弹出来(过冲收住) → 小字跟着浮上来
  const ring = outCubic(act(0.12, 0.85));
  const ring2 = outCubic(act(0.34, 0.85));
  const pop = outBack(act(0.18, 0.55), 2.1);
  const sub = outCubic(act(0.62, 0.45));
  const breath = 1 + 0.008 * Math.sin(t * 3.2);

  return (
    <MwShell params={params} className="nv-pi" inP={inP}>
      <div className="mw-stage">
        <span
          className="nv-pi-ring"
          style={{ transform: `scale(${(0.35 + 1.5 * ring).toFixed(3)})`, opacity: 0.55 * (1 - ring) }}
        />
        <span
          className="nv-pi-ring"
          style={{ transform: `scale(${(0.35 + 2.1 * ring2).toFixed(3)})`, opacity: 0.32 * (1 - ring2) }}
        />
        <span
          className="mw-big nv-pi-word"
          style={{
            opacity: clamp01(pop),
            transform: `scale(${(0.55 + 0.45 * pop).toFixed(4)}) rotate(${(-7 * (1 - pop)).toFixed(2)}deg)`,
          }}
        >
          {params.word}
        </span>
        <span
          className="nv-pi-sub"
          style={{
            opacity: sub,
            transform: `translateY(${px(10 * (1 - sub))}) scale(${breath.toFixed(4)})`,
          }}
        >
          {params.sub}
        </span>
      </div>
      <div className="mw-tick">POP-IN</div>
    </MwShell>
  );
}

export const popInDef: EffectDef<PopInParams> = {
  id: "pop-in",
  name: "PopIn",
  description:
    "弹出 · 光环先荡开、词带着过冲弹到定稿位、小字随后浮上来 —— 需要「这个词自己蹦出来」的那一下,单个关键词、片头标题、口播里的重点词",
  tags: ["聚散飞行", "逐条落位"],
  defaults: {
    title: "这一下要*弹*出来",
    note: "光环荡开 → 词过冲 → 小字浮上",
    word: "直接说",
    sub: "别铺垫,第一句就给结论",
    times: "0.3",
    ...NV_BASE_DEFAULTS,
  },
  controls: mwControls([
    { key: "word", label: "弹出来的词", type: "text" },
    { key: "sub", label: "词下面那行小字", type: "text" },
    { key: "times", label: "弹起的秒", type: "text" },
  ]),
  Component: PopIn,
  selfPosition: true,
};
