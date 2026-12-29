import type { EffectDef, EffectProps } from "../types";
import { useEnter } from "../useAnimation";
import { useEmph } from "../styles/emph";
import { PinBoardPlate } from "./PinBoardPlate";
import { useCardElapsed } from "./useTimelineTime";
import {
  ACCENT_OPTIONS,
  ACCENT_VAR,
  OFFSET_CONTROLS,
  OFFSET_DEFAULTS,
  offsetVars,
  THEME_OPTIONS,
  REFLOW_CONTROL,
} from "./accent";

export interface PinBoardParams {
  theme: "dark" | "light";
  position: "top-right" | "top-left";
  /** 章节大标题(描边小字,钉在最上),可空 */
  title: string;
  /** 强调副题(如 "AI反问法:"),可空 */
  subtitle: string;
  /** 要点黑牌,| 分隔,讲到哪条钉哪条 */
  items: string;
  /** 每条落钉间隔(卡点:对齐口播讲到的时刻) */
  stepMs: number;
  /** 每条落钉秒(| 分隔,相对卡片 start,踩台词开口)。留空 = 按 stepMs 匀速落 */
  times?: string;
  /** 合作者版本的同义字段,times 为空时读它 */
  itemTimes?: string;
  __t?: number;
  __start?: number;
  accent: string;
  offsetX?: number;
  offsetY?: number;
  /** 拖动时跟着位置重新排版;默认关 = 锁住版式 */
  reflowOnDrag?: boolean;
}

/**
 * 要点钉板:讲过的要点钉在角落全程不消失 —
 * 章节标题 + 强调副题钉住,黑牌要点逐条落钉("定角色→限制条件→工作指南")。
 * 卡片时长应覆盖整段讲述(20-60s),stepMs 对齐你讲到每条的时刻;
 * 观众任何时刻扫一眼角落,就知道讲到哪、前面讲了什么。
 */
function PinBoardClassic({ params, playToken }: EffectProps<PinBoardParams>) {
  const { position, title, subtitle, items, stepMs, accent } = params;
  const entered = useEnter(playToken);
  const elapsed = useCardElapsed(params, playToken);
  const at = (params.times?.trim() ? params.times : params.itemTimes ?? "")
    .split("|")
    .map((x) => Number(x.trim()))
    .filter((x) => Number.isFinite(x));
  const cued = at.length > 0;
  const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
  const easeOut = (p: number) => 1 - Math.pow(1 - p, 3);
  const chips = items
    .split("|")
    .map((s) => s.trim())
    .filter(Boolean);

  return (
    <div
      className={`hud pbd ${cued ? "is-cued" : ""} hud-anchor hud-anchor--${position} ${entered ? "is-in" : ""}`}
      style={{ ["--hud-acc" as string]: ACCENT_VAR[accent], ...offsetVars(params) }}
    >
      <div data-fx-role="group" className="pbd-col">
        {title && <div data-fx-role="label" className="pbd-title">{title}</div>}
        {subtitle && <div data-fx-role="label" className="pbd-sub" data-small-text="subtitle">{subtitle}</div>}
        {chips.map((c, i) => (
          <div
            data-fx-role="label" className="pbd-chip"
            key={i}
            style={
              cued
                ? (() => {
                    const t0 = at[i] ?? at[at.length - 1] ?? 0;
                    const e = easeOut(clamp01((elapsed - t0) / 0.45));
                    return { opacity: e, transform: `translateX(${(1 - e) * 22}px)` };
                  })()
                : { transitionDelay: `${400 + i * stepMs}ms` }
            }
          >
            {c}
          </div>
        ))}
      </div>
    </div>
  );
}

/** 醒目=垫底板 / 精修·无底板时换成 PinBoardPlate(逐帧动画版);其余情况原卡原样 */
function PinBoard(props: EffectProps<PinBoardParams>) {
  return useEmph() === "plate" ? <PinBoardPlate {...props} /> : <PinBoardClassic {...props} />;
}

export const pinBoardDef: EffectDef<PinBoardParams> = {
  id: "pin-board",
  vTier: "half",
  name: "PinBoard",
  description: "要点钉板 · 讲过的要点逐条钉在角落,全程不消失",
  tags: ["逐条落位", "堆叠累积"],
  selfPosition: true,
  defaults: {
    theme: "dark",
    position: "top-right",
    title: "本段主题写这里",
    subtitle: "小标题:",
    items: "要点一|要点二|要点三|要点四",
    stepMs: 4000,
    times: "",
    accent: "blue",
    ...OFFSET_DEFAULTS,
  },
  controls: [
    { key: "theme", label: "底色(此卡独立生效)", type: "select", options: THEME_OPTIONS },
    {
      key: "position",
      label: "落位",
      type: "select",
      options: [
        { label: "右上角", value: "top-right" },
        { label: "左上角", value: "top-left" },
      ],
    },
    { key: "title", label: "章节标题(可空)", type: "text" },
    { key: "subtitle", label: "强调副题(可空)", type: "text" },
    { key: "items", label: "要点(| 分隔,逐条落钉)", type: "text" },
    { key: "times", label: "每条落钉秒(| 分隔,踩台词开口;空 = 按下面匀速落)", type: "text" },
    { key: "stepMs", label: "每条落钉间隔(没填 times 时用)", type: "range", min: 1000, max: 15000, step: 250, unit: "ms" },
    { key: "accent", label: "强调色(副题)", type: "select", options: ACCENT_OPTIONS },
    ...OFFSET_CONTROLS,
    REFLOW_CONTROL,
  ],
  Component: PinBoard,
};
