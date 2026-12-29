import { useMemo, useRef, useLayoutEffect } from "react";
import { chapterFrameCalculator } from "./chapterFrame";
import type { EffectDef, EffectProps } from "../types";
import { useEnter } from "../useAnimation";
import { useTimelineTime } from "./useTimelineTime";
import { useEmph } from "../styles/emph";
import { ChapterBarPlate } from "./ChapterBarPlate";
import { ACCENT_OPTIONS, ACCENT_VAR, OFFSET_CONTROLS, OFFSET_DEFAULTS, THEME_OPTIONS, offsetVars } from "./accent";

export interface ChapterBarParams {
  theme: "dark" | "light";
  /** 章节表:「名称 起始秒」用 | 分隔,如 "引入 0 | 变现问题 17 | 工作流 43" */
  chapters: string;
  accent: string;
  /** 当前章节底部显示进度线 */
  showProgress: boolean;
  /** 进度形态:fill 整条上色往前推 · line 只在当前章底部一条细线 */
  progMode?: "fill" | "line";
  /** 进度色(空=跟随强调色) */
  progAccent?: string;
  /** 进度色透明度(0.1-1,只要跟底色分得开就行) */
  progAlpha?: number;
  /** 隐藏时段(时间轴绝对秒,如 "119.11-139.064",多段用 | 分隔):到点淡出,进度照常在后台走 */
  hideAt?: string;
  offsetX?: number;
  offsetY?: number;
  /** 编辑台/导出注入:时间轴当前秒 */
  __t?: number;
  /** 编辑台/导出注入:本卡结束秒(最后一章的进度终点) */
  __end?: number;
  __start?: number;
}

interface Chapter {
  label: string;
  start: number;
}

/** "引入 0 | 变现问题 17" → [{label, start}],按 start 升序 */
function parseChapters(raw: string): Chapter[] {
  return raw
    .split("|")
    .map((s) => s.trim())
    .filter(Boolean)
    .map((seg) => {
      const m = seg.match(/^(.*?)\s+([\d.]+)$/);
      return m
        ? { label: m[1].trim(), start: parseFloat(m[2]) }
        : { label: seg, start: 0 };
    })
    .sort((a, b) => a.start - b.start);
}

/**
 * 常驻章节导航条:整期视频的地图,贴在画面顶部全程在场。
 * 当前章节高亮 + 章内进度线,讲到哪一章观众随时知道。
 * 用法:一张卡从 0 拉到视频结尾,章节表按你的稿子分段填。
 */
