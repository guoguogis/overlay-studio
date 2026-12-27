import type { EffectDef, EffectProps } from "../../types";
import { clamp01, NV_BASE_DEFAULTS, useNvTime } from "../narrative/kit";
import { MwShell, mwControls, phase, plateInOf, type MwParams } from "./shared";

export interface FlipCardParams extends MwParams {
  /** 正面那句 */
  front: string;
  /** 反面那句 */
  back: string;
  /** 一次翻面几秒 */
  period: number;
}

function FlipCard({ params, playToken }: EffectProps<FlipCardParams>) {
  const { t, act } = useNvTime(params, playToken);
  const inP = plateInOf(act);
  const period = Math.max(1.8, Number(params.period) || 4);

  // 一次循环翻两下:翻过去 → 停一会 → 翻回来,所以角度一直往前加,不回跳
  const p = phase(t, 0.5, period);
  const a = clamp01((p - 0.3) / 0.16);
  const b = clamp01((p - 0.76) / 0.16);
  const angle = 180 * (0.5 - 0.5 * Math.cos(Math.PI * a)) + 180 * (0.5 - 0.5 * Math.cos(Math.PI * b));
  // 牌飞进来那一下
  const enter = clamp01(act(0.2, 0.55));

  return (
    <MwShell params={params} className="nv-fl" inP={inP}>
      <div className="mw-stage is-flat nv-fl-stage">
        <div
          className="nv-fl-card"
          style={{ opacity: clamp01(enter), transform: `translateY(${((1 - enter) * 22).toFixed(1)}px) rotateX(${((1 - enter) * -18).toFixed(2)}deg)` }}
        >
          <div className="nv-fl-face" style={{ transform: `rotateY(${angle.toFixed(2)}deg)` }}>
            <span className="nv-fl-tag">FRONT</span>
            <span className="nv-fl-text">{params.front}</span>
          </div>
          <div className="nv-fl-face nv-fl-face--back" style={{ transform: `rotateY(${(angle + 180).toFixed(2)}deg)` }}>
            <span className="nv-fl-tag">BACK</span>
            <span className="nv-fl-text">{params.back}</span>
          </div>
        </div>
      </div>
      <div className="mw-cap">
        <i />
        翻过去,是另一面,不是另一个东西
      </div>
      <div className="mw-tick">FLIP CARD</div>
    </MwShell>
  );
}

export const flipCardDef: EffectDef<FlipCardParams> = {
  id: "flip-card",
  name: "FlipCard",
  description:
    "翻牌 · 一张牌绕竖轴翻过去,背面写着另一句话,停一下再翻回来 —— 讲「另一面」「换个说法」「同一件事的两个角度」,前后两句要短且对照",
  tags: ["翻转轮换", "对撞并置"],
  defaults: {
    title: "翻过去才看见*另一面*",
    note: "正反两句话,一张牌的两个面",
    front: "看起来是运气",
    back: "其实是准备过的",
    period: 4,
    ...NV_BASE_DEFAULTS,
  },
  controls: mwControls([
    { key: "front", label: "正面那句", type: "text" },
    { key: "back", label: "反面那句", type: "text" },
    { key: "period", label: "一次翻面几秒", type: "range", min: 2, max: 8, step: 0.2 },
  ]),
  Component: FlipCard,
  selfPosition: true,
};
