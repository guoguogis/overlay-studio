import { MotionStyleContext } from "./effects/styles/context";
import { BreathContext } from "./effects/styles/breath";
import { EmphContext } from "./effects/styles/emph";
import { setDocStyleKits } from "./overlay/docStyleKits";
import { motionStyleVars } from "./effects/styles/catalog";
import "./effects/styles/motionStyles.css";
import {ProjectFonts} from './components/ProjectFonts';
import { storedVideoFrame } from "./storedVideoFrame";
import { inkVars } from "./effects/hud/accent";
import { hasPageLayout, pageLayoutVars } from "./effects/hud/pageLayout";
import { localTextColor } from "./overlay/localTextColor";
import { useEffect, useState } from "react";
import { flushSync } from "react-dom";
import "./fonts"; // 自定义字体注册:导出端也要有 @font-face,成片字体才和预览一致
import { EFFECTS } from "./effects/registry";
import { FxSpeedScope } from "./effects/FxSpeedScope";
import { SmallTextScope } from "./effects/smallText";
import { cameraSource } from "./effects/cameraSource";
import { backdropFirst, outroFade, parseOverlay, type OverlayDoc } from "./overlay/types";
import { visibleCards } from "./overlay/project";
import { withStyleDoc } from "./effects/styleSets";
import { StageRatioContext, effectiveTier, heaviestTier, isFullFrame, stageSize, vtierCamGeom, vtierBgAt, vtierWindows, type StageRatio } from "./stage";
import { FxVideo } from "./effects/hud/MediaImg";
import { TIER } from "./tierFlags";
import "./effects/hud/hud.css";
import "./effects/hud/zongyi/style.css";
import "./effects/hud/fin/style.css";
import "./effects/hud/pro/style.css";
import "./effects/hud/scrap/style.css";
import "./effects/hud/narrative/index.css";
import "./effects/hud/motionStyles.css";
import "./effects/doodle/doodle.css";
import "./effects/packs/packs.css";
import "./effects/packs/extended.css";
import "./effects/packs/showtime.css";
import "./effects/packs/semantic.css";
import "./effects/packs/minimal.css";
import "./App.css";
import { withLayoutChain } from "./effects/hud/layoutGeom";
import { withCamChain } from "./effects/hud/camGeom";
import { LayoutSlotHost, activeLayoutShot } from "./effects/hud/LayoutSlotHost";

/**
 * 导出专用视图(?export=1)
 * 通常只渲染透明动效；运镜时段额外烤入口播视频与背景，让导入剪映后的构图与工作台一致。
 * 两种模式:
 *  - single:单个特效(&effect=<id>&p=<json>)
 *  - timeline:整条时间轴(&mode=timeline&doc=<overlay json>),卡片按 start/end 出现
 * 动效在导出脚本调用 window.__startExport() 后才开始,
 * 无头浏览器用「虚拟时间」从 t=0 逐帧精确推进。
 */

