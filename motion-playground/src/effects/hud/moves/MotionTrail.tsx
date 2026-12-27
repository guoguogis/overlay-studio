import type { EffectDef, EffectProps } from "../../types";
import { clamp01, inOutCubic, NV_BASE_DEFAULTS, outCubic, px, useNvTime } from "../narrative/kit";
import { MwShell, mwControls, phase, plateInOf, type MwParams } from "./shared";

export interface MotionTrailParams extends MwParams {
  /** 带着拖尾跑的短句 */
  word: string;
  /** 舞台下那行小字 */
  sub: string;
  /** 一趟来回几秒 */
  period: number;
}

const GHOSTS = 4;
const TRAVEL = 118;

function MotionTrail({ params, playToken }: EffectProps<MotionTrailParams>) {
  const { t, act } = useNvTime(params, playToken);
  const inP = plateInOf(act);
  const period = Math.max(1.2, Number(params.period) || 2.6);

  // 三角波往返:到头不停顿,自己折回来,不会「啪」一下跳回起点
  const run = phase(t, 0.25, period);
  const tri = run < 0.5 ? run * 2 : 2 - run * 2;
  const ease = inOutCubic(tri);
  const x = -TRAVEL + 2 * TRAVEL * ease;
  const dir = run < 0.5 ? 1 : -1;
  // 速度最快时拖尾最长,停住时拖尾收没
  const speed = Math.sin(Math.PI * tri);
  const wordIn = outCubic(act(0.3, 0.6));

  return (
    <MwShell params={params} className="nv-mt" inP={inP}>
      <div className="mw-stage is-flat nv-mt-stage">
        {Array.from({ length: GHOSTS }, (_, i) => {
          const k = i + 1;
          return (
            <span
              className="nv-mt-ghost"
              key={i}
              style={{
                opacity: clamp01(wordIn) * (0.3 - k * 0.05) * speed,
                transform: `translateX(${px(x - dir * 16 * k * speed)}) scale(${(1 - k * 0.02).toFixed(3)})`,
              }}
            >
              {params.word}
            </span>
          );
        })}
        <span
          className="nv-mt-word"
          style={{ opacity: clamp01(wordIn), transform: `translateX(${px(x)}) skewX(${(-dir * 7 * speed).toFixed(2)}deg)` }}
        >
          {params.word}
        </span>
        <span className="nv-mt-rail" />
        <span className="nv-mt-end nv-mt-end--l" />
        <span className="nv-mt-end nv-mt-end--r" />
      </div>
      {params.sub && (
        <div className="mw-cap">
          <i />
          {params.sub}
        </div>
      )}
      <div className="mw-tick">MOTION TRAIL</div>
    </MwShell>
  );
}

export const motionTrailDef: EffectDef<MotionTrailParams> = {
  id: "motion-trail",
  name: "MotionTrail",
  description:
    "运动拖尾 · 一句话带着四层逐渐变淡的残影横向掠过,跑得越快拖尾越长,停下就收没 —— 讲「一路冲过去」「速度感」「这几年怎么过来的」",
  tags: ["聚散飞行", "扫过点亮"],
  defaults: {
    title: "跑起来才有*拖尾*",
    note: "残影是速度留下的证据",
    word: "三年,没停过",
    sub: "停下来的时候,拖尾自己就没了",
    period: 2.6,
    ...NV_BASE_DEFAULTS,
  },
  controls: mwControls([
    { key: "word", label: "带着拖尾跑的短句", type: "text" },
    { key: "sub", label: "舞台下那行小字", type: "text" },
    { key: "period", label: "一趟来回几秒", type: "range", min: 1.2, max: 6, step: 0.2 },
  ]),
  Component: MotionTrail,
  selfPosition: true,
};
