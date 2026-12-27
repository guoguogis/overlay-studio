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

export interface PyramidStackParams extends NvBaseParams {
  /** 标题,*词* 强调色 */
  title: string;
  /** 标题下小字(空 = 不要) */
  note: string;
  /** 每行一层「层名|小字」,第一行 = 塔尖,最多 5 层 */
  layers: string;
  /** 每层亮起的秒,| 分隔(按塔尖往下写) */
  times: string;
}

const MAX_LAYERS = 5;
const W = 460;
const LAYER_H = 62;
const GAP = 5;
const MIN_W = 118;

/** 每行「层名|小字」 */
function parseLayers(v: string) {
  return (v ?? "")
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean)
    .slice(0, MAX_LAYERS)
    .map((line) => {
      const p = line.split("|");
      return { name: (p[0] ?? "").trim(), sub: (p[1] ?? "").trim() };
    });
}

function PyramidStack({ params, playToken }: EffectProps<PyramidStackParams>) {
  const { t, act } = useNvTime(params, playToken);
  const layers = parseLayers(params.layers);
  const n = Math.max(1, layers.length);
  const h = n * (LAYER_H + GAP);
  // 从底座往上垒:最后一行先到,塔尖压轴
  const at = cues(
    params.times,
    layers.map((_, i) => 0.45 + (n - 1 - i) * 0.4),
  );
  const plateIn = outCubic(act(0, 0.45));
  const lastLayer = layers.reduce((last, _, i) => (t >= at[i] + 0.5 ? i : last), -1);

  return (
    <NvRoot params={params} className="nv-py">
      <NvPlate className="nv-py-plate" style={{ opacity: plateIn, transform: `translateY(${px(24 * (1 - plateIn))})` }}>
        <div className="nv-py-head">
          <div className="nv-py-title">{rich(params.title)}</div>
          {params.note && <div className="nv-py-note">{params.note}</div>}
        </div>
        <svg className="nv-py-svg" viewBox={`0 0 ${W} ${h}`} width={W} height={h}>
          {layers.map((L, i) => {
            const topW = lerp(MIN_W, W - 8, i / n);
            const botW = lerp(MIN_W, W - 8, (i + 1) / n);
            const y = i * (LAYER_H + GAP);
            const cx = W / 2;
            const cy = y + LAYER_H / 2;
            const p = outBack(act(at[i], 0.55));
            const landed = clamp01(act(at[i], 0.4));
            const flash = 1 - clamp01(act(at[i] + 0.25, 0.55));
            // 塔尖最亮,往下逐层淡出去;刚落地的那层额外亮一下
            const pct = (i === 0 ? 26 : 20 - i * 3.2) + 12 * flash;
            const dim = lastLayer > i ? 0.94 : 1;
            const pts = `${cx - topW / 2},${y} ${cx + topW / 2},${y} ${cx + botW / 2},${y + LAYER_H} ${cx - botW / 2},${y + LAYER_H}`;
            return (
              <g
                key={i}
                opacity={landed * dim}
                transform={`translate(0,${((1 - p) * 14).toFixed(2)}) scale(${(0.94 + 0.06 * p).toFixed(3)})`}
                style={{ transformOrigin: `${cx}px ${y + LAYER_H}px` }}
              >
                <polygon
                  className={`nv-py-poly${i === 0 ? " is-tip" : ""}`}
                  points={pts}
                  style={{ fill: `color-mix(in srgb, var(--hud-acc) ${pct.toFixed(1)}%, transparent)` }}
                />
                <text className="nv-py-name" x={cx} y={cy + (L.sub ? -3 : 7)} textAnchor="middle">
                  {L.name}
                </text>
                {L.sub && (
                  <text className="nv-py-sub" x={cx} y={cy + 18} textAnchor="middle">
                    {L.sub}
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

export const pyramidStackDef: EffectDef<PyramidStackParams> = {
  id: "pyramid-stack",
  name: "PyramidStack",
  description:
    "金字塔 · 底座先垒上去、一层层往上收窄,塔尖压轴落定,每层落地时亮一下 —— 讲「由下往上的层级」「从基础到结论」「优先级从高到低」,一眼看出哪层是根",
  tags: ["堆叠累积", "逐条落位"],
  defaults: {
    ...NV_BASE_DEFAULTS,
    title: "内容的结构是*倒金字塔*",
    note: "上写结论,下写支撑",
    layers: "结论\n关键证据\n具体案例\n背景补充",
    times: "1.65|1.25|0.85|0.45",
  },
  controls: nvControls([
    { key: "title", label: "标题(*词* 强调色)", type: "text" },
    { key: "note", label: "标题下小字(空 = 不要)", type: "text" },
    { key: "layers", label: "每行「层名|小字」,第一行 = 塔尖(最多 5 层)", type: "textarea", rows: 5 },
    { key: "times", label: "每层亮起的秒(| 分隔,按塔尖往下)", type: "text" },
  ]),
  Component: PyramidStack,
  selfPosition: true,
};
