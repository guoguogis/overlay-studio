import type { EffectDef, EffectProps } from "../../types";
import { NV_BASE_DEFAULTS, clamp01, useNvTime } from "../narrative/kit";
import { MwShell, mwControls, phase, plateInOf, type MwParams } from "./shared";

export interface PixelateParams extends MwParams {
  /** 从马赛克里浮出来的词 */
  word: string;
  /** 舞台下那行小字 */
  sub: string;
  /** 一轮几秒(清晰 → 再糊回去) */
  period: number;
}

const COLS = 9;
const ROWS = 3;
/** 最糊时每一格把画面放大几倍 */
const MAXG = 6;

const CELLS = Array.from({ length: COLS * ROWS }, (_, i) => ({ col: i % COLS, row: Math.floor(i / COLS) }));

function Pixelate({ params, playToken }: EffectProps<PixelateParams>) {
  const { t, act } = useNvTime(params, playToken);
  const inP = plateInOf(act);
  const period = Math.max(1.6, Number(params.period) || 3.4);

  // 清晰度来回走。像素化的做法:把同一个词按格切开、每格各自放大 G 倍,
  // G 从 7 收到 1,格子就一块块对回到完整句子 —— 真正的马赛克,不是盖方块
  const p = phase(t, 0.3, period);
  const clear = 0.5 - 0.5 * Math.cos(Math.PI * 2 * p);
  const G = 1 + (MAXG - 1) * (1 - clear);
  const blur = 1.6 * (1 - clear);

  return (
    <MwShell params={params} className="nv-pxa" inP={inP}>
      <div className="mw-stage is-flat nv-pxa-stage">
        <div className="nv-pxa-region" style={{ opacity: clamp01(act(0.2, 0.5)) }}>
          {CELLS.map(({ col, row }, i) => (
            <div
              key={i}
              className="nv-pxa-cell"
              style={{
                left: `${(col * 100) / COLS}%`,
                top: `${(row * 100) / ROWS}%`,
                width: `${100 / COLS}%`,
                height: `${100 / ROWS}%`,
              }}
            >
              <div
                className="nv-pxa-in"
                style={{
                  width: `${COLS * 100}%`,
                  height: `${ROWS * 100}%`,
                  transform: `scale(${G.toFixed(3)}) translate(${((-col * 100) / COLS).toFixed(2)}%, ${((-row * 100) / ROWS).toFixed(2)}%)`,
                }}
              >
                <span className="nv-pxa-word" style={{ filter: `blur(${blur.toFixed(2)}px)` }}>
                  {params.word}
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>
      {params.sub && (
        <div className="mw-cap">
          <i />
          {params.sub}
        </div>
      )}
      <div className="mw-tick">PIXELATE</div>
    </MwShell>
  );
}

export const pixelateDef: EffectDef<PixelateParams> = {
  id: "pixelate",
  name: "Pixelate",
  description:
    "像素化收敛 · 每个格子把字放大好几倍、各露出一小块,格子一路收到 1 倍,碎块就拼回完整句子,过一会再散开 —— 讲「终于看清了」「打了码」「从模糊到清晰」",
  tags: ["扫过点亮", "逐条落位"],
  defaults: {
    title: "糊了半天,*才看清*",
    note: "马赛克一块块对回去,不是盖布",
    word: "原来是这个",
    sub: "看清楚了,反而不想承认",
    period: 3.4,
    ...NV_BASE_DEFAULTS,
  },
  controls: mwControls([
    { key: "word", label: "从马赛克里浮出来的词", type: "text" },
    { key: "sub", label: "舞台下那行小字", type: "text" },
    { key: "period", label: "一轮几秒", type: "range", min: 1.6, max: 8, step: 0.2 },
  ]),
  Component: Pixelate,
  selfPosition: true,
};
