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

export interface MindMapParams extends NvBaseParams {
  /** 标题,*词* 强调色 */
  title: string;
  /** 标题下小字(空 = 不要) */
  note: string;
  /** 中心那一个词 */
  center: string;
  /** 每行一个分支:「分支>子1|子2」,最多 5 行,自动左右交替 */
  items: string;
  /** 每个分支伸出来的秒,| 分隔 */
  times: string;
}

const MAX_ITEMS = 5;
const VW = 560;
const VH = 372;
const CX = VW / 2;
const CY = VH / 2;
const REACH = 176; // 中心到分支节点的水平距离

function parseItems(v: string) {
  return (v ?? "")
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean)
    .slice(0, MAX_ITEMS)
    .map((line) => {
      const cut = line.indexOf(">");
      const name = (cut >= 0 ? line.slice(0, cut) : line).trim();
      return { name, subs: cut >= 0 ? list(line.slice(cut + 1)).slice(0, 2) : [] };
    });
}

/** 分支节点宽度:按字数估,给个上下限 */
function nodeW(name: string) {
  return Math.max(76, Math.min(148, name.length * 17 + 26));
}

function MindMap({ params, playToken }: EffectProps<MindMapParams>) {
  const { t, act } = useNvTime(params, playToken);
  const items = parseItems(params.items);
  const at = cues(
    params.times,
    items.map((_, i) => 0.5 + i * 0.34),
  );

  const plateIn = outCubic(act(0, 0.45));
  const coreIn = outBack(act(0.15, 0.55));
  const breath = 1 + 0.006 * Math.sin(t * 3.4);

  // 左右交替排:同一侧的分支在竖直方向均分
  const sides = items.map((_, i) => (i % 2 === 0 ? 1 : -1));
  const rightItems = items.filter((_, i) => sides[i] > 0);
  const leftItems = items.filter((_, i) => sides[i] < 0);
  const posOf = (i: number): [number, number] => {
    const side = sides[i];
    const group = side > 0 ? rightItems : leftItems;
    const j = group.findIndex((g) => g === items[i]);
    const k = group.length;
    const y = CY + (k === 1 ? 0 : (j - (k - 1) / 2) * 98);
    return [CX + side * REACH, y];
  };
  const lastDone = items.reduce((last, _, i) => (t >= at[i] + 0.45 ? i : last), -1);

  return (
    <NvRoot params={params} className="nv-mm">
      <NvPlate className="nv-mm-plate" style={{ opacity: plateIn, transform: `translateY(${px(24 * (1 - plateIn))})` }}>
        <div className="nv-mm-head">
          <div className="nv-mm-title">{rich(params.title)}</div>
          {params.note && <div className="nv-mm-note">{params.note}</div>}
        </div>
        <svg className="nv-mm-svg" viewBox={`0 0 ${VW} ${VH}`} width={VW} height={VH}>
          {items.map((it, i) => {
            const [x, y] = posOf(i);
            const w = nodeW(it.name);
            const side = sides[i];
            const sx = CX + side * 62;
            const ex = x - side * (w / 2);
            const draw = outCubic(act(at[i] - 0.22, 0.42));
            const d = `M ${sx} ${CY} C ${sx + side * 52} ${CY}, ${ex - side * 46} ${y}, ${ex} ${y}`;
            return (
              <path
                key={`p${i}`}
                className="nv-mm-link"
                d={d}
                pathLength={1}
                strokeDasharray={1}
                strokeDashoffset={1 - draw}
                style={{ opacity: draw > 0 ? 0.9 : 0 }}
              />
            );
          })}
          <g
            style={{
              opacity: clamp01(coreIn),
              transform: `translate(${CX}px, ${CY}px) scale(${(coreIn * breath).toFixed(3)}) translate(${-CX}px, ${-CY}px)`,
            }}
          >
            <rect className="nv-mm-core" x={CX - 62} y={CY - 24} width={124} height={48} rx={14} />
            <text className="nv-mm-core-t" x={CX} y={CY + 7} textAnchor="middle">
              {params.center}
            </text>
          </g>
          {items.map((it, i) => {
            const [x, y] = posOf(i);
            const w = nodeW(it.name);
            const pop = outBack(act(at[i], 0.5));
            const dim = lastDone > i ? 0.92 : 1;
            return (
              <g key={`n${i}`} opacity={clamp01(pop) * dim} style={{ transformOrigin: `${x}px ${y}px`, transform: `scale(${(0.86 + 0.14 * pop).toFixed(3)})` }}>
                <rect className="nv-mm-node" x={x - w / 2} y={y - 20} width={w} height={40} rx={11} />
                <text className="nv-mm-node-t" x={x} y={y + 6} textAnchor="middle">
                  {it.name}
                </text>
                {it.subs.map((s, si) => {
                  const q = outCubic(act(at[i] + 0.22 + si * 0.1, 0.32));
                  return (
                    <text
                      key={si}
                      className="nv-mm-sub"
                      x={x}
                      y={y + 40 + si * 19}
                      textAnchor="middle"
                      opacity={q}
                    >
                      {s}
                    </text>
                  );
                })}
              </g>
            );
          })}
        </svg>
      </NvPlate>
    </NvRoot>
  );
}

export const mindMapDef: EffectDef<MindMapParams> = {
  id: "mind-map",
  name: "MindMap",
  description:
    "思维导图 · 中心词先亮,曲线一条条甩向左右两侧,分支节点弹出来、小字随后补上 —— 讲「围绕一个概念发散」「一张图看懂涉及哪些方面」,比 logic-tree 更自由、不是严格层级",
  tags: ["生长描画", "聚散飞行"],
  defaults: {
    ...NV_BASE_DEFAULTS,
    title: "一条片子*由什么组成*",
    note: "中心是主题,四周是拆出来的块",
    center: "一条片子",
    items: "选题>谁想看|看完想干嘛\n脚本>钩子|节奏\n画面>素材|动效\n声音>口播|音乐\n发布>标题|封面",
    times: "0.5|0.84|1.18|1.52|1.86",
  },
  controls: nvControls([
    { key: "title", label: "标题(*词* 强调色)", type: "text" },
    { key: "note", label: "标题下小字(空 = 不要)", type: "text" },
    { key: "center", label: "中心词", type: "text" },
    { key: "items", label: "每行「分支>子1|子2」(最多 5 行,左右交替)", type: "textarea", rows: 5 },
    { key: "times", label: "每个分支伸出的秒(| 分隔)", type: "text" },
  ]),
  Component: MindMap,
  selfPosition: true,
};