function renderCard(
  card: {
    id: string;
    kind: string;
    start?: number;
    end?: number;
    params: Record<string, unknown>;
  },
  fxScale: number,
  jobSpeed: number,
  t?: number,
  cam?: string,
  minimalMode?: boolean,
  globalColor?: string,
  globalRevision?: number,
  layoutShot?: { kind: string; start?: number; end?: number; params: Record<string, unknown> },
) {
  const def = EFFECTS.find((e) => e.id === card.kind);
  if (!def) return null;
  const C = def.Component;
  const side = (card.params.side as string) ?? "left";
  // __start:让卡内视频(screen-demo 录屏)知道自己相对整条时间轴的起点
  // __t/__end:让时间感知卡(章节条/字幕层)拿到时间轴当前秒和自己的终点
  const params: Record<string, unknown> = {
    ...card.params,
    __start: card.start ?? 0,
    __t: t,
    __globalTextColor: globalColor,
    __globalTextColorRev: globalRevision,
    __end: card.end,
    __minimalMode: minimalMode === true,
  };
  // 运镜卡的口播:单卡没传就用全局口播(doc.cam),按时间轴自动对位
  const camera = cameraSource(def, card.params, cam);
  if (camera) params.camSrc = camera;
  // 每卡缩放/倍速 × 全局值,和 Studio 预览一致
  const scale = fxScale * (Number(card.params.scale) || 1);
  const speed = jobSpeed * (Number(card.params.speed) || 1);
  // 讲过变浅:时间轴过了 dimAt 秒后整卡压暗让位(仍在场,不退场)
  const dimAt = Number(card.params.dimAt) || 0;
  const past = dimAt > 0 && t !== undefined && t >= dimAt;
  // 退场淡出:卡片走到 end 就被卸掉,先在这最后一小段把它淡走(与 Studio 预览一致)
  const outro =
    t === undefined || card.end === undefined
      ? 1
      : outroFade(t, { start: card.start ?? 0, end: card.end, kind: card.kind, params: card.params });
  return (
    <div
      key={card.id}
      style={{
        display: "contents",
        ...pageLayoutVars(card.params),
        ["--hud-scale" as string]: scale,
        ["--fx-outro" as string]: outro < 1 ? outro : undefined,
        ...inkVars(localTextColor(card.params, def.defaults as Record<string, unknown>, globalColor, globalRevision)),
      }}
      /* 逐卡主题:与 Studio 预览一致 */
      data-card-theme={(card.params.theme as string) || undefined}
      data-card-id={card.id}
      data-page-layout={hasPageLayout(card.params) ? "1" : undefined}
      data-card-centered={card.params.centerOnStage === true ? "1" : undefined}
      data-shadow={(card.params.shadow as string) || undefined}
      data-past={past ? "1" : undefined}
      data-outro={outro < 1 ? "1" : undefined}
      data-dim-mode={(card.params.dimMode as string) || undefined}
      /* 竖版让位档(这一张卡自己的档,别和 .stage 上的 data-vtier 混——那个是同屏最重档)。
         与 Canvas 预览一致,hud.css 靠它给 half 档的卡改锚点 */
      data-card-vtier={effectiveTier(card.params as Record<string, unknown>)}
    >
      <SmallTextScope effect={def} params={card.params}>
        <FxSpeedScope speed={speed}>
          <LayoutSlotHost params={card.params} shot={layoutShot} t={t} start={card.start}>
          {def.selfPosition ? (
            <C params={params} playToken={1} />
          ) : (
            <div className={`slot slot-${side}`}>
              <C params={params} playToken={1} />
            </div>
          )}
          </LayoutSlotHost>
        </FxSpeedScope>
      </SmallTextScope>
    </div>
  );
}

const stageStyle = (scale: number, ratio: StageRatio) => {
  const { w, h } = stageSize(ratio);
  return {
    position: "fixed",
    left: 0,
    top: 0,
    width: w,
    height: h,
    ["--hud-scale" as string]: scale,
  } as React.CSSProperties;
};

