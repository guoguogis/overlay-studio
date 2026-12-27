import type { EffectDef, EffectProps } from "../../types";
import { NV_BASE_DEFAULTS, clamp01, outCubic, px, useNvTime } from "../narrative/kit";
import { MwShell, mwControls, rnd, plateInOf, type MwParams } from "./shared";

export interface StopMotionParams extends MwParams {
  /** 一格一格挪的那个词 */
  word: string;
  /** 舞台下那行小字 */
  sub: string;
  /** 一秒几格 */
  fps: number;
}

const STEPS = 10;

function StopMotion({ params, playToken }: EffectProps<StopMotionParams>) {
  const { t, act } = useNvTime(params, playToken);
  const inP = plateInOf(act);
  const fps = Math.max(3, Math.min(15, Number(params.fps) || 7));

  // 一切都是"格":先量化到秒,再在格内保持不动 —— 手工摆拍就是这个味道
  const frame = Math.floor(t * fps);
  const step = frame % STEPS;
  const x = -132 + (264 / (STEPS - 1)) * step;
  // 每一格都有轻微的摆位偏差(手摆的,不会分毫不差)
  const jitterX = (rnd(frame * 2.3) - 0.5) * 7;
  const jitterY = (rnd(frame * 5.1) - 0.5) * 6;
  const tilt = (rnd(frame * 7.9) - 0.5) * 9;
  const wordIn = outCubic(act(0.25, 0.55));

  return (
    <MwShell params={params} className="nv-so" inP={inP}>
      <div className="mw-stage is-flat nv-so-stage">
        <span className="nv-so-rule" />
        {Array.from({ length: STEPS }, (_, i) => (
          <span
            key={i}
            className="nv-so-tick"
            style={{ left: `${(8 + (84 / (STEPS - 1)) * i).toFixed(2)}%`, opacity: i <= step ? 0.5 : 0.16 }}
          />
        ))}
        <span
          className="nv-so-chip"
          style={{
            opacity: clamp01(wordIn),
            transform: `translate(${px(x + jitterX)}, ${px(jitterY)}) rotate(${tilt.toFixed(2)}deg)`,
          }}
        >
          {params.word}
        </span>
      </div>
      {params.sub && (
        <div className="mw-cap">
          <i />
          {params.sub}
        </div>
      )}
      <div className="mw-tick">STOP MOTION · {fps.toFixed(0)}FPS</div>
    </MwShell>
  );
}

export const stopMotionDef: EffectDef<StopMotionParams> = {
  id: "stop-motion",
  name: "StopMotion",
  description:
    "定格 · 东西一格一格地挪过去,每格之间还差一点点位置,像手工摆拍出来的 —— 讲「一点点磨出来的」「笨办法但有手感」,也适合做复古、手作、慢工出细活的段落",
  tags: ["逐条落位", "翻转轮换"],
  defaults: {
    title: "一格一格*挪*过去",
    note: "每格都差一点点,才对味",
    word: "磨了七版",
    sub: "好看的都不快",
    fps: 7,
    ...NV_BASE_DEFAULTS,
  },
  controls: mwControls([
    { key: "word", label: "一格一格挪的那个词", type: "text" },
    { key: "sub", label: "舞台下那行小字", type: "text" },
    { key: "fps", label: "一秒几格", type: "range", min: 3, max: 15, step: 1 },
  ]),
  Component: StopMotion,
  selfPosition: true,
};
