import { apiUrl } from "../apiBase";
import { TIER } from "../tierFlags";
import { VERSION_LABEL, VERSION_TITLE } from "../version";
import { PROMO_URL } from "../promo";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ACCENT_OPTIONS, ACCENT_SWATCH, SKIN_OPTIONS } from "../effects/hud/accent";
import { CUSTOM_FONTS } from "../fonts";
import { ExportOptions } from "./ExportOptions";
import { EFFECT_GROUPS } from "../effects/registry";
import type { StyleRecipe } from "../effects/styleRecipe";

export type StudioTab = "edit" | "library";

// 外壳外观 = 两根正交的轴,可任意组合:
//   风格(form)  = 形状骨架,规则在 App.css 的「风格骨架」一节
//   配色(palette) = 颜色取值表,在 index.css
// 都用 "" 表示默认,和之前的皮肤 id 一个套路。
// mate = 这个风格的「原配」配色:换风格时会自动带上,除非你已经自己挑过配色
export const FORMS = [
  { id: "", name: "编辑部", hint: "直角 · 细线分区 · 按钮组熔接", mate: "" },
  { id: "ios", name: "iOS", hint: "圆角填充 · 分段控件 · 胶囊开关", mate: "blue-light" },
  // 名字点明继承关系:玻璃不是第三种骨架,是 iOS 控件语言 + 药丸圆角 + 毛玻璃材质
  { id: "glass", name: "iOS·玻璃", hint: "iOS 骨架 + 药丸圆角 + 毛玻璃 + 墙纸随配色", mate: "frost" },
  { id: "float", name: "浮岛", hint: "面板被间隙隔开 · 18px 大圆角 · iOS 控件语言", mate: "void" },
  { id: "brutal", name: "粗野主义", hint: "3px 粗边 · 硬投影 · 按下位移", mate: "light" },
  { id: "tui", name: "终端 TUI", hint: "等宽字 · 方括号按钮 · 全直角", mate: "hud" },
  { id: "material", name: "Material(谷歌)", hint: "M3 · 全圆角按钮 · 色调容器 · 控件大一档", mate: "md-violet" },
  { id: "quiet", name: "无界极简", hint: "无边框无填充 · 只靠间距和字重", mate: "forest" },
];

export const PALETTES = [
  { id: "", name: "瑞士·暗" },
  { id: "light", name: "瑞士·亮" },
  { id: "clay", name: "象牙陶土" },
  { id: "hud", name: "终端荧光" },
  { id: "pro", name: "经典灰蓝" },
  { id: "sketch", name: "线框手账" },
  { id: "frost", name: "冷灰白" },
  { id: "desert", name: "荒漠" },
  { id: "forest", name: "雾林" },
  { id: "blue-light", name: "系统蓝·浅" },
  { id: "blue-dark", name: "系统蓝·暗" },
  { id: "void", name: "深空紫" },
  { id: "md-violet", name: "Material 紫" },
];

/* 旧的单轴皮肤 id → 两轴取值。localStorage 里存的是老值时迁移一次。
   ios-glass 拆开后就是「玻璃 + 系统蓝·浅」,不再需要单独一套。 */
export const LEGACY_SKIN_MAP: Record<string, { form: string; palette: string }> = {
  "": { form: "", palette: "" },
  "swiss-light": { form: "", palette: "light" },
  clay: { form: "", palette: "clay" },
  hud: { form: "", palette: "hud" },
  pro: { form: "", palette: "pro" },
  sketchbook: { form: "", palette: "sketch" },
  karelia: { form: "", palette: "forest" },
  glass: { form: "glass", palette: "frost" },
  p58: { form: "glass", palette: "desert" },
  ios: { form: "ios", palette: "blue-light" },
  "ios-dark": { form: "ios", palette: "blue-dark" },
  "ios-glass": { form: "glass", palette: "blue-light" },
};

