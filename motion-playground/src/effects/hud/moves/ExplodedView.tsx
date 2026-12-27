import type { EffectDef, EffectProps } from "../../types";
import { NV_BASE_DEFAULTS, clamp01, outCubic, px, useNvTime } from "../narrative/kit";
import { MwShell, mwControls, phase, plateInOf, type MwParams } from "./shared";

export interface ExplodedViewParams extends MwParams {
  /** 拆开后中间那行字 */
  word: string;
  /** 舞台下那行小字 */
  sub: string;
  /** 一轮几秒 */
  period: number;
}

const LAYERS = [
  { tag: "表层", tone: "acc" },
  { tag: "结构", tone: "mid" },
  { tag: "内核", tone: "ink" },
];
const GAP = 46;

function ExplodedView({ params, playToken }: EffectProps<ExplodedViewParams>) {
  const { t, act } = useNvTime(params, playToken);
  const inP = plateInOf(act);
  const period = Math.max(1.8, Number(params.period) || 3.6);

  // 合 → 分开 → 合:位移由同一个包络驱动,三层不会打架
  const p = phase(t, 0.3, period);
  const open = 0.5 - 0.5 * Math.cos(Math.PI * 2 * p);
  const wordIn = outCubic(act(0.2, 0.5));

  return (
    <MwShell params={params} className="nv-ev" inP={inP}>
      <div className="mw-stage is-flat nv-ev-stage">
        {LAYERS.map((l, i) => {
          const off = (i - 1) * GAP * open;
          return (
            <div className="nv-ev-layer-wrap" key={l.tag} style={{ transform: `translateY(${px(off)})` }}>
              <span className={`nv-ev-layer is-${l.tone}`} style={{ opacity: 0.35 + 0.65 * open }} />
              <span className="nv-ev-tag" style={{ opacity: clamp01(open * 1.4) }}>
                {l.tag}
              </span>
              <span className="nv-ev-line" style={{ opacity: open * 0.6 }} />
            </div>
          );
        })}
        <span className="nv-ev-word" style={{ opacity: clamp01(wordIn) }}>
          {params.word}
        </span>
      </div>
      {params.sub && (
        <div className="mw-cap">
          <i />
          {params.sub}
        </div>
      )}
      <div className="mw-tick">EXPLODED VIEW</div>
    </MwShell>
  );
}

export const explodedViewDef: EffectDef<ExplodedViewParams> = {
  id: "exploded-view",
  name: "ExplodedView",
  description:
    "爆炸图 · 三层叠在一起的东西沿竖轴拆开,层与层之间露出缝、标上层名,再合回去 —— 讲「拆开看」「里面有三层」「结构是这样的」,讲架构、产品、方案最直观",
  tags: ["3D 浮屏", "堆叠累积"],
  defaults: {
    title: "拆开才看清*有三层*",
    note: "合着是一块,分开才是结构",
    word: "一层套一层",
    sub: "只看表面,永远只能看到第一层",
    period: 3.6,
    ...NV_BASE_DEFAULTS,
  },
  controls: mwControls([
    { key: "word", label: "拆开后中间那行字", type: "text" },
    { key: "sub", label: "舞台下那行小字", type: "text" },
    { key: "period", label: "一轮几秒", type: "range", min: 1.8, max: 8, step: 0.2 },
  ]),
  Component: ExplodedView,
  selfPosition: true,
};
