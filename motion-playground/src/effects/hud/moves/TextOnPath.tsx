import { useId } from "react";
import type { EffectDef, EffectProps } from "../../types";
import { NV_BASE_DEFAULTS, outCubic, useNvTime } from "../narrative/kit";
import { MwShell, mwControls, plateInOf, type MwParams } from "./shared";

export interface TextOnPathParams extends MwParams {
  /** 沿弧线走的那句话 */
  word: string;
  /** 舞台下那行小字 */
  sub: string;
  /** 文字字号 */
  size: number;
}

const VW = 430;
const VH = 158;
const ARC = "M 24 118 C 92 26, 210 152, 406 54";

function TextOnPath({ params, playToken }: EffectProps<TextOnPathParams>) {
  const { act } = useNvTime(params, playToken);
  const inP = plateInOf(act);
  const clipId = useId().replace(/[:]/g, "");
  const pathId = `${clipId}-p`;
  const size = Math.max(16, Math.min(40, Number(params.size) || 27));

  const draw = outCubic(act(0.15, 0.85));
  // 文字跟着画出来的那一段露出来:裁剪框宽度就是进度
  const reveal = 20 + (VW + 20) * outCubic(act(0.35, 0.85));

  return (
    <MwShell params={params} className="nv-tp" inP={inP}>
      <svg className="nv-tp-svg" viewBox={`0 0 ${VW} ${VH}`} width={VW} height={VH}>
        <defs>
          <clipPath id={clipId}>
            <rect x={-20} y={-10} width={reveal} height={VH + 20} />
          </clipPath>
          <path id={pathId} d={ARC} />
        </defs>
        <path className="nv-tp-guide" d={ARC} pathLength={1} strokeDasharray={1} strokeDashoffset={1 - draw} />
        <g clipPath={`url(#${clipId})`}>
          <text className="nv-tp-text" fontSize={size}>
            <textPath href={`#${pathId}`} startOffset="2%" spacing="auto">
              {params.word}
            </textPath>
          </text>
        </g>
        <circle className="nv-tp-dot" cx={24} cy={118} r={4} opacity={draw > 0.02 ? 1 : 0} />
      </svg>
      {params.sub && (
        <div className="mw-cap">
          <i />
          {params.sub}
        </div>
      )}
      <div className="mw-tick">TEXT ON PATH</div>
    </MwShell>
  );
}

export const textOnPathDef: EffectDef<TextOnPathParams> = {
  id: "text-on-path",
  name: "TextOnPath",
  description:
    "路径文字 · 一句话沿着一条弧线排开,弧线先自己画出来,字再顺着它露出来 —— 讲「顺着这个思路」「一路下来」「不是直的」,给流程和趋势一点方向感",
  tags: ["生长描画", "逐条落位"],
  defaults: {
    title: "话是*顺着路*说的",
    note: "先有弧线,字才排上去",
    word: "一路都在拐弯",
    sub: "你以为走的是直线",
    size: 27,
    ...NV_BASE_DEFAULTS,
  },
  controls: mwControls([
    { key: "word", label: "沿弧线走的那句话", type: "text" },
    { key: "sub", label: "舞台下那行小字", type: "text" },
    { key: "size", label: "文字字号", type: "range", min: 16, max: 40, step: 1 },
  ]),
  Component: TextOnPath,
  selfPosition: true,
};
