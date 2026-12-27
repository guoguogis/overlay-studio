import type { EffectDef, EffectProps } from "../../types";
import {
  clamp,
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

export interface JourneyMapParams extends NvBaseParams {
  /** 标题,*词* 强调色 */
  title: string;
  /** 标题下小字(空 = 不要) */
  note: string;
  /** 每行「阶段|情绪」,情绪填 -2 到 2(负数是难受),最多 6 段 */
  items: string;
  /** 每段点亮的秒,| 分隔 */
  times: string;
}

const MAX_ITEMS = 6;
const VW = 460;
const VH = 258;
const AXIS_Y = 142;
const UNIT = 32; // 每 1 点情绪的高度
const X0 = 44;
const X1 = 430;

function moodWord(v: number) {
  if (v >= 1.4) return "爽点";
  if (v >= 0.4) return "顺";
  if (v > -0.4) return "平";
  if (v > -1.4) return "卡";
  return "崩点";
}

function parseItems(v: string) {
  return (v ?? "")
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean)
    .slice(0, MAX_ITEMS)
    .map((line) => {
      const p = line.split("|");
      return { name: (p[0] ?? "").trim(), mood: clamp(Number(p[1]) || 0, -2, 2) };
    });
}

function JourneyMap({ params, playToken }: EffectProps<JourneyMapParams>) {
  const { t, act } = useNvTime(params, playToken);
  const items = parseItems(params.items);
  const n = Math.max(1, items.length);
  const step = (X1 - X0) / n;
  const at = cues(
    params.times,
    items.map((_, i) => 0.42 + i * 0.26),
  );
  const plateIn = outCubic(act(0, 0.45));
  const axisIn = outCubic(act(0.15, 0.5));

  const pts = items.map((d, i) => ({ x: X0 + step * (i + 0.5), y: AXIS_Y - d.mood * UNIT }));
  let d = "";
  if (pts.length) {
    d = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
    for (let i = 1; i < pts.length; i++) {
      const mx = ((pts[i - 1].x + pts[i].x) / 2).toFixed(1);
      d += ` C ${mx} ${pts[i - 1].y.toFixed(1)}, ${mx} ${pts[i].y.toFixed(1)}, ${pts[i].x.toFixed(1)} ${pts[i].y.toFixed(1)}`;
    }
  }
  const draw = outCubic(act((at[0] ?? 0.4) + 0.2, 1.1));
  const lastDone = items.reduce((last, _, i) => (t >= at[i] + 0.35 ? i : last), -1);

  return (
    <NvRoot params={params} className="nv-jm">
      <NvPlate className="nv-jm-plate" style={{ opacity: plateIn, transform: `translateY(${px(24 * (1 - plateIn))})` }}>
        <div className="nv-jm-head">
          <div className="nv-jm-title">{rich(params.title)}</div>
          {params.note && <div className="nv-jm-note">{params.note}</div>}
        </div>
        <svg className="nv-jm-svg" viewBox={`0 0 ${VW} ${VH}`} width={VW} height={VH}>
          <line className="nv-jm-axis" x1={X0 - 8} x2={X1 + 4} y1={AXIS_Y} y2={AXIS_Y} opacity={axisIn} />
          {[2, -2].map((k) => (
            <line
              key={k}
              className="nv-jm-band"
              x1={X0 - 8}
              x2={X1 + 4}
              y1={AXIS_Y - k * UNIT}
              y2={AXIS_Y - k * UNIT}
              opacity={axisIn * 0.6}
            />
          ))}
          {items.map((_, i) => (
            <line
              key={`t${i}`}
              className="nv-jm-tick"
              x1={pts[i].x}
              x2={pts[i].x}
              y1={AXIS_Y - 5}
              y2={AXIS_Y + 5}
              opacity={axisIn}
            />
          ))}
          <path className="nv-jm-curve" d={d} pathLength={1} strokeDasharray={1} strokeDashoffset={1 - draw} />
          {items.map((it, i) => {
            const p = pts[i];
            const pop = outBack(act(at[i], 0.45));
            const dim = lastDone > i ? 0.88 : 1;
            const above = it.mood >= 0;
            return (
              <g key={i} opacity={dim}>
                <circle className="nv-jm-dot" cx={p.x} cy={p.y} r={6 * clamp01(pop)} />
                <text
                  className="nv-jm-mood"
                  x={p.x}
                  y={above ? p.y - 15 : p.y + 25}
                  textAnchor="middle"
                  opacity={clamp01(pop)}
                >
                  {moodWord(it.mood)}
                </text>
                <text className="nv-jm-stage" x={p.x} y={VH - 16} textAnchor="middle" opacity={clamp01(act(at[i] + 0.1, 0.4))}>
                  {it.name}
                </text>
              </g>
            );
          })}
        </svg>
      </NvPlate>
    </NvRoot>
  );
}

export const journeyMapDef: EffectDef<JourneyMapParams> = {
  id: "journey-map",
  name: "JourneyMap",
  description:
    "旅程图 · 阶段依次落在横轴上,情绪曲线把点连起来,高低直接写成「爽点 / 卡 / 崩点」 —— 讲「用户一路走下来什么时候卡住」「体验在哪一步掉下去」,复盘流程最直观的一张",
  tags: ["生长描画", "逐条落位"],
  defaults: {
    ...NV_BASE_DEFAULTS,
    title: "第一次打开就*卡住了*",
    note: "横轴是步骤,高低是感受",
    items: "看到广告|1\n点进主页|0.4\n刷到第一条|1.6\n找不到合集|-1.2\n关掉走人|-2",
    times: "0.42|0.68|0.94|1.2|1.46",
  },
  controls: nvControls([
    { key: "title", label: "标题(*词* 强调色)", type: "text" },
    { key: "note", label: "标题下小字(空 = 不要)", type: "text" },
    { key: "items", label: "每行「阶段|情绪」,情绪 -2 到 2(最多 6 段)", type: "textarea", rows: 5 },
    { key: "times", label: "每段点亮的秒(| 分隔)", type: "text" },
  ]),
  Component: JourneyMap,
  selfPosition: true,
};
