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

export interface BubbleCloudParams extends NvBaseParams {
  /** 标题,*词* 强调色 */
  title: string;
  /** 标题下小字(空 = 不要) */
  note: string;
  /** 每行「名称|数值」,最多 7 个;面积按数值大小 */
  items: string;
  /** 每个泡起来的秒,| 分隔 */
  times: string;
}

const MAX_ITEMS = 7;
const VW = 440;
const VH = 322;
/** 泡的位置是手摆的:7 个槽,按面积大小排,不追求算法排布 */
const SLOTS: [number, number][] = [
  [110, 118],
  [240, 84],
  [348, 150],
  [150, 240],
  [272, 240],
  [56, 236],
  [382, 60],
];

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

function BubbleCloud({ params, playToken }: EffectProps<BubbleCloudParams>) {
  const { t, act } = useNvTime(params, playToken);
  const items = parseItems(params.items);
  const at = cues(
    params.times,
    items.map((_, i) => 0.4 + i * 0.22),
  );
  const plateIn = outCubic(act(0, 0.45));
  const max = Math.max(1, ...items.map((d) => d.value));
  const lastDone = items.reduce((last, _, i) => (t >= at[i] + 0.4 ? i : last), -1);

  return (
    <NvRoot params={params} className="nv-bc">
      <NvPlate className="nv-bc-plate" style={{ opacity: plateIn, transform: `translateY(${px(24 * (1 - plateIn))})` }}>
        <div className="nv-bc-head">
          <div className="nv-bc-title">{rich(params.title)}</div>
          {params.note && <div className="nv-bc-note">{params.note}</div>}
        </div>
        <svg className="nv-bc-svg" viewBox={`0 0 ${VW} ${VH}`} width={VW} height={VH}>
          {items.map((d, i) => {
            const [bx, by] = SLOTS[i];
            const r = 24 + 30 * Math.pow(clamp01(d.value / max), 0.7);
            const pop = outBack(act(at[i], 0.55));
            const dim = lastDone > i ? 0.88 : 1;
            // 每个泡都在慢慢浮,相位错开,像一组活的数字
            const float = 3 * Math.sin(t * 2.2 + i * 0.9);
            const big = r > 40;
            return (
              <g
                key={i}
                opacity={clamp01(pop) * dim}
                style={{ transformOrigin: `${bx}px ${by}px`, transform: `translate(0px, ${float.toFixed(2)}px) scale(${(0.4 + 0.6 * pop).toFixed(3)})` }}
              >
                <circle
                  className="nv-bc-bubble"
                  cx={bx}
                  cy={by}
                  r={r}
                  style={{ fill: `color-mix(in srgb, var(--hud-acc) ${(10 + 18 * (d.value / max)).toFixed(1)}%, transparent)` }}
                />
                <text className="nv-bc-name" x={bx} y={by - (big ? 2 : 1)} textAnchor="middle">
                  {d.name}
                </text>
                <text className="nv-bc-val" x={bx} y={by + 17} textAnchor="middle">
                  {d.value}
                </text>
              </g>
            );
          })}
        </svg>
      </NvPlate>
    </NvRoot>
  );
}

export const bubbleCloudDef: EffectDef<BubbleCloudParams> = {
  id: "bubble-cloud",
  name: "BubbleCloud",
  description:
    "气泡图 · 一堆大小不一的泡错落冒出来,面积按数值定,还各自轻轻浮着 —— 讲「这几个东西的量级差多少」「一堆话题谁更热」,不需要坐标轴也能看出轻重",
  tags: ["逐条落位", "聚散飞行"],
  defaults: {
    ...NV_BASE_DEFAULTS,
    title: "观众*最在意*的几件事",
    note: "泡越大,提的人越多",
    items: "涨粉|48\n变现|36\n选题|30\n剪辑|22\n情绪价值|18\n设备|9\n时长|7",
    times: "0.4|0.62|0.84|1.06|1.28|1.5|1.72",
  },
  controls: nvControls([
    { key: "title", label: "标题(*词* 强调色)", type: "text" },
    { key: "note", label: "标题下小字(空 = 不要)", type: "text" },
    { key: "items", label: "每行「名称|数值」(最多 7 个)", type: "textarea", rows: 5 },
    { key: "times", label: "每个泡起来的秒(| 分隔)", type: "text" },
  ]),
  Component: BubbleCloud,
  selfPosition: true,
};
