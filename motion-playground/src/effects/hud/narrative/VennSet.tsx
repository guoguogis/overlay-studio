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

export interface VennSetParams extends NvBaseParams {
  /** 标题,*词* 强调色 */
  title: string;
  /** 标题下小字(空 = 不要) */
  note: string;
  /** 集合名,| 分隔,写 2 个 = 双圆、3 个 = 三圆 */
  sets: string;
  /** 交集里的话 */
  core: string;
  /** 每个集合画出来的秒,| 分隔 */
  times: string;
}

type VennGeo = { w: number; h: number; r: number; c: [number, number][]; lbl: [number, number][]; core: [number, number] };

const GEO2: VennGeo = {
  w: 440,
  h: 300,
  r: 110,
  c: [
    [158, 172],
    [282, 172],
  ],
  lbl: [
    [158, 44],
    [282, 44],
  ],
  core: [220, 176],
};

const GEO3: VennGeo = {
  w: 440,
  h: 366,
  r: 96,
  c: [
    [148, 132],
    [292, 132],
    [220, 238],
  ],
  lbl: [
    [148, 22],
    [292, 22],
    [220, 360],
  ],
  core: [220, 168],
};

function VennSet({ params, playToken }: EffectProps<VennSetParams>) {
  const { t, act } = useNvTime(params, playToken);
  const sets = list(params.sets).slice(0, 3);
  const three = sets.length >= 3;
  const geo = three ? GEO3 : GEO2;
  const n = three ? 3 : 2;
  const at = cues(params.times, three ? [0.3, 0.7, 1.1] : [0.3, 0.85]);
  const plateIn = outCubic(act(0, 0.45));
  const coreQ = outBack(act(at[n - 1] + 0.6, 0.5));
  const breath = 0.05 * Math.sin(t * 3.4);

  return (
    <NvRoot params={params} className="nv-vn">
      <NvPlate className="nv-vn-plate" style={{ opacity: plateIn, transform: `translateY(${px(24 * (1 - plateIn))})` }}>
        <div className="nv-vn-head">
          <div className="nv-vn-title">{rich(params.title)}</div>
          {params.note && <div className="nv-vn-note">{params.note}</div>}
        </div>
        <svg className="nv-vn-svg" viewBox={`0 0 ${geo.w} ${geo.h}`} width={geo.w} height={geo.h}>
          {geo.c.slice(0, n).map(([cx, cy], i) => {
            // 圆是「一笔画出来」的:描边走完,填充才慢慢垫上
            const p = outCubic(act(at[i], 0.8));
            return (
              <circle
                key={i}
                className="nv-vn-circle"
                cx={cx}
                cy={cy}
                r={geo.r}
                pathLength={1}
                strokeDasharray={1}
                strokeDashoffset={1 - p}
                style={{ opacity: p > 0 ? 1 : 0, fillOpacity: 0.07 + 0.05 * p }}
              />
            );
          })}
          {sets.map((s, i) => {
            const q = outBack(act(at[i] + 0.55, 0.45));
            const [x, y] = geo.lbl[i];
            return (
              <text
                key={i}
                className="nv-vn-set"
                x={x}
                y={y}
                textAnchor="middle"
                opacity={clamp01(q)}
                transform={`translate(0,${((1 - q) * 8).toFixed(2)})`}
              >
                {s}
              </text>
            );
          })}
          <g opacity={clamp01(coreQ)}>
            <ellipse
              className="nv-vn-core-bg"
              cx={geo.core[0]}
              cy={geo.core[1]}
              rx={Math.max(0, 86 * coreQ)}
              ry={Math.max(0, 27 * coreQ)}
              style={{ opacity: 0.55 + breath }}
            />
            <text className="nv-vn-core" x={geo.core[0]} y={geo.core[1] + 6} textAnchor="middle">
              {params.core}
            </text>
          </g>
        </svg>
      </NvPlate>
    </NvRoot>
  );
}

export const vennSetDef: EffectDef<VennSetParams> = {
  id: "venn-set",
  name: "VennSet",
  description:
    "韦恩图 · 两三个集合各画一个圈,边界自己描出来、名字随后浮上,交集用强调色椭圆点出来 —— 讲「这两件事的共同点」「三方需求重叠在哪」,一句话说清「又有又」的关系",
  tags: ["生长描画", "逐条落位"],
  defaults: {
    ...NV_BASE_DEFAULTS,
    title: "两件事的*共同点*",
    note: "圆写范围,交集写结论",
    sets: "内容创作者|剪辑师",
    core: "都要快",
    times: "0.4|0.9",
  },
  controls: nvControls([
    { key: "title", label: "标题(*词* 强调色)", type: "text" },
    { key: "note", label: "标题下小字(空 = 不要)", type: "text" },
    { key: "sets", label: "集合名(| 分隔,2 个=双圆 / 3 个=三圆)", type: "text" },
    { key: "core", label: "交集里的话", type: "text" },
    { key: "times", label: "每圆画出的秒(| 分隔)", type: "text" },
  ]),
  Component: VennSet,
  selfPosition: true,
};
