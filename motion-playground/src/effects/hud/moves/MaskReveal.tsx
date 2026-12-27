import type { EffectDef, EffectProps } from "../../types";
import { clamp01, NV_BASE_DEFAULTS, outCubic, px, useNvTime } from "../narrative/kit";
import { MwShell, mwControls, plateInOf, type MwParams } from "./shared";

export interface MaskRevealParams extends MwParams {
  /** 被揭示的词 */
  word: string;
  /** 词下面那行小字 */
  sub: string;
  /** 开始揭示的秒 */
  times: string;
}

function MaskReveal({ params, playToken }: EffectProps<MaskRevealParams>) {
  const { t, act } = useNvTime(params, playToken);
  const inP = plateInOf(act);
  const rev = outCubic(act(0.2, 0.9));
  const sub = outCubic(act(0.95, 0.5));
  // 揭示边上那道亮条:走到头就自己消失
  const barOp = clamp01(Math.min(rev, 1 - rev) * 9);
  const cut = (1 - rev) * 100;
  const breath = 1 + 0.006 * Math.sin(t * 3.3);

  return (
    <MwShell params={params} className="nv-mr" inP={inP}>
      <div className="mw-stage is-flat">
        <div className="nv-mr-wrap">
          <span
            className="mw-big nv-mr-word"
            style={{ clipPath: `inset(-12% ${cut.toFixed(2)}% -12% 0)`, transform: `scale(${breath.toFixed(4)})` }}
          >
            {params.word}
          </span>
          <span
            className="nv-mr-bar"
            style={{ left: `${(rev * 100).toFixed(2)}%`, opacity: barOp }}
          />
          <span
            className="nv-mr-wash"
            style={{ width: `${(rev * 100).toFixed(2)}%`, opacity: 0.18 + 0.1 * (1 - rev) }}
          />
        </div>
        <span
          className="nv-mr-sub"
          style={{ opacity: sub, transform: `translateY(${px(9 * (1 - sub))})` }}
        >
          {params.sub}
        </span>
      </div>
      <div className="mw-tick">MASK REVEAL</div>
    </MwShell>
  );
}

export const maskRevealDef: EffectDef<MaskRevealParams> = {
  id: "mask-reveal",
  name: "MaskReveal",
  description:
    "遮罩揭示 · 一道亮边从左边推过去,词跟着它的尾迹一点点露出来,推完亮边自己消失 —— 讲「真相慢慢露出来」「把话说开」,比整块弹出更有悬念",
  tags: ["扫过点亮", "逐条落位"],
  defaults: {
    title: "*慢慢露出来*更好看",
    note: "亮边推过去,词在后面现身",
    word: "不是不努力",
    sub: "是方向从一开始就错了",
    times: "0.2",
    ...NV_BASE_DEFAULTS,
  },
  controls: mwControls([
    { key: "word", label: "被揭示的词", type: "text" },
    { key: "sub", label: "词下面那行小字", type: "text" },
    { key: "times", label: "开始揭示的秒", type: "text" },
  ]),
  Component: MaskReveal,
  selfPosition: true,
};