function ChapterBarClassic({ params, playToken }: EffectProps<ChapterBarParams>) {
  const { chapters, accent, showProgress, progMode, progAccent, progAlpha, hideAt } = params;
  const entered = useEnter(playToken);
  const t = useTimelineTime(params, playToken);
  const items = parseChapters(chapters);
  const direct = window as unknown as { __DIRECT_FRAME?: boolean; __DIRECT_FRAME_FPS?: number };
  const fps = direct.__DIRECT_FRAME_FPS ?? 30;
  const calculate = useMemo(() => {
    if (!direct.__DIRECT_FRAME) return null;
    const starts = parseChapters(chapters).map(c => c.start);
    return starts.length ? chapterFrameCalculator(starts, params.__end, params.__start ?? 0,
      fps, (progMode ?? "fill") === "fill") : null;
  }, [chapters, params.__end, params.__start, fps, progMode, direct.__DIRECT_FRAME]);
  const frameStyle = direct.__DIRECT_FRAME && calculate ? calculate(Math.round(t * fps)) : null;
  const root = useRef<HTMLDivElement>(null);
  const entry = useRef<Animation | null>(null);
  useLayoutEffect(() => {
    if (!direct.__DIRECT_FRAME || !root.current) return;
    const animation = root.current.animate([
      {transform:"translate(var(--hud-ox, 0px), var(--hud-oy, 0px)) translateY(-110%)"},
      {transform:"translate(var(--hud-ox, 0px), var(--hud-oy, 0px)) translateY(0)"},
    ],
      {duration:260,easing:"cubic-bezier(0.22, 1, 0.36, 1)",fill:"both"});
    animation.pause();
    const host = window as unknown as { __DIRECT_ANIMATIONS?: WeakSet<Animation> };
    const registered = host.__DIRECT_ANIMATIONS ??= new WeakSet<Animation>();
    registered.add(animation);
    entry.current = animation;
    return () => { registered.delete(animation); animation.cancel(); entry.current = null; };
  }, [direct.__DIRECT_FRAME]);
  useLayoutEffect(() => {
    if (entry.current && frameStyle) entry.current.currentTime = frameStyle.entryMs;
  }, [frameStyle]);
  if (!items.length) return null;

  // 隐藏时段:整条淡出 0.25s,进度不重置(全屏 B-roll/demo 自带顶栏时用,别两条压一起)
  const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
  let hidden = 0;
  for (const seg of (hideAt ?? "").split("|")) {
    const [a, b] = seg.split("-").map((n) => parseFloat(n.trim()));
    if (!Number.isFinite(a) || !Number.isFinite(b) || b <= a) continue;
    hidden = Math.max(hidden, clamp01((t - a) / 0.25) - clamp01((t - b) / 0.25));
  }

  // 当前章 = 最后一个 start <= t 的章节
  let active = 0;
  for (let i = 0; i < items.length; i++) if (t >= items[i].start) active = i;
  // 章内进度:本章 start → 下一章 start(最后一章用卡片结束时间兜底)
  const cs = items[active].start;
  const ce = items[active + 1]?.start ?? params.__end ?? cs + 30;
  const pct = Math.min(1, Math.max(0, (t - cs) / Math.max(ce - cs, 0.1)));
  // 整条进度 = 已讲完的章(整格) + 当前章内进度(半格),所以颜色是一路往右推的
  const fill = ((active + pct) / items.length) * 100;
  const isFill = (progMode ?? "fill") === "fill";

  return (
    <div
      ref={root}
      className={`hud cbar ${entered ? "is-in" : ""}`}
      style={{
        ...offsetVars(params),
        ...(frameStyle ? { transition: "none" } : {}),
        ...(hidden > 0 ? { opacity: 1 - hidden } : {}),
        ["--hud-acc" as string]: ACCENT_VAR[accent],
        ["--cbar-prog" as string]: ACCENT_VAR[progAccent || accent],
        ["--cbar-alpha" as string]: `${Math.round((progAlpha ?? 0.25) * 100)}%`,
      }}
    >
      {showProgress && isFill && <i className="cbar-fill" style={{ width: `${frameStyle?.width ?? fill}%`, ...(frameStyle ? { transition: "none" } : {}) }} />}
      {items.map((c, i) => (
        <span
          key={i}
          data-fx-role="group" className={`cbar-item ${i === active ? "is-on" : ""} ${i < active ? "is-done" : ""}`}
        >
          <span data-fx-role="label" className="cbar-lb">{c.label}</span>
          {i === active && showProgress && !isFill && (
            <i className="cbar-prog" style={{ width: `${frameStyle?.width ?? pct * 100}%`, ...(frameStyle ? { transition: "none" } : {}) }} />
          )}
        </span>
      ))}
    </div>
  );
}

/** 醒目开「垫底板 / 精修·无底板」时走精修版(隔离 Opus 原作移植),否则原卡一行不变 */
function ChapterBar(props: EffectProps<ChapterBarParams>) {
  return useEmph() === "plate" ? <ChapterBarPlate {...props} /> : <ChapterBarClassic {...props} />;
}

export const chapterBarDef: EffectDef<ChapterBarParams> = {
  id: "chapter-bar",
  /** 不吃「卡片大小」:顶部全宽导航 */
  scalable: false,
  name: "ChapterBar",
  description: "常驻章节导航 · 顶部全程在场的本期地图",
  tags: ["生长描画"],
  selfPosition: true,
  defaults: {
    theme: "dark",
    chapters: "开场 0 | 章节名 6 | 按起始秒填 14 | 结尾 24",
    accent: "blue",
    showProgress: true,
    progMode: "fill",
    progAccent: "",
    progAlpha: 0.25,
    hideAt: "",
    ...OFFSET_DEFAULTS,
  },
  controls: [
    { key: "theme", label: "底色(此卡独立生效)", type: "select", options: THEME_OPTIONS },
    { key: "chapters", label: "章节表(名称 起始秒,| 分隔)", type: "text" },
    { key: "accent", label: "强调色", type: "select", options: ACCENT_OPTIONS },
    { key: "showProgress", label: "显示进度", type: "toggle" },
    {
      key: "progMode",
      label: "进度形态",
      type: "select",
      options: [
        { label: "整条上色 · 往前推", value: "fill" },
        { label: "细线 · 只在当前章底部", value: "line" },
      ],
    },
    {
      key: "progAccent",
      label: "进度色(默认跟随强调色)",
      type: "select",
      options: [{ label: "跟随强调色", value: "" }, ...ACCENT_OPTIONS],
    },
    { key: "progAlpha", label: "进度色透明度", type: "range", min: 0.1, max: 1, step: 0.05 },
    { key: "hideAt", label: "隐藏时段(绝对秒,如 119.11-139.064;多段用 | 分隔)", type: "text" },
    ...OFFSET_CONTROLS,
  ],
  Component: ChapterBar,
};
