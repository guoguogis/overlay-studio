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

export interface CycleLoopParams extends NvBaseParams {
  /** 标题,*词* 强调色 */
  title: string;
  /** 标题下小字(空 = 不要) */
  note: string;
  /** 环里的阶段,| 分隔,3-6 个;每个 2-4 个字 */
  items: string;
  /** 中心那句话 */
  center: string;
  /** 每个阶段亮起的秒,| 分隔 */
  times: string;
}

const MAX_ITEMS = 6;
const VW = 440;
const VH = 396;
const CX = VW / 2;
const CY = VH / 2;
const R = 112;
const NODE_R = 37;

/** 顺时针圆弧路径 */
function arc(cx: number, cy: number, r: number, a1: number, a2: number) {
  const x1 = cx + r * Math.cos(a1);
  const y1 = cy + r * Math.sin(a1);
  const x2 = cx + r * Math.cos(a2);
  const y2 = cy + r * Math.sin(a2);
  const large = Math.abs(a2 - a1) > Math.PI ? 1 : 0;
  return `M ${x1.toFixed(1)} ${y1.toFixed(1)} A ${r} ${r} 0 ${large} 1 ${x2.toFixed(1)} ${y2.toFixed(1)}`;
}

function CycleLoop({ params, playToken }: EffectProps<CycleLoopParams>) {
  const { t, act } = useNvTime(params, playToken);
  const items = list(params.items).slice(0, MAX_ITEMS);
  const n = Math.max(3, items.length);
  const at = cues(
    params.times,
    items.map((_, i) => 0.4 + i * 0.36),
  );
  const plateIn = outCubic(act(0, 0.45));
  const centerIn = outBack(act(0.15, 0.55));
  const span = (Math.PI * 2) / n;
  const gap = 0.3;
  const angleOf = (i: number) => -Math.PI / 2 + i * span;
  const breath = 1 + 0.008 * Math.sin(t * 3.4);
  const ringIn = outCubic(act(0.25, 0.5));

  return (
    <NvRoot params={params} className="nv-cy">
      <NvPlate className="nv-cy-plate" style={{ opacity: plateIn, transform: `translateY(${px(24 * (1 - plateIn))})` }}>
        <div className="nv-cy-head">
          <div className="nv-cy-title">{rich(params.title)}</div>
          {params.note && <div className="nv-cy-note">{params.note}</div>}
        </div>
        <svg className="nv-cy-svg" viewBox={`0 0 ${VW} ${VH}`} width={VW} height={VH}>
          <circle className="nv-cy-track" cx={CX} cy={CY} r={R} opacity={0.16 * ringIn} />
          {items.map((_, i) => {
            // 环上的箭头一段段接上:上一站亮完,这一段才开始画
            const a1 = angleOf(i) + gap;
            const a2 = angleOf(i) + span - gap;
            const draw = outCubic(act(at[i] + 0.28, 0.42));
            const tipX = CX + R * Math.cos(a2);
            const tipY = CY + R * Math.sin(a2);
            const bx = CX + R * Math.cos(a2 - 0.09);
            const by = CY + R * Math.sin(a2 - 0.09);
            const nx = Math.cos(a2);
            const ny = Math.sin(a2);
            const tri = `${tipX.toFixed(1)},${tipY.toFixed(1)} ${(bx + nx * 7).toFixed(1)},${(by + ny * 7).toFixed(1)} ${(bx - nx * 7).toFixed(1)},${(by - ny * 7).toFixed(1)}`;
            return (
              <g key={i}>
                <path
                  className="nv-cy-arc"
                  d={arc(CX, CY, R, a1, a2)}
                  pathLength={1}
                  strokeDasharray={1}
                  strokeDashoffset={1 - draw}
                  style={{ opacity: draw > 0 ? 1 : 0 }}
                />
                <polygon className="nv-cy-tip" points={tri} opacity={clamp01((draw - 0.85) / 0.15)} />
              </g>
            );
          })}
          {items.map((s, i) => {
            const a = angleOf(i);
            const x = CX + R * Math.cos(a);
            const y = CY + R * Math.sin(a);
            const pop = outBack(act(at[i], 0.55));
            return (
              <g
                key={`n${i}`}
                opacity={clamp01(pop)}
                style={{ transformOrigin: `${x.toFixed(1)}px ${y.toFixed(1)}px`, transform: `scale(${(0.55 + 0.45 * pop).toFixed(3)})` }}
              >
                <circle className="nv-cy-node" cx={x} cy={y} r={NODE_R} />
                <text className="nv-cy-node-t" x={x} y={y + 1} textAnchor="middle">
                  {s.length > 4 ? s.slice(0, 3) : s}
                </text>
                <text className="nv-cy-idx" x={x} y={y + 17} textAnchor="middle">
                  {i + 1}
                </text>
              </g>
            );
          })}
          <g
            style={{
              opacity: clamp01(centerIn),
              transformOrigin: `${CX}px ${CY}px`,
              transform: `scale(${(0.82 + 0.18 * centerIn * breath).toFixed(3)})`,
            }}
          >
            <circle className="nv-cy-core" cx={CX} cy={CY} r={62} />
            <text className="nv-cy-core-t" x={CX} y={CY + 6} textAnchor="middle">
              {params.center}
            </text>
          </g>
        </svg>
      </NvPlate>
    </NvRoot>
  );
}

export const cycleLoopDef: EffectDef<CycleLoopParams> = {
  id: "cycle-loop",
  name: "CycleLoop",
  description:
    "循环图 · 阶段一个个落在环上,顺时针的箭头随后把环接起来 —— 讲「这套流程是转圈的」「什么时候回到起点」「飞轮怎么越转越快」,不是一条直线,而是闭合的一件事",
  tags: ["生长描画", "逐条落位"],
  defaults: {
    ...NV_BASE_DEFAULTS,
    title: "做内容是*一个圈*",
    note: "箭头方向就是顺序",
    items: "选题|出片|发布|复盘",
    center: "转一圈",
    times: "0.4|0.76|1.12|1.48",
  },
  controls: nvControls([
    { key: "title", label: "标题(*词* 强调色)", type: "text" },
    { key: "note", label: "标题下小字(空 = 不要)", type: "text" },
    { key: "items", label: "阶段(| 分隔,3-6 个,每个 2-4 字)", type: "text" },
    { key: "center", label: "中心那句", type: "text" },
    { key: "times", label: "每个阶段亮起的秒(| 分隔)", type: "text" },
  ]),
  Component: CycleLoop,
  selfPosition: true,
};
