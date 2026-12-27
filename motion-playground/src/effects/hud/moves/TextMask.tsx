import type { EffectDef, EffectProps } from "../../types";
import { NV_BASE_DEFAULTS, clamp01, outCubic, useNvTime } from "../narrative/kit";
import { MwShell, mwControls, plateInOf, type MwParams } from "./shared";

export interface TextMaskParams extends MwParams {
  /** 用来当遮罩的字 */
  word: string;
  /** 舞台下那行小字 */
  sub: string;
  /** 扫过几秒一轮 */
  period: number;
}

function TextMask({ params, playToken }: EffectProps<TextMaskParams>) {
  const { t, act } = useNvTime(params, playToken);
  const inP = plateInOf(act);
  const period = Math.max(1.2, Number(params.period) || 3);

  // 字本身是"洞",后面的流动渐变从洞里透出来
  const sweep = (t / period) % 1;
  const pos = 12 + 76 * (0.5 - 0.5 * Math.cos(Math.PI * 2 * sweep));
  const wordIn = outCubic(act(0.2, 0.6));

  return (
    <MwShell params={params} className="nv-tm" inP={inP}>
      <div className="mw-stage is-flat nv-tm-stage">
        <span
          className="nv-tm-word"
          style={{
            opacity: clamp01(wordIn),
            backgroundPosition: `${pos.toFixed(1)}% 0`,
            transform: `scale(${(0.96 + 0.04 * wordIn).toFixed(3)})`,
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
      <div className="mw-tick">TEXT MASK</div>
    </MwShell>
  );
}

export const textMaskDef: EffectDef<TextMaskParams> = {
  id: "text-mask",
  name: "TextMask",
  description:
    "文字遮罩 · 字被挖空,后面的渐变在里面慢慢流动,像字里装了光 —— 讲「这里面有东西」「看不见但一直在流」,给抽象、质感、品牌感段落用",
  tags: ["玻璃虚化", "扫过点亮"],
  defaults: {
    title: "字里面*装着*光",
    note: "字是洞,后面的东西流过去",
    word: "看得见的形状",
    sub: "看不见的东西在里面流",
    period: 3,
    ...NV_BASE_DEFAULTS,
  },
  controls: mwControls([
    { key: "word", label: "用来当遮罩的字", type: "text" },
    { key: "sub", label: "舞台下那行小字", type: "text" },
    { key: "period", label: "扫过几秒一轮", type: "range", min: 1.4, max: 8, step: 0.2 },
  ]),
  Component: TextMask,
  selfPosition: true,
};
