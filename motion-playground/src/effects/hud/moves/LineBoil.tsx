import type { EffectDef, EffectProps } from "../../types";
import { NV_BASE_DEFAULTS, clamp01, outCubic, useNvTime } from "../narrative/kit";
import { MwShell, mwControls, plateInOf, rnd, type MwParams } from "./shared";

export interface LineBoilParams extends MwParams {
  /** 框里的词 */
  word: string;
  /** 舞台下那行小字 */
  sub: string;
  /** 抖多厉害 */
  boil: number;
}

const VW = 260;
const VH = 156;
const PTS = 16;

function LineBoil({ params, playToken }: EffectProps<LineBoilParams>) {
  const { t, act } = useNvTime(params, playToken);
  const inP = plateInOf(act);
  const boil = Math.max(0, Math.min(6, Number(params.boil) ?? 2.4));

  // 一秒 12 次重画轮廓:手绘动画就是这么"沸"起来的,不是平滑位移
  const frame = Math.floor(t * 12);
  const draw = outCubic(act(0.15, 0.8));
  const pts = Array.from({ length: PTS }, (_, k) => {
    const a = (k / PTS) * Math.PI * 2 - Math.PI / 2;
    const j = (rnd(frame * 43.7 + k * 11.3) - 0.5) * boil * 2;
    const rx = 104 + j;
    const ry = 56 + j * 0.7;
    return `${(VW / 2 + rx * Math.cos(a)).toFixed(1)},${(VH / 2 + ry * Math.sin(a)).toFixed(1)}`;
  }).join(" ");

  const wordIn = outCubic(act(0.5, 0.5));

  return (
    <MwShell params={params} className="nv-lb" inP={inP}>
      <div className="mw-stage is-flat nv-lb-stage">
        <svg className="nv-lb-svg" viewBox={`0 0 ${VW} ${VH}`} width={VW} height={VH}>
          <polygon
            className="nv-lb-frame"
            points={pts}
            pathLength={1}
            strokeDasharray={1}
            strokeDashoffset={1 - draw}
          />
        </svg>
        <span className="nv-lb-word" style={{ opacity: clamp01(wordIn), transform: `scale(${(0.92 + 0.08 * wordIn).toFixed(3)})` }}>
          {params.word}
        </span>
      </div>
      {params.sub && (
        <div className="mw-cap">
          <i />
          {params.sub}
        </div>
      )}
      <div className="mw-tick">LINE BOIL · 12FPS</div>
    </MwShell>
  );
}

export const lineBoilDef: EffectDef<LineBoilParams> = {
  id: "line-boil",
  name: "LineBoil",
  description:
    "线条沸腾 · 手画的框一秒重画 12 次,每一格轮廓都差一点点,像手绘动画在呼吸 —— 讲「不是精修的」「带点手作感」「活的」,给严肃内容加一点人味",
  tags: ["生长描画", "翻转轮换"],
  defaults: {
    title: "手画的线*一直在动*",
    note: "每秒重画 12 次,每格都不同",
    word: "先说人话",
    sub: "线是歪的,意思是真的",
    boil: 2.4,
    ...NV_BASE_DEFAULTS,
  },
  controls: mwControls([
    { key: "word", label: "框里的词", type: "text" },
    { key: "sub", label: "舞台下那行小字", type: "text" },
    { key: "boil", label: "抖多厉害", type: "range", min: 0, max: 6, step: 0.2 },
  ]),
  Component: LineBoil,
  selfPosition: true,
};
