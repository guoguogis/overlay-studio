import type { EffectDef, EffectProps } from "../../types";
import { NV_BASE_DEFAULTS, outCubic, outBack, clamp01, useNvTime } from "../narrative/kit";
import { MwShell, mwControls, plateInOf, rnd, type MwParams } from "./shared";

export interface ParticlesParams extends MwParams {
  /** 粒子中央那句 */
  word: string;
  /** 舞台下那行小字 */
  sub: string;
  /** 粒子数量 */
  count: number;
}

function Particles({ params, playToken }: EffectProps<ParticlesParams>) {
  const { t, act } = useNvTime(params, playToken);
  const inP = plateInOf(act);
  const n = Math.round(Math.max(8, Math.min(60, Number(params.count) || 30)));

  const wordIn = outBack(act(0.45, 0.65), 1.8);
  const halo = outCubic(act(0.2, 1.2));

  return (
    <MwShell params={params} className="nv-pa" inP={inP}>
      <div className="mw-stage nv-pa-stage">
        <span className="nv-pa-halo" style={{ opacity: 0.12 + 0.4 * halo, transform: `scale(${(0.7 + 0.4 * halo).toFixed(3)})` }} />
        {Array.from({ length: n }, (_, i) => {
          const bx = 6 + rnd(i + 1) * 88;
          const by = 8 + rnd(i + 31) * 84;
          const dx = Math.sin(t * (0.45 + rnd(i + 61) * 0.35) + i) * (5 + rnd(i + 91) * 9);
          const dy = Math.cos(t * (0.38 + rnd(i + 121) * 0.3) + i * 1.7) * (4 + rnd(i + 151) * 8);
          const size = 2 + rnd(i + 181) * 3.4;
          const appear = outCubic(act(0.3 + rnd(i + 211) * 0.5, 0.6));
          const twinkle = 0.35 + 0.4 * (0.5 + 0.5 * Math.sin(t * 1.6 + i * 2.3));
          return (
            <span
              key={i}
              className="nv-pa-dot"
              style={{
                left: `${bx.toFixed(2)}%`,
                top: `${by.toFixed(2)}%`,
                width: `${size.toFixed(1)}px`,
                height: `${size.toFixed(1)}px`,
                opacity: clamp01(appear) * twinkle,
                transform: `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px)`,
              }}
            />
          );
        })}
        <span className="nv-pa-word" style={{ opacity: clamp01(wordIn), transform: `scale(${(0.88 + 0.12 * wordIn).toFixed(3)})` }}>
          {params.word}
        </span>
      </div>
      {params.sub && (
        <div className="mw-cap">
          <i />
          {params.sub}
        </div>
      )}
      <div className="mw-tick">PARTICLES · {n}</div>
    </MwShell>
  );
}

export const particlesDef: EffectDef<ParticlesParams> = {
  id: "particles",
  name: "Particles",
  description:
    "粒子场 · 一片细小的光点各自缓慢漂移、明暗不同,中间浮着一句话 —— 讲「趋势在酝酿」「细节很多但方向一致」「还没成形的机会」",
  tags: ["聚散飞行", "堆叠累积"],
  defaults: {
    title: "先有*颗粒*,才有形状",
    note: "每一颗都在自己飘,方向却一致",
    word: "趋势在攒",
    sub: "单看一颗,什么也看不出来",
    count: 30,
    ...NV_BASE_DEFAULTS,
  },
  controls: mwControls([
    { key: "word", label: "粒子中央那句", type: "text" },
    { key: "sub", label: "舞台下那行小字", type: "text" },
    { key: "count", label: "粒子数量", type: "range", min: 10, max: 60, step: 1 },
  ]),
  Component: Particles,
  selfPosition: true,
};
