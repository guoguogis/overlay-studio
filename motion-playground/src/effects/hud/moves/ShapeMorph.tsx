import type { EffectDef, EffectProps } from "../../types";
import { clamp01, NV_BASE_DEFAULTS, outBack, useNvTime } from "../narrative/kit";
import { MwShell, mwControls, phase, plateInOf, type MwParams } from "./shared";

export interface ShapeMorphParams extends MwParams {
  /** 形状中间那个词 */
  word: string;
  /** 舞台下那行小字 */
  sub: string;
  /** 形变一轮几秒 */
  period: number;
}

/** 8 个等角采样点的半径:同一组点换半径,形状就跟着换 */
const R_BOX = [1, 1.414, 1, 1.414, 1, 1.414, 1, 1.414];
const R_STAR = [1.35, 0.55, 1.35, 0.55, 1.35, 0.55, 1.35, 0.55];
const R_CIRCLE = [1, 1, 1, 1, 1, 1, 1, 1];
const SHAPES = [R_BOX, R_STAR, R_CIRCLE];
const NAMES = ["方", "星", "圆"];
const BASE = 56;

function ShapeMorph({ params, playToken }: EffectProps<ShapeMorphParams>) {
  const { t, act } = useNvTime(params, playToken);
  const inP = plateInOf(act);
  const period = Math.max(1.6, Number(params.period) || 3.4);

  // 一段落一个形状:方 → 星 → 圆 → 方,段内用余弦缓动,两头都慢
  const p = phase(t, 0.2, period) * 3;
  const idx = Math.floor(p) % 3;
  const local = p - Math.floor(p);
  const e = 0.5 - 0.5 * Math.cos(Math.PI * local);
  const from = SHAPES[idx];
  const to = SHAPES[(idx + 1) % 3];

  const pts = from
    .map((r, k) => {
      const a = ((-90 + k * 45) * Math.PI) / 180;
      const rr = BASE * (r + (to[k] - r) * e);
      return `${(80 + rr * Math.cos(a)).toFixed(1)},${(80 + rr * Math.sin(a)).toFixed(1)}`;
    })
    .join(" ");

  const wordIn = outBack(act(0.35, 0.6), 1.7);

  return (
    <MwShell params={params} className="nv-sm" inP={inP}>
      <div className="mw-stage is-flat nv-sm-stage">
        <svg className="nv-sm-svg" viewBox="0 0 160 160" width={160} height={160}>
          <polygon className="nv-sm-shape" points={pts} />
          <polygon className="nv-sm-edge" points={pts} />
        </svg>
        <span className="nv-sm-word" style={{ opacity: clamp01(wordIn), transform: `scale(${(0.86 + 0.14 * wordIn).toFixed(3)})` }}>
          {params.word}
        </span>
        <span className="nv-sm-name">
          {NAMES[idx]} → {NAMES[(idx + 1) % 3]}
        </span>
      </div>
      {params.sub && (
        <div className="mw-cap">
          <i />
          {params.sub}
        </div>
      )}
      <div className="mw-tick">SHAPE MORPH</div>
    </MwShell>
  );
}

export const shapeMorphDef: EffectDef<ShapeMorphParams> = {
  id: "shape-morph",
  name: "ShapeMorph",
  description:
    "形状变形 · 同一个形状在方、星、圆之间一点点长成另一个样子,中间那个词始终在 —— 讲「换个角度就是另一回事」「形式变了内核没变」「同一个东西的三种解法」",
  tags: ["翻转轮换", "生长描画"],
  defaults: {
    title: "形式会*变*,内核不变",
    note: "方 → 星 → 圆,同一个词在里面",
    word: "同一个问题",
    sub: "换个问法,答案就不一样",
    period: 3.4,
    ...NV_BASE_DEFAULTS,
  },
  controls: mwControls([
    { key: "word", label: "形状中间的词", type: "text" },
    { key: "sub", label: "舞台下那行小字", type: "text" },
    { key: "period", label: "形变一轮几秒", type: "range", min: 1.8, max: 8, step: 0.2 },
  ]),
  Component: ShapeMorph,
  selfPosition: true,
};
