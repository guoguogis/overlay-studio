import { MotionStyleContext } from "../effects/styles/context";
import { useTimelineTime } from "../effects/hud/useTimelineTime";
import { BreathContext } from "../effects/styles/breath";
import { EmphContext, isEmphMode } from "../effects/styles/emph";
import { motionStyleVars } from "../effects/styles/catalog";
import "../effects/styles/motionStyles.css";
import { inkVars } from "../effects/hud/accent";
import { hasPageLayout, pageLayoutVars } from "../effects/hud/pageLayout";
import { localTextColor } from "../overlay/localTextColor";
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";
import type { EffectDef } from "../effects/types";
import { EFFECTS } from "../effects/registry";
import { StageRatioContext, effectiveTier, heaviestTier, stageSize, tierClass, useStageSize, vfullGeom, vtierCamGeom, vtierBgAt, isFullFrame, type StageRatio } from "../stage";
import { PZ_ORIGIN, camFrameGeom, camFrameGeomAt, camFrameGeomRefined, demoTourCamGeom, demoTourCamGeomAt, demoTourFaceStyle, focusCamGeom, focusCamGeomAt, pipShrinkClock, pipShrinkGeom, pipShrinkGeomRefined, screenDemoCamGeom } from "../effects/hud/camGeom";
import { layoutShotClock, layoutShotFrame } from "../effects/hud/layoutGeom";
import { LayoutSlotHost, activeLayoutShot } from "../effects/hud/LayoutSlotHost";
import { backdropFirst, outroFade, type OverlayCard } from "../overlay/types";
import { useEnter } from "../effects/useAnimation";
import { CardElapsedMsContext } from "../effects/previewClock";
import { FxSpeedScope } from "../effects/FxSpeedScope";
import { SmallTextScope } from "../effects/smallText";
import { isCaptionCardKind } from "../captions/timing.mjs";

/** 拖拽/滚轮时对卡片参数打补丁;cardId=null 表示单特效预览模式 */
export type NudgeFn = (cardId: string | null, patch: Record<string, unknown>) => void;

interface CanvasProps {
  effect: EffectDef<any>;
  params: any;
  playToken: number;
  showGuides: boolean;
  showPerson: boolean;
  videoUrl: string | null;
  fxScale: number;
  /** 只让全局画布底色透明；卡片底板仍由每张卡自己的参数控制。 */
  canvasTransparent?: boolean;
  /** 工程级简约模式:各风格按自己的规则裁掉非核心元素 */
  minimalMode?: boolean;
  /** 时间轴模式:当前时间点应显示的卡片(null = 单特效预览模式) */
  overlayCards?: OverlayCard[] | null;
  /** 时间轴模式:当前播放头时刻(秒),注入给时间感知卡(章节条/字幕层) */
  now?: number;
  seekToken: number;
  /** 时间轴模式:整条编排的全部卡片,竖版让位按时间算人像框要用(过渡要看前后) */
  allCards?: OverlayCard[] | null;
  /** 竖版让位底色(见 OverlayDoc.vtierBg) */
  vtierBg?: string;
  playing?: boolean;
  overlayTheme?: "dark" | "light";
  /** 文字可读性光晕(默认关) */
  glow?: boolean;
  solid?: boolean;
  /** 呼吸感(doc.breath):卡片落定后微动,见 effects/styles/breath.tsx */
  breath?: boolean;
  /** 醒目(doc.emph) */
  emph?: "plate" | "outline" | "bare";
  /** 全局字体(doc.font):空 = 默认 */
  font?: string;
  /** 皮肤(doc.skin):hud.css 的 data-skin 令牌组,空 = 默认配色 */
  skin?: string;
  /** 风格骨架(doc.style):hud.css 的 data-style 令牌组,空 = HUD 现状 */
  docStyle?: string;
  /** 画幅(doc.ratio):h = 16:9 横版(默认),v = 9:16 竖版 */
  ratio?: StageRatio;
  /** 侧边色块(doc.sideColor,仅 sketch):写进 --hud-side */
  sideColor?: string;
  /** 全局文字色(doc.inkColor):盖住皮肤的 --hud-ink,次要文字同色降透明度 */
  inkColor?: string;
  inkColorRev?: number;
  /** 时间轴模式下是否静音(单特效模式恒静音,自动播放要求) */
  videoMuted?: boolean;
  /** 视频画面缩放:可缩小或放大导入的视频 */
  videoScale?: number;
  /** 动画速度倍率(1 = 原速) */
  animSpeed?: number;
  videoElRef?: (el: HTMLVideoElement | null) => void;
  /** 视频元数据加载后上报时长(编辑台时间轴用) */
  onVideoMeta?: (duration: number) => void;
  onImportVideo?: () => void;
  onNudge?: NudgeFn;
  onPickCard?: (id: string) => void;
  /** 编辑台当前选中的卡：同屏多卡让位时，优先把人物拖拽值写回这张卡。 */
  selectedCardId?: string | null;
}

/* 画布尺寸不再写死:由 doc.ratio 决定,见 src/stage.ts */

/**
 * 卡片交互壳:display:contents 不产生盒子,不影响卡片自身定位;
 * 拖动 = 改 offsetX/offsetY,滚轮 = 改 scale(CSS 变量透过它继承下去)。
 */
/** 拖拽时的对齐吸附上下文:舞台元素 + 辅助线上报 */
interface SnapCtx {
  stageEl: () => HTMLDivElement | null;
  setGuides: (g: { v: number[]; h: number[] }) => void;
}

/** 吸附阈值(舞台像素) */
const SNAP_PX = 12;