interface TopBarProps {
  tab: StudioTab;
  onTab: (t: StudioTab) => void;
  /* 编辑台 */
  curT: number;
  duration: number;
  playing: boolean;
  selectedCardNumber: number;
  total: number;
  selectedSrtNumber: number;
  srtTotal: number;
  videoPickerRef: React.RefObject<HTMLInputElement | null>;
  muted: boolean;
  onToggleMute: () => void;
  onPlayPause: () => void;
  onReset: () => void;
  onImportJson: (file: File | null) => void;
  /** 当前编排是否已同步进 exports/当前编排.json。null = 本期还没同步过 */
  overlaySynced: boolean | null;
  /** 有编排**或**有字幕就能同步:只有字幕时正是「让 AI 排第一版」的起点 */
  canSync: boolean;
  /** 最近一次同步/取回的结果,挂在按钮提示里 */
  overlayNote: string | null;
  overlayBusy: boolean;
  onSyncOverlay: () => void;
  onPullOverlay: () => void;
  onArchiveOverlay: () => void;
  /** AI 改完了还没取回 →「取回」闪 */
  overlayAiReady: boolean;
  /** 离开窗口时还有改动没同步,每次 +1,小红点重闪 */
  overlaySyncNudge: number;
  onExportJson: () => void;
  hasSrt: boolean;
  onImportSrt: (file: File | null) => void;
  onLoadDemo: () => void;
  /* 效果库 */
  effectName: string;
  /** 自动保存状态,显示在 logo 下面 */
  saveStatus: string;
  onReplay: () => void;
  /* 通用 */
  exporting: boolean;
  hasVideo: boolean;
  /** 视频正在落盘:按钮要变灰。传一条几百 MB 的口播要几十秒,
      不变灰的话界面像是没反应,人会再点一次 —— 那一次点击正是后台崩溃的触发点 */
  videoBusy: boolean;
  onVideo: (file: File | null) => void;
  includeWebm: boolean;
  onIncludeWebm: (include: boolean) => void;
  compatibilityMode: boolean;
  onCompatibilityMode: (enabled: boolean) => void;
  fastPng: boolean;
  onFastPng: (fast: boolean) => void;
  streaming: boolean;
  onStreaming: (enabled: boolean) => void;
  parallelFrames: boolean;
  onParallelFrames: (enabled: boolean) => void;
  onExport: () => void;
  /** 效果库里单卡导出的时长(秒) */
  exportSec: number;
  onExportSec: (v: number) => void;
  /** 编辑台选中卡的时长(秒);没选卡/选的是字幕轨为 null */
  selCardSec: number | null;
  /** 编辑台:只导出选中的这一张卡 */
  onExportCard: () => void;
  globalTheme: "dark" | "light" | "transparent";
  videoScale: number;
  onVideoScale: (scale: number) => void;
  animSpeed: number;
  onAnimSpeed: (speed: number) => void;
  /** 特效整体大小:所有卡一起放大缩小,导出同步生效 */
  fxScale: number;
  onFxScale: (scale: number) => void;
  onGlobalTheme: (theme: "dark" | "light" | "transparent") => void;
  minimalMode: boolean;
  onMinimalMode: (enabled: boolean) => void;
  /** 整片配方(doc.styleKits),键是风格目录名 */
  styleKits?: Record<string, StyleRecipe>;
  /** 这片里用到的风格(目录名) */
  usedStyles: string[];
  onStyleKitAll: (style: string, recipe: StyleRecipe | undefined) => void;
  ratio: string;
  onRatio: (ratio: string) => void;
  vtierBg: string;
  onVtierBg: (bg: string) => void;
  /** 皮肤(doc.skin):一键给所有卡换配色令牌组 */
  skin: string;
  onSkin: (s: string) => void;
  /* 外壳外观:风格(形状) × 配色(颜色),两根轴各自独立 */
  form: string;
  onForm: (id: string) => void;
  palette: string;
  onPalette: (id: string) => void;
  /* 偏好设置(齿轮面板) */
  hasDoc: boolean;
  font: string;
  onFont: (f: string) => void;
  exportFps: number;
  onExportFps: (fps: number) => void;
  glow: boolean;
  onToggleGlow: () => void;
  solid: boolean;
  onToggleSolid: () => void;
  breath: boolean;
  onToggleBreath: () => void;
  emph: string;
  onEmph: (m: string) => void;
  inkColor: string;
  onInkColor: (c: string) => void;
  onUnifyAccent: (accent: string) => void;
  showGuides: boolean;
  onToggleGuides: () => void;
  showPerson: boolean;
  onTogglePerson: () => void;
  /* 嵌入模式(挂在 Juwei 工具页里):返回列表 + 工程名就地改名 */
  embed?: boolean;
  projectName?: string;
  onBack?: () => void;
  onRenameName?: (name: string) => void;
}

function usePrefsPopover() {
  const [prefsOpen, setPrefsOpen] = useState(false);
  // 面板用 fixed 定位:顶栏为了防横向溢出设了 overflow-x:hidden,而 CSS 规定
  // 一个方向非 visible 时另一个方向的 visible 会被强制算成 auto —— 于是纵向
  // 照样裁,面板在 DOM 里、位置也对,就是画不出来。fixed 的包含块是视口,不受
  // 祖先 overflow 影响,位置开面板时按按钮算。
  const [pos, setPos] = useState<{ top: number; left: number }>({ top: 52, left: 12 });
  const prefsRef = useRef<HTMLDivElement>(null);
  // 面板 portal 到了 body,不再是 prefsRef 的后代 —— 判「点到外面」时得单独认它,
  // 否则点面板里任何一处都会把自己关掉
  const popRef = useRef<HTMLDivElement>(null);
  const btnRef = useRef<HTMLButtonElement>(null);
  const openPrefs = () => {
    const r = btnRef.current?.getBoundingClientRect();
    if (r) setPos({ top: Math.round(r.bottom + 6), left: Math.round(r.left) });
    setPrefsOpen((v) => !v);
  };
  useEffect(() => {
    if (!prefsOpen) return;
    const away = (e: MouseEvent) => {
      const t = e.target as Node;
      if (!prefsRef.current?.contains(t) && !popRef.current?.contains(t)) setPrefsOpen(false);
    };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setPrefsOpen(false);
    document.addEventListener("mousedown", away);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", away);
      document.removeEventListener("keydown", esc);
    };
  }, [prefsOpen]);
  return { prefsOpen, setPrefsOpen, prefsRef, popRef, btnRef, openPrefs, pos };
}

