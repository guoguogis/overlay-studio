import type { EffectDef, EffectProps } from "../../types";
import { NV_BASE_DEFAULTS, clamp01, outBack, outCubic, px, useNvTime, wobbleAt } from "../narrative/kit";
import { MwShell, mwControls, plateInOf, type MwParams } from "./shared";

export interface SquashStretchParams extends MwParams {
  /** 落下来之后出现的词 */
  word: string;
  /** 词下面那行小字 */
  sub: string;
  /** 开始下落的秒 */
  times: string;
}

const T0 = 0.18;
const FALL = 0.46;
const HOLD = 0.15;
const UP = 0.26;

function SquashStretch({ params, playToken }: EffectProps<SquashStretchParams>) {
  const { t, act } = useNvTime(params, playToken);
  const inP = plateInOf(act);

  // 落 → 压扁 → 弹回,三段各自插值;落地那一瞬再叠一点衰减晃动
  const fall = clamp01((t - T0) / FALL);
  const squashP = clamp01((t - T0 - FALL) / HOLD);
  const upP = clamp01((t - T0 - FALL - HOLD) / UP);
  const landed = t >= T0 + FALL;

  let sx = 1;
  let sy = 1;
  if (!landed) {
    // 下落时拉长:越高越快,越像被重力拽着
    sx = 1 - 0.1 * fall;
    sy = 1 + 0.16 * fall;
  } else if (upP <= 0) {
    const e = outCubic(squashP);
    sx = 0.9 + 0.48 * e;
    sy = 1.16 - 0.48 * e;
  } else {
    const e = outCubic(upP);
    sx = 1.38 - 0.38 * e;
    sy = 0.68 + 0.32 * e;
  }
  const wob = wobbleAt(t - (T0 + FALL + HOLD + UP), 26, 5);
  sx += wob * 0.05;
  sy -= wob * 0.05;

  const y = landed ? 0 : -108 * (1 - fall * fall);
  const wordIn = outBack(act(T0 + FALL + HOLD + 0.1, 0.5), 1.8);
  const subIn = outCubic(act(T0 + FALL + HOLD + 0.45, 0.45));
  const dust = landed ? clamp01(1 - (t - T0 - FALL) / 0.55) : 0;

  return (
    <MwShell params={params} className="nv-ss" inP={inP}>
      <div className="mw-stage nv-ss-stage">
        <span className="nv-ss-word" style={{ opacity: clamp01(wordIn), transform: `translateY(${px(10 * (1 - wordIn))}) scale(${(0.9 + 0.1 * wordIn).toFixed(3)})` }}>
          {params.word}
        </span>
        <span className="nv-ss-floor" style={{ opacity: 0.35 }} />
        <span className="nv-ss-shadow" style={{ opacity: landed ? 0.3 : 0.12 + 0.16 * fall, transform: `scaleX(${(0.5 + 0.5 * (landed ? 1 : fall)).toFixed(3)})` }} />
        <span
          className="nv-ss-ball"
          style={{ transform: `translate(-50%, ${px(y)}) scale(${sx.toFixed(3)}, ${sy.toFixed(3)})` }}
        />
        <span className="nv-ss-dust" style={{ opacity: dust * 0.7, transform: `scale(${(1 + 1.4 * (1 - dust)).toFixed(3)})` }} />
        <span className="nv-ss-sub" style={{ opacity: subIn, transform: `translateY(${px(8 * (1 - subIn))})` }}>
          {params.sub}
        </span>
      </div>
      <div className="mw-tick">SQUASH &amp; STRETCH</div>
    </MwShell>
  );
}

export const squashStretchDef: EffectDef<SquashStretchParams> = {
  id: "squash-stretch",
  name: "SquashStretch",
  description:
    "挤压拉伸 · 球被重力拽下来、落地压扁、再弹回原来的样子,带一点衰减晃动 —— 讲「砸下来」「扛住了」「有惊无险」,想给数字或结论一点物理重量时用",
  tags: ["聚散飞行", "逐条落位"],
  defaults: {
    title: "*砸下来*才有重量",
    note: "落地压扁,弹回来再说话",
    word: "一次成交",
    sub: "从 0 到 80 万,用了 11 个月",
    times: "0.2",
    ...NV_BASE_DEFAULTS,
  },
  controls: mwControls([
    { key: "word", label: "落地后出现的词", type: "text" },
    { key: "sub", label: "下面那行小字", type: "text" },
    { key: "times", label: "开始下落的秒", type: "text" },
  ]),
  Component: SquashStretch,
  selfPosition: true,
};
