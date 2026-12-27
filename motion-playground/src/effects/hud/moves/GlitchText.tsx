import type { EffectDef, EffectProps } from "../../types";
import { NV_BASE_DEFAULTS, clamp01, outCubic, px, useNvTime } from "../narrative/kit";
import { MwShell, mwControls, plateInOf, rnd, type MwParams } from "./shared";

export interface GlitchTextParams extends MwParams {
  /** 被抖的词 */
  word: string;
  /** 舞台下那行小字 */
  sub: string;
  /** 一秒抖几次 */
  rate: number;
}

const SLICES = 5;

function GlitchText({ params, playToken }: EffectProps<GlitchTextParams>) {
  const { t, act } = useNvTime(params, playToken);
  const inP = plateInOf(act);
  const rate = Math.max(2, Number(params.rate) || 9);

  // 定格感:一秒只变 rate 次,其余时间画面是死的(手工一帧帧摆出来的那种抖动)
  const frame = Math.floor(t * rate);
  const jolt = rnd(frame * 3.1);
  // 大部分帧是干净的,少数帧才裂开
  const cracked = jolt > 0.45 ? (jolt - 0.45) / 0.55 : 0;
  const wordIn = outCubic(act(0.25, 0.55));

  return (
    <MwShell params={params} className="nv-gl" inP={inP}>
      <div className="mw-stage is-flat nv-gl-stage">
        <div className="nv-gl-wrap" style={{ opacity: clamp01(wordIn) }}>
          <span className="nv-gl-base">{params.word}</span>
          <span
            className="nv-gl-rgb nv-gl-r"
            style={{ transform: `translateX(${(-3 - 5 * cracked).toFixed(1)}px)`, opacity: 0.55 * cracked }}
          >
            {params.word}
          </span>
          <span
            className="nv-gl-rgb nv-gl-b"
            style={{ transform: `translateX(${(3 + 6 * cracked).toFixed(1)}px)`, opacity: 0.5 * cracked }}
          >
            {params.word}
          </span>
          {Array.from({ length: SLICES }, (_, i) => {
            const on = cracked > 0 && rnd(frame + i * 7.7) > 0.5;
            const off = (rnd(frame * 1.7 + i * 3.3) - 0.5) * 46 * cracked;
            return (
              <span
                key={i}
                className="nv-gl-slice"
                style={{
                  top: `${(i * 100) / SLICES}%`,
                  height: `${100 / SLICES}%`,
                  transform: `translateX(${px(off)})`,
                  opacity: on ? clamp01(cracked) : 0,
                }}
              >
                {params.word}
              </span>
            );
          })}
        </div>
      </div>
      {params.sub && (
        <div className="mw-cap">
          <i />
          {params.sub}
        </div>
      )}
      <div className="mw-tick">GLITCH · {rate.toFixed(0)}FPS</div>
    </MwShell>
  );
}

export const glitchTextDef: EffectDef<GlitchTextParams> = {
  id: "glitch-text",
  name: "GlitchText",
  description:
    "故障字 · 词被横向撕成几片、红蓝色差偶尔错开,一秒只抖几次,其余时间是干净的 —— 讲「系统出错了」「别信这个数字」「这里不对劲」,给反差和质疑一个画面",
  tags: ["对撞并置", "扫过点亮"],
  defaults: {
    title: "这行字*不对劲*",
    note: "偶尔裂一下,比一直裂更像坏了",
    word: "数据不会骗人",
    sub: "—— 前提是数据本身是真的",
    rate: 9,
    ...NV_BASE_DEFAULTS,
  },
  controls: mwControls([
    { key: "word", label: "被抖的词", type: "text" },
    { key: "sub", label: "舞台下那行小字", type: "text" },
    { key: "rate", label: "一秒抖几次", type: "range", min: 3, max: 20, step: 1 },
  ]),
  Component: GlitchText,
  selfPosition: true,
};