function CardShell({
  cardId,
  start,
  elapsedMs,
  playing,
  effect,
  captionSizing,
  params,
  stageScale,
  fxScale,
  animSpeed,
  inkColor,
  inkColorRev,
  past,
  outro,
  onNudge,
  onPick,
  snapCtx,
  vTier,
  children,
}: {
  cardId: string | null;
  start?: number;
  elapsedMs?: number;
  playing?: boolean;
  effect: EffectDef<any>;
  captionSizing?: boolean;
  params: any;
  stageScale: number;
  fxScale: number;
  animSpeed: number;
  inkColor?: string;
  inkColorRev?: number;
  /** 讲过变浅:时间轴过了该卡 dimAt 后压暗让位 */
  past?: boolean;
  /** 退场淡出:临近 end 的整卡不透明度(0~1),1 或缺省 = 不淡 */
  outro?: number;
  onNudge?: NudgeFn;
  onPick?: (id: string) => void;
  snapCtx?: SnapCtx;
  /** 竖版让位档:落到 data-card-vtier,hud.css 按它给 half 档的卡改锚点 */
  vTier?: "still" | "half" | "full";
  children: ReactNode;
}) {
  const { w: STAGE_W, h: STAGE_H } = useStageSize();
  const scale = fxScale * (Number(params.scale) || 1);
  // 有效倍速 = 全局「动画速度」×该卡自己的「动画速度(此卡)」
  const speed = animSpeed * (Number(params.speed) || 1);
  const shellRef = useRef<HTMLDivElement>(null);
  const previousParams = useRef(params);
  useLayoutEffect(() => {
    const edited = previousParams.current !== params;
    previousParams.current = params;
    if (!edited || playing) return;
    // 应用调参刚产生的过渡；暂停前已定格的进场动画保留原帧。
    for (const animation of shellRef.current?.getAnimations({ subtree: true }) ?? []) {
      if (animation instanceof CSSTransition && animation.playState === "running") animation.finish();
    }
  }, [params, playing]);
  return (
    <div
      ref={shellRef}
      data-card-shell={cardId ?? "library-preview"}
      data-card-start={start}
      style={{
        display: "contents",
        ...pageLayoutVars(params),
        ["--hud-scale" as string]: scale,
        ["--fx-outro" as string]: outro,
        ...inkVars(localTextColor(params, effect.defaults as Record<string, unknown>, inkColor, inkColorRev)),
      }}
      /* 逐卡主题:这张卡自己选的亮/暗覆盖全局(未选则继承) */
      data-card-theme={(params.theme as string) || undefined}
      data-page-layout={hasPageLayout(params) ? "1" : undefined}
      data-card-centered={params.centerOnStage === true ? "1" : undefined}
      /* 逐卡投影:挂在这个 display:contents 的壳上,靠后代选择器落到卡根元素,
         所以每一张卡都能用,不必逐卡加参数 */
      data-shadow={(params.shadow as string) || undefined}
      data-past={past ? "1" : undefined}
      /* 退场淡出:同样靠后代选择器落到卡根元素,不必逐卡加参数 */
      data-outro={outro === undefined ? undefined : "1"}
      /* 讲过之后的让位方式:both 变浅+缩小(默认)/ fade 只变浅 / shrink 只缩小 */
      data-dim-mode={(params.dimMode as string) || undefined}
      /* 竖版让位档:这一张卡自己的档,横版忽略。
         注意跟 .stage 上的 data-vtier 不是一回事——那个是同屏所有卡取的最重档。
         竖版下 hud.css 靠它把 half 档的卡从画面正中抬到上半屏 */
      data-card-vtier={vTier || undefined}
      onPointerDown={(e) => {
        if (!onNudge || e.button !== 0) return;
        if (cardId && onPick) onPick(cardId);
        e.preventDefault();
        // 卡内分件拖拽:卡片自己给某块标 data-drag-x/y = 该块的坐标参数名
        // (如手托展示的左右两块),拖它就只改那两个参数,不动整卡 offset。
        const partEl = (e.target as HTMLElement).closest<HTMLElement>("[data-drag-x]");
        const keyX = partEl?.dataset.dragX || "offsetX";
        const keyY = partEl?.dataset.dragY || "offsetY";
        const start = {
          x: e.clientX,
          y: e.clientY,
          ox: Number(params[keyX]) || 0,
          oy: Number(params[keyY]) || 0,
        };
        // 对齐吸附:拖动开始时量一次"被拖元素"(段头=整段容器)和其他元素的舞台坐标
        interface Box { l: number; t: number; r: number; b: number }
        let snap: { m0: Box; others: Box[] } | null = null;
        const stageEl = partEl ? null : snapCtx?.stageEl();
        if (stageEl) {
          const sr = stageEl.getBoundingClientRect();
          const k = sr.width / STAGE_W || 1;
          const toStage = (r: DOMRect): Box => ({
            l: (r.left - sr.left) / k,
            t: (r.top - sr.top) / k,
            r: (r.right - sr.left) / k,
            b: (r.bottom - sr.top) / k,
          });
          const contents = e.currentTarget as HTMLElement;
          const anchor = contents.querySelector<HTMLElement>(".hud-anchor");
          const stack = anchor?.closest<HTMLElement>(".seg-stack") ?? null;
          const isHead = !!stack && stack.firstElementChild === contents;
          const moved = isHead ? stack : anchor;
          if (moved) {
            const others: Box[] = [];
            stageEl.querySelectorAll<HTMLElement>(".hud-anchor, .seg-stack").forEach((el) => {
              if (el === moved || moved.contains(el) || el.contains(moved)) return;
              others.push(toStage(el.getBoundingClientRect()));
            });
            snap = { m0: toStage(moved.getBoundingClientRect()), others };
          }
        }
        const move = (ev: PointerEvent) => {
          let dx = (ev.clientX - start.x) / stageScale;
          let dy = (ev.clientY - start.y) / stageScale;
          const g = { v: [] as number[], h: [] as number[] };
          if (snap) {
            const { m0, others } = snap;
            // 吸附目标:左列脊柱线 x120 / 画布中线 x960 / 段头基线 y96 / 画布中线 y540 + 其他元素的边和中心
            const vCands = [120, STAGE_W / 2, ...others.flatMap((o) => [o.l, (o.l + o.r) / 2, o.r])];
            const hCands = [96, STAGE_H / 2, ...others.flatMap((o) => [o.t, (o.t + o.b) / 2, o.b])];
            const pick = (edges: number[], cands: number[]) => {
              let best: { d: number; adj: number; at: number } | null = null;
              for (const ed of edges)
                for (const c of cands) {
                  const d = Math.abs(ed - c);
                  if (d < SNAP_PX && (!best || d < best.d)) best = { d, adj: c - ed, at: c };
                }
              return best;
            };
            const bx = pick([m0.l + dx, (m0.l + m0.r) / 2 + dx, m0.r + dx], vCands);
            if (bx) {
              dx += bx.adj;
              g.v.push(bx.at);
            }
            const by = pick([m0.t + dy, (m0.t + m0.b) / 2 + dy, m0.b + dy], hCands);
            if (by) {
              dy += by.adj;
              g.h.push(by.at);
            }
          }
          snapCtx?.setGuides(g);
          onNudge(cardId, {
            [keyX]: Math.round(start.ox + dx),
            [keyY]: Math.round(start.oy + dy),
          });
        };
        const up = () => {
          snapCtx?.setGuides({ v: [], h: [] });
          window.removeEventListener("pointermove", move);
          window.removeEventListener("pointerup", up);
        };
        window.addEventListener("pointermove", move);
        window.addEventListener("pointerup", up);
      }}
      onWheel={(e) => {
        if (!onNudge) return;
        if (captionSizing) {
          const cur = Number(params.__captionSize ?? params.captionSize) || 44;
          const next = Math.min(200, Math.max(12, cur - Math.sign(e.deltaY) * 2));
          onNudge(cardId, { captionSize: next });
          return;
        }
        const cur = Number(params.__nudgeScale ?? params.scale) || 1;
        const next = Math.min(2, Math.max(0.4, cur - Math.sign(e.deltaY) * 0.05));
        onNudge(cardId, { scale: Number(next.toFixed(2)) });
      }}
    >
      <CardElapsedMsContext.Provider value={elapsedMs ?? null}>
        <SmallTextScope effect={effect} params={params}>
          <FxSpeedScope speed={speed}>{children}</FxSpeedScope>
        </SmallTextScope>
      </CardElapsedMsContext.Provider>
    </div>
  );
}

