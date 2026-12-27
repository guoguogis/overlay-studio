import type { EffectDef, EffectProps } from "../../types";
import { NV_BASE_DEFAULTS, clamp01, outBack, px, useNvTime } from "../narrative/kit";
import { MwShell, mwControls, plateInOf, type MwParams } from "./shared";

export interface WaveTextParams extends MwParams {
  /** 起伏的那句话 */
  word: string;
  /** 舞台下那行小字 */
  sub: string;
  /** 波有多高 */
  amp: number;
}

function WaveText({ params, playToken }: EffectProps<WaveTextParams>) {
  const { t, act } = useNvTime(params, playToken);
  const inP = plateInOf(act);
  const amp = Math.max(2, Math.min(26, Number(params.amp) || 11));
  const chars = Array.from(params.word ?? "");

  return (
    <MwShell params={params} className="nv-wt" inP={inP}>
      <div className="mw-stage is-flat nv-wt-stage">
        <div className="nv-wt-line">
          {chars.map((ch, i) => {
            if (ch === " ") return <span key={i} className="nv-wt-space" />;
            // 每个字晚一点点上,相位就一个跟一个地传下去
            const enter = outBack(act(0.2 + i * 0.045, 0.45), 1.7);
            const y = Math.sin(t * 3.1 - i * 0.62) * amp;
            const tilt = Math.cos(t * 3.1 - i * 0.62) * 2.4;
            return (
              <span
                key={i}
                className="nv-wt-char"
                style={{
                  opacity: clamp01(enter),
                  transform: `translateY(${px(y)}) rotate(${tilt.toFixed(2)}deg) scale(${(0.7 + 0.3 * enter).toFixed(3)})`,
                }}
              >
                {ch}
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
      <div className="mw-tick">WAVE TEXT</div>
    </MwShell>
  );
}

export const waveTextDef: EffectDef<WaveTextParams> = {
  id: "wave-text",
  name: "WaveText",
  description:
    "波浪字 · 一句话的每个字按延迟相位各自上下起伏,像水波一样从左边传过来 —— 讲「情绪起伏」「一直在动」「松弛感」,适合轻松、口语化的段落",
  tags: ["逐条落位", "翻转轮换"],
  defaults: {
    title: "一个字一个字*荡*过来",
    note: "相位差就是波,不是整块一起动",
    word: "别急着下结论",
    sub: "让它先晃两下",
    amp: 11,
    ...NV_BASE_DEFAULTS,
  },
  controls: mwControls([
    { key: "word", label: "起伏的那句话", type: "text" },
    { key: "sub", label: "舞台下那行小字", type: "text" },
    { key: "amp", label: "波有多高", type: "range", min: 2, max: 26, step: 1 },
  ]),
  Component: WaveText,
  selfPosition: true,
};
