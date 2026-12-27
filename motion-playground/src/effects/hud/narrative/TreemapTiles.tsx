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

export interface TreemapTilesParams extends NvBaseParams {
  /** 标题,*词* 强调色 */
  title: string;
  /** 标题下小字(空 = 不要) */
  note: string;
  /** 每行「名称|数值」,最多 8 块;面积按数值占比 */
  items: string;
  /** 每块落位的秒,| 分隔 */
  times: string;
}

const MAX_ITEMS = 8;
const VW = 460;
const VH = 292;
const GAP = 2.5;

type Box = { x: number; y: number; w: number; h: number };
type Cell = { i: number; v: number };

/** 沿长边切一刀,尽量对半分权重 —— 够用的矩形树图布局,且完全确定 */
function slice(items: Cell[], box: Box, out: Box[]) {
  if (items.length === 0) return;
  if (items.length === 1) {
    out[items[0].i] = box;
    return;
  }
  const sum = items.reduce((a, b) => a + b.v, 0);
  let acc = 0;
  let k = 1;
  let best = Infinity;
  for (let j = 1; j < items.length; j++) {
    acc += items[j - 1].v;
    const diff = Math.abs(acc - sum / 2);
    if (diff < best) {
      best = diff;
      k = j;
    }
  }
  const head = items.slice(0, k);
  const tail = items.slice(k);
  const frac = head.reduce((a, b) => a + b.v, 0) / sum;
  if (box.w >= box.h) {
    const w = box.w * frac;
    slice(head, { x: box.x, y: box.y, w, h: box.h }, out);
    slice(tail, { x: box.x + w, y: box.y, w: box.w - w, h: box.h }, out);
  } else {
    const h = box.h * frac;
    slice(head, { x: box.x, y: box.y, w: box.w, h }, out);
    slice(tail, { x: box.x, y: box.y + h, w: box.w, h: box.h - h }, out);
  }
}

function parseItems(v: string) {
  return (v ?? "")
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean)
    .slice(0, MAX_ITEMS)
    .map((line) => {
      const p = line.split("|");
      return { name: (p[0] ?? "").trim(), value: Math.max(0.001, Number(p[1]) || 0.001) };
    });
}

function TreemapTiles({ params, playToken }: EffectProps<TreemapTilesParams>) {
  const { t, act } = useNvTime(params, playToken);
  const items = parseItems(params.items);
  const at = cues(
    params.times,
    items.map((_, i) => 0.4 + i * 0.2),
  );
  const plateIn = outCubic(act(0, 0.45));
  const total = items.reduce((a, b) => a + b.value, 0) || 1;

  const boxes: Box[] = [];
  slice(
    items.map((d, i) => ({ i, v: d.value })),
    { x: 0, y: 0, w: VW, h: VH },
    boxes,
  );
  const lastDone = items.reduce((last, _, i) => (t >= at[i] + 0.4 ? i : last), -1);

  return (
    <NvRoot params={params} className="nv-tm">
      <NvPlate className="nv-tm-plate" style={{ opacity: plateIn, transform: `translateY(${px(24 * (1 - plateIn))})` }}>
        <div className="nv-tm-head">
          <div className="nv-tm-title">{rich(params.title)}</div>
          {params.note && <div className="nv-tm-note">{params.note}</div>}
        </div>
        <svg className="nv-tm-svg" viewBox={`0 0 ${VW} ${VH}`} width={VW} height={VH}>
          {items.map((d, i) => {
            const b = boxes[i];
            if (!b) return null;
            const w = Math.max(0, b.w - GAP * 2);
            const h = Math.max(0, b.h - GAP * 2);
            const pop = outBack(act(at[i], 0.5));
            const dim = lastDone > i ? 0.9 : 1;
            const share = (d.value / total) * 100;
            const pct = 14 + (i % 3) * 9 + (share > 30 ? 10 : 0);
            return (
              <g
                key={i}
                opacity={clamp01(pop) * dim}
                style={{
                  transformOrigin: `${(b.x + b.w / 2).toFixed(1)}px ${(b.y + b.h / 2).toFixed(1)}px`,
                  transform: `scale(${(0.72 + 0.28 * pop).toFixed(3)})`,
                }}
              >
                <rect
                  className="nv-tm-tile"
                  x={b.x + GAP}
                  y={b.y + GAP}
                  width={w}
                  height={h}
                  rx={8}
                  style={{ fill: `color-mix(in srgb, var(--hud-acc) ${pct}%, transparent)` }}
                />
                {w > 68 && h > 30 && (
                  <text className="nv-tm-name" x={b.x + GAP + 12} y={b.y + GAP + 26}>
                    {d.name}
                  </text>
                )}
                {w > 46 && h > 52 && (
                  <text className="nv-tm-val" x={b.x + GAP + 12} y={b.y + GAP + 46}>
                    {share >= 10 ? `${d.value} · ${share.toFixed(0)}%` : `${share.toFixed(0)}%`}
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

export const treemapTilesDef: EffectDef<TreemapTilesParams> = {
  id: "treemap-tiles",
  name: "TreemapTiles",
  description:
    "矩形树图 · 一整块按占比切成大小不一的瓷砖,一块块弹着落定,大块标名字和小字占比 —— 讲「这几块凑成一个整体,谁占的地盘最大」,比饼图更适合块多、还要读名字的场合",
  tags: ["逐条落位", "堆叠累积"],
  defaults: {
    ...NV_BASE_DEFAULTS,
    title: "一小时*花在哪*了",
    note: "面积 = 时间占比",
    items: "找选题|26\n写脚本|18\n录口播|14\n剪辑|22\n做封面|9\n回评论|7\n发呆|4",
    times: "0.4|0.6|0.8|1|1.2|1.4|1.6",
  },
  controls: nvControls([
    { key: "title", label: "标题(*词* 强调色)", type: "text" },
    { key: "note", label: "标题下小字(空 = 不要)", type: "text" },
    { key: "items", label: "每行「名称|数值」(最多 8 块)", type: "textarea", rows: 6 },
    { key: "times", label: "每块落位的秒(| 分隔)", type: "text" },
  ]),
  Component: TreemapTiles,
  selfPosition: true,
};
