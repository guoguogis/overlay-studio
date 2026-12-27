import type { EffectDef, EffectProps } from "../../types";
import { NV_BASE_DEFAULTS, clamp01, outBack, outCubic, px, useNvTime } from "../narrative/kit";
import { MwShell, mwControls, plateInOf, type MwParams } from "./shared";

export interface RepeaterParams extends MwParams {
  /** 阵列上方那句话 */
  word: string;
  /** 舞台下那行小字 */
  sub: string;
  /** 每格差几秒 */
  stagger: number;
}

const COLS = 6;
const ROWS = 3;
const TOTAL = COLS * ROWS;

function Repeater({ params, playToken }: EffectProps<RepeaterParams>) {
  const { t, act } = useNvTime(params, playToken);
  const inP = plateInOf(act);
  const stagger = Math.max(0.02, Math.min(0.2, Number(params.stagger) || 0.06));
  const wordIn = outCubic(act(0.15, 0.5));

  return (
    <MwShell params={params} className="nv-rp" inP={inP}>
      <div className="nv-rp-word" style={{ opacity: clamp01(wordIn), transform: `translateY(${px(8 * (1 - wordIn))})` }}>
        {params.word}
      </div>
      <div className="mw-stage is-flat nv-rp-stage">
        {Array.from({ length: TOTAL }, (_, i) => {
          const enter = outBack(act(0.35 + i * stagger, 0.42), 1.9);
          // 最后一次落位之后再集体慢慢呼吸,阵列就不是死的
          const breathe = 1 + 0.04 * Math.sin(t * 2.2 - i * 0.18);
          const scale = (0.6 + 0.4 * enter) * breathe;
          return (
            <span
              key={i}
              className={`nv-rp-cell${i % 7 === 3 ? " is-hot" : ""}`}
              style={{
                opacity: clamp01(enter),
                transform: `translateY(${px(12 * (1 - enter))}) scale(${scale.toFixed(3)})`,
              }}
            />
          );
        })}
      </div>
      {params.sub && (
        <div className="mw-cap">
          <i />
          {params.sub}
        </div>
      )}
      <div className="mw-tick">REPEATER · {TOTAL}</div>
    </MwShell>
  );
}

export const repeaterDef: EffectDef<RepeaterParams> = {
  id: "repeater",
  name: "Repeater",
  description:
    "阵列复制 · 一个格子按顺序复制成整片阵列,一格接一格冒出来,最后一起轻轻呼吸 —— 讲「规模」「批量」「一个人变成了很多人」,数字很小时用它能先把体量感做出来",
  tags: ["堆叠累积", "逐条落位"],
  defaults: {
    title: "一个变*一片*",
    note: "顺序错开,才看得出是一格一格长出来的",
    word: "从 1 到 18",
    sub: "同一件事,重复到有了规模",
    stagger: 0.06,
    ...NV_BASE_DEFAULTS,
  },
  controls: mwControls([
    { key: "word", label: "阵列上方那句话", type: "text" },
    { key: "sub", label: "舞台下那行小字", type: "text" },
    { key: "stagger", label: "每格差几秒", type: "range", min: 0.02, max: 0.2, step: 0.01 },
  ]),
  Component: Repeater,
  selfPosition: true,
};
