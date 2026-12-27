import type { EffectDef, EffectProps } from "../../types";
import { NV_BASE_DEFAULTS, outBack, outCubic, useNvTime } from "../narrative/kit";
import { MwShell, mwControls, plateInOf, type MwParams } from "./shared";

export interface LineDrawParams extends MwParams {
  /** 框里的词 */
  word: string;
  /** 框下面那行小字 */
  sub: string;
  /** 开始画的秒 */
  times: string;
}

const VW = 420;
const VH = 158;

function LineDraw({ params, playToken }: EffectProps<LineDrawParams>) {
  const { t, act } = useNvTime(params, playToken);
  const inP = plateInOf(act);
  // 一笔一笔来:外框 → 词浮出来 → 下划线从左划到右 → 收笔的点
  const frame = outCubic(act(0.15, 0.9));
  const wordIn = outBack(act(0.42, 0.55));
  const under = outCubic(act(0.78, 0.55));
  const dot = outBack(act(1.28, 0.4));
  const breath = 1 + 0.006 * Math.sin(t * 3.1);
  const wordScale = (0.92 + 0.08 * wordIn) * (wordIn > 1 ? 1 : breath);

  return (
    <MwShell params={params} className="nv-ld" inP={inP}>
      <svg className="nv-ld-svg" viewBox={`0 0 ${VW} ${VH}`} width={VW} height={VH}>
        <rect
          className="nv-ld-frame"
          x={9}
          y={14}
          width={VW - 18}
          height={118}
          rx={18}
          pathLength={1}
          strokeDasharray={1}
          strokeDashoffset={1 - frame}
        />
        <path
          className="nv-ld-under"
          d="M 54 112 C 130 102, 236 122, 366 106"
          pathLength={1}
          strokeDasharray={1}
          strokeDashoffset={1 - under}
        />
        <text
          className="nv-ld-word"
          x={VW / 2}
          y={84}
          textAnchor="middle"
          opacity={wordIn > 0 ? 1 : 0}
          style={{ transform: `scale(${wordScale.toFixed(3)})`, transformOrigin: `${VW / 2}px 68px` }}
        >
          {params.word}
        </text>
        <circle className="nv-ld-dot" cx={366} cy={106} r={5 * Math.max(0, dot)} opacity={dot > 0 ? 1 : 0} />
      </svg>
      {params.sub && (
        <div className="mw-cap">
          <i />
          {params.sub}
        </div>
      )}
      <div className="mw-tick">LINE DRAW</div>
    </MwShell>
  );
}

export const lineDrawDef: EffectDef<LineDrawParams> = {
  id: "line-draw",
  name: "LineDraw",
  description:
    "描线 · 外框自己一笔描出来、词浮进来、下划线从左划到右再点一个收笔点 —— 需要「划重点」「圈出来」那一下,讲一个词、一个结论、一条术语时最自然",
  tags: ["生长描画", "逐条落位"],
  defaults: {
    title: "*划重点*的那种感觉",
    note: "框、词、下划线、收笔点依次来",
    word: "先说结论",
    sub: "观众没有耐心等你铺垫",
    times: "0.2",
    ...NV_BASE_DEFAULTS,
  },
  controls: mwControls([
    { key: "word", label: "框里的词", type: "text" },
    { key: "sub", label: "框下面那行小字", type: "text" },
    { key: "times", label: "开始画的秒", type: "text" },
  ]),
  Component: LineDraw,
  selfPosition: true,
};
