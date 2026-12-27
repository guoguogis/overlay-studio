import type { EffectDef, EffectProps } from "../../types";
import { inOutCubic, NV_BASE_DEFAULTS, clamp01, outCubic, px, useNvTime } from "../narrative/kit";
import { MwShell, mwControls, phase, plateInOf, type MwParams } from "./shared";

export interface PingPongParams extends MwParams {
  /** 来回的那个词 */
  word: string;
  /** 舞台下那行小字 */
  sub: string;
  /** 一个来回几秒 */
  period: number;
}

const SPAN = 76;

/** 两端各停一下,中间才走 —— 0 → 1 → 0,停顿时长写在段里 */
function shuttled(p: number) {
  if (p < 0.14) return 0;
  if (p < 0.44) return inOutCubic((p - 0.14) / 0.3);
  if (p < 0.58) return 1;
  if (p < 0.88) return 1 - inOutCubic((p - 0.58) / 0.3);
  return 0;
}

function PingPong({ params, playToken }: EffectProps<PingPongParams>) {
  const { t, act } = useNvTime(params, playToken);
  const inP = plateInOf(act);
  const period = Math.max(1.6, Number(params.period) || 3.6);

  const p = phase(t, 0.3, period);
  const s = shuttled(p);
  const x = -SPAN + 2 * SPAN * s;
  // 停在两端时"贴住"端点:稍微压一下,像被挡住
  const press = Math.max(0, 1 - Math.min(s, 1 - s) * 6);
  const wordIn = outCubic(act(0.25, 0.55));

  return (
    <MwShell params={params} className="nv-pg" inP={inP}>
      <div className="mw-stage is-flat nv-pg-stage">
        <span className="nv-pg-end nv-pg-end--l" />
        <span className="nv-pg-end nv-pg-end--r" />
        <span className="nv-pg-track" />
        <span
          className="nv-pg-chip"
          style={{ opacity: clamp01(wordIn), transform: `translateX(${px(x)}) scaleX(${(1 - 0.07 * press).toFixed(3)})` }}
        >
          {params.word}
        </span>
      </div>
      {params.sub && (
        <div className="mw-cap">
          <i />
          {params.sub}
        </div>
      )}
      <div className="mw-tick">PING PONG</div>
    </MwShell>
  );
}

export const pingPongDef: EffectDef<PingPongParams> = {
  id: "ping-pong",
  name: "PingPong",
  description:
    "来回 · 一块牌子在两端之间来回走,每到一个端点都停一下再折回 —— 讲「反复拉扯」「你推我挡」「一直在这个区间」,很适合讲争论、拉扯、内耗",
  tags: ["翻转轮换", "对撞并置"],
  defaults: {
    title: "在两端*来回*,谁也没走",
    note: "到端点停一下,再被推回去",
    word: "改还是不改",
    sub: "讨论了三年,还在原地",
    period: 3.6,
    ...NV_BASE_DEFAULTS,
  },
  controls: mwControls([
    { key: "word", label: "来回的那个词", type: "text" },
    { key: "sub", label: "舞台下那行小字", type: "text" },
    { key: "period", label: "一个来回几秒", type: "range", min: 1.8, max: 8, step: 0.2 },
  ]),
  Component: PingPong,
  selfPosition: true,
};
