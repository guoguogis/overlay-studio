import type { EffectDef, EffectProps } from "../../types";
import { NV_BASE_DEFAULTS, clamp01, outCubic, useNvTime } from "../narrative/kit";
import { MwShell, mwControls, plateInOf, type MwParams } from "./shared";

export interface KaleidoscopeParams extends MwParams {
  /** 万花筒中间那句话 */
  word: string;
  /** 舞台下那行小字 */
  sub: string;
  /** 转得多块 */
  speed: number;
}

const ARMS = 8;

function Kaleidoscope({ params, playToken }: EffectProps<KaleidoscopeParams>) {
  const { t, act } = useNvTime(params, playToken);
  const inP = plateInOf(act);
  const speed = Math.max(0.2, Number(params.speed) || 1);

  // 整体慢慢转,转速本身也带呼吸;八条臂镜像排开就是万花筒
  const spin = t * 11 * speed + 7 * Math.sin(t * 0.7);
  const pulse = 1 + 0.06 * Math.sin(t * 1.9);
  const wordIn = outCubic(act(0.35, 0.6));

  return (
    <MwShell params={params} className="nv-kl" inP={inP}>
      <div className="mw-stage is-flat nv-kl-stage">
        <div className="nv-kl-spin" style={{ transform: `rotate(${spin.toFixed(2)}deg) scale(${pulse.toFixed(3)})` }}>
          {Array.from({ length: ARMS }, (_, k) => (
            <div className="nv-kl-arm" key={k} style={{ transform: `rotate(${k * (360 / ARMS)}deg)` }}>
              <span className="nv-kl-shard nv-kl-shard--a" style={{ opacity: 0.32 + 0.18 * Math.sin(t * 2 + k) }} />
              <span className="nv-kl-shard nv-kl-shard--b" style={{ opacity: 0.26 + 0.14 * Math.cos(t * 1.7 + k) }} />
              <span className="nv-kl-line" />
              <span className="nv-kl-dot" />
            </div>
          ))}
        </div>
        <span className="nv-kl-word" style={{ opacity: clamp01(wordIn), transform: `scale(${(0.9 + 0.1 * wordIn).toFixed(3)})` }}>
          {params.word}
        </span>
      </div>
      {params.sub && (
        <div className="mw-cap">
          <i />
          {params.sub}
        </div>
      )}
      <div className="mw-tick">KALEIDOSCOPE</div>
    </MwShell>
  );
}

export const kaleidoscopeDef: EffectDef<KaleidoscopeParams> = {
  id: "kaleidoscope",
  name: "Kaleidoscope",
  description:
    "万花筒 · 同一组碎片镜像复制成八条臂,整体慢慢转,中心一句话 —— 讲「同一件事的很多面」「怎么看都对」「思路在打转」,抽象、重复、循环的段落用",
  tags: ["翻转轮换", "堆叠累积"],
  defaults: {
    title: "八个面,都是*同一块*",
    note: "复制 + 镜像 + 慢转,就是万花筒",
    word: "换个角度",
    sub: "还是那个问题,只是转了个身",
    speed: 1,
    ...NV_BASE_DEFAULTS,
  },
  controls: mwControls([
    { key: "word", label: "万花筒中间那句话", type: "text" },
    { key: "sub", label: "舞台下那行小字", type: "text" },
    { key: "speed", label: "转得多快", type: "range", min: 0.2, max: 3, step: 0.1 },
  ]),
  Component: Kaleidoscope,
  selfPosition: true,
};