function useActionPopover(width = 356) {
  const [exportOpen, setExportOpen] = useState(false);
  const [exportPos, setExportPos] = useState({ top: 52, left: 12 });
  const exportRef = useRef<HTMLDivElement>(null);
  const exportPopRef = useRef<HTMLDivElement>(null);
  const exportBtnRef = useRef<HTMLButtonElement>(null);
  const openExport = () => {
    const rect = exportBtnRef.current?.getBoundingClientRect();
    if (rect) {
      // 右对齐到触发按钮，并始终留出视口边距，避免窄屏时被裁掉。
      setExportPos({ top: Math.round(rect.bottom + 6), left: Math.max(12, Math.min(window.innerWidth - width - 12, Math.round(rect.right - width))) });
    }
    setExportOpen((open) => !open);
  };
  useEffect(() => {
    if (!exportOpen) return;
    const away = (event: MouseEvent) => {
      const target = event.target as Node;
      if (!exportRef.current?.contains(target) && !exportPopRef.current?.contains(target)) setExportOpen(false);
    };
    const esc = (event: KeyboardEvent) => event.key === "Escape" && setExportOpen(false);
    document.addEventListener("click", away);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("click", away);
      document.removeEventListener("keydown", esc);
    };
  }, [exportOpen]);
  return { exportOpen, setExportOpen, exportPos, exportRef, exportPopRef, exportBtnRef, openExport };
}

/* 顶栏放不下时,读数按「整格」藏,不能切半个字。
   ——切一半会正好切在按钮组左边缘,看起来像按钮压住了数字(实测反馈)。
   格子自己不参与压缩(nowrap + 自然宽度),所以量到的位置和裁没裁无关,
   直接比右边缘就知道谁露在外面;用 visibility 藏是为了留住布局,
   下次量还是同一份坐标,不会藏一格→变宽→又该显示→抖起来。
   DOM 顺序 时间→当前卡片/字幕,优先保留核心读数。 */
function useMeterFit() {
  const meterRef = useRef<HTMLDivElement>(null);
  // 不给依赖数组:每次重渲染都重量一遍(格子会随卡片/选中动态增减)
  useEffect(() => {
    const m = meterRef.current;
    if (!m) return;
    const fit = () => {
      const edge = m.getBoundingClientRect().right;
      for (const cell of Array.from(m.children) as HTMLElement[]) {
        cell.style.visibility = cell.getBoundingClientRect().right <= edge + 0.5 ? "" : "hidden";
      }
    };
    fit();
    // 换风格时父组件的 effect 才刚把 data-form 写到 <html> 上,而子组件的 effect
    // 比父组件先跑 —— 这一帧量到的还是旧样式,下一帧补量一次才是新控件尺寸
    const raf = requestAnimationFrame(fit);
    const ro = new ResizeObserver(fit);
    ro.observe(m);
    window.addEventListener("resize", fit);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      window.removeEventListener("resize", fit);
    };
  });
  return meterRef;
}

function fmt(t: number) {
  const tenths = Math.round(t * 10);
  const m = Math.floor(tenths / 600);
  const s = ((tenths % 600) / 10).toFixed(1).padStart(4, "0");
  return `${m}:${s}`;
}

/**
 * 通栏仪表条(A1 瑞士编辑部):品牌字标 + 模式 Tab + 读数模块 + 熔接按钮组。
 * 读数全部等宽字;信号橙只给「正在发生的事」:选中卡、主按钮。
 */
