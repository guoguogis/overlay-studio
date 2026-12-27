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

export interface GanttTrackParams extends NvBaseParams {
  /** 标题,*词* 强调色 */
  title: string;
  /** 标题下小字(空 = 不要) */
  note: string;
  /** 每行「任务|开始|时长」,最多 6 行;开始/时长按同一单位填 */
  items: string;
  /** 时间单位(画在轴尾) */
  unit: string;
  /** 每根条长出来的秒,| 分隔 */
  times: string;
}

const MAX_ITEMS = 6;
const VW = 468;
const LABEL_W = 104;
const PLOT_W = VW - LABEL_W - 12;
const HEAD_H = 26;
const ROW_H = 34;

function parseItems(v: string) {
  return (v ?? "")
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean)
    .slice(0, MAX_ITEMS)
    .map((line) => {
      const p = line.split("|");
      return {
        name: (p[0] ?? "").trim(),
        start: Number(p[1]) || 0,
        dur: Math.max(0.01, Number(p[2]) || 0.01),
      };
    });
}

function GanttTrack({ params, playToken }: EffectProps<GanttTrackParams>) {
  const { t, act } = useNvTime(params, playToken);
  const items = parseItems(params.items);
  const at = cues(
    params.times,
    items.map((_, i) => 0.45 + i * 0.26),
  );
  const plateIn = outCubic(act(0, 0.45));
  const total = Math.max(1, ...items.map((d) => d.start + d.dur));
  const h = HEAD_H + items.length * ROW_H + 6;
  const xOf = (v: number) => LABEL_W + (v / total) * PLOT_W;
  const lastDone = items.reduce((last, _, i) => (t >= at[i] + 0.4 ? i : last), -1);
  const axisIn = outCubic(act(0.2, 0.5));

  return (
    <NvRoot params={params} className="nv-gt">
      <NvPlate className="nv-gt-plate" style={{ opacity: plateIn, transform: `translateY(${px(24 * (1 - plateIn))})` }}>
        <div className="nv-gt-head">
          <div className="nv-gt-title">{rich(params.title)}</div>
          {params.note && <div className="nv-gt-note">{params.note}</div>}
        </div>
        <svg className="nv-gt-svg" viewBox={`0 0 ${VW} ${h}`} width={VW} height={h}>
          {Array.from({ length: 5 }, (_, i) => {
            const k = i / 4;
            const x = LABEL_W + PLOT_W * k;
            return (
              <g key={i} opacity={axisIn}>
                <line className="nv-gt-grid" x1={x} y1={HEAD_H - 8} x2={x} y2={h - 2} />
                <text className="nv-gt-tick" x={x} y={HEAD_H - 14} textAnchor={i === 0 ? "start" : i === 4 ? "end" : "middle"}>
                  {(total * k).toFixed(0)}
                </text>
              </g>
            );
          })}
          <text className="nv-gt-unit" x={LABEL_W} y={11} textAnchor="start" opacity={axisIn}>
            {params.unit}
          </text>
          {items.map((d, i) => {
            const x = xOf(d.start);
            const w = Math.max(6, xOf(d.start + d.dur) - x);
            const y = HEAD_H + i * ROW_H;
            const grow = outBack(act(at[i], 0.55));
            const dim = lastDone > i ? 0.9 : 1;
            return (
              <g key={i} opacity={dim}>
                <text className="nv-gt-name" x={4} y={y + 21}>
                  {d.name.length > 6 ? `${d.name.slice(0, 6)}…` : d.name}
                </text>
                <g
                  opacity={clamp01(act(at[i], 0.3))}
                  style={{ transformOrigin: `${x.toFixed(1)}px ${y + 17}px`, transform: `scaleX(${Math.max(0.02, grow).toFixed(3)})` }}
                >
                  <rect className="nv-gt-bar" x={x} y={y + 8} width={w} height={19} rx={6} />
                </g>
                {w > 40 && (
                  <text className="nv-gt-dur" x={x + w - 8} y={y + 22} textAnchor="end" opacity={clamp01(act(at[i] + 0.2, 0.4))}>
                    {d.dur}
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

export const ganttTrackDef: EffectDef<GanttTrackParams> = {
  id: "gantt-track",
  name: "GanttTrack",
  description:
    "甘特图 · 每行任务的条从起点往右长出来,轴上有刻度,直接看出谁先谁后、哪几段并行 —— 讲「这事要多久」「哪几步能同时做」「排期卡在谁身上」,做计划类内容的主力卡",
  tags: ["生长描画", "逐条落位"],
  defaults: {
    ...NV_BASE_DEFAULTS,
    title: "一条片子*要几天*",
    note: "条越长越久,并排就是同时做",
    items: "定选题|0|1\n写脚本|1|2\n录口播|3|1\n剪片子|4|3\n做封面|4|2\n排期发布|7|1",
    unit: "天",
    times: "0.45|0.71|0.97|1.23|1.49|1.75",
  },
  controls: nvControls([
    { key: "title", label: "标题(*词* 强调色)", type: "text" },
    { key: "note", label: "标题下小字(空 = 不要)", type: "text" },
    { key: "items", label: "每行「任务|开始|时长」(最多 6 行)", type: "textarea", rows: 6 },
    { key: "unit", label: "时间单位(轴尾小字)", type: "text" },
    { key: "times", label: "每根条长出的秒(| 分隔)", type: "text" },
  ]),
  Component: GanttTrack,
  selfPosition: true,
};
