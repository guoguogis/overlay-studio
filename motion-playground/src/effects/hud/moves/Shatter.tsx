import type { EffectDef, EffectProps } from "../../types";
import { NV_BASE_DEFAULTS, clamp01, outCubic, px, useNvTime } from "../narrative/kit";
import { MwShell, mwControls, phase, plateInOf, rnd, type MwParams } from "./shared";

export interface ShatterParams extends MwParams {
  /** 碎开又合上的词 */
  word: string;
  /** 舞台下那行小字 */
  sub: string;
  /** 一轮几秒 */
  period: number;
}

const PIECES = 7;

function Shatter({ params, playToken }: EffectProps<ShatterParams>) {
  const { t, act } = useNvTime(params, playToken);
  const inP = plateInOf(act);
  const period = Math.max(1.6, Number(params.period) || 3.2);

  // 一整轮:合着 → 碎开 → 又合回来。包络两头都是 0,循环处不跳帧
  const p = phase(t, 0.3, period);
  const burst = Math.sin(Math.PI * clamp01((p - 0.18) / 0.78));
  const wordIn = outCubic(act(0.15, 0.4));

  return (
    <MwShell params={params} className="nv-sh" inP={inP}>
      <div className="mw-stage is-flat nv-sh-stage" style={{ opacity: clamp01(wordIn) }}>
        {Array.from({ length: PIECES }, (_, i) => {
          const from = (i / PIECES) * 100;
          const to = ((i + 1) / PIECES) * 100;
          const mid = (i - (PIECES - 1) / 2) / ((PIECES - 1) / 2);
          const fly = burst * (24 + rnd(i + 3) * 26);
          const tilt = burst * (rnd(i + 9) - 0.5) * 26;
          const drop = burst * (rnd(i + 17) - 0.5) * 34;
          return (
            <span
              key={i}
              className="nv-sh-piece"
              style={{
                clipPath: `inset(-12% ${(100 - to).toFixed(2)}% -12% ${from.toFixed(2)}%)`,
                transform: `translate(${px(mid * fly)}, ${px(drop)}) rotate(${tilt.toFixed(2)}deg)`,
                opacity: 1 - burst * 0.35,
              }}
            >
              {params.word}
            </span>
          );
        })}
        <span className="nv-sh-crack" style={{ opacity: burst * 0.18 }} />
      </div>
      {params.sub && (
        <div className="mw-cap">
          <i />
          {params.sub}
        </div>
      )}
      <div className="mw-tick">SHATTER</div>
    </MwShell>
  );
}

export const shatterDef: EffectDef<ShatterParams> = {
  id: "shatter",
  name: "Shatter",
  description:
    "碎裂 · 一句话沿竖缝被切成几片,片各飞一段、歪一下,又自己合回来 —— 讲「碎了」「撑不住了」「这些是拼起来的」,情绪冲击强的段落用",
  tags: ["聚散飞行", "对撞并置"],
  defaults: {
    title: "先*裂*,再说是谁的错",
    note: "七片各飞各的,最后还能拼回去",
    word: "结构撑不住了",
    sub: "补是补不上的,只能重做",
    period: 3.2,
    ...NV_BASE_DEFAULTS,
  },
  controls: mwControls([
    { key: "word", label: "碎开又合上的词", type: "text" },
    { key: "sub", label: "舞台下那行小字", type: "text" },
    { key: "period", label: "一轮几秒", type: "range", min: 1.6, max: 8, step: 0.2 },
  ]),
  Component: Shatter,
  selfPosition: true,
};
