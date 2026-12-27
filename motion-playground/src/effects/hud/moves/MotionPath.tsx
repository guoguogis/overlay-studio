import type { EffectDef, EffectProps } from "../../types";
import { NV_BASE_DEFAULTS, clamp01, outCubic, useNvTime } from "../narrative/kit";
import { MwShell, mwControls, phase, plateInOf, type MwParams } from "./shared";

export interface MotionPathParams extends MwParams {
  /** 路上那句话 */
  word: string;
  /** 舞台下那行小字 */
  sub: string;
  /** 走完一趟几秒 */
  period: number;
}

const VW = 430;
const VH = 150;
const P0 = [34, 118];
const P1 = [128, 8];
const P2 = [268, 152];
const P3 = [398, 44];

/** 三次贝塞尔:算点,不依赖浏览器的 offset-path */
function bez(s: number) {
  const u = 1 - s;
  const x = u * u * u * P0[0] + 3 * u * u * s * P1[0] + 3 * u * s * s * P2[0] + s * s * s * P3[0];
  const y = u * u * u * P0[1] + 3 * u * u * s * P1[1] + 3 * u * s * s * P2[1] + s * s * s * P3[1];
  return [x, y];
}

function MotionPath({ params, playToken }: EffectProps<MotionPathParams>) {
  const { t, act } = useNvTime(params, playToken);
  const inP = plateInOf(act);
  const period = Math.max(1.4, Number(params.period) || 3.2);

  // 路径先画出来,点再走;走完停在终点,下一轮重新画
  const run = phase(t, 0.35, period);
  const draw = outCubic(clamp01(run / 0.42));
  const travel = outCubic(clamp01((run - 0.2) / 0.66));
  const [cx, cy] = bez(travel);
  const [lx, ly] = bez(clamp01(travel - 0.12));

  return (
    <MwShell params={params} className="nv-mp" inP={inP}>
      <svg className="nv-mp-svg" viewBox={`0 0 ${VW} ${VH}`} width={VW} height={VH}>
        <path
          className="nv-mp-guide"
          d={`M ${P0[0]} ${P0[1]} C ${P1[0]} ${P1[1]}, ${P2[0]} ${P2[1]}, ${P3[0]} ${P3[1]}`}
          pathLength={1}
          strokeDasharray="0.012 0.026"
          opacity={0.5}
        />
        <path
          className="nv-mp-path"
          d={`M ${P0[0]} ${P0[1]} C ${P1[0]} ${P1[1]}, ${P2[0]} ${P2[1]}, ${P3[0]} ${P3[1]}`}
          pathLength={1}
          strokeDasharray={1}
          strokeDashoffset={1 - draw}
        />
        <line className="nv-mp-tail" x1={lx} y1={ly} x2={cx} y2={cy} opacity={travel > 0.02 ? 0.7 : 0} />
        <circle className="nv-mp-dot" cx={cx} cy={cy} r={7} opacity={travel > 0 ? 1 : 0} />
        <circle className="nv-mp-halo" cx={cx} cy={cy} r={16} opacity={travel > 0 ? 0.24 : 0} />
        <circle className="nv-mp-end" cx={P3[0]} cy={P3[1]} r={4} opacity={draw > 0.96 ? 1 : 0.25} />
      </svg>
      <div className="nv-mp-word" style={{ opacity: clamp01(act(0.9, 0.5)) }}>
        {params.word}
      </div>
      {params.sub && (
        <div className="mw-cap">
          <i />
          {params.sub}
        </div>
      )}
      <div className="mw-tick">MOTION PATH</div>
    </MwShell>
  );
}

export const motionPathDef: EffectDef<MotionPathParams> = {
  id: "motion-path",
  name: "MotionPath",
  description:
    "运动路径 · 曲线先自己画出来,一个点沿着它走、尾巴跟着收,到终点停住 —— 讲「顺着这条路走」「路径本身比终点重要」「过程是这样的」",
  tags: ["生长描画", "聚散飞行"],
  defaults: {
    title: "路先出来,*点才走*",
    note: "先看清路,再谈走多快",
    word: "路径比速度重要",
    sub: "方向错了,跑得越快越远",
    period: 3.2,
    ...NV_BASE_DEFAULTS,
  },
  controls: mwControls([
    { key: "word", label: "路上那句话", type: "text" },
    { key: "sub", label: "舞台下那行小字", type: "text" },
    { key: "period", label: "走完一趟几秒", type: "range", min: 1.6, max: 8, step: 0.2 },
  ]),
  Component: MotionPath,
  selfPosition: true,
};
