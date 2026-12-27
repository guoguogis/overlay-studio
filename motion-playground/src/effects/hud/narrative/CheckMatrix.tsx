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

export interface CheckMatrixParams extends NvBaseParams {
  /** 标题,*词* 强调色 */
  title: string;
  /** 标题下的小字(口径 / 提示,空 = 不要) */
  note: string;
  /** 列名(方案),| 分隔,最多 4 列 */
  cols: string;
  /** 每行一项:行名|值|值…,换行分隔,最多 7 行 */
  rows: string;
  /** 每行亮起的秒,| 分隔 */
  times: string;
  /** 强调哪一列(1 起,0 = 都不强调) */
  hotCol: number;
}

const MAX_ROWS = 7; // 再多就撑出画面
const MAX_COLS = 4; // 列多了每格挤成一条缝
const YES = /^(✓|√|是|有|支持|对|yes|y)$/i;
const NO = /^(×|✗|否|无|不对|no|n|—|-)$/i;

/** 每行「行名|值|值…」,空行丢掉;缺的格子留空,不报错 */
function parseRows(v: string): string[][] {
  return (v ?? "")
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => line.split("|").map((cell) => cell.trim()));
}

function CheckMatrix({ params, playToken }: EffectProps<CheckMatrixParams>) {
  const { t, act } = useNvTime(params, playToken);
  const cols = list(params.cols).slice(0, MAX_COLS);
  const rows = parseRows(params.rows).slice(0, MAX_ROWS);
  const colCount = Math.max(1, cols.length);
  const hot = Math.round(Number(params.hotCol) || 0);
  const rowAt = cues(params.times, rows.map((_, i) => 0.5 + i * 0.45));

  const plateIn = outCubic(act(0, 0.45));
  const hotIn = outCubic(act(0.3, 0.5)); // 强调列底色慢慢浮上来,不是一开就压着
  // 已经念过的行略暗,让正在落地的那一行最亮
  const lastRow = rows.reduce((last, _, i) => (t >= rowAt[i] ? i : last), -1);
  const grid = { gridTemplateColumns: `minmax(0, 1.35fr) repeat(${colCount}, minmax(0, 1fr))` };

  return (
    <NvRoot params={params} className="nv-cm">
      <NvPlate
        className="nv-cm-plate"
        style={{ opacity: plateIn, transform: `translateY(${px(24 * (1 - plateIn))})` }}
      >
        <div className="nv-cm-head">
          <div className="nv-cm-title">{rich(params.title)}</div>
          {params.note && <div className="nv-cm-note">{params.note}</div>}
        </div>
        <div className="nv-cm-grid" style={grid}>
          {/* 首列表头留空:矩阵的惯例,不占文字位 */}
          <div className="nv-cm-cell nv-cm-th" style={{ opacity: outCubic(act(0.1, 0.4)) }} />
          {cols.map((c, i) => {
            // 表头逐列错落进场,像一条条摆上去
            const q = outCubic(act(0.1 + i * 0.05, 0.4));
            const bg = hot === i + 1 ? `color-mix(in srgb, var(--hud-acc) ${(10 * hotIn).toFixed(1)}%, transparent)` : undefined;
            return (
              <div
                key={i}
                className="nv-cm-cell nv-cm-th"
                style={{ opacity: q, transform: `translateY(${px(6 * (1 - q))})`, background: bg }}
              >
                {c}
              </div>
            );
          })}
          {rows.map((r, ri) => {
            // 行名:从左边滑进来 + 一点点回弹;值列再逐格晚 0.06s 跟上
            const slide = outBack(act(rowAt[ri], 0.5));
            const appear = outCubic(act(rowAt[ri], 0.42));
            const dim = lastRow > ri ? 0.92 : 1;
            const vals = r.slice(1, colCount + 1);
            return (
              <Fragment key={ri}>
                <div
                  className="nv-cm-cell nv-cm-key"
                  style={{
                    opacity: appear * dim,
                    transform: `translate3d(${px(-12 * (1 - slide))}, 0, 0)`,
                  }}
                >
                  {r[0] ?? ""}
                </div>
                {Array.from({ length: colCount }, (_, ci) => {
                  const v = vals[ci] ?? "";
                  const isYes = YES.test(v);
                  const isNo = NO.test(v);
                  const cellStart = rowAt[ri] + 0.06 * (ci + 1);
                  const cq = outCubic(act(cellStart, 0.36));
                  // 打勾三拍:格子到位 → 勾弹出来 → 底色亮一下再退
                  const tick = outBack(act(cellStart + 0.06, 0.34));
                  const flash = 1 - clamp01(act(cellStart + 0.34, 0.5));
                  const accPct = (hot === ci + 1 ? 10 * hotIn : 0) + (isYes ? 16 * flash : 0);
                  return (
                    <div
                      key={ci}
                      className={`nv-cm-cell nv-cm-val${hot === ci + 1 ? " is-hot" : ""}${isYes ? " is-yes" : isNo ? " is-no" : ""}`}
                      style={{
                        opacity: cq * dim,
                        transform: `translateY(${px(8 * (1 - cq))})`,
                        background: accPct > 0.5 ? `color-mix(in srgb, var(--hud-acc) ${accPct.toFixed(1)}%, transparent)` : undefined,
                      }}
                    >
                      {isYes || isNo ? (
                        <span className="nv-cm-tick" style={{ transform: `scale(${isYes ? clamp01(tick).toFixed(3) : 1})` }}>
                          {v}
                        </span>
                      ) : (
                        v
                      )}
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

export const checkMatrixDef: EffectDef<CheckMatrixParams> = {
  id: "check-matrix",
  name: "CheckMatrix",
  description:
    "对比矩阵 · 几行对比项 × 几列方案,行名从左边滑入、值列逐格晚半拍跟上,✓ 弹出时底色亮一下再退,可整列高亮 —— 讲「三个方案怎么选」「这几家差在哪」,比两方对撞的 versus-card 多一路",
  tags: ["逐条落位", "对撞并置"],
  defaults: {
    ...NV_BASE_DEFAULTS,
    title: "三种方案:*怎么选*",
    note: "行写对比项,列写方案",
    cols: "方案 A|方案 B|方案 C",
    rows: "上手难度|低|中|高\n每月成本|低|中|高\n最适合|简单需求|通用场景|复杂项目",
    times: "0.5|0.95|1.4",
    hotCol: 0,
  },
  controls: nvControls([
    { key: "title", label: "标题(*词* 强调色)", type: "text" },
    { key: "note", label: "标题下小字(空 = 不要)", type: "text" },
    { key: "cols", label: "列名(方案,| 分隔,最多 4 列)", type: "text" },
    {
      key: "rows",
      label: "行:每行「行名|值|值…」,换行分隔(最多 7 行;✓ / — 会自动变色)",
      type: "textarea",
      rows: 6,
    },
    { key: "times", label: "每行亮起秒(| 分隔)", type: "text" },
    { key: "hotCol", label: "高亮第几列(0 = 不高亮)", type: "range", min: 0, max: MAX_COLS, step: 1 },
  ]),
  Component: CheckMatrix,
  selfPosition: true,
};
