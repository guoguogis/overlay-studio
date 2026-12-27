import type { EffectDef, EffectProps } from "../../types";
import { clamp01, NV_BASE_DEFAULTS, outCubic, px, useNvTime } from "../narrative/kit";
import { MwShell, mwControls, plateInOf, rnd, type MwParams } from "./shared";

export interface ParallaxParams extends MwParams {
  /** 最前面那层大字 */
  word: string;
  /** 舞台下那行小字 */
  sub: string;
  /** 三层各差多少 */
  depth: number;
}

/** 三层:远景点 / 中景柱 / 前景字;同一段位移乘不同系数,就是景深 */
const FAR = Array.from({ length: 18 }, (_, i) => ({ x: 4 + i * 5.2, y: 18 + rnd(i + 3) * 60, s: 2 + rnd(i + 13) * 2 }));
const MID = Array.from({ length: 7 }, (_, i) => ({ x: 12 + i * 12.5, h: 34 + rnd(i + 7) * 58, w: 10 + rnd(i + 17) * 20 }));

function Parallax({ params, playToken }: EffectProps<ParallaxParams>) {
  const { t, act } = useNvTime(params, playToken);
  const inP = plateInOf(act);
  const depth = Math.max(0.2, Number(params.depth) || 1);

  // 一个缓慢的左右漂移,三层乘不同系数
  const drift = Math.sin(t * 0.55) * 26 * depth;
  const wordIn = outCubic(act(0.3, 0.7));

  return (
    <MwShell params={params} className="nv-pl" inP={inP}>
      <div className="mw-stage nv-pl-stage">
        <div className="nv-pl-far" style={{ transform: `translateX(${px(-drift * 0.34)})` }}>
          {FAR.map((d, i) => (
            <span key={i} className="nv-pl-dot" style={{ left: `${d.x}%`, top: `${d.y}%`, width: `${d.s}px`, height: `${d.s}px` }} />
          ))}
        </div>
        <div className="nv-pl-mid" style={{ transform: `translateX(${px(-drift * 0.8)})` }}>
          {MID.map((d, i) => (
            <span key={i} className="nv-pl-bar" style={{ left: `${d.x}%`, width: `${d.w}px`, height: `${d.h}px` }} />
          ))}
        </div>
        <span
          className="nv-pl-word"
          style={{ opacity: clamp01(wordIn), transform: `translateX(${px(-drift * 1.7)}) scale(${(0.94 + 0.06 * wordIn).toFixed(3)})` }}
        >
          {params.word}
        </span>
        <span className="nv-pl-tag">FAR · MID · NEAR</span>
      </div>
      {params.sub && (
        <div className="mw-cap">
          <i />
          {params.sub}
        </div>
      )}
      <div className="mw-tick">PARALLAX</div>
    </MwShell>
  );
}

export const parallaxDef: EffectDef<ParallaxParams> = {
  id: "parallax",
  name: "Parallax",
  description:
    "视差 · 后面三层按不同速度横向移动,越靠前动的越多,画面立刻有了纵深 —— 讲「一层套一层」「背后还有别的东西」「从表面看到深处」",
  tags: ["3D 浮屏", "取景重构"],
  defaults: {
    title: "动得不一样,才*分层*",
    note: "远、中、近,速度差就是深度",
    word: "表面之下",
    sub: "每层都在动,只是你没注意",
    depth: 1,
    ...NV_BASE_DEFAULTS,
  },
  controls: mwControls([
    { key: "word", label: "最前面那层大字", type: "text" },
    { key: "sub", label: "舞台下那行小字", type: "text" },
    { key: "depth", label: "三层各差多少", type: "range", min: 0.2, max: 3, step: 0.1 },
  ]),
  Component: Parallax,
  selfPosition: true,
};
