import type { EffectDef, EffectProps } from "../../types";
import { NV_BASE_DEFAULTS, clamp01, outCubic, useNvTime } from "../narrative/kit";
import { MwShell, mwControls, plateInOf, type MwParams } from "./shared";

export interface VariableFontParams extends MwParams {
  /** 被"调"的那个词 */
  word: string;
  /** 舞台下那行小字 */
  sub: string;
  /** 变化快慢 */
  speed: number;
}

function VariableFont({ params, playToken }: EffectProps<VariableFontParams>) {
  const { t, act } = useNvTime(params, playToken);
  const inP = plateInOf(act);
  const speed = Math.max(0.3, Number(params.speed) || 1);

  // 一条慢波同时带动字重、字宽、字距 —— 这才是"同一条轴上的连续变化"
  const w = 0.5 + 0.5 * Math.sin(t * 1.6 * speed);
  const weight = Math.round(300 + 600 * w);
  const stretch = 0.94 + 0.2 * w;
  const track = 0.02 + 0.1 * (1 - w);
  const wordIn = outCubic(act(0.25, 0.55));

  return (
    <MwShell params={params} className="nv-vf" inP={inP}>
      <div className="mw-stage is-flat nv-vf-stage">
        <span
          className="nv-vf-word"
          style={{
            opacity: clamp01(wordIn),
            fontWeight: weight,
            letterSpacing: `${track.toFixed(3)}em`,
            transform: `scaleX(${stretch.toFixed(3)})`,
          }}
        >
          {params.word}
        </span>
        <div className="nv-vf-meter">
          <span className="nv-vf-meter-fill" style={{ width: `${(w * 100).toFixed(1)}%` }} />
        </div>
        <span className="nv-vf-read">
          wght {weight} · wdth {(stretch * 100).toFixed(0)}
        </span>
      </div>
      {params.sub && (
        <div className="mw-cap">
          <i />
          {params.sub}
        </div>
      )}
      <div className="mw-tick">VARIABLE FONT</div>
    </MwShell>
  );
}

export const variableFontDef: EffectDef<VariableFontParams> = {
  id: "variable-font",
  name: "VariableFont",
  description:
    "可变字重 · 同一句话在字重、字宽、字距上连续变化,读数条跟着走 —— 讲「从轻到重」「强调的力度」「一点点加上去」,比换字体的硬切更顺",
  tags: ["生长描画", "扫过点亮"],
  defaults: {
    title: "从*轻*说到*重*",
    note: "字重、字宽、字距走同一条轴",
    word: "认真一点",
    sub: "同一句话,力度可以调",
    speed: 1,
    ...NV_BASE_DEFAULTS,
  },
  controls: mwControls([
    { key: "word", label: "被调的词", type: "text" },
    { key: "sub", label: "舞台下那行小字", type: "text" },
    { key: "speed", label: "变化快慢", type: "range", min: 0.3, max: 2.5, step: 0.1 },
  ]),
  Component: VariableFont,
  selfPosition: true,
};
