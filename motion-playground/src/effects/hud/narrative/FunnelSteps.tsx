import type { EffectDef, EffectProps } from "../../types";
import {
  clamp01,
  cues,
  lerp,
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

export interface FunnelStepsParams extends NvBaseParams {
  /** 标题,*词* 强调色 */
  title: string;
  /** 标题下小字(空 = 不要) */
  note: string;
  /** 每行一层「阶段|数值」,从上往下,最多 5 层 */
  items: string;
  /** 每层落定的秒,| 分隔 */
  times: string;
}

const MAX_ITEMS = 5;
const VW = 460;
const STAGE_H = 52;
const GAP = 7;
const MIN_W = 148;
const MAX_W = 424;

function parseItems(v: string) {
  return (v ?? "")
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean)
    .slice(0, MAX_ITEMS)
    .map((line) => {
      const p = line.split("|");
      return { name: (p[0] ?? "").trim(), value: Number(p[1]) || 0 };
    });
}

function FunnelSteps({ params, playToken }: EffectProps<FunnelStepsParams>) {
  const { t, act } = useNvTime(params, playToken);
  const items = parseItems(params.items);
  const n = Math.max(1, items.length);
  const h = n * (STAGE_H + GAP) - GAP;
  const at = cues(
    params.times,
    items.map((_, i) => 0.4 + i * 0.34),
  );
  const plateIn = outCubic(act(0, 0.45));
  const max = Math.max(1, ...items.map((d) => d.value));
  const cx = VW / 2;
  const widthOf = (v: number) => lerp(MIN_W, MAX_W, clamp01(v / max));
  const lastDone = items.reduce((last, _, i) => (t >= at[i] + 0.4 ? i : last), -1);

  return (
    <NvRoot params={params} className="nv-fs">
      <NvPlate className="nv-fs-plate" style={{ opacity: plateIn, transform: `translateY(${px(24 * (1 - plateIn))})` }}>
        <div className="nv-fs-head">
          <div className="nv-fs-title">{rich(params.title)}</div>
          {params.note && <div className="nv-fs-note">{params.note}</div>}
        </div>
        <svg className="nv-fs-svg" viewBox={`0 0 ${VW} ${h}`} width={VW} height={h}>
          {items.map((d, i) => {
            const y = i * (STAGE_H + GAP);
            const wTop = widthOf(d.value);
            const wBot = i + 1 < n ? widthOf(items[i + 1].value) : Math.max(MIN_W, wTop * 0.86);
            const wMid = (wTop + wBot) / 2;
            const p = outBack(act(at[i], 0.55));
            const landed = clamp01(act(at[i], 0.4));
            const flash = 1 - clamp01(act(at[i] + 0.25, 0.55));
            const pct = (i === 0 ? 34 : 24 - i * 3) + 10 * flash;
            const dim = lastDone > i ? 0.94 : 1;
            const pts = `${cx - wTop / 2},${y} ${cx + wTop / 2},${y} ${cx + wBot / 2},${y + STAGE_H} ${cx - wBot / 2},${y + STAGE_H}`;
            const keep = items[0].value > 0 ? (d.value / items[0].value) * 100 : 100;
            return (
              <g
                key={i}
                opacity={landed * dim}
                style={{
                  transformOrigin: `${cx}px ${y + STAGE_H / 2}px`,
                  transform: `scale(${(0.55 + 0.45 * p).toFixed(3)}, ${(0.86 + 0.14 * p).toFixed(3)})`,
                }}
              >
                <polygon
                  className="nv-fs-stage"
                  points={pts}
                  style={{ fill: `color-mix(in srgb, var(--hud-acc) ${pct.toFixed(1)}%, transparent)` }}
                />
                <text className="nv-fs-name" x={cx - wMid / 2 + 20} y={y + STAGE_H / 2 + 7}>
                  {d.name}
                </text>
                <text className="nv-fs-val" x={cx + wMid / 2 - 20} y={y + STAGE_H / 2 + 7} textAnchor="end">
                  {d.value}
                  <tspan className="nv-fs-pct"> {keep.toFixed(0)}%</tspan>
                </text>
              </g>
            );
          })}
        </svg>
      </NvPlate>
    </NvRoot>
  );
}

export const funnelStepsDef: EffectDef<FunnelStepsParams> = {
  id: "funnel-steps",
  name: "FunnelSteps",
  description:
    "漏斗图 · 一层层从上往下收窄,每层落定时亮一下,右侧带占首层百分比 —— 讲「从看到到做完,人是怎么一层层漏掉的」,转化、留存、筛选流程都适用",
  tags: ["堆叠累积", "逐条落位"],
  defaults: {
    ...NV_BASE_DEFAULTS,
    title: "一条片子*漏在哪*",
    note: "每层写人数,右侧是留存比",
    items: "看到封面|10000\n点进来看|3200\n看完 30 秒|1400\n看完一整条|620\n关注|180",
    times: "0.4|0.74|1.08|1.42|1.76",
  },
  controls: nvControls([
    { key: "title", label: "标题(*词* 强调色)", type: "text" },
    { key: "note", label: "标题下小字(空 = 不要)", type: "text" },
    { key: "items", label: "每行「阶段|数值」,从上往下(最多 5 层)", type: "textarea", rows: 5 },
    { key: "times", label: "每层落定的秒(| 分隔)", type: "text" },
  ]),
  Component: FunnelSteps,
  selfPosition: true,
};
