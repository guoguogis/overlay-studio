import type { EffectDef, EffectProps } from "../../types";
import { NV_BASE_DEFAULTS, clamp01, cues, list, outBack, outCubic, px, useNvTime } from "../narrative/kit";
import { MwShell, mwControls, plateInOf, type MwParams } from "./shared";

export interface KineticTypeParams extends MwParams {
  /** 一排词,| 分隔,最多 4 个 */
  words: string;
  /** 下面那行小字 */
  sub: string;
  /** 每个词砸进来的秒,| 分隔 */
  times: string;
}

const SIZES = [42, 54, 38, 46];
const MAX_WORDS = 4;

function KineticType({ params, playToken }: EffectProps<KineticTypeParams>) {
  const { t, act } = useNvTime(params, playToken);
  const inP = plateInOf(act);
  const words = list(params.words).slice(0, MAX_WORDS);
  const at = cues(params.times, words.map((_, i) => 0.3 + i * 0.42));
  // 最后砸进来的那个词当"当前拍",前面的一律压暗
  const active = words.reduce((last, _, i) => (t >= at[i] ? i : last), -1);

  return (
    <MwShell params={params} className="nv-kt" inP={inP}>
      <div className="mw-stage is-flat nv-kt-stage">
        <div className="nv-kt-words">
          {words.map((w, i) => {
            const p = outBack(act(at[i], 0.5), 2.2);
            const isOn = i === active;
            const dim = active > i ? 0.5 : 1;
            return (
              <span
                className={`nv-kt-word${isOn ? " is-on" : ""}`}
                key={i}
                style={{
                  fontSize: `${SIZES[i]}px`,
                  opacity: clamp01(p) * dim,
                  transform: `translateY(${px(16 * (1 - p))}) scale(${(0.84 + 0.16 * p).toFixed(3)}) rotate(${((i % 2 ? 3.5 : -3.5) * (1 - p)).toFixed(2)}deg)`,
                }}
              >
                {w}
              </span>
            );
          })}
        </div>
        <div className="nv-kt-beat" style={{ transform: `scaleX(${active >= 0 ? clamp01(outCubic(act(at[active], 0.4))).toFixed(3) : 0})` }} />
      </div>
      {params.sub && (
        <div className="mw-cap" style={{ opacity: active === words.length - 1 && words.length > 0 ? 1 : 0.4 }}>
          <i />
          {params.sub}
        </div>
      )}
      <div className="mw-tick">KINETIC TYPE</div>
    </MwShell>
  );
}

export const kineticTypeDef: EffectDef<KineticTypeParams> = {
  id: "kinetic-type",
  name: "KineticType",
  description:
    "动态字体 · 几个词大小不一,一个个砸进来停在自己那一拍,当前那个亮、前一个压暗 —— 讲「三个词拍死一件事」「口号一句句顶上来」,节奏感强的结论页",
  tags: ["逐条落位", "对撞并置"],
  defaults: {
    title: "三个词*拍死*一件事",
    note: "每个词砸在自己那一拍上",
    words: "快|准|狠",
    sub: "每个词只停 0.4 秒",
    times: "0.3|0.72|1.14",
    ...NV_BASE_DEFAULTS,
  },
  controls: mwControls([
    { key: "words", label: "一排词(| 分隔,最多 4 个)", type: "text" },
    { key: "sub", label: "下面那行小字", type: "text" },
    { key: "times", label: "每个词砸进来的秒(| 分隔)", type: "text" },
  ]),
  Component: KineticType,
  selfPosition: true,
};