/** 整条时间轴导出:虚拟时钟推进,卡片按时间窗挂载/卸载 */
function TimelineExport({ doc, scale, speed }: { doc: OverlayDoc; scale: number; speed: number }) {
  setDocStyleKits(doc.styleKits);
  const [t, setT] = useState(-1);

  useEffect(() => {
    (window as unknown as { __startExport: () => void }).__startExport = () => {
      const t0 = performance.now();
      let raf0: number | null = null;
      const tick = (rafTs: number) => {
        const p = performance.now();
        // 实测 CSS 动画钟(rAF 时间戳)相对虚拟时钟的快慢,写进 __fxClockRate,
        // 各卡的 FxSpeedScope 每帧用它校正 CSS 动画/过渡的 playbackRate
        if (raf0 === null) raf0 = rafTs;
        else if (rafTs - raf0 > 50) {
          const r = (p - t0) / (rafTs - raf0);
          if (Number.isFinite(r) && r > 0.01 && r < 100)
            (window as unknown as { __fxClockRate?: number }).__fxClockRate = r;
        }
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
      setT(0);
    };
    // 时间轴时间由导出脚本每帧显式下发:页面时钟(performance.now)在帧图
    // 加载时会被 Chrome 的虚拟时间偷偷快进(实测约 +10ms/帧),不可信——
    // 用它推 t 会让视频段之后的所有卡片提前进场
    (window as unknown as { __setExportT?: (sec: number) => void }).__setExportT = (sec) => {
      // 卡内计时钩子的权威时钟(见 useAnimation.clockNow)
      (window as unknown as { __fxExportMs?: number }).__fxExportMs = sec * 1000;
      if ((window as unknown as { __DIRECT_FRAME?: boolean }).__DIRECT_FRAME) flushSync(() => setT(sec));
      else setT(sec);
    };
  }, []);

  setDocStyleKits(doc.styleKits);
  // 提前 0.05s 挂载:进场动画等 2 帧才触发,让"可见的出现"卡在 start 上(与 Studio 预览一致)
  // focus-card → pip-shrink 运镜接力同样先串起来(withCamChain,和编辑台一致)
  const active = backdropFirst(
    t < 0
      ? []
      : withStyleDoc(withCamChain(withLayoutChain(
          visibleCards(doc),
          t,
        ), doc.ratio === "v" || doc.ratio === "4:3" ? doc.ratio : "h", doc.emph), doc.ratio === "v" || doc.ratio === "4:3" ? doc.ratio : "h", t).filter((c) => t >= c.start - 0.05 && t < c.end),
  );
  // 放进分屏框:设了 inSlot 的卡跟着在场版式卡的框走(与 Canvas 预览一致)
  const layoutShot = activeLayoutShot(active, t);
  // 同 seg 的卡进左列自动顺排容器(与 Canvas 预览一致);容器位置 = 段头(首成员)offset
  const rendered: React.ReactNode[] = [];
  const seen = new Set<string>();
  for (const c of active) {
    if (!c.seg) {
      rendered.push(renderCard(c, scale, speed, t, doc.cam, doc.minimalMode, doc.inkColor, doc.inkColorRev, layoutShot));
      continue;
    }
    if (seen.has(c.seg)) continue;
    seen.add(c.seg);
    const members = active.filter((m) => m.seg === c.seg);
    const head = members[0];
    rendered.push(
      <div
        key={`seg-${c.seg}`}
        className="seg-stack"
        style={{
          transform: `translate(${Number(head.params.offsetX) || 0}px, ${Number(head.params.offsetY) || 0}px)`,
        }}
      >
        {members.map((m) => renderCard(m, scale, speed, t, doc.cam, doc.minimalMode, doc.inkColor, doc.inkColorRev, layoutShot))}
      </div>,
    );
  }
  // 和编辑台同一道闸:分层关掉竖版时,编排里写着 ratio:"v" 也按横版导
  const ratio: StageRatio = ((TIER.verticalRatio && doc.ratio === "v") || (TIER.ratioFourThree && doc.ratio === "4:3")) ? doc.ratio : "h";
  // 竖版让位烤进成片:人沉到下半屏 / 缩成小窗的时段,画一层底把原片盖住,再把口播按时间轴
  // 对齐画进人像框。人像框和编辑台预览是同一个函数算的,同一时刻位置一致。
  // 运镜卡在场时它们自己烤人像,这里让路,免得出现两个人。
  const camCardOn = active.some((c) => !!cameraSource(EFFECTS.find((e) => e.id === c.kind), c.params, doc.cam));
  const camBox = ratio === "v" && doc.cam && t >= 0 && !camCardOn ? vtierCamGeom(doc.cards, t) : null;
  const vtierBg = camBox ? vtierBgAt(doc.cards, t, doc.vtierBg) : undefined;
  const vtierLayer =
    camBox && doc.cam && !isFullFrame(camBox) ? (
      <>
        {vtierBg?.startsWith("/") ? (
          // 用 img(而不是 CSS 背景图):导出脚本截图前会等 data-fx-artwork 的图片加载完
          <img key="vtier-bg" data-fx-artwork src={vtierBg} alt="" style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover" }} />
        ) : vtierBg !== "transparent" && (
          <div key="vtier-bg" style={{ position: "absolute", inset: 0, background: vtierBg || "var(--bg-canvas, #0b0b0d)" }} />
        )}
        <FxVideo
          key="vtier-cam"
          src={doc.cam}
          tStart={0}
          style={{
            position: "absolute",
            left: camBox.x,
            top: camBox.y,
            width: camBox.w,
            height: camBox.h,
            borderRadius: camBox.r,
            objectFit: "cover",
            // 全让的小窗压在特效之上(和编辑台 .is-vfull 的 z-index 一致);半让垫在卡片下面
            zIndex: heaviestTier(active.map((c) => effectiveTier(c.params))) === "full" ? 5 : undefined,
          }}
        />
      </>
    ) : null;
  return (
    <StageRatioContext.Provider value={ratio}>
    <MotionStyleContext.Provider value={doc.style}>
    <BreathContext.Provider value={doc.breath === true}>
    <EmphContext.Provider value={doc.emph}>
      <ProjectFonts assets={doc.fontAssets}/>
      <div
        className={`stage is-hud is-export${doc.glow ? "" : " no-glow"}${doc.solid ? " is-solid" : ""}`}
        data-export-empty={active.length === 0 ? "true" : undefined}
        data-export-time={t}
        data-theme={doc.theme ?? "dark"}
        data-skin={doc.skin || undefined}
        data-style={doc.style === "cyberpunk" ? undefined : doc.style || undefined}
        data-canvas-transparent={doc.canvasTransparent ? "1" : undefined}
        data-minimal-mode={doc.minimalMode ? "1" : undefined}
        data-ratio={ratio === "h" ? undefined : ratio}
        style={{
          ...stageStyle(scale, ratio),
          ...(doc.font ? { ["--hud-font" as string]: `"${doc.font}"` } : {}),
          ...(doc.sideColor ? { ["--hud-side" as string]: doc.sideColor } : {}),
          ...motionStyleVars(doc.style),
          ...inkVars(doc.inkColor),
        }}
      >
        {vtierLayer}
        {rendered}
      </div>
    </EmphContext.Provider>
    </BreathContext.Provider>
    </MotionStyleContext.Provider>
    </StageRatioContext.Provider>
  );
}

/** 单特效导出 */
function SingleExport({
  effectId,
  params,
  speed,
  ratio = "h",
}: {
  effectId: string;
  params: Record<string, unknown>;
  speed: number;
  ratio?: StageRatio;
}) {
  const [go, setGo] = useState(false);
  const [frameTime, setFrameTime] = useState(0);
  const [, setFrame] = useState(0);
  useEffect(() => {
    // 单卡导出同样接收每帧时间。除了写时钟,还要 setState 触发重渲染 ——
    // 卡内钩子在渲染期读时钟,没有重渲染就不会取到新时间(timeline 分支由 setT 负责)。
    (window as unknown as { __setExportT?: (sec: number) => void }).__setExportT = (sec) => {
      (window as unknown as { __fxExportMs?: number }).__fxExportMs = sec * 1000;
      setFrameTime(sec);
      setFrame((n) => n + 1);
    };
    (window as unknown as { __startExport: () => void }).__startExport = () => {
      setGo(true);
      // 单卡导出同样实测 CSS 动画钟校正系数(见 TimelineExport 注释)
      const t0 = performance.now();
      let raf0: number | null = null;
      const tick = (rafTs: number) => {
        if (raf0 === null) raf0 = rafTs;
        else if (rafTs - raf0 > 50) {
          const r = (performance.now() - t0) / (rafTs - raf0);
          if (Number.isFinite(r) && r > 0.01 && r < 100)
            (window as unknown as { __fxClockRate?: number }).__fxClockRate = r;
        }
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    };
  }, []);
  const def = EFFECTS.find((e) => e.id === effectId);
  if (!def) return <div style={{ color: "red" }}>unknown effect: {effectId}</div>;
  // defaults 打底:Studio 导出总是传全量参数,但自检脚本/外部调用可能只给 effectId,
  // 缺字段会渲染成空画面。合并后行为与 Studio 完全一致(全量传入时 merged === params)。
  const merged = { ...(def.defaults as Record<string, unknown>), ...params };
  return (
    <StageRatioContext.Provider value={ratio}>
    <MotionStyleContext.Provider value={merged.__style as string | undefined}>
      <div
        className="stage is-hud is-export no-glow"
        data-theme={(merged.theme as string) ?? "dark"}
        data-style={((merged.__style ?? merged.__docStyle) as string) === "cyberpunk" ? undefined : ((merged.__style ?? merged.__docStyle) as string) || undefined}
        data-minimal-mode={merged.__minimalMode === true ? "1" : undefined}
        data-ratio={ratio === "h" ? undefined : ratio}
        style={{ ...stageStyle((merged.__scale as number) ?? 1, ratio), ...motionStyleVars((merged.__style ?? merged.__docStyle) as string) }}
      >
        {go &&
          renderCard(
            { id: "single", kind: effectId, params: merged },
            (merged.__scale as number) ?? 1,
            speed,
            frameTime,
            undefined,
            merged.__minimalMode === true,
          )}
      </div>
    </MotionStyleContext.Provider>
    </StageRatioContext.Provider>
  );
}

/**
 * 抽帧缓存目录（清单里的 dir 形如 /_fxframes/<key>）在子路径部署时要带部署前缀，
 * 否则导出页会把图片请求打到站点根，图片永远 complete=false，导出卡在「本帧视频图片未就绪」。
 */
const FX_BASE = (import.meta.env.BASE_URL || "/").replace(/\/+$/, "");

export function ExportView() {
  const q = new URLSearchParams(location.search);
  useEffect(() => {
    document.documentElement.classList.add("export-mode");
    // 导出脚本每帧调用:把卡内视频画面对位到该帧时刻。
    // 虚拟时钟下 Chrome 媒体管线完全冻结(<video> 加载/seek 永远不完成),
    // 所以导出脚本先用 ffmpeg 把视频预抽成 JPEG 帧序列(清单注入 __VID_FRAMES),
    // 这里只换 img.src——普通图片加载在真实时间里照常落地,不受虚拟时钟影响
    (window as any).__seekVideos = (t: number) => {
      const man = ((window as any).__VID_FRAMES ?? {}) as Record<
        string,
        { dir: string; fps: number; count: number; dur: number; ranges?: { start: number; end: number; offset: number }[] }
      >;
      document.querySelectorAll<HTMLImageElement>("img[data-fx-vidimg]").forEach((im) => {
        const m = man[im.getAttribute("data-fx-src") ?? ""];
        if (!m || !m.count) return;
        const shift = (window as any).__CAM_SHIFT as { sec: number; srcs: string[] } | undefined;
        const start = parseFloat(im.getAttribute("data-t-start") || "0") - (shift?.srcs.includes(im.getAttribute("data-fx-src") ?? "") ? shift.sec : 0);
        // 倍速:窗口过了 1 秒,素材要往前走 rate 秒
        const rate = parseFloat(im.getAttribute("data-fx-rate") || "1") || 1;
        let target = Math.max(0, (t - start) * rate);
        // 循环短素材(证据小窗):按素材时长取模,播完从头再来
        const clip=Number(im.dataset.fxClip)||0;
        const end=Math.min(m.dur,Number(im.dataset.fxEnd)||m.dur);
        if (im.dataset.fxLoop && end>clip && target>=end) target=clip+(target-clip)%(end-clip);
        else if(end>clip)target=Math.min(target,end-.001);
        const idx = Math.min(m.count - 1, Math.floor(target * m.fps));
        const want = `${FX_BASE}${m.dir}/f_${String(storedVideoFrame(idx, m.ranges) + 1).padStart(5, "0")}.jpg`;
        if (im.getAttribute("src") !== want) im.setAttribute("src", want);
      });
    };
    // 换 src 后图片需要几毫秒真实时间落地:导出脚本轮询到 0 再截图
    (window as any).__pendingVidFrames = () =>
      Array.from(document.querySelectorAll<HTMLImageElement>("img[data-fx-vidimg], img[data-fx-artwork]")).filter(
        (im) => im.getAttribute("src") && (!im.complete || !im.naturalWidth),
      ).length;
  }, []);

  const speed = Number(q.get("spd") ?? 1) || 1;
  if (q.get("mode") === "timeline") {
    // 编排优先读导出脚本注入的 __EXPORT_DOC(整份编排走 URL 会超长 → HTTP 431);
    // URL 的 ?doc= 仅作短编排/手工调试的兜底
    const injected = (window as unknown as { __EXPORT_DOC?: string }).__EXPORT_DOC;
    const { doc, error, dropped } = parseOverlay(injected ?? q.get("doc") ?? "{}");
    // 挂到 window 上,导出脚本马上能读到原因,不用等超时
    (window as unknown as { __EXPORT_ERROR?: string }).__EXPORT_ERROR = error ? String(error) : undefined;
    (window as unknown as { __EXPORT_DROPPED?: unknown }).__EXPORT_DROPPED = dropped;
    if (error || !doc) return <div style={{ color: "red" }}>{error}</div>;
    // 烤入人物的卡:这几段导出后在剪映里要盖掉原始口播轨,否则会看到两层人。
    // 判断依据是卡有没有 camSrc 控件(不写死卡名,以后新加的卡自动算进来)。
    // 时间段挂到 window,导出脚本读了在成品旁边生成一份「合成说明」——
    // 用户打开 exports/output/ 拿 MOV 的那一刻,正好是他要去剪映的前一秒。
    (window as unknown as { __CAM_SEGMENTS?: unknown }).__CAM_SEGMENTS = doc.cards
      .filter((c) => {
        const def = EFFECTS.find((e) => e.id === c.kind);
        return !!cameraSource(def, c.params, doc.cam);
      })
      .map((c) => ({ kind: c.kind, start: c.start, end: c.end }));
    // 只导出单张卡:卡挪到了 0 秒,口播画面(全局口播 + 卡自己的 camSrc)往后对 camShift 秒
    if (doc.camShift)
      (window as unknown as { __CAM_SHIFT?: unknown }).__CAM_SHIFT = {
        sec: doc.camShift,
        srcs: [doc.cam, ...doc.cards.map((c) => cameraSource(EFFECTS.find((e) => e.id === c.kind), c.params, doc.cam))].filter(Boolean),
      };
    // 竖版让位的时段同样烤进了人像,合成说明里一起列出来
    if (TIER.verticalRatio && doc.ratio === "v" && doc.cam)
      (window as unknown as { __CAM_SEGMENTS: unknown[] }).__CAM_SEGMENTS.push(
        ...vtierWindows(doc.cards).map((w) => ({ kind: "竖版让位", ...w })),
      );
    return <TimelineExport doc={doc} scale={Number(q.get("fx") ?? 1)} speed={speed} />;
  }
  return (
    <SingleExport
      effectId={q.get("effect") ?? ""}
      params={JSON.parse(q.get("p") ?? "{}")}
      speed={speed}
      ratio={((TIER.verticalRatio && q.get("ratio") === "v") || (TIER.ratioFourThree && q.get("ratio") === "4:3")) ? (q.get("ratio") as StageRatio) : "h"}
    />
  );
}
