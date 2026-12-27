import type { EffectDef, EffectProps } from "../../types";
import { clamp01, NV_BASE_DEFAULTS, outBack, outCubic, useNvTime } from "../narrative/kit";
import { MwShell, mwControls, plateInOf, type MwParams } from "./shared";

export interface BurstParams extends MwParams {
  /** 爆开的那个词 */
  word: string;
  /** 词下面那行小字 */
  sub: string;
  /** 每轮爆发的间隔秒 */
  period: number;
}

const RAYS = 22;
const BURST_AT = 0.35;
const BURST_DUR = 0.95;

function Burst({ params, playToken }: EffectProps<BurstParams>) {
  const { t, act } = useNvTime(params, playToken);
  const inP = plateInOf(act);
  const pop = outBack(act(0.15, 0.5), 1.9);
  const sub = outCubic(act(0.55, 0.45));

  // 间歇爆发:每 period 秒炸一次,炸完归零,不靠 CSS 循环
  const period = Math.max(0.8, Number(params.period) || 2.8);
  const since = t - BURST_AT;
  const local = since <= 0 ? -1 : since % period;
  const p = local < 0 ? 0 : clamp01(local / BURST_DUR);
  const alive = local >= 0 && local < BURST_DUR;

  return (
    <MwShell params={params} className="nv-bu" inP={inP}>
      <div className="mw-stage">
        {Array.from({ length: RAYS }, (_, i) => {
          // 每根射线晚一点点起跑,炸开才有方向感
          const q = clamp01((local - i * 0.011) / BURST_DUR);
          const e = outCubic(q);
          const deg = (i / RAYS) * 360 + (i % 2 === 0 ? 0 : 9);
          const len = (i % 3 === 0 ? 118 : 86) * e;
          return (
            <span
              key={i}
              className="nv-bu-ray"
              style={{
                width: `${len.toFixed(1)}px`,
                // 按线性进度褪,不按位移进度:射线飞得快,但整条爆发都要看得见
                opacity: alive ? (1 - q) * 0.85 : 0,
                transform: `translate(-50%, -50%) rotate(${deg.toFixed(0)}deg) translateX(${(20 + len / 2).toFixed(1)}px)`,
              }}
            />
          );
        })}
        <span className="nv-bu-glow" style={{ opacity: alive ? 0.5 * (1 - p) : 0.16, transform: `scale(${(0.8 + 0.5 * p).toFixed(3)})` }} />
        <span
          className="mw-big nv-bu-word"
          style={{ opacity: clamp01(pop), transform: `scale(${(0.6 + 0.4 * pop + 0.03 * (1 - p)).toFixed(4)})` }}
        >
          {params.word}
        </span>
        <span className="nv-bu-sub" style={{ opacity: sub, transform: `translateY(${(8 * (1 - sub)).toFixed(2)}px)` }}>
          {params.sub}
        </span>
      </div>
      <div className="mw-tick">BURST</div>
    </MwShell>
  );
}

export const burstDef: EffectDef<BurstParams> = {
  id: "burst",
  name: "Burst",
  description:
    "爆发 · 一圈射线从词后面炸开、越过边缘淡掉,词自己再往前顶一点 —— 讲「突然炸了」「一下子爆了」那一下,数据暴涨、情绪爆发、结论砸下来",
  tags: ["聚散飞行", "扫过点亮"],
  defaults: {
    title: "这一条*炸了*",
    note: "射线从词后面炸开,不遮字",
    word: "一夜爆了",
    sub: "48 小时 120 万播放",
    period: 2.8,
    ...NV_BASE_DEFAULTS,
  },
  controls: mwControls([
    { key: "word", label: "爆开的词", type: "text" },
    { key: "sub", label: "下面那行小字", type: "text" },
    { key: "period", label: "每隔几秒炸一次", type: "range", min: 1.2, max: 6, step: 0.2 },
  ]),
  Component: Burst,
  selfPosition: true,
};