export function TopBar({
  tab,
  onTab,
  curT,
  duration,
  playing,
  selectedCardNumber,
  total,
  selectedSrtNumber,
  srtTotal,
  videoPickerRef,
  muted,
  onToggleMute,
  onPlayPause,
  onReset,
  onImportJson,
  overlaySynced,
  canSync,
  overlayNote,
  overlayBusy,
  onSyncOverlay,
  onPullOverlay,
  onArchiveOverlay,
  overlayAiReady,
  overlaySyncNudge,
  onExportJson,
  hasSrt,
  onImportSrt,
  onLoadDemo,
  effectName,
  saveStatus,
  onReplay,
  exporting,
  hasVideo,
  videoBusy,
  onVideo,
  includeWebm,
  onIncludeWebm,
  compatibilityMode,
  onCompatibilityMode,
  fastPng,
  onFastPng,
  streaming,
  onStreaming,
  parallelFrames,
  onParallelFrames,
  onExport,
  exportSec,
  onExportSec,
  selCardSec,
  onExportCard,
  globalTheme,
  videoScale,
  onVideoScale,
  animSpeed,
  onAnimSpeed,
  fxScale,
  onFxScale,
  onGlobalTheme,
  minimalMode,
  onMinimalMode,
  styleKits,
  usedStyles,
  onStyleKitAll,
  ratio,
  vtierBg,
  onVtierBg,
  onRatio,
  skin,
  onSkin,
  form,
  onForm,
  palette,
  onPalette,
  hasDoc,
  font,
  onFont,
  exportFps,
  onExportFps,
  glow,
  onToggleGlow,
  solid,
  onToggleSolid,
  breath,
  onToggleBreath,
  emph,
  onEmph,
  inkColor,
  onInkColor,
  onUnifyAccent,
  showGuides,
  onToggleGuides,
  showPerson,
  onTogglePerson,
  embed,
  projectName,
  onBack,
  onRenameName,
}: TopBarProps) {
  const { prefsOpen, prefsRef, popRef, btnRef, openPrefs, pos } = usePrefsPopover();
  const { exportOpen, setExportOpen, exportPos, exportRef, exportPopRef, exportBtnRef, openExport } = useActionPopover();
  const { exportOpen: importOpen, setExportOpen: setImportOpen, exportPos: importPos, exportRef: importRef,
    exportPopRef: importPopRef, exportBtnRef: importBtnRef, openExport: openImport } = useActionPopover(288);
  const meterRef = useMeterFit();
  // 当前风格的原配配色 —— 只用来在下拉里打个「原配」标记,换不换由 App 决定
  const mate = FORMS.find((f) => f.id === form)?.mate ?? "";
  const [prefsSection, setPrefsSection] = useState<"output" | "workspace">("output");
  const [accentChoice, setAccentChoice] = useState("");
  const [customAccent, setCustomAccent] = useState("#5fa0fa");
  const [customAccentDraft, setCustomAccentDraft] = useState("#5fa0fa");
  const applyCustomAccent = (color: string) => {
    if (!/^#[0-9a-fA-F]{6}$/.test(color)) return;
    setCustomAccent(color);
    setCustomAccentDraft(color);
    onUnifyAccent(color);
  };
  const jsonRef = useRef<HTMLInputElement>(null);
  const srtRef = useRef<HTMLInputElement>(null);
  const safeAnimSpeed = Number.isFinite(animSpeed) ? animSpeed : 1;
  // 嵌入模式的工程名:双击就地改,回车/失焦提交,Esc 放弃。
  // 用 ref 而不是看 state 判断「正在改名」—— 回车提交后输入框会卸载,
  // 紧跟着的 blur 还会再跑一次,不挡住就会发两遍改名请求。
  const [nameDraft, setNameDraft] = useState<string | null>(null);
  const nameEditing = useRef(false);
  const startRename = () => {
    nameEditing.current = true;
    setNameDraft(projectName || "");
  };
  const commitRename = () => {
    if (!nameEditing.current) return;
    nameEditing.current = false;
    const next = String(nameDraft ?? "").trim().slice(0, 60);
    setNameDraft(null);
    if (next && next !== (projectName || "")) onRenameName?.(next);
  };
  return (
    <div className="topbar">
      {/* 嵌入模式:外层页面只有这一块编辑器,「返回列表 + 工程名」放在顶栏最左侧,
          与最右侧的「导出」同一行 —— 外层站点不必再自己排一条标题栏 */}
      {embed && (
        <div className="tb-embed">
          <button className="tb-back" onClick={onBack} title="返回动效列表">
            ← 返回列表
          </button>
          {nameDraft !== null ? (
            <input
              className="tb-embed-input"
              autoFocus
              value={nameDraft}
              maxLength={60}
              aria-label="工程名"
              onChange={(e) => setNameDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  commitRename();
                } else if (e.key === "Escape") {
                  e.preventDefault();
                  nameEditing.current = false;
                  setNameDraft(null);
                }
              }}
              onBlur={commitRename}
            />
          ) : (
            <span className="tb-embed-name" title="双击改名" onDoubleClick={startRename}>
              {projectName || "未命名动效"}
            </span>
          )}
        </div>
      )}
      <div className="tb-brand">
        <div className="tb-brand-row">
          OVERLAY<em>/</em>STUDIO
          <span className="tb-ver" title={VERSION_TITLE}>{VERSION_LABEL}</span>
        </div>
        <span className={`tb-save ${saveStatus.includes("失败") ? "is-error" : ""}`} role="status">{saveStatus}</span>
      </div>

      {/* 模式切换:一眼看清自己在哪。嵌入时这两颗挪进左侧面板顶部 */}
      {!embed && (
        <>
          <button className={`tb-tab ${tab === "edit" ? "is-on" : ""}`} onClick={() => onTab("edit")}>
            编辑台
          </button>
          <button
            className={`tb-tab ${tab === "library" ? "is-on" : ""}`}
            onClick={() => onTab("library")}
          >
            效果库
          </button>
        </>
      )}
      {/* 版本指南入口。放在两个模式切换的紧右边 —— 眼睛本来就扫这一片,
          又不混进右边那排干活的按钮(那儿每次导出都会看到,容易烦)。
          地址为空(专业版 / dev)时整个不渲染。 */}
      {PROMO_URL ? (
        <a
          className="tb-pro"
          href={PROMO_URL}
          target="_blank"
          rel="noreferrer"
          title="去官网看基础版和专业版差在哪,以及怎么联系作者"
        >
          官网 ↗
        </a>
      ) : null}

      {/* 读数模块 */}
      <div className="tb-meter" ref={meterRef}>
        {tab === "edit" ? (
          <>
            <div className="tb-cell tb-cell--time">
              <span className="tb-k">时间</span>
              <span className="tb-v">
                {fmt(curT)} <i>/ {fmt(duration)}</i>
              </span>
            </div>
            {selectedSrtNumber > 0 ? (
              <div className="tb-cell">
                <span className="tb-k">字幕</span>
                <span className="tb-v">{selectedSrtNumber}<i>/{srtTotal}</i></span>
              </div>
            ) : total > 0 && (
              <div className="tb-cell">
                <span className="tb-k">卡片</span>
                <span className="tb-v">
                  {selectedCardNumber > 0 ? selectedCardNumber : "—"}<i>/{total}</i>
                </span>
              </div>
            )}
          </>
        ) : (
          <div className="tb-cell">
            <span className="tb-k">Effect</span>
            <span className="tb-v tb-v--acc">{effectName}</span>
          </div>
        )}
      </div>

      <span className="tb-flex" />

      {/* 熔接按钮组 */}
      <div className="tb-group">
        <div className="tb-prefs" ref={prefsRef}>
          <button
            ref={btnRef}
            className={`tb-gear ${prefsOpen ? "is-on" : ""}`}
            onClick={openPrefs}
            title="偏好设置(全局)"
            aria-expanded={prefsOpen}
          >
            ⚙ 全局设置
          </button>
          {/* 挂到 body 上,不能留在顶栏里:「玻璃」风格给 .topbar 加了 backdrop-filter,
              带 filter 的元素会变成后代 fixed 的包含块 —— 面板于是相对顶栏定位、
              又被顶栏的 overflow:hidden 裁成一道白边,看起来就是「设置拉不下来」
              (实测反馈)。 */}
          {prefsOpen &&
            createPortal(
              <div className="tb-prefs-pop" ref={popRef} style={{ top: pos.top, left: pos.left }}>
              <div className="tb-prefs-tabs" role="tablist" aria-label="全局设置范围">
                <button role="tab" aria-selected={prefsSection === "output"} className={prefsSection === "output" ? "is-on" : ""} onClick={() => setPrefsSection("output")}>影响成片</button>
                <button role="tab" aria-selected={prefsSection === "workspace"} className={prefsSection === "workspace" ? "is-on" : ""} onClick={() => setPrefsSection("workspace")}>仅编辑台</button>
              </div>
              {prefsSection === "output" ? <>
              <div className="tb-prefs-scope">这些设置会保存到编排，并影响导出的画面。</div>

              <div className="tb-prefs-row tb-prefs-row--col">
                <span>全局主色</span>
                <select
                  className="tb-prefs-select"
                  value={accentChoice}
                  onChange={(event) => {
                    const value = event.target.value;
                    setAccentChoice(value);
                    if (value && value !== "custom") {
                      const swatch = ACCENT_SWATCH[value];
                      if (swatch) {
                        setCustomAccent(swatch);
                        setCustomAccentDraft(swatch);
                      }
                      onUnifyAccent(value);
                    }
                  }}
                  disabled={!hasDoc}
                >
                  <option value="" disabled>选择全局主色</option>
                  {ACCENT_OPTIONS.map((accent) => (
                    <option key={accent.value} value={accent.value}>{accent.label}</option>
                  ))}
                  <option value="custom">自定义颜色…</option>
                </select>
                {accentChoice === "custom" && (
                  <div className="tb-prefs-custom-color">
                    <input type="color" aria-label="自定义全局主色调色盘"
                      value={customAccent} onChange={(event) => applyCustomAccent(event.target.value)} />
                    <input type="text" aria-label="自定义全局主色色值" spellCheck={false}
                      value={customAccentDraft}
                      onChange={(event) => setCustomAccentDraft(event.target.value)}
                      onBlur={() => /^#[0-9a-fA-F]{6}$/.test(customAccentDraft)
                        ? applyCustomAccent(customAccentDraft) : setCustomAccentDraft(customAccent)}
                      onKeyDown={(event) => { if (event.key === "Enter") event.currentTarget.blur(); }} />
                  </div>
                )}
                <div className="tb-prefs-hint">
                  {hasDoc ? "点一下改写所有卡的强调色,可撤销" : "先加卡片或导入编排"}
                </div>
              </div>

              <div className="tb-prefs-row">
                <span>全局文字色</span>
                <span className="tb-prefs-ctl">
                  <input
                    type="color"
                    value={inkColor || "#ffffff"}
                    onChange={(e) => onInkColor(e.target.value)}
                    disabled={!hasDoc}
                  />
                  <button className="tb-mini" onClick={() => onInkColor("")} disabled={!hasDoc || !inkColor}>
                    恢复皮肤默认
                  </button>
                </span>
              </div>

              <div className="tb-prefs-row">
                <span>全局字体</span>
                <select
                  className="tb-prefs-ctl"
                  value={font}
                  onChange={(e) => onFont(e.target.value)}
                  disabled={!hasDoc}
                >
                  <option value="">默认(IBM Plex Sans SC)</option>
                  {CUSTOM_FONTS.map((f) => (
                    <option key={f} value={f}>{f}</option>
                  ))}
                </select>
              </div>

              <div className="tb-prefs-row">
                <span>文字光晕(发虚就关)</span>
                <button
                  className={`switch ${glow ? "is-on" : ""}`}
                  role="switch"
                  aria-checked={glow}
                  onClick={onToggleGlow}
                  disabled={!hasDoc}
                >
                  <span className="switch-knob" />
                </button>
              </div>

              <div className="tb-prefs-row">
                <span>画幅</span>
                <select
                  className="tb-prefs-ctl"
                  value={ratio}
                  onChange={(e) => onRatio(e.target.value)}
                  disabled={!hasDoc}
                  title="画幅会保存进编排，并同步用于导出"
                >
                  <option value="h">▭ 横版 16:9（1920×1080）</option>
                  {TIER.ratioFourThree && <option value="4:3">▰ 横版 4:3（1440×1080）</option>}
                  {TIER.verticalRatio && <option value="v">▯ 竖版 9:16（1080×1920）</option>}
                </select>
              </div>
              {ratio === "v" && (
                <div className="tb-prefs-row" title="人像让位(下沉/缩小窗)时,空出来的地方垫什么。透明 = 导出后在剪映里自己垫背景">
                  <span>让位底色</span>
                  <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
                    <input
                      type="color"
                      value={/^#/.test(vtierBg) ? vtierBg : "#0b0b0d"}
                      onChange={(e) => onVtierBg(e.target.value)}
                      disabled={!hasDoc || vtierBg === "transparent"}
                    />
                    <label className="tb-btn" style={{ cursor: hasDoc ? "pointer" : "default" }} title="上传一张图铺满让位空出来的地方(PNG / JPG / WebP)">
                      {vtierBg.startsWith("/") ? "换图片" : "图片"}
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        style={{ display: "none" }}
                        disabled={!hasDoc}
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          e.target.value = "";
                          if (!file) return;
                          try {
                            const res = await fetch(apiUrl(`/api/upload-demo?name=${encodeURIComponent(file.name)}`), { method: "POST", body: file });
                            const data = await res.json();
                            if (data.ok) onVtierBg(data.src);
                            else alert(`❌ 上传失败:${data.error}`);
                          } catch (err) {
                            alert(`❌ 上传失败:${err instanceof Error ? err.message : String(err)}`);
                          }
                        }}
                      />
                    </label>
                    {vtierBg.startsWith("/") && (
                      <button className="tb-btn" title="去掉图片,回到默认深色" onClick={() => onVtierBg("")}>✕</button>
                    )}
                    <label style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                      <input
                        type="checkbox"
                        checked={vtierBg === "transparent"}
                        onChange={(e) => onVtierBg(e.target.checked ? "transparent" : "")}
                        disabled={!hasDoc}
                      />
                      透明
                    </label>
                  </span>
                </div>
              )}

              <div className="tb-prefs-row">
                <span>皮肤(所有卡片)</span>
                <select className="tb-prefs-ctl" value={skin} onChange={(e) => onSkin(e.target.value)} disabled={!hasDoc}>
                  {SKIN_OPTIONS.map((s) => (
                    <option key={s.value} value={s.value}>{s.label}</option>
                  ))}
                </select>
              </div>


              <div className="tb-prefs-row">
                <span>压实底色(亮画面发虚就开)</span>
                <button
                  className={`switch ${solid ? "is-on" : ""}`}
                  role="switch"
                  aria-checked={solid}
                  onClick={onToggleSolid}
                  disabled={!hasDoc}
                >
                  <span className="switch-knob" />
                </button>
              </div>

              <div className="tb-prefs-row">
                <span>简约模式</span>
                <button
                  className={`switch ${minimalMode ? "is-on" : ""}`}
                  role="switch"
                  aria-checked={minimalMode}
                  onClick={() => onMinimalMode(!minimalMode)}
                  disabled={!hasDoc}
                  title="让所有卡片按各自风格只保留核心元素"
                >
                  <span className="switch-knob" />
                </button>
              </div>

              {usedStyles.length > 0 && (
                <div className="tb-prefs-row tb-prefs-row--col">
                  <span>风格配方(整片)</span>
                  {usedStyles.map((style) => {
                    const set = EFFECT_GROUPS.find((g) => g.set?.id === style)?.set;
                    if (!set) return null;
                    const cur = styleKits?.[style];
                    const name = set.title.split(" · ")[0];
                    return (
                      <select
                        key={style}
                        className="tb-prefs-select"
                        aria-label={`${name}的整片配方`}
                        value={cur?.id ?? ""}
                        onChange={(e) => onStyleKitAll(style, set.recipes.find((r) => r.id === e.target.value))}
                      >
                        <option value="">{name}:卡的默认</option>
                        {set.recipes.map((r) => <option key={r.id} value={r.id}>{name}:{r.label}</option>)}
                        {cur && !set.recipes.some((r) => r.id === cur.id) && <option value={cur.id}>{name}:{cur.label}</option>}
                      </select>
                    );
                  })}
                  <div className="tb-prefs-hint">这套风格的卡一起换,单张选过的配方也改回跟随整片,可撤销</div>
                </div>
              )}

              <div className="tb-prefs-row">
                <span>呼吸感(卡片落定后微动,信息板带全套活力)</span>
                <button className={`switch ${breath ? "is-on" : ""}`} role="switch" aria-checked={breath} onClick={onToggleBreath} disabled={!hasDoc}><span className="switch-knob" /></button>
              </div>
              <div className="tb-prefs-row">
                <span title="全部卡的默认样式;单张卡可在参数面板「样式」里改。没有精修版的卡在「精修」两档只套通用底板">卡片样式(全局默认)</span>
                <select value={emph} onChange={(e) => onEmph(e.target.value)} disabled={!hasDoc}>
                  <option value="">原版</option><option value="plate">精修·有底板</option><option value="bare">精修·无底板</option><option value="outline">原版·描边</option>
                </select>
              </div>
              <div className="tb-prefs-row tb-prefs-row--col">
                <span>全局底色（所有卡片）</span>
                <div className="seg">
                  <button className={`seg-btn ${globalTheme === "dark" ? "is-on" : ""}`} onClick={() => onGlobalTheme("dark")} disabled={!hasDoc}>🌙 暗底</button>
                  <button className={`seg-btn ${globalTheme === "light" ? "is-on" : ""}`} onClick={() => onGlobalTheme("light")} disabled={!hasDoc}>🌞 亮底</button>
                  <button className={`seg-btn ${globalTheme === "transparent" ? "is-on" : ""}`} onClick={() => onGlobalTheme("transparent")} disabled={!hasDoc}>◇ 透明</button>
                </div>
              </div>

              <label className="tb-prefs-row tb-prefs-row--col">
                <span>特效整体大小 <b>{Math.round(fxScale * 100)}%</b></span>
                <input className="tb-prefs-range" type="range" min={0.5} max={1.6} step={0.05} value={fxScale} onChange={(e) => onFxScale(Number(e.target.value))} />
              </label>

              <label className="tb-prefs-row tb-prefs-row--col">
                <span>动画速度 <b>{safeAnimSpeed.toFixed(2)}×</b></span>
                <input className="tb-prefs-range" type="range" min={0.5} max={2} step={0.05} value={safeAnimSpeed} onChange={(e) => onAnimSpeed(Number(e.target.value))} />
              </label>
              </> : <>
              <div className="tb-prefs-scope">只改变操作界面或预览辅助线，不进入导出文件。</div>
              {hasVideo && (
                <label className="tb-prefs-row tb-prefs-row--col">
                  <span>预览视频缩放 <b>{Math.round(videoScale * 100)}%</b></span>
                  <input className="tb-prefs-range" type="range" min={0.5} max={2} step={0.02} value={videoScale} onChange={(e) => onVideoScale(Number(e.target.value))} />
                </label>
              )}

              {/* 风格/配色本来摆在顶栏里,两个下拉占掉近 300px —— 控件大一档的
                  Material/终端/粗野一上身,读数区就被挤没了。外观是设一次就不动的
                  东西,收进这里最合适。 */}
              <div className="tb-prefs-row">
                <span>编辑台风格</span>
                <select
                  className="tb-prefs-ctl"
                  value={form}
                  onChange={(e) => onForm(e.target.value)}
                  title="风格:换编辑台的形状骨架(圆角/边框/控件长相),不影响导出画面"
                >
                  {FORMS.map((f) => (
                    <option key={f.id} value={f.id} title={f.hint}>
                      ◱ {f.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="tb-prefs-row">
                <span>编辑台配色</span>
                <select
                  className="tb-prefs-ctl"
                  value={palette}
                  onChange={(e) => onPalette(e.target.value)}
                  title="配色:换编辑台的颜色,不影响导出画面。任何配色都能配任何风格"
                >
                  {PALETTES.map((c) => (
                    <option key={c.id} value={c.id}>
                      🎨 {c.name}
                      {c.id === mate ? " · 原配" : ""}
                    </option>
                  ))}
                </select>
              </div>

              <div className="tb-prefs-row">
                <span>安全区参考线</span>
                <button
                  className={`switch ${showGuides ? "is-on" : ""}`}
                  role="switch"
                  aria-checked={showGuides}
                  onClick={onToggleGuides}
                >
                  <span className="switch-knob" />
                </button>
              </div>

              <div className="tb-prefs-row">
                <span>人物占位</span>
                <button
                  className={`switch ${showPerson ? "is-on" : ""}`}
                  role="switch"
                  aria-checked={showPerson}
                  onClick={onTogglePerson}
                >
                  <span className="switch-knob" />
                </button>
              </div>
              </>}
              </div>,
              document.body,
            )}
        </div>
        <button className="tb-btn" onClick={onPlayPause} disabled={tab === "edit" && duration <= 0}
          aria-keyshortcuts="Space" title="空格键播放或暂停">
          {playing ? "⏸ 暂停" : "▶ 播放"}
        </button>
        {tab === "edit" ? (
          <>
            <button className="tb-btn" onClick={onReset}>
              归零
            </button>
            <button className="tb-btn" onClick={onToggleMute} title="视频声音">
              {muted ? "静音" : "声音"}
            </button>
            {/* 和 AI 助手交接:同步出去 / 取回改好的。
                「有改动没同步」必须一直看得见 —— 忘了同步而去喊 AI 的话,它读到的是上一版,
                不报错、也看不出来,只会觉得「AI 怎么没听懂」。
                用小红点而不是换颜色:13 套配色的主题色各不相同,换哪个颜色都会在某套里跟「导出」撞色。 */}
            <button
              className="tb-btn tb-sync"
              onClick={onSyncOverlay}
              disabled={overlayBusy || !canSync}
              title={
                !canSync
                  ? "先导入视频(自动转字幕)或拖一份 SRT 进来"
                  : overlayNote
                    ? `${overlayNote}\n\n把当前编排写进 exports/当前编排.json,AI 助手直接读它。改完记得再点一次`
                    : "把当前编排写进 exports/当前编排.json,AI 助手直接读它。改完记得再点一次"
              }
            >
              {overlayBusy
                ? "⏳…"
                : overlaySynced === true
                  ? "✓ 已同步"
                  : overlaySynced === false
                    ? "⇄ 同步给 AI · 有改动"
                    : "⇄ 同步给 AI"}
              {overlaySynced === false && !overlayBusy && (
                <span key={overlaySyncNudge} className={`tb-dot${overlaySyncNudge ? " is-nudge" : ""}`} aria-hidden="true" />
              )}
            </button>
            <button
              className={`tb-btn${overlayAiReady ? " tb-btn--ai-ready" : ""}`}
              onClick={onPullOverlay}
              disabled={overlayBusy}
              title={overlayAiReady ? "AI 改好了,点这里把它的版本读回编辑台(可撤销)" : "把 AI 改好的编排读回来(可撤销)"}
            >
              {overlayAiReady ? "↓ 取回 · AI 改好了" : "↓ 取回"}
            </button>
          </>
        ) : (
          <>
            <button className="tb-btn" onClick={onReplay}>
              ↺ 重放动画
            </button>
            {hasVideo && <button className="tb-btn" onClick={onToggleMute} title="效果库视频声音" aria-pressed={!muted}>
              {muted ? "🔇 静音" : "🔊 有声"}
            </button>}
          </>
        )}
        <div className="tb-import" ref={importRef}>
          <button
            ref={importBtnRef}
            className={`tb-btn ${importOpen ? "is-on" : ""}`}
            onClick={openImport}
            aria-expanded={importOpen}
            aria-haspopup="menu"
          >
            导入 <span aria-hidden="true">⌄</span>
          </button>
          {importOpen && createPortal(
            <div className="tb-import-pop" ref={importPopRef} style={{ top: importPos.top, left: importPos.left }} role="menu" aria-label="导入">
              <div className="tb-import-title">导入素材与编排</div>
              <div className="tb-action-list">
                <button role="menuitem" onClick={() => { setImportOpen(false); jsonRef.current?.click(); }}>导入编排 JSON</button>
                <button role="menuitem" onClick={() => { setImportOpen(false); srtRef.current?.click(); }}>{hasSrt ? "更换字幕 SRT" : "导入字幕 SRT"}</button>
                <button role="menuitem" disabled={videoBusy} onClick={() => { setImportOpen(false); videoPickerRef.current?.click(); }}>{videoBusy ? "上传中…" : hasVideo ? "更换视频" : "导入视频"}</button>
                <button role="menuitem" onClick={() => { setImportOpen(false); onLoadDemo(); }}>载入示例编排</button>
              </div>
            </div>,
            document.body,
          )}
        </div>
        <button
          className="tb-btn"
          onClick={onArchiveOverlay}
          disabled={overlayBusy}
          title="这期做完了:编排和字幕存进 exports/归档/,记下「AI 排的 vs 你改完的」给「学一下」用,然后清空编辑台开新一期"
        >
          ✓ 完成本期,开新一期
        </button>
        {(tab === "edit" || TIER.singleCardExport) && (
          <div className="tb-export" ref={exportRef}>
            <button
              ref={exportBtnRef}
              className={`tb-btn tb-btn--primary ${exportOpen ? "is-on" : ""}`}
              onClick={openExport}
              disabled={exporting}
              aria-expanded={exportOpen}
              aria-haspopup="dialog"
            >
              {exporting ? "导出中…" : "导出"}
            </button>
            {exportOpen &&
              createPortal(
                <div className="tb-export-pop" ref={exportPopRef} style={{ top: exportPos.top, left: exportPos.left }} role="dialog" aria-label="项目操作与导出">
                  <button className="tb-export-json" onClick={() => { setExportOpen(false); onExportJson(); }} disabled={!hasDoc} title="选择文件夹并保存编排 JSON">导出编排 JSON</button>
                  <div className="tb-export-title">透明 MOV 动效层</div>
                  <p className="tb-export-note">导出不含原视频，适合叠加到剪辑软件中。</p>
                      <label className="tb-export-fps">
                        <span>导出帧率</span>
                        <select
                          value={String(exportFps)}
                          onChange={(event) => onExportFps(Number(event.target.value))}
                          disabled={!hasDoc || exporting}
                          title="原片是多少帧就选多少；50 / 60 帧会增加导出时间"
                        >
                          <option value="29.97">29.97（相机/手机默认）</option>
                          <option value="30">30</option>
                          <option value="50">50（导出时间翻倍）</option>
                          <option value="60">60（导出时间翻倍）</option>
                        </select>
                      </label>
                      {tab === "library" && (
                        <label className="tb-export-duration">
                          <span>导出时长</span>
                          <input type="range" min={2} max={15} step={1} value={exportSec} onChange={(event) => onExportSec(Number(event.target.value))} />
                          <b>{exportSec} 秒</b>
                        </label>
                      )}
                      <button
                        className="tb-export-confirm"
                        disabled={exporting}
                        onClick={() => {
                          setExportOpen(false);
                          onExport();
                        }}
                      >
                        {exporting ? "导出中…" : "导出透明 MOV"}
                      </button>
                      {tab === "edit" && selCardSec !== null && (
                        <button
                          className="tb-export-json"
                          disabled={exporting}
                          title="只导出时间轴上选中的这张卡,从 0 秒开始,拖进剪映放到对应位置即可"
                          onClick={() => {
                            setExportOpen(false);
                            onExportCard();
                          }}
                        >
                          只导出选中的卡（{selCardSec.toFixed(1)} 秒）
                        </button>
                      )}
                  <details className="tb-export-submenu">
                    <summary>高级导出选项 <span aria-hidden="true">⌄</span></summary>
                    <div className="tb-export-submenu-body">
                      <ExportOptions
                        includeWebm={includeWebm}
                        onIncludeWebm={onIncludeWebm}
                        compatibilityMode={compatibilityMode}
                        onCompatibilityMode={onCompatibilityMode}
                        fastPng={fastPng}
                        onFastPng={onFastPng}
                        streaming={streaming}
                        onStreaming={onStreaming}
                        parallelFrames={parallelFrames}
                        onParallelFrames={onParallelFrames}
                        disabled={exporting}
                      />
                    </div>
                  </details>
                </div>,
                document.body,
              )}
          </div>
        )}
      </div>

      <input
        ref={jsonRef}
        type="file"
        accept=".json,application/json"
        style={{ display: "none" }}
        onChange={(e) => {
          onImportJson(e.target.files?.[0] ?? null);
          if (jsonRef.current) jsonRef.current.value = "";
        }}
      />
      <input
        ref={videoPickerRef}
        type="file"
        accept="video/*"
        style={{ display: "none" }}
        onChange={(e) => {
          onVideo(e.target.files?.[0] ?? null);
          // 清掉选中值:不清的话重选同一个文件不会触发 change(上传失败后重试就是这一幕),
          // 侧栏那个入口和上面的 JSON 入口都清了,只有这里漏了
          if (videoPickerRef.current) videoPickerRef.current.value = "";
        }}
      />
      <input
        ref={srtRef}
        type="file"
        accept=".srt,text/plain"
        style={{ display: "none" }}
        onChange={(event) => {
          onImportSrt(event.target.files?.[0] ?? null);
          if (srtRef.current) srtRef.current.value = "";
        }}
      />
    </div>
  );
}
