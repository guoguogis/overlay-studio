import type { EffectDef, EffectProps } from "../../types";
import {
  clamp01,
  cues,
  NV_BASE_DEFAULTS,
  NvPlate,
  NvRoot,
  nvControls,
  outBack,
  outCubic,
  px,
  rich,
  useNvTime,
  type NvBaseParams,
} from "./kit";

export interface ConcentricRingsParams extends NvBaseParams {
  /** 标题,*词* 强调色 */
  title: string;
  /** 标题下小字(空 = 不要) */
  note: string;
  /** 每行一个环「环名|说明」,第一行 = 最外圈 */
  items: string;
  /** 每环画出的秒,| 分隔 */
  times: string;
}

const MAX_RINGS = 5;
const VW = 548;
const VH = 400;
const CX = 176;
const CY = 200;
const R0 = 150;
const STEP = 27;

function parseRings(v: string) {
  return (v ?? "")
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean)
    .slice(0, MAX_RINGS)
    .map((line) => {
      const p = line.split("|");
      return { name: (p[0] ?? "").trim(), sub: (p[1] ?? "").trim() };
    });
}

function ConcentricRings({ params, playToken }: EffectProps<ConcentricRingsParams>) {
  const { t, act } = useNvTime(params, playToken);
  const rings = parseRings(params.items);
  const n = Math.max(1, rings.length);
  const at = cues(
    params.times,
    rings.map((_, i) => 0.35 + i * 0.38),
  );
  const plateIn = outCubic(act(0, 0.45));
  const breath = 0.06 + 0.05 * Math.sin(t * 3.4);
  const lastDone = rings.reduce((last, _, i) => (t >= at[i] + 0.45 ? i : last), -1);

  return (
    <NvRoot params={params} className="nv-cr">
      <NvPlate className="nv-cr-plate" style={{ opacity: plateIn, transform: `translateY(${px(24 * (1 - plateIn))})` }}>
        <div className="nv-cr-head">
          <div className="nv-cr-title">{rich(params.title)}</div>
          {params.note && <div className="nv-cr-note">{params.note}</div>}
        </div>
        <svg className="nv-cr-svg" viewBox={`0 0 ${VW} ${VH}`} width={VW} height={VH}>
          <circle className="nv-cr-glow" cx={CX} cy={CY} r={R0 + 18} style={{ opacity: breath }} />
          {rings.map((_, i) => {
            const r = R0 - i * STEP;
            const p = outCubic(act(at[i], 0.72));
            const dim = lastDone > i ? 0.45 : 1;
            const pct = 78 - i * 12;
            return (
              <circle
                key={`r${i}`}
                className="nv-cr-ring"
                cx={CX}
                cy={CY}
                r={r}
                pathLength={1}
                strokeDasharray={1}
                strokeDashoffset={1 - p}
                style={{
                  opacity: p > 0 ? dim : 0,
                  stroke: `color-mix(in srgb, var(--hud-acc) ${pct}%, var(--nv-ink))`,
                  strokeWidth: 9 - i * 0.6,
                }}
              />
            );
          })}
          {rings.map((R, i) => {
            const pop = outBack(act(at[i] + 0.18, 0.45));
            const y = CY + (i - (n - 1) / 2) * 62;
            const dim = lastDone > i ? 0.9 : 1;
            return (
              <g key={`l${i}`} opacity={clamp01(pop) * dim} transform={`translate(0,${((1 - pop) * 8).toFixed(2)})`}>
                <rect
                  className="nv-cr-chip"
                  x={332}
                  y={y - 22}
                  width={196}
                  height={R.sub ? 46 : 34}
                  rx={10}
                  style={{ fill: `color-mix(in srgb, var(--hud-acc) ${(6 + (n - i) * 2).toFixed(0)}%, transparent)` }}
                />
                <circle cx={346} cy={y - 4} r={4.5} style={{ fill: `color-mix(in srgb, var(--hud-acc) ${(78 - i * 12).toFixed(0)}%, var(--nv-ink))` }} />
                <text className="nv-cr-name" x={360} y={y + 1}>
                  {R.name}
                </text>
                {R.sub && (
                  <text className="nv-cr-sub" x={360} y={y + 18}>
                    {R.sub}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </NvPlate>
    </NvRoot>
  );
}

export const concentricRingsDef: EffectDef<ConcentricRingsParams> = {
  id: "concentric-rings",
  name: "ConcentricRings",
  description:
    "同心圆 · 由外向内一环环画出来,右侧同步挂上每条的说法,已画完的外圈自动退到背景 —— 讲「从大盘到核心」「影响圈层」「越往里越具体」,比金字塔更适合讲「包围关系」",
  tags: ["生长描画", "逐条落位"],
  defaults: {
    ...NV_BASE_DEFAULTS,
    title: "观众*只关心圈内*的事",
    note: "外圈是背景,内圈是重点",
    items: "行业大盘|谁在看\n内容赛道|为什么看你\n你的差异|凭什么是你\n这一条片子|这条能给你什么",
    times: "0.35|0.73|1.11|1.49",
  },
  controls: nvControls([
    { key: "title", label: "标题(*词* 强调色)", type: "text" },
    { key: "note", label: "标题下小字(空 = 不要)", type: "text" },
    { key: "items", label: "每行「环名|说明」,第一行 = 最外圈(最多 5 环)", type: "textarea", rows: 5 },
    { key: "times", label: "每环画出的秒(| 分隔)", type: "text" },
  ]),
  Component: ConcentricRings,
  selfPosition: true,
};
