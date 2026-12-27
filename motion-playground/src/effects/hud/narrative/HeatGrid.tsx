import { Fragment } from "react";
import type { EffectDef, EffectProps } from "../../types";
import {
  clamp01,
  cues,
  list,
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

export interface HeatGridParams extends NvBaseParams {
  /** 标题,*词* 强调色 */
  title: string;
  /** 标题下小字(空 = 不要) */
  note: string;
  /** 列名,| 分隔,最多 6 列 */
  cols: string;
  /** 每行「行名|数|数…」,最多 6 行;数值按行内最大值上色 */
  rows: string;
  /** 每行亮起的秒,| 分隔 */
  times: string;
  /** 格子里要不要写数字 */
  showValue: boolean;
}

const MAX_ROWS = 6;
const MAX_COLS = 6;

function parseRows(v: string): string[][] {
  return (v ?? "")
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean)
    .slice(0, MAX_ROWS)
    .map((l) => l.split("|").map((c) => c.trim()));
}

function HeatGrid({ params, playToken }: EffectProps<HeatGridParams>) {
  const { t, act } = useNvTime(params, playToken);
  const cols = list(params.cols).slice(0, MAX_COLS);
  const rows = parseRows(params.rows);
  const colCount = Math.max(1, cols.length);
  const rowAt = cues(params.times, rows.map((_, i) => 0.45 + i * 0.28));
  const plateIn = outCubic(act(0, 0.45));
  const lastRow = rows.reduce((last, _, i) => (t >= rowAt[i] + 0.4 ? i : last), -1);
  const peak = rows.reduce((m, r) => {
    const vals = r.slice(1, colCount + 1).map((x) => Number(x) || 0);
    return Math.max(m, ...vals);
  }, 0);
  const scale = Math.max(1, peak);

  return (
    <NvRoot params={params} className="nv-hg">
      <NvPlate className="nv-hg-plate" style={{ opacity: plateIn, transform: `translateY(${px(24 * (1 - plateIn))})` }}>
        <div className="nv-hg-head">
          <div className="nv-hg-title">{rich(params.title)}</div>
          {params.note && <div className="nv-hg-note">{params.note}</div>}
        </div>
        <div className="nv-hg-grid" style={{ gridTemplateColumns: `72px repeat(${colCount}, 40px)` }}>
          <div className="nv-hg-cell nv-hg-th" />
          {cols.map((c, i) => {
            const q = outCubic(act(0.1 + i * 0.04, 0.4));
            return (
              <div key={i} className="nv-hg-cell nv-hg-th" style={{ opacity: q, transform: `translateY(${px(6 * (1 - q))})` }}>
                {c}
              </div>
            );
          })}
          {rows.map((r, ri) => {
            const headIn = outCubic(act(rowAt[ri] - 0.08, 0.38));
            const dim = lastRow > ri ? 0.88 : 1;
            const vals = r.slice(1, colCount + 1).map((x) => Number(x) || 0);
            const rowMax = Math.max(1, ...vals);
            return (
              <Fragment key={ri}>
                <div
                  className="nv-hg-cell nv-hg-key"
                  style={{ opacity: headIn * dim, transform: `translate3d(${px(-10 * (1 - headIn))}, 0, 0)` }}
                >
                  {r[0] ?? ""}
                </div>
                {Array.from({ length: colCount }, (_, ci) => {
                  const v = vals[ci] ?? 0;
                  const heat = clamp01(v / Math.max(rowMax, scale * 0.6));
                  const start = rowAt[ri] + 0.05 * ci;
                  // 两拍:格子先缩着冒出来,热度再补上来
                  const pop = outBack(act(start, 0.4));
                  const fill = outCubic(act(start + 0.1, 0.45));
                  const pct = 6 + 74 * heat * fill;
                  return (
                    <div
                      key={ci}
                      className="nv-hg-cell nv-hg-heat"
                      style={{
                        opacity: clamp01(pop) * dim,
                        transform: `scale(${(0.55 + 0.45 * pop).toFixed(3)})`,
                        background: `color-mix(in srgb, var(--hud-acc) ${pct.toFixed(1)}%, transparent)`,
                        color: heat > 0.62 ? "#161418" : "var(--nv-ink)",
                      }}
                    >
                      {params.showValue ? v : ""}
                    </div>
                  );
                })}
              </Fragment>
            );
          })}
        </div>
      </NvPlate>
    </NvRoot>
  );
}

export const heatGridDef: EffectDef<HeatGridParams> = {
  id: "heat-grid",
  name: "HeatGrid",
  description:
    "热力图 · 一格一格缩着冒出来、热度随后补上颜色,数值越高那块越亮 —— 讲「哪个时段最忙」「哪几天最热」「哪一类最多」,一堆数字看趋势最省事的一张",
  tags: ["逐条落位", "扫过点亮"],
  defaults: {
    ...NV_BASE_DEFAULTS,
    title: "发片时间*决定一半*播放",
    note: "颜色越亮,完播越好",
    cols: "周一|周二|周三|周四|周五",
    rows: "早 7 点|3|4|3|5|6\n午 12 点|5|6|7|6|8\n晚 18 点|7|8|9|8|9\n晚 21 点|9|10|8|9|7",
    times: "0.5|0.85|1.2|1.55",
    showValue: true,
  },
  controls: nvControls([
    { key: "title", label: "标题(*词* 强调色)", type: "text" },
    { key: "note", label: "标题下小字(空 = 不要)", type: "text" },
    { key: "cols", label: "列名(| 分隔,最多 6 列)", type: "text" },
    { key: "rows", label: "每行「行名|数|数…」(最多 6 行)", type: "textarea", rows: 5 },
    { key: "times", label: "每行亮起的秒(| 分隔)", type: "text" },
    { key: "showValue", label: "格子里写数字", type: "toggle" },
  ]),
  Component: HeatGrid,
  selfPosition: true,
};
