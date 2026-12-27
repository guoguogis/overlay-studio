import type { EffectDef, EffectProps } from "../../types";
import {
  cues,
  NV_BASE_DEFAULTS,
  NvPlate,
  NvRoot,
  nvControls,
  outCubic,
  px,
  rich,
  useNvTime,
  type NvBaseParams,
} from "./kit";

export interface StatDuoParams extends NvBaseParams {
  /** 标题,*词* 强调色 */
  title: string;
  /** 标题下的小字(口径,空 = 不要) */
  note: string;
  /** 左列 */
  aLabel: string;
  aValue: number;
  aUnit: string;
  /** 右列 */
  bLabel: string;
  bValue: number;
  bUnit: string;
  /** 判定获胜方:高亮它的数字与底线 */
  winner: "none" | "a" | "b";
  /** 左起 | 右起 | 判定(秒) */
  times: string;
}

type Side = "a" | "b";

function StatDuo({ params, playToken }: EffectProps<StatDuoParams>) {
  const { t, act } = useNvTime(params, playToken);
  const [aAt, bAt, wAt] = cues(params.times, [0.3, 0.75, 1.4]);
  const plateIn = outCubic(act(0, 0.45));
  const winner = params.winner === "a" || params.winner === "b" ? params.winner : "none";
  const sides: Side[] = ["a", "b"];

  return (
    <NvRoot params={params} className="nv-sd">
      <NvPlate
        className="nv-sd-plate"
        style={{ opacity: plateIn, transform: `translateY(${px(24 * (1 - plateIn))})` }}
      >
        <div className="nv-sd-head">
          <div className="nv-sd-title">{rich(params.title)}</div>
          {params.note && <div className="nv-sd-note">{params.note}</div>}
        </div>
        <div className="nv-sd-cols">
          {sides.map((side) => {
            const q = outCubic(act(side === "a" ? aAt : bAt, 0.8));
            const label = side === "a" ? params.aLabel : params.bLabel;
            const value = Number(side === "a" ? params.aValue : params.bValue) || 0;
            const unit = side === "a" ? params.aUnit : params.bUnit;
            const hot = winner === side && t >= wAt;
            const rule = hot ? outCubic(act(wAt, 0.4)) : 0;
            return (
              <div
                key={side}
                className={`nv-sd-col${hot ? " is-hot" : ""}`}
                style={{ opacity: q, transform: `translateY(${px(16 * (1 - q))})` }}
              >
                <b className="nv-sd-val">
                  {Math.round(value * q)}
                  {unit && <small>{unit}</small>}
                </b>
                <span className="nv-sd-lab">{label}</span>
                <i className="nv-sd-rule" style={{ transform: `scaleX(${rule.toFixed(3)})` }} />
              </div>
            );
          })}
          <i className="nv-sd-sep" />
        </div>
      </NvPlate>
    </NvRoot>
  );
}

export const statDuoDef: EffectDef<StatDuoParams> = {
  id: "stat-duo",
  name: "StatDuo",
  description:
    "双数字对照 · 两个数字并排滚上去,标签在下面,可指定哪一边赢(数字与底线换成强调色) —— 讲「我们 vs 他们」「上个月 vs 这个月」这类只有两个数的对照,比大字号单值的 stat-proof 省一半画面",
  tags: ["滚动计数", "对撞并置"],
  defaults: {
    ...NV_BASE_DEFAULTS,
    title: "两个数字,*一眼看出差*",
    note: "左右各一个数,单位分开写",
    aLabel: "左边这一项",
    aValue: 128,
    aUnit: "",
    bLabel: "右边这一项",
    bValue: 342,
    bUnit: "",
    winner: "b",
    times: "0.3|0.75|1.4",
  },
  controls: nvControls([
    { key: "title", label: "标题(*词* 强调色)", type: "text" },
    { key: "note", label: "标题下小字(空 = 不要)", type: "text" },
    { key: "aLabel", label: "左列说明", type: "text" },
    { key: "aValue", label: "左列数值", type: "range", min: 0, max: 100000, step: 1 },
    { key: "aUnit", label: "左列单位(可空)", type: "text" },
    { key: "bLabel", label: "右列说明", type: "text" },
    { key: "bValue", label: "右列数值", type: "range", min: 0, max: 100000, step: 1 },
    { key: "bUnit", label: "右列单位(可空)", type: "text" },
    {
      key: "winner",
      label: "高亮哪一边",
      type: "select",
      options: [
        { label: "都不高亮", value: "none" },
        { label: "左边", value: "a" },
        { label: "右边", value: "b" },
      ],
    },
    { key: "times", label: "卡点秒:左起|右起|判定", type: "text" },
  ]),
  Component: StatDuo,
  selfPosition: true,
};
