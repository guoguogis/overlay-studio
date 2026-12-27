import type { EffectDef, EffectProps } from "../../types";
import {
  clamp,
  cues,
  NV_BASE_DEFAULTS,
  NvPlate,
  NvRoot,
  nvControls,
  outCubic,
  px,
  rich,
  springAt,
  useNvTime,
  type NvBaseParams,
} from "./kit";

export interface QuadrantMapParams extends NvBaseParams {
  /** 标题,*词* 强调色 */
  title: string;
  /** 标题下的小字(口径 / 提示,空 = 不要) */
  note: string;
  /** 横轴名(放右下) */
  xLabel: string;
  /** 纵轴名(放左侧竖排) */
  yLabel: string;
  /** 四角标签:左上|右上|左下|右下(留空 = 不要) */
  cornerLabels: string;
  /** 每个点一行:名称|横 0-100|纵 0-100|1 = 我方 */
  points: string;
  /** 每个点弹进来的秒,| 分隔 */
  times: string;
}

const MAX_POINTS = 6; // 再多标签就打架
const W = 300; // 绘图区边长
const LEFT = 44;
const TOP = 16;

interface QPoint {
  name: string;
  x: number;
  y: number;
  mine: boolean;
}

function parsePoints(v: string): QPoint[] {
  return (v ?? "")
    .split("\n")
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, MAX_POINTS)
    .map((line) => {
      const [name, x, y, mine] = line.split("|").map((s) => s.trim());
      return {
        name: name ?? "",
        x: Number.isFinite(Number(x)) ? Number(x) : 50,
        y: Number.isFinite(Number(y)) ? Number(y) : 50,
        mine: mine === "1" || /^[✓√是]$/.test(mine ?? ""),
      };
    });
}

function QuadrantMap({ params, playToken }: EffectProps<QuadrantMapParams>) {
  const { t, sp, act } = useNvTime(params, playToken);
  const pts = parsePoints(params.points);
  const at = cues(params.times, pts.map((_, i) => 0.4 + i * 0.5));
  const corners = (params.cornerLabels ?? "")
    .split("|")
    .map((s) => s.trim())
    .filter(Boolean);

  const plateIn = outCubic(act(0, 0.45));
  // 先把坐标系画出来,再往里钉点 —— 顺序对了,后面的点才像是被放进这个空间
  const frameIn = outCubic(act(0.05, 0.5));
  const axIn = outCubic(act(0.2, 0.55));
  const cornerIn = outCubic(act(0.55, 0.5));
  const axisLblIn = outCubic(act(0.65, 0.5));
  const cx0 = LEFT + W / 2;
  const cy0 = TOP + W / 2;
  const frameScale = 0.97 + 0.03 * frameIn;
  // 我方点的光环慢慢呼吸,标出「这是我们」
  const breathe = 0.5 + 0.5 * Math.sin(t * 3);

  const sx = (v: number) => LEFT + (clamp(v, 0, 100) / 100) * W;
  const sy = (v: number) => TOP + (1 - clamp(v, 0, 100) / 100) * W;
  const cornerPos: { x: number; y: number; anchor: "start" | "end" }[] = [
    { x: LEFT + 10, y: TOP + 24, anchor: "start" },
    { x: LEFT + W - 10, y: TOP + 24, anchor: "end" },
    { x: LEFT + 10, y: TOP + W - 12, anchor: "start" },
    { x: LEFT + W - 10, y: TOP + W - 12, anchor: "end" },
  ];

  return (
    <NvRoot params={params} className="nv-qm">
      <NvPlate
        className="nv-qm-plate"
        style={{ opacity: plateIn, transform: `translateY(${px(24 * (1 - plateIn))})` }}
      >
        <div className="nv-qm-head">
          <div className="nv-qm-title">{rich(params.title)}</div>
          {params.note && <div className="nv-qm-note">{params.note}</div>}
        </div>
        <svg className="nv-qm-svg" viewBox="0 0 380 360" width="380" height="360">
          {/* 绘图区 + 十字中线:框轻轻放大到位,十字从中间长出去 */}
          <rect
            className="nv-qm-frame"
            x={LEFT}
            y={TOP}
            width={W}
            height={W}
            rx="10"
            opacity={frameIn}
            transform={`translate(${cx0} ${cy0}) scale(${frameScale.toFixed(4)}) translate(${-cx0} ${-cy0})`}
          />
          <line
            className="nv-qm-axis"
            x1={cx0}
            y1={TOP}
            x2={cx0}
            y2={TOP + W}
            pathLength={1}
            strokeDasharray={1}
            strokeDashoffset={1 - axIn}
          />
          <line
            className="nv-qm-axis"
            x1={LEFT}
            y1={cy0}
            x2={LEFT + W}
            y2={cy0}
            pathLength={1}
            strokeDasharray={1}
            strokeDashoffset={1 - axIn}
          />
          {corners.slice(0, 4).map((c, i) => (
            <text
              key={i}
              className="nv-qm-corner"
              x={cornerPos[i].x}
              y={cornerPos[i].y}
              textAnchor={cornerPos[i].anchor}
              opacity={cornerIn}
            >
              {c}
            </text>
          ))}
          {pts.map((p, i) => {
            // 弹簧落位:带一点点过冲,像真的「钉」进图里
            const s = clamp(springAt((t - at[i]) * sp, 18, 9), 0, 1);
            if (s <= 0) return null;
            const cx = sx(p.x);
            const cy = sy(p.y);
            const flip = p.x > 74; // 靠右的点,标签改放左边,免得冲出画布
            // 标签晚半拍,并从点旁边向外推开一点
            const lblIn = outCubic(act(at[i] + 0.12, 0.4));
            const shift = 6 * (1 - lblIn);
            return (
              <g key={i}>
                {p.mine && (
                  <circle
                    className="nv-qm-halo"
                    cx={cx}
                    cy={cy}
                    r={(14 + 3 * breathe) * s}
                    opacity={(0.32 + 0.16 * breathe) * s}
                  />
                )}
                <circle className={p.mine ? "nv-qm-mine" : "nv-qm-other"} cx={cx} cy={cy} r={(p.mine ? 8 : 6) * s} opacity={s} />
                <text
                  className={`nv-qm-lbl${p.mine ? " is-mine" : ""}`}
                  x={flip ? cx - 14 + shift : cx + 14 - shift}
                  y={cy + 5}
                  textAnchor={flip ? "end" : "start"}
                  opacity={lblIn}
                >
                  {p.name}
                </text>
              </g>
            );
          })}
          {params.xLabel && (
            <text className="nv-qm-axlbl" x={LEFT + W} y={TOP + W + 26} textAnchor="end" opacity={axisLblIn}>
              {params.xLabel} →
            </text>
          )}
          {params.yLabel && (
            <text
              className="nv-qm-axlbl"
              x={16}
              y={cy0}
              textAnchor="middle"
              transform={`rotate(-90 16 ${cy0})`}
              opacity={axisLblIn}
            >
              {params.yLabel} →
            </text>
          )}
        </svg>
      </NvPlate>
    </NvRoot>
  );
}