export function Canvas({
  canvasTransparent,
  minimalMode,
  effect,
  params,
  playToken,
  showGuides,
  showPerson,
  videoUrl,
  fxScale,
  overlayCards,
  now,
  seekToken,
  allCards,
  vtierBg,
  playing,
  overlayTheme,
  glow,
  solid,
  breath,
  emph,
  font,
  skin,
  docStyle,
  sideColor,
  inkColor,
  inkColorRev,
  videoMuted,
  videoScale,
  animSpeed,
  videoElRef,
  onVideoMeta,
  onImportVideo,
  onNudge,
  onPickCard,
  ratio = "h",
}: CanvasProps) {
  // 画布逻辑尺寸:横版 1920×1080 / 竖版 1080×1920
  const { w: STAGE_W, h: STAGE_H } = stageSize(ratio);
  const wrapRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const videoNodeRef = useRef<HTMLVideoElement | null>(null);
  const [scale, setScale] = useState(0.5);
  const cameraDrag = useRef<{
    pointerId: number; cardId: string | null;
    x: number; y: number; ox: number; oy: number; scale: number;
    keyX: string; keyY: string;
  } | null>(null);
  // 拖拽对齐辅助线(青色虚线,吸附时出现)
  const [guides, setGuides] = useState<{ v: number[]; h: number[] }>({ v: [], h: [] });
  const snapCtx: SnapCtx = { stageEl: () => stageRef.current, setGuides };
  // 运镜:播放后从满屏缩到左侧
  const camIn = useEnter(playToken);

  // 把 1920×1080 逻辑画布等比缩放塞进可用空间
  useLayoutEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      const { width, height } = el.getBoundingClientRect();
      setScale(Math.min(width / STAGE_W, height / STAGE_H));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [STAGE_W, STAGE_H]);

  const side = params.side ?? "left";
  const Effect = effect.Component;
  const overlayMode = overlayCards != null;
  const timelineSeek = overlayMode ? seekToken : 0;
  const playhead = useRef(now);
  useLayoutEffect(() => { playhead.current = now; }, [now]);

  // 编辑台由时间轴接管视频，效果库跟随单卡预览的播放状态。
  const libraryVideoPlaying = !overlayMode && !!playing;
  useEffect(() => {
    const v = videoNodeRef.current;
    if (!v) return;
    if (libraryVideoPlaying) {
      v.play().catch(() => {});
    } else {
      v.pause();
    }
  }, [overlayMode, libraryVideoPlaying, videoUrl]);

  // CSS 进场和自播素材有独立的浏览器时钟；只恢复由本次暂停停下的对象。
  useLayoutEffect(() => {
    const stage = stageRef.current;
    if (!stage || playing) return;
    const animations = new Set<Animation>();
    const clips = new Set<HTMLMediaElement>();
    const freezeAnimations = (event?: Event) => {
      for (const animation of stage.getAnimations({ subtree: true })) {
        if (animation.playState !== "running") continue;
        animation.pause();
        // 暂停时跳进另一张卡：刚挂载的 CSS 动画取该卡在播放头处的帧。
        if (event && overlayMode && playhead.current !== undefined && animation.effect instanceof KeyframeEffect) {
          const target = animation.effect.target;
          const start = target instanceof Element ? target.closest<HTMLElement>("[data-card-start]")?.dataset.cardStart : undefined;
          if (start !== undefined) animation.currentTime = Math.max(0, playhead.current - Number(start)) * 1000 * animation.playbackRate;
        }
        animations.add(animation);
      }
    };
    const freezeClip = (clip: HTMLMediaElement) => {
      if (clip.paused) return;
      if (clip !== videoNodeRef.current) clips.add(clip);
      clip.pause();
    };
    const onPlay = (event: Event) => {
      if (event.target instanceof HTMLMediaElement) freezeClip(event.target);
    };
    freezeAnimations();
    stage.querySelectorAll<HTMLMediaElement>("video, audio").forEach(freezeClip);
    stage.addEventListener("animationstart", freezeAnimations);
    stage.addEventListener("transitionrun", freezeAnimations);
    stage.addEventListener("play", onPlay, true);
    return () => {
      stage.removeEventListener("animationstart", freezeAnimations);
      stage.removeEventListener("transitionrun", freezeAnimations);
      stage.removeEventListener("play", onPlay, true);
      for (const animation of animations) if (animation.playState === "paused") animation.play();
      for (const clip of clips) if (stage.contains(clip)) void clip.play().catch(() => {});
    };
  }, [overlayMode, playing, timelineSeek]);
  const isHud = overlayMode || effect.selfPosition === true;
  const theme = overlayMode ? (overlayTheme ?? "dark") : (params.theme ?? "dark");

  // 满屏运镜卡激活时,口播画面缩进对应落位框:
  // screen-demo → 角落 3:4 小窗;focus-card → 左侧圆角方框
  // 落位靠 class 的用 cls;几何由参数算出来的(cam-frame)再给一份 style,
  // 和卡片自己用的是同一个 camFrameGeom,预览和导出不会各画各的
  const PIP_KINDS: Record<string, (p: any) => { cls: string; style?: CSSProperties }> = {
    "screen-demo": (p) => ({
      cls: `is-pip-${(p?.corner as string) ?? "br"}`,
      // 独立 translate 不参与入场的 left/top 过渡，拖拽始终跟手。
      style: { translate: `${Number(p?.camOffsetX) || 0}px ${Number(p?.camOffsetY) || 0}px` },
    }),
    "focus-card": (p) => ({
      cls: p?.side === "right" ? "is-pip-focus is-pip-focus-r" : "is-pip-focus",
    }),
    "punch-zoom": () => ({ cls: "is-punch-zoom" }),
    // demo-tour 的口播圆窗:和卡里的 .dtr-cam / .dtr-camring 走同一个 demoTourCamGeom,
    // camX/camY 由画布上直接拖圆窗写入(见下面 <video> 的 onPointerDown)
    "demo-tour": (p) => {
      const g = demoTourCamGeom(p ?? {}, ratio);
      return { cls: "is-pip-dtr", style: { left: g.x, top: g.y, width: g.size, height: g.size, borderRadius: "50%" } };
    },
    // pip-shrink:缩窗几何按时间逐帧算(和卡里烤入导出的是同一个 pipShrinkGeom),
    // 真正的 style 在下面 <video> 那里按 now 算;这里只挂 class
    "pip-shrink": () => ({ cls: "is-pip-frame" }),
    // layout-shot:版式运镜,同 pip-shrink 逐帧算(layoutShotFrame),这里只挂 class
    "layout-shot": () => ({ cls: "is-pip-frame" }),
    "cam-frame": (p) => {
      const g = camFrameGeom(p ?? {}, ratio);
      return {
        cls: "is-pip-frame",
        style: { left: g.x, top: g.y, width: g.w, height: g.h, borderRadius: g.r },
      };
    },
  };
  // 卡自己会报口播窗在哪(def.pipAt)的,不用在 PIP_KINDS 里点名
  // pipAt 返回 undefined = 这一刻卡不接管口播(小头像关着、还没到出现的时候);pipWhen 返回 false 同理
  const pipGeomOf = (c: { kind: string; params: Record<string, unknown>; start?: number; end?: number }) => {
    const d = EFFECTS.find((e) => e.id === c.kind);
    const hook = d?.pipAt;
    if (!hook) return undefined;
    if (d.pipWhen && !d.pipWhen(c.params ?? {})) return undefined;
    const el = now !== undefined && c.start !== undefined ? now - c.start : 0;
    const total = Math.max(0.5, (c.end ?? 0) - (c.start ?? 0) || 12);
    return hook(c.params, ratio, el, total, undefined, (animSpeed ?? 1) * (Number(c.params.speed) || 1));
  };
  const hasPipHook = (c: { kind: string; params: Record<string, unknown>; start?: number; end?: number }) => pipGeomOf(c) !== undefined;
  const pipCard = overlayMode
    ? overlayCards.find((c) => c.kind in PIP_KINDS || hasPipHook(c))
    : effect.id in PIP_KINDS || hasPipHook({ kind: effect.id, params })
      ? { kind: effect.id, params }
      : null;
  const pip = overlayMode ? pipCard != null : pipCard != null && camIn;
  const pipHook = pipCard && !(pipCard.kind in PIP_KINDS) ? EFFECTS.find((e) => e.id === pipCard.kind)?.pipAt : undefined;
  // 效果库单卡没有时间轴(c.start 为空):口播窗要跟卡走同一个自走时钟,否则停在第 0 秒满屏盖住卡
  const previewEl = useTimelineTime(pipHook && !overlayMode ? {} : { __t: 0 }, playToken);
  const pipRes = pipCard ? (pipHook ? { cls: "is-pip-hook" } : PIP_KINDS[pipCard.kind](pipCard.params)) : null;
  const lastHookAt = useRef(-99);
  if (pipHook && now !== undefined) lastHookAt.current = now;
  const pipLeftRecently = !pipHook && now !== undefined && Math.abs(now - lastHookAt.current) < 1.2;
  const pipClass = pipRes?.cls ?? "";
  const pipStyle = pipRes?.style;
  // demo-tour 的圆窗可以在画布上直接拖:拖的是舞台上那条真口播(PIP),写回 camX/camY。
  // 拖动期间关掉 .stage-video 的 1050ms 位移缓动,不然圆窗跟不上手
  const camDraggable = pip && pipCard?.kind === "demo-tour" && !!onNudge;
  const [camDragging, setCamDragging] = useState(false);

  // 会改人像落位的运镜(推近不算):这类在场时,人像听运镜的,让位档让路
  const framingPip = pip && pipCard != null && pipCard.kind !== "punch-zoom";

  const canDragCamera = framingPip && pipCard?.kind === "screen-demo" && !!onNudge;
  // 录屏演示卡的取景框里拖人物:位移写回这张卡的 camOffsetX / camOffsetY
  const cameraDraggable = canDragCamera;
  const cameraDragCard = pipCard;
  const cameraDragKeys = { x: "camOffsetX", y: "camOffsetY" };

  const beginCameraDrag = (e: ReactPointerEvent<HTMLElement>) => {
    if (!cameraDraggable || e.button !== 0 || !cameraDragCard) return;
    e.preventDefault();
    e.stopPropagation();
    const cardId = overlayMode
      ? overlayCards.find((c) => c === cameraDragCard)?.id ?? null
      : null;
    if (cardId) onPickCard?.(cardId);
    cameraDrag.current = {
      pointerId: e.pointerId,
      cardId,
      x: e.clientX,
      y: e.clientY,
      ox: Number(cameraDragCard.params[cameraDragKeys.x]) || 0,
      oy: Number(cameraDragCard.params[cameraDragKeys.y]) || 0,
      scale,
      keyX: cameraDragKeys.x,
      keyY: cameraDragKeys.y,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const moveCameraDrag = (e: ReactPointerEvent<HTMLElement>) => {
    const drag = cameraDrag.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    onNudge?.(drag.cardId, {
      [drag.keyX]: Math.round(drag.ox + (e.clientX - drag.x) / drag.scale),
      [drag.keyY]: Math.round(drag.oy + (e.clientY - drag.y) / drag.scale),
    });
  };
  const endCameraDrag = (e: ReactPointerEvent<HTMLElement>) => {
    cameraDrag.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
  };

  // 竖版让位:按在场卡的最重一档把口播画面推开
  const activeVTier =
    ratio === "v" && overlayMode
      ? heaviestTier(
          // 只看卡上自己设的档,没设 = 不让(registry 的 vTier 只是建议,见 effectiveTier)
          overlayCards.map((c) => effectiveTier(c.params as Record<string, unknown>)),
        )
      : "still";
  const vTierCls = tierClass(activeVTier);

  // 全让小窗可以直接在画布上摆:拖窗身 = 挪位置,拖四个角 = 改大小,双击 = 回出厂右下角。
  // 几何记在「在场的第一张全让卡」上(vCamX/vCamY/vCamW/vCamH),每张卡可以摆得不一样。
  const vfullCard =
    vTierCls === "is-vfull" && !framingPip
      ? overlayCards?.find((c) => effectiveTier(c.params as Record<string, unknown>) === "full")
      : undefined;
  const vfull = vfullCard ? vfullGeom(vfullCard.params as Record<string, unknown>) : null;
  const vfullDraggable = !!vfull && !!onNudge;
  // 人像框按时间轴逐帧算(和导出同一个函数),不再靠 CSS 过渡:预览所见 = 成片所得
  const camBox =
    ratio === "v" && overlayMode && allCards && now !== undefined && !framingPip
      ? vtierCamGeom(allCards as { start: number; end: number; params: Record<string, unknown> }[], now)
      : null;
  // 满屏原位时不写内联样式:别的运镜卡(screen-demo / focus-card…)退场回满屏还靠 CSS 过渡,
  // 这里写死 transition:none 会把它们的回放动画吃掉,变成硬切(踩过)
  const bgNow = camBox && allCards && now !== undefined ? vtierBgAt(allCards as { start: number; end: number; params: Record<string, unknown> }[], now, vtierBg) : vtierBg;
  const vfullStyle: React.CSSProperties | undefined = camBox && !isFullFrame(camBox)
    ? {
        left: camBox.x,
        top: camBox.y,
        width: camBox.w,
        height: camBox.h,
        borderRadius: camBox.r,
        right: "auto",
        bottom: "auto",
        transition: "none",
      }
    : undefined;
  /** mode:move 挪窗;nw/ne/sw/se 拖对应的角,对角那个角钉住不动 */
  const startVfullDrag = (e: React.PointerEvent, mode: "move" | "nw" | "ne" | "sw" | "se") => {
    if (!vfull || !vfullCard || !onNudge || e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    const g0 = vfull;
    const sx = e.clientX;
    const sy = e.clientY;
    setCamDragging(true);
    const move = (ev: PointerEvent) => {
      const dx = (ev.clientX - sx) / scale;
      const dy = (ev.clientY - sy) / scale;
      let { x, y, w, h } = g0;
      if (mode === "move") {
        x += dx;
        y += dy;
      } else {
        if (mode.includes("w")) { x += dx; w -= dx; } else w += dx;
        if (mode.includes("n")) { y += dy; h -= dy; } else h += dy;
      }
      onNudge(vfullCard.id, {
        vCamX: Math.round(x),
        vCamY: Math.round(y),
        vCamW: Math.round(w),
        vCamH: Math.round(h),
      });
    };
    const up = () => {
      setCamDragging(false);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };

  return (
    <StageRatioContext.Provider value={ratio}>
    <MotionStyleContext.Provider value={docStyle}>
    <BreathContext.Provider value={!!breath}>
    <EmphContext.Provider value={emph}>
    <div className="canvas-wrap" ref={wrapRef}>
      <div
        ref={stageRef}
        className={`stage${isHud ? " is-hud" : ""}${glow ? "" : " no-glow"}${solid ? " is-solid" : ""}`}
        data-theme={theme}
        data-skin={skin || undefined}
        data-style={docStyle === "cyberpunk" ? undefined : docStyle || undefined}
        data-canvas-transparent={canvasTransparent ? "1" : undefined}
        data-minimal-mode={minimalMode ? "1" : undefined}
        data-ratio={ratio === "h" ? undefined : ratio}
        data-vtier={vTierCls || undefined}
        data-pip={framingPip ? (pipCard?.kind ?? "1") : undefined}
        style={{
          width: STAGE_W,
          height: STAGE_H,
          transform: `translate(-50%, -50%) scale(${scale})`,
          ["--hud-scale" as string]: fxScale,
          ...(font ? { ["--hud-font" as string]: `"${font}"` } : {}),
          ...(sideColor ? { ["--hud-side" as string]: sideColor } : {}),
          ...motionStyleVars(docStyle),
          ...inkVars(inkColor),
        }}
      >
        {/* 让位底色:人像挪开后露出的底,和导出同一个颜色;透明时不垫,露出编辑台棋盘/底色 */}
        {videoUrl && vfullStyle && bgNow?.startsWith("/") && (
          <img src={bgNow} alt="" style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover", pointerEvents: "none" }} />
        )}
        {videoUrl && vfullStyle && !bgNow?.startsWith("/") && bgNow !== "transparent" && (
          <div style={{ position: "absolute", inset: 0, background: bgNow || "var(--bg-canvas, #0b0b0d)", pointerEvents: "none" }} />
        )}
        {/* 全屏视频垫底:导入真实口播画面实时预览 */}
        {videoUrl && (
          <video
            data-camera-draggable={cameraDraggable ? "1" : undefined}
            onPointerMove={moveCameraDrag}
            onPointerUp={endCameraDrag}
            onPointerCancel={() => { cameraDrag.current = null; }}
            onLostPointerCapture={() => { cameraDrag.current = null; }}
            ref={(el) => {
              videoNodeRef.current = el;
              videoElRef?.(el);
            }}
            /* 运镜分两类:screen-demo / focus-card / demo-tour / cam-frame 会把人
               缩到某个框,那本身就是一种让位,档位得让路;punch-zoom 只是原位推近,
               不改人像该在哪 —— 让位照常生效,推近叠在让位后的位置上。
               (以前二者是二选一,时间轴上只要有一张 punch-zoom 在场,
                让位就永远不生效 —— 踩过的坑) */
            className={`stage-video${pip ? ` is-pip ${pipClass}` : ""}${
              !framingPip && vTierCls ? ` ${vTierCls}` : ""
            }${camDraggable || vfullDraggable ? " is-cam-grab" : ""}${camDragging ? " is-cam-drag" : ""}`}
            src={videoUrl}
            title={cameraDraggable ? "拖动人物框" : vfullDraggable ? "拖动挪位置 · 拖四个角改大小 · 双击回右下角" : undefined}
            onDoubleClick={() => vfullDraggable && vfullCard && onNudge?.(vfullCard.id, { vCamX: NaN, vCamY: NaN, vCamW: NaN, vCamH: NaN })}
            onPointerDown={(e) => {
              if (cameraDraggable) return beginCameraDrag(e);
              if (vfullDraggable) return startVfullDrag(e, "move");
              if (!camDraggable || !pipCard || !onNudge || e.button !== 0) return;
              e.preventDefault();
              const cardId = (pipCard as { id?: string }).id ?? null;
              const start = {
                x: e.clientX,
                y: e.clientY,
                cx: Number(pipCard.params.camX) || 0,
                cy: Number(pipCard.params.camY) || 0,
              };
              setCamDragging(true);
              const move = (ev: PointerEvent) => {
                onNudge(cardId, {
                  camX: Math.round(start.cx + (ev.clientX - start.x) / scale),
                  camY: Math.round(start.cy + (ev.clientY - start.y) / scale),
                });
              };
              const up = () => {
                setCamDragging(false);
                window.removeEventListener("pointermove", move);
                window.removeEventListener("pointerup", up);
              };
              window.addEventListener("pointermove", move);
              window.addEventListener("pointerup", up);
            }}
            /* 缩角小窗时不叠加缩放,保证和落位框对齐;
               punch-zoom 把推近参数交给 CSS 变量 */
            style={
              pip
                ? pipCard?.kind === "punch-zoom"
                  ? ({
                      ["--pz-amount" as string]: pipCard.params.amount ?? 1.15,
                      ["--pz-ms" as string]: `${pipCard.params.pushMs ?? 1400}ms`,
                      transformOrigin:
                        PZ_ORIGIN[(pipCard.params.focus as string) ?? "center"],
                    } as React.CSSProperties)
                  : pipCard?.kind === "screen-demo" &&
                      (pipCard.params.emph === "off" || pipCard.params.emph === "outline"
                        ? false
                        : isEmphMode(pipCard.params.emph) || emph === "plate" || emph === "bare")
                    ? (() => {
                        // 录屏演示精修版:口播缩角按时间逐帧算,和卡里烤入导出是同一个 screenDemoCamGeom
                        const c = pipCard as { start?: number; end?: number };
                        const timed = now !== undefined && c.start !== undefined;
                        const el = timed ? now - (c.start as number) : Infinity;
                        const dur = timed && c.end !== undefined ? c.end - (c.start as number) : Infinity;
                        const g = screenDemoCamGeom(pipCard.params as any, ratio, el, dur);
                        return {
                          left: g.x,
                          top: g.y,
                          width: g.w,
                          height: g.h,
                          borderRadius: g.r,
                          ...(timed ? { transition: "none" } : {}),
                        } as React.CSSProperties;
                      })()
                  : pipCard?.kind === "demo-tour" &&
                      (pipCard.params.emph === "off" || pipCard.params.emph === "outline"
                        ? false
                        : isEmphMode(pipCard.params.emph) || emph === "plate" || emph === "bare")
                    ? (() => {
                        // demo 巡览精修版:口播缩成圆窗按时间逐帧算,和卡里烤入导出是同一个 demoTourCamGeomAt;
                        // 落位跟 camX/camY 走(画布上拖圆窗照样写这两个参数)
                        const c = pipCard as { start?: number; end?: number };
                        const timed = now !== undefined && c.start !== undefined;
                        const el = timed ? now - (c.start as number) : Infinity;
                        const dur = timed && c.end !== undefined ? c.end - (c.start as number) : Infinity;
                        const speed = (animSpeed ?? 1) * (Number(pipCard.params.speed) || 1);
                        const g = demoTourCamGeomAt(pipCard.params as any, ratio, el, dur, speed);
                        return {
                          left: g.x,
                          top: g.y,
                          width: g.w,
                          height: g.h,
                          borderRadius: g.r,
                          ...demoTourFaceStyle(pipCard.params as any, g.s),
                          ...(timed || camDragging ? { transition: "none" } : {}),
                        } as React.CSSProperties;
                      })()
                  : pipCard?.kind === "pip-shrink" &&
                      (pipCard.params.emph === "off" || pipCard.params.emph === "outline"
                        ? false
                        : isEmphMode(pipCard.params.emph) || emph === "plate" || emph === "bare")
                    ? (() => {
                        // 画中画缩窗精修版:按时间逐帧算,和卡里烤入导出是同一个 pipShrinkGeomRefined
                        const c = pipCard as { start?: number; end?: number };
                        const timed = now !== undefined && c.start !== undefined;
                        const el = timed ? now - (c.start as number) : Infinity;
                        const dur = timed && c.end !== undefined ? c.end - (c.start as number) : Infinity;
                        const g = pipShrinkGeomRefined(pipCard.params as any, ratio, el, dur);
                        return {
                          left: g.x,
                          top: g.y,
                          width: g.w,
                          height: g.h,
                          borderRadius: g.r,
                          objectPosition: `${Number(pipCard.params.focusX ?? 50)}% 50%`,
                          ...(timed ? { transition: "none" } : {}),
                        } as React.CSSProperties;
                      })()
                  : pipCard?.kind === "pip-shrink"
                    ? (() => {
                        // 编辑台有播放头:逐帧算、关掉 CSS 过渡;效果库没有时间轴,直接落到小窗位置
                        const c = pipCard as { start?: number; end?: number };
                        const timed = now !== undefined && c.start !== undefined;
                        const { elapsed: el, remaining: rem } =
                          timed && c.end !== undefined
                            ? pipShrinkClock(now, c.start as number, c.end)
                            : { elapsed: timed ? now - (c.start as number) : Infinity, remaining: Infinity };
                        const g = pipShrinkGeom(pipCard.params as any, ratio, el, rem);
                        return {
                          left: g.x,
                          top: g.y,
                          width: g.w,
                          height: g.h,
                          borderRadius: g.r,
                          objectPosition: `${Number(pipCard.params.focusX ?? 50)}% 50%`,
                          ...(timed ? { transition: "none" } : {}),
                        } as React.CSSProperties;
                      })()
                  : pipCard?.kind === "cam-frame" &&
                      (pipCard.params.emph === "off" || pipCard.params.emph === "outline"
                        ? false
                        : isEmphMode(pipCard.params.emph) || emph === "plate" || emph === "bare")
                    ? (() => {
                        // 人物取景框精修版:收进框 / 回满屏按时间逐帧算,和卡里烤入导出是同一个 camFrameGeomRefined
                        const c = pipCard as { start?: number; end?: number };
                        const timed = now !== undefined && c.start !== undefined;
                        const el = timed ? now - (c.start as number) : Infinity;
                        const dur = timed && c.end !== undefined ? c.end - (c.start as number) : Infinity;
                        const g = camFrameGeomRefined(pipCard.params as any, ratio, el, dur);
                        return {
                          left: g.x,
                          top: g.y,
                          width: g.w,
                          height: g.h,
                          borderRadius: g.r,
                          objectPosition: "50% 42%",
                          ...(timed ? { transition: "none" } : {}),
                        } as React.CSSProperties;
                      })()
                  : pipCard?.kind === "layout-shot"
                    ? (() => {
                        // 和卡里烤入导出的是同一个 layoutShotFrame;效果库没有时间轴就停在版式上
                        const c = pipCard as { start?: number; end?: number };
                        const { elapsed: el, toEnd } = layoutShotClock(now, c.start, c.end, Infinity);
                        const f = layoutShotFrame(pipCard.params as any, STAGE_W, STAGE_H, el, toEnd);
                        return {
                          ...f.camStyle,
                          ...(now !== undefined && c.start !== undefined ? { transition: "none" } : {}),
                        } as React.CSSProperties;
                      })()
                  : pipCard?.kind === "cam-frame" && pipCard.params.expandOut === true
                    ? (() => {
                        // 打开「结尾放大回满屏」时和 pip-shrink 一样逐帧算;没打开走上面 PIP_KINDS 的老样式
                        const c = pipCard as { start?: number; end?: number };
                        const timed = now !== undefined && c.start !== undefined;
                        const { elapsed: el, remaining: rem } =
                          timed && c.end !== undefined
                            ? pipShrinkClock(now, c.start as number, c.end)
                            : { elapsed: Infinity, remaining: Infinity };
                        const g = camFrameGeomAt(pipCard.params as any, ratio, el, rem);
                        return {
                          left: g.x,
                          top: g.y,
                          width: g.w,
                          height: g.h,
                          borderRadius: g.r,
                          ...(timed ? { transition: "none" } : {}),
                        } as React.CSSProperties;
                      })()
                  : pipCard?.kind === "focus-card" &&
                      (pipCard.params.emph === "off" || pipCard.params.emph === "outline"
                        ? false
                        : isEmphMode(pipCard.params.emph) || emph === "plate" || emph === "bare")
                    ? (() => {
                        // 人物聚焦精修版:满屏缩进方框按时间逐帧算,和卡里烤入导出是同一个 focusCamGeomAt
                        const c = pipCard as { start?: number; end?: number };
                        const timed = now !== undefined && c.start !== undefined;
                        const el = timed ? now - (c.start as number) : Infinity;
                        const dur = timed && c.end !== undefined ? c.end - (c.start as number) : Infinity;
                        const g = focusCamGeomAt(pipCard.params as any, ratio, el, dur);
                        return {
                          left: g.x,
                          top: g.y,
                          width: g.w,
                          height: g.h,
                          borderRadius: g.r,
                          objectPosition: "50% 45%",
                          ...(timed ? { transition: "none" } : {}),
                        } as React.CSSProperties;
                      })()
                  : pipCard?.kind === "focus-card"
                    ? (() => {
                        // 口播框几何走 camGeom 里那一份,和卡自己用的是同一个函数
                        const g = focusCamGeom(pipCard.params as any, ratio);
                        return {
                          left: g.x,
                          top: g.y,
                          width: g.w,
                          height: g.h,
                          borderRadius: g.r,
                        } as React.CSSProperties;
                      })()
                    : pipHook
                      ? ((() => {
                          // 口播窗按时间逐帧算,和卡里导出画口播窗的是同一个函数(def.pipAt)
                          const c = pipCard as { start?: number; end?: number };
                          const timed = now !== undefined && c.start !== undefined;
                          const el = timed ? now - (c.start as number) : previewEl;
                          // 效果库里卡不退场(没有 __end),口播窗也不回满屏
                          const total = timed ? Math.max(0.5, (c.end ?? 0) - (c.start as number) || 12) : 3600;
                          const speed = (animSpeed ?? 1) * (Number(pipCard!.params.speed) || 1);
                          const g = pipHook(pipCard!.params as Record<string, unknown>, ratio, el, total, timed, speed);
                          return g
                            ? { left: g.x, top: g.y, width: g.w, height: g.h, borderRadius: g.r, transition: "none", ...(g.rot ? { transform: `rotate(${g.rot}deg)` } : {}), ...(g.clip ? { clipPath: g.clip } : {}),
                                ...(g.opacity !== undefined ? { opacity: g.opacity } : {}),
                                ...(g.mask ? { maskImage: g.mask, WebkitMaskImage: g.mask } : {}),
                                objectPosition: g.pos ?? g.focus, ...(g.view ? { objectViewBox: g.view } : {}), ...(g.under ? { zIndex: 0 } : {}) }
                            : { opacity: 0, transition: "none" };
                        })() as React.CSSProperties)
                      : (pipStyle as React.CSSProperties | undefined)
                : {
                    // 小头像刚收走时人像直接回原位,不走位移缓动(导出里底下那层本来就没动)
                    ...(pipLeftRecently ? { transition: "none" } : {}),
                    transform: `scale(${videoScale ?? 1})`,
                    ...vfullStyle,
                  }
            }
            autoPlay={libraryVideoPlaying}
            loop={!overlayMode}
            muted={videoMuted ?? false}
            playsInline
            onLoadedMetadata={(e) =>
              onVideoMeta?.((e.target as HTMLVideoElement).duration || 0)
            }
            onError={(e) => {
              const el = e.target as HTMLVideoElement;
              const err = el.error;
              // 错误码 4 有两种截然不同的原因,却长得一模一样:一是编码真的放不了,
              // 二是文件根本没读全 —— 大视频写盘要时间,上传还没落完就点播放就会撞上。
              // 以前一律赖 H.265,客户就跑去重导一遍格式,白折腾。
              // 拿浏览器自己的解码能力来分辨:它连 H.265 都放得了,那锅就不在编码上。
              const hevcOk =
                el.canPlayType('video/mp4; codecs="hvc1.1.6.L93.B0"') !== "" &&
                el.canPlayType('video/mp4; codecs="hvc1.2.4.L120.B0"') !== "";
              const msg =
                err?.code !== 4
                  ? `视频加载失败(错误码 ${err?.code ?? "?"})`
                  : hevcOk
                    ? "这个视频读不出来。多半是还没传完就点了播放 —— 大文件写盘要几十秒。等一会儿刷新页面重新选一次;要是刷新后还这样,换个视频试试。"
                    : "浏览器不支持这个视频的编码(常见于 H.265/HEVC)。用剪映导出时选 H.264,或换 Chrome 试试。";
              alert(`❌ ${msg}`);
            }}
          />
        )}

        {/* 全让小窗的四角把手:只在编辑台画,导出页不走 Canvas */}
        {videoUrl && vfullDraggable && vfull &&
          (["nw", "ne", "sw", "se"] as const).map((k) => (
            <div
              key={k}
              className={`vfull-grip vfull-grip--${k}`}
              style={{
                left: (camBox ?? vfull).x + (k.includes("e") ? (camBox ?? vfull).w : 0),
                top: (camBox ?? vfull).y + (k.includes("s") ? (camBox ?? vfull).h : 0),
                // 画布常被缩到 0.2 倍左右:把手按屏幕上约 16px 算,缩多小都抓得住
                ["--grip" as string]: `${Math.max(36, 16 / scale)}px`,
              }}
              onPointerDown={(e) => startVfullDrag(e, k)}
            />
          ))}

        {/* 没有真实视频时的人物占位:提醒别把卡放到脸上 */}
        {showPerson && !videoUrl && (
          <div
            className={`person${vTierCls ? ` ${vTierCls}` : ""}`}
          >
            <div className="person-body" />
            <span className="person-tag">人物占位 · 不会导出</span>
          </div>
        )}

        {/* 参考线:安全区边界 */}
        {showGuides && (
          <>
            <div className="guide guide-safe" />
            <div className="guide guide-slot guide-slot-left" />
            <div className="guide guide-slot guide-slot-right" />
          </>
        )}
        {/* 竖版参考线:仿真的抖音播放页 UI(顶部标签栏、右侧互动栏、底部文案+tab 栏),
            叠在画面上看卡会不会被盖住。横版那套 SAFE/左右槽在 1080 宽下是负宽度,
            竖版用 CSS 藏掉。几何全是 CSS 变量,数值和量法见 App.css。
            文案/数字全是占位,只是编辑台参考,不进导出。 */}
        {showGuides && ratio === "v" && (
          <div className="dy" aria-hidden>
            <div className="dy-tabs">
              <span className="dy-menu">☰</span>
              <span>直播</span><span>团购</span><span>同城</span><span>关注</span><span>商城</span>
              <span className="is-on">推荐</span>
              <svg className="dy-search" viewBox="0 0 24 24"><circle cx="10.5" cy="10.5" r="7" fill="none" stroke="currentColor" strokeWidth="2.4"/><path d="M16 16l5 5" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round"/></svg>
            </div>
            <div className="dy-side">
              <div className="dy-avatar"><span>O<em>/</em>S</span><i>+</i></div>
              <div className="dy-act">
                <svg viewBox="0 0 24 24"><path d="M12 21s-7.5-4.6-9.6-9.2C.9 8.4 3 4.5 6.6 4.5c2 0 3.6 1.1 4.4 2.5.8-1.4 2.4-2.5 4.4-2.5 3.6 0 5.7 3.9 4.2 7.3C19.5 16.4 12 21 12 21z"/></svg>
                <b>8.8万</b>
              </div>
              <div className="dy-act">
                <svg viewBox="0 0 24 24"><path d="M12 3C6.5 3 2 6.7 2 11.2c0 2.4 1.3 4.5 3.4 6L4.6 21l4.3-2.2c1 .2 2 .4 3.1.4 5.5 0 10-3.7 10-8.2S17.5 3 12 3z"/><circle cx="8" cy="11.3" r="1.3" fill="#111"/><circle cx="12" cy="11.3" r="1.3" fill="#111"/><circle cx="16" cy="11.3" r="1.3" fill="#111"/></svg>
                <b>8888</b>
              </div>
              <div className="dy-act">
                <svg viewBox="0 0 24 24"><path d="M12 2.5l2.9 6.2 6.8.8-5 4.7 1.3 6.8L12 17.7 6 21l1.3-6.8-5-4.7 6.8-.8z"/></svg>
                <b>8888</b>
              </div>
              <div className="dy-act">
                <svg viewBox="0 0 24 24"><path d="M13.5 4v4.2C6.8 8.6 3.5 12.6 2.5 19c2.4-4 5.9-5.6 11-5.6V17.6l8-6.8z"/></svg>
                <b>8888</b>
              </div>
              <div className="dy-disc"><span>O<em>/</em>S</span></div>
            </div>
            <div className="dy-bottom">
              <div className="dy-name">@你的账号名</div>
              <div className="dy-cap">这里是这条视频的文案,一般写两到三行,后面跟话题 #口播 #知识分享 #AI</div>
              <div className="dy-album">≣ 合集 · 本期系列 <span>›</span></div>
              <div className="dy-prog"><i /></div>
              <div className="dy-tabbar" />
            </div>
          </div>
        )}

        {/* 拖拽对齐辅助线:吸附命中时出现(左列脊柱/中线/其他卡的边和中心) */}
        {guides.v.map((x, i) => (
          <div key={`agv-${i}`} className="align-guide align-guide-v" style={{ left: x }} />
        ))}
        {guides.h.map((y, i) => (
          <div key={`agh-${i}`} className="align-guide align-guide-h" style={{ top: y }} />
        ))}

        {/* 时间轴模式:渲染当前时间点的所有卡片(同 seg 的进左列自动顺排容器) */}
        {overlayMode
          ? (() => {
              // 放进分屏框:卡片设了 inSlot,就跟着这张在场版式卡的框走
              const layoutShot = activeLayoutShot(overlayCards, now);
              const renderOne = (card: OverlayCard) => {
                const def = EFFECTS.find((e) => e.id === card.kind);
                if (!def) return null;
                const C = def.Component;
                const cardSide = (card.params.side as string) ?? "left";
                // __t/__start/__end:时间感知卡据此高亮当前章、切字幕行、卡内翻页
                const cardParams: Record<string, unknown> = {
                  ...card.params,
                  __t: now,
                  __globalTextColor: inkColor,
                  __globalTextColorRev: inkColorRev,
                  __previewAudio: false,
                  __playing: playing && !videoMuted,
                  __start: card.start,
                  __end: card.end,
                  __minimalMode: minimalMode === true,
                };
                // demo-tour 口播圆窗:预览时没填 camSrc 就用导入的口播视频(与导出的全局口播注入对齐)
                if (card.kind === "demo-tour" && videoUrl && !cardParams.camSrc)
                  cardParams.camSrc = videoUrl;
                // 退场淡出:卡片走到 end 就被卸掉,先在这最后一小段把它淡走
                const outro = now === undefined ? 1 : outroFade(now, card);
                return (
                  <CardShell
                    key={`${card.id}:${seekToken}`}
                    cardId={card.id}
                    start={card.start}
                    elapsedMs={now === undefined ? undefined : Math.max(0, now - card.start) * 1000}
                    playing={playing}
                    effect={def}
                    captionSizing={card.kind === "caption-track" || isCaptionCardKind(card.kind)}
                    params={card.params}
                    stageScale={scale}
                    fxScale={fxScale}
                    animSpeed={animSpeed ?? 1}
                    inkColor={inkColor}
                    inkColorRev={inkColorRev}
                    past={(Number(card.params.dimAt) || 0) > 0 && (now ?? 0) >= Number(card.params.dimAt)}
                    outro={outro < 1 ? outro : undefined}
                    onNudge={onNudge}
                    onPick={onPickCard}
                    snapCtx={snapCtx}
                    vTier={effectiveTier(card.params as Record<string, unknown>)}
                  >
                    <LayoutSlotHost params={card.params} shot={layoutShot} t={now} start={card.start}>
                    {def.selfPosition ? (
                      <C
                        params={cardParams}
                        playToken={1}
                        onParamChange={onNudge ? (key, value) => onNudge(card.id, { [key]: value }) : undefined}
                      />
                    ) : (
                      <div className={`slot slot-${cardSide}`}>
                        <C
                          params={cardParams}
                          playToken={1}
                          onParamChange={onNudge ? (key, value) => onNudge(card.id, { [key]: value }) : undefined}
                        />
                      </div>
                    )}
                    </LayoutSlotHost>
                  </CardShell>
                );
              };
              // 分组:同 seg 的卡进一个竖排容器;容器位置 = 段头(首成员)的 offset,拖段头即拖整段
              const out: ReactNode[] = [];
              const seen = new Set<string>();
              const ordered = backdropFirst(overlayCards);
              for (const card of ordered) {
                if (!card.seg) {
                  out.push(renderOne(card));
                  continue;
                }
                if (seen.has(card.seg)) continue;
                seen.add(card.seg);
                const members = ordered.filter((c) => c.seg === card.seg);
                const head = members[0];
                out.push(
                  <div
                    key={`seg-${card.seg}`}
                    className="seg-stack"
                    style={{
                      transform: `translate(${Number(head.params.offsetX) || 0}px, ${Number(head.params.offsetY) || 0}px)`,
                    }}
                  >
                    {members.map(renderOne)}
                  </div>,
                );
              }
              return out;
            })()
          : /* 单特效预览:HUD 族自锚定;极简族落进左右槽 */
            (() => {
              // demo-tour 口播圆窗:预览时没填 camSrc 就用导入的口播视频(与导出的全局口播注入对齐)
              const previewParams =
                effect.id === "demo-tour" && videoUrl && !(params as Record<string, unknown>).camSrc
                  ? { ...params, camSrc: videoUrl }
                  : params;
              return (
                <CardShell
                  key={playToken}
                  cardId={null}
                  playing={playing}
                  effect={effect}
                  captionSizing={effect.id === "caption-track" || isCaptionCardKind(effect.id)}
                  params={params}
                  stageScale={scale}
                  fxScale={fxScale}
                  animSpeed={animSpeed ?? 1}
                  inkColor={inkColor}
                  inkColorRev={inkColorRev}
                  onNudge={onNudge}
                  snapCtx={snapCtx}
                  vTier={effectiveTier(params as Record<string, unknown>)}
                >
                  {effect.selfPosition ? (
                    <Effect
                      params={{...previewParams, __globalTextColor: inkColor, __globalTextColorRev: inkColorRev, __previewAudio: false, __playing: playing, __minimalMode: minimalMode === true}}
                      playToken={playToken}
                      onParamChange={onNudge ? (key, value) => onNudge(null, { [key]: value }) : undefined}
                    />
                  ) : (
                    <div className={`slot slot-${side}`}>
                      <Effect
                        params={{...previewParams, __globalTextColor: inkColor, __globalTextColorRev: inkColorRev, __previewAudio: false, __playing: playing, __minimalMode: minimalMode === true}}
                        playToken={playToken}
                        onParamChange={onNudge ? (key, value) => onNudge(null, { [key]: value }) : undefined}
                      />
                    </div>
                  )}
                </CardShell>
              );
            })()}
      </div>
      {!videoUrl && overlayMode && (
        <div className="canvas-video-hint">
          <span>当前人物只是位置示意，不会出现在导出文件中。</span>
          <button type="button" onClick={onImportVideo}>导入视频预览</button>
        </div>
      )}
    </div>
    </EmphContext.Provider>
    </BreathContext.Provider>
    </MotionStyleContext.Provider>
    </StageRatioContext.Provider>
  );
}
