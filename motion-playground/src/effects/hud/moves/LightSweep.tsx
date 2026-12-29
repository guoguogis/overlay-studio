import type { EffectDef, EffectProps } from "../../types";
import { NV_BASE_DEFAULTS, outCubic, clamp01, useNvTime } from "../narrative/kit";
import { MwShell, mwControls, phase, plateInOf, type MwParams } from "./shared";

export interface LightSweepParams extends MwParams {
  /** 被扫亮的词 */
  word: string;
  /** 舞台下那行小字 */
  sub: string;
  /** 扫一趟几秒 */
  period: number;
}

function LightSweep({ params, playToken }: EffectProps<LightSweepParams>) {
  const { t, act } = useNvTime(params, playToken);
  const inP = plateInOf(act);
  const period = Math.max(1.2, Number(params.period) || 2.8);

  // 一条斜光从左边扫到右边,词被它扫过的那一段才亮
  const run = phase(t, 0.3, period);
  const e = outCubic(clamp01(run / 0.62));
  const x = -45 + 190 * e;
  const band = `polygon(${x.toFixed(1)}% 0, ${(x + 26).toFixed(1)}% 0, ${(x + 10).toFixed(1)}% 100%, ${(x - 16).toFixed(1)}% 100%)`;
  const wordIn = outCubic(act(0.2, 0.5));

  return (
    <MwShell params={params} className="nv-ls" inP={inP}>
      <div className="mw-stage is-flat nv-ls-stage">
        <div className="nv-ls-wrap" style={{ opacity: clamp01(wordIn) }}>
          <span className="nv-ls-word">{params.word}</span>
          <span className="nv-ls-word nv-ls-lit" style={{ clipPath: band }}>
            {params.word}
          </span>
          <span className="nv-ls-beam" style={{ left: `${x.toFixed(1)}%`, opacity: 0.9 }} />
        </div>
      </div>
      {params.sub && (
        <div className="mw-cap">
          <i />
          {params.sub}
        </div>
      )}
      <div className="mw-tick">LIGHT SWEEP</div>
    </MwShell>
  );
}

export const legacyLightSweepDef: EffectDef<LightSweepParams> = {
  id: "light-sweep-move",
  name: "LightSweep",
  description:
    "光扫 · 一道斜光从字上掠过去,被扫到的那几笔才亮,过去又暗回来 —— 讲「被点亮」「一下子看清楚」「重点就在这几个字上」",
  tags: ["扫过点亮", "玻璃虚化"],
  defaults: {
    title: "光扫到哪,*哪才亮*",
    note: "同一句话,只有被扫过的那段是亮的",
    word: "问题不在方法",
    sub: "在你根本不想做",
    period: 2.8,
    ...NV_BASE_DEFAULTS,
  },
  controls: mwControls([
    { key: "word", label: "被扫亮的词", type: "text" },
    { key: "sub", label: "舞台下那行小字", type: "text" },
    { key: "period", label: "扫一趟几秒", type: "range", min: 1.2, max: 6, step: 0.2 },
  ]),
  Component: LightSweep,
  selfPosition: true,
};