export const quadrantMapDef: EffectDef<QuadrantMapParams> = {
  id: "quadrant-map",
  name: "QuadrantMap",
  description:
    "象限定位 · 坐标系先画出来(框轻放大、十字从中间长出去),点再弹簧落位、标签晚半拍推开,我方点带呼吸光环 —— 讲「谁在哪一格」「我们凭什么站这个位置」,比两方对撞的 versus-card 更适合多对象定位",
  tags: ["生长描画", "对撞并置"],
  defaults: {
    ...NV_BASE_DEFAULTS,
    title: "画个十字,*看清自己在哪*",
    note: "横竖各一个维度,坐标 0-100",
    xLabel: "横向维度",
    yLabel: "纵向维度",
    cornerLabels: "高光区|口碑好但少人做|没人做也不好做|量大但同质",
    points: "我们|72|78|1\n对手 A|52|80\n对手 B|38|46\n对手 C|80|34",
    times: "0.4|0.9|1.4|1.9",
  },
  controls: nvControls([
    { key: "title", label: "标题(*词* 强调色)", type: "text" },
    { key: "note", label: "标题下小字(空 = 不要)", type: "text" },
    { key: "xLabel", label: "横轴名(右下)", type: "text" },
    { key: "yLabel", label: "纵轴名(左侧竖排)", type: "text" },
    { key: "cornerLabels", label: "四角标签:左上|右上|左下|右下(留空 = 不要)", type: "text" },
    {
      key: "points",
      label: "每个点一行:名称|横 0-100|纵 0-100|1 = 我方(最多 6 个)",
      type: "textarea",
      rows: 5,
    },
    { key: "times", label: "每个点弹进来的秒(| 分隔)", type: "text" },
  ]),
  Component: QuadrantMap,
  selfPosition: true,
};
