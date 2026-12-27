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

export interface TimelineRailParams extends NvBaseParams {
  /** 标题,*词* 强调色 */
  title: string;
  /** 标题下的小字(口径,空 = 不要) */
  note: string;
  /** 节点:每行「时间标签|标题」,最多 4 个 */
  nodes: string;
  /** 每个节点亮起的秒,| 分隔 */
  times: string;
}

const MAX_NODES = 4; // 横排再多个,标签就挤在一起了
const SPAN = 560;
const MID = 100;

interface Node {
  when: string;
  name: string;
}

function parseNodes(v: string): Node[] {
  return (v ?? "")
    .split("\n")
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, MAX_NODES)
    .map((line) => {
      const [when, name] = line.split("|");
      return { when: (when ?? "").trim(), name: (name ?? "").trim() };
    });
}

function TimelineRail({ params, playToken }: EffectProps<TimelineRailParams>) {
  const { t, act } = useNvTime(params, playToken);
  const rows = parseNodes(params.nodes);
  const at = cues(params.times, rows.map((_, i) => 0.3 + i * 0.5));
  const n = rows.length;
  const xOf = (i: number) => 40 + (n > 1 ? (i * SPAN) / (n - 1) : SPAN / 2);
  // 主轴先长出来,节点再一个个钉上去
  const railIn = outCubic(act(0.05, 0.6));
  // 亮段从上一个节点滑到当前节点,而不是整段瞬移
  const lastOn = rows.reduce((last, _, i) => (t >= at[i] ? i : last), -1);
  const prevX = lastOn > 0 ? xOf(lastOn - 1) : 40;
  const grow = lastOn >= 0 ? outCubic(act(at[lastOn], 0.5)) : 0;
  const litX = lastOn >= 0 ? prevX + (xOf(lastOn) - prevX) * grow : 40;
  const plateIn = outCubic(act(0, 0.45));

  return (
    <NvRoot params={params} className="nv-tr">
      <NvPlate
        className="nv-tr-plate"
        style={{ opacity: plateIn, transform: `translateY(${px(24 * (1 - plateIn))})` }}
      >
        <div className="nv-tr-head">
          <div className="nv-tr-title">{rich(params.title)}</div>
          {params.note && <div className="nv-tr-note">{params.note}</div>}
        </div>
        <svg className="nv-tr-svg" viewBox="0 0 640 190" width="640" height="190">
          <line className="nv-tr-track" x1="40" y1={MID} x2={40 + SPAN * railIn} y2={MID} />
          <line className="nv-tr-lit" x1="40" y1={MID} x2={Math.max(40, litX)} y2={MID} />
          {rows.map((r, i) => {
            const pop = Math.max(0, outBack(act(at[i], 0.45))); // 圆点带过冲地钉上去
            const labelIn = outCubic(act(at[i] + 0.12, 0.4)); // 标签晚半拍跟上
            const halo = clamp01(act(at[i] + 0.08, 0.55)); // 钉下去时扩一圈光
            const x = xOf(i);
            const up = i % 2 === 0; // 上下交错,标签才不会撞在一起
            const anchor = i === 0 ? "start" : i === n - 1 ? "end" : "middle";
            const tx = i === 0 ? x + 2 : i === n - 1 ? x - 2 : x;
            const slide = 10 * (1 - labelIn);
            return (
              <g key={i}>
                {t >= at[i] && halo < 1 && (
                  <circle
                    className="nv-tr-halo"
                    cx={x}
                    cy={MID}
                    r={7 + 9 * halo}
                    opacity={(1 - halo) * 0.5}
                  />
                )}
                <circle className={`nv-tr-dot${t >= at[i] ? " is-on" : ""}`} cx={x} cy={MID} r={7 * pop} />
                <text
                  className="nv-tr-when"
                  x={tx}
                  y={(up ? 46 : 158) + (up ? slide : -slide)}
                  textAnchor={anchor}
                  opacity={labelIn}
                >
                  {r.when}
                </text>
                <text
                  className="nv-tr-name"
                  x={tx}
                  y={(up ? 70 : 134) + (up ? slide : -slide)}
                  textAnchor={anchor}
                  opacity={labelIn}
                >
                  {r.name}
                </text>
              </g>
            );
          })}
        </svg>
      </NvPlate>
    </NvRoot>
  );
}

export const timelineRailDef: EffectDef<TimelineRailParams> = {
  id: "timeline-rail",
  name: "TimelineRail",
  description:
    "横向时间轴 · 横轨先长出来,节点带过冲钉上去并扩一圈光,标签晚半拍滑入、上下交错,走过的轨段平滑滑到当前节点 —— 讲「发展历程」「接下来的几个节点」这类有先后又有时间刻度的事",
  tags: ["逐条落位", "生长描画"],
  defaults: {
    ...NV_BASE_DEFAULTS,
    title: "一路走过来,*四个节点*",
    note: "每行「时间标签|标题」,最多 4 个",
    nodes: "起点|先把事做出来\n第二年|开始有人用\n第三年|规模翻了一倍\n现在|这事跑起来了",
    times: "0.3|0.8|1.3|1.8",
  },
  controls: nvControls([
    { key: "title", label: "标题(*词* 强调色)", type: "text" },
    { key: "note", label: "标题下小字(空 = 不要)", type: "text" },
    { key: "nodes", label: "节点:每行「时间标签|标题」(最多 4 个)", type: "textarea", rows: 4 },
    { key: "times", label: "每个节点亮起的秒(| 分隔)", type: "text" },
  ]),
  Component: TimelineRail,
  selfPosition: true,
};
