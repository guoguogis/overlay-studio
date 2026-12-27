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

export interface BarLineComboParams extends NvBaseParams {
  /** 标题,*词* 强调色 */
  title: string;
  /** 标题下小字(空 = 不要) */
  note: string;
  /** 每行「标签|柱值|线值」,最多 6 行 */
  items: string;
  /** 柱子的说法(图例) */
  barLabel: string;
  /** 折线的说法(图例) */
  lineLabel: string;
  /** 每根柱子长起来的秒,| 分隔 */
  times: string;
}

const MAX_ITEMS = 6;
const VW = 460;
const VH = 268;
const PAD_L = 14;
const PAD_R = 14;
const PAD_T = 26;
const PAD_B = 44;

function parseItems(v: string) {
  return (v ?? "")
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean)
    .slice(0, MAX_ITEMS)
    .map((line) => {
      const p = line.split("|");
      return {
        label: (p[0] ?? "").trim(),
        bar: Number(p[1]) || 0,
        line: Number(p[2]) || 0,
      };
    });
}

function BarLineCombo({ params, playToken }: EffectProps<BarLineComboParams>) {
  const { t, act } = useNvTime(params, playToken);
  const items = parseItems(params.items);
  const n = Math.max(1, items.length);
  const at = cues(
    params.times,
    items.map((_, i) => 0.4 + i * 0.24),
  );
  const plateIn = outCubic(act(0, 0.45));
  const barMax = Math.max(1, ...items.map((d) => d.bar));
  const lineMax = Math.max(1, ...items.map((d) => d.line));

  const plotW = VW - PAD_L - PAD_R;
  const plotH = VH - PAD_T - PAD_B;
  const step = plotW / n;
  const barW = Math.min(36, step * 0.52);
  const xOf = (i: number) => PAD_L + step * (i + 0.5);
  const yBar = (v: number) => PAD_T + plotH - (v / barMax) * plotH;
  const yLine = (v: number) => PAD_T + plotH - (v / lineMax) * plotH;

  const linePts = items.map((d, i) => `${xOf(i).toFixed(1)},${yLine(d.line).toFixed(1)}`).join(" ");
  // 折线在最后一根柱子长好之后才开始描
  const lineStart = (at[n - 1] ?? 0) + 0.35;
  const lineDraw = outCubic(act(lineStart, 0.85));
  const lastBar = items.reduce((last, _, i) => (t >= at[i] + 0.35 ? i : last), -1);

  return (
    <NvRoot params={params} className="nv-bl">
      <NvPlate className="nv-bl-plate" style={{ opacity: plateIn, transform: `translateY(${px(24 * (1 - plateIn))})` }}>
        <div className="nv-bl-head">
          <div className="nv-bl-title">{rich(params.title)}</div>
          {params.note && <div className="nv-bl-note">{params.note}</div>}
        </div>
        <div className="nv-bl-legend">
          <span className="nv-bl-chip is-bar">{params.barLabel}</span>
          <span className="nv-bl-chip is-line">{params.lineLabel}</span>
        </div>
        <svg className="nv-bl-svg" viewBox={`0 0 ${VW} ${VH}`} width={VW} height={VH}>
          {[0.25, 0.5, 0.75, 1].map((g) => (
            <line
              key={g}
              className="nv-bl-grid"
              x1={PAD_L}
              x2={VW - PAD_R}
              y1={PAD_T + plotH * (1 - g)}
              y2={PAD_T + plotH * (1 - g)}
            />
          ))}
          <line className="nv-bl-axis" x1={PAD_L} x2={VW - PAD_R} y1={PAD_T + plotH} y2={PAD_T + plotH} />
          {items.map((d, i) => {
            const grow = outBack(act(at[i], 0.6));
            const top = yBar(d.bar);
            const h = Math.max(0, (PAD_T + plotH - top) * grow);
            const dim = lastBar > i ? 0.86 : 1;
            return (
              <g key={i} opacity={dim}>
                <rect
                  className="nv-bl-bar"
                  x={xOf(i) - barW / 2}
                  y={PAD_T + plotH - h}
                  width={barW}
                  height={h}
                  rx={6}
                />
                <text
                  className="nv-bl-val"
                  x={xOf(i)}
                  y={PAD_T + plotH - h - 8}
                  textAnchor="middle"
                  opacity={clamp01(act(at[i] + 0.3, 0.4))}
                >
                  {d.bar}
                </text>
                <text className="nv-bl-lbl" x={xOf(i)} y={VH - PAD_B + 24} textAnchor="middle">
                  {d.label}
                </text>
              </g>
            );
          })}
          <polyline
            className="nv-bl-line"
            points={linePts}
            pathLength={1}
            strokeDasharray={1}
            strokeDashoffset={1 - lineDraw}
            style={{ opacity: lineDraw > 0 ? 1 : 0 }}
          />
          {items.map((d, i) => {
            const pop = outBack(act(lineStart + (i / n) * 0.8, 0.4));
            return (
              <circle
                key={`d${i}`}
                className="nv-bl-dot"
                cx={xOf(i)}
                cy={yLine(d.line)}
                r={5 * clamp01(pop)}
                opacity={clamp01(pop)}
              />
            );
          })}
        </svg>
      </NvPlate>
    </NvRoot>
  );
}

export const barLineComboDef: EffectDef<BarLineComboParams> = {
  id: "bar-line-combo",
  name: "BarLineCombo",
  description:
    "柱线复合图 · 柱子一根根长起来,折线随后从左往右描过去、圆点一个个点上去 —— 讲「量和率的对比」:播放量在涨、转化率却没跟上,两个量纲不同也能放一张图",
  tags: ["生长描画", "逐条落位"],
  defaults: {
    ...NV_BASE_DEFAULTS,
    title: "播放涨了,*转化没动*",
    note: "柱是量,线是率",
    items: "1 月|32|4.2\n2 月|48|4.0\n3 月|76|3.6\n4 月|118|3.1\n5 月|166|2.8",
    barLabel: "播放量(万)",
    lineLabel: "关注率(%)",
    times: "0.45|0.69|0.93|1.17|1.41",
  },
  controls: nvControls([
    { key: "title", label: "标题(*词* 强调色)", type: "text" },
    { key: "note", label: "标题下小字(空 = 不要)", type: "text" },
    { key: "items", label: "每行「标签|柱值|线值」(最多 6 行)", type: "textarea", rows: 5 },
    { key: "barLabel", label: "柱子说法(图例)", type: "text" },
    { key: "lineLabel", label: "折线说法(图例)", type: "text" },
    { key: "times", label: "每根柱子长起的秒(| 分隔)", type: "text" },
  ]),
  Component: BarLineCombo,
  selfPosition: true,
};
