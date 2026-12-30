import {useAutosaveOwner} from "./overlay/useAutosaveOwner";
import {chooseSaveFolder, exportProjectJson, loadProject, renameProject, saveProjectFile, PROJECT_DIRECTORY_KEY} from './overlay/projectFiles';
import {useDiskAutosave} from './overlay/useDiskAutosave';
import {apiUrl} from "./apiBase";
import {assetUrl, launchOptions} from "./embed/context";
import {SRT_CAPTION_CARD_ID, withSrtCaptionTrack, buildExportJob, projectDocument, visibleCards} from './overlay/project';
import {useEditHistory} from './overlay/useEditHistory';
import {AUTOSAVE_KEY, BACKUP_KEY, useProjectAutosave} from './overlay/useProjectAutosave';
import {ProjectFonts} from './components/ProjectFonts';
import { useCardAudio, useLibraryAudio } from "./audio/useCardAudio";
import { PreviewClockContext, startPreview, togglePreview } from "./effects/previewClock";
import { applyCardSetting } from "./overlay/applyCardSetting";
import { recommendedCardDuration } from "./overlay/recommendedDuration";
import { setDocStyleKits } from "./overlay/docStyleKits";
import { PERSISTENT_KINDS, resolvePersistentEnds } from "./overlay/persistentDuration";
import { switchRatioLayout } from "./overlay/ratioLayout";
import { bulkTargetIds, type BulkScope } from "./overlay/bulkScope";
import { styleSetOf, withStyleDoc } from "./effects/styleSets";
import type { StyleRecipe } from "./effects/styleRecipe";
import { nextTextColorRevision } from "./overlay/localTextColor";
import { TIER } from "./tierFlags";
import { exportProgressView, type ExportProgressState } from "./exportProgress";
import { exportFailureMessage } from "./exportFailure";
import {
  lazy,
  Suspense,
  useEffect,
  useCallback,
  type SetStateAction,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { EFFECTS } from "./effects/registry";
import { Sidebar } from "./components/Sidebar";
import { Canvas } from "./components/Canvas";
import { ParamsPanel } from "./components/ParamsPanel";
import { SubtitlePanel } from "./components/SubtitlePanel";
import { TimelineBar } from "./components/TimelineBar";
import {
  TopBar,
  FORMS,
  PALETTES,
  LEGACY_SKIN_MAP,
  type StudioTab,
} from "./components/TopBar";
import { parseOverlay, type OverlayCard, type OverlayDoc } from "./overlay/types";
import { parseSrt, parseSrtDetailed, resolvedSrtStyle, syncCaptionLine, type SrtLine, type SrtLineStyle } from "./overlay/srt";
import { useOverlayFile } from "./hooks/useOverlayFile";
import { canSwapCardKind, restoreInitialCard, swapOverlayCard } from "./overlay/cardKind";
import { lintOverlay, mergeLintConfig, type LintConfig, type LintIssue } from "./overlay/lint";
import { uploadErrText } from "./uploadErr";
import { effectiveTier, type StageRatio } from "./stage";
import lintDefaults from "../lint-rules.default.json";

// 个人阈值(lint-rules.local.json,gitignore):存在就叠加覆盖公共默认
const lintLocalModules = import.meta.glob("../lint-rules.local.json", { eager: true }) as Record<
  string,
  { default: Partial<LintConfig> }
>;
const LINT_CFG = mergeLintConfig(
  lintDefaults as Partial<LintConfig>,
  Object.values(lintLocalModules)[0]?.default,
);
import "./effects/hud/hud.css";
import "./effects/hud/zongyi/style.css";
import "./effects/hud/scrap/style.css";
import "./effects/hud/fin/style.css";
import "./effects/hud/pro/style.css";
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

/** 新卡默认多长:整段演示类的卡要 15 秒才够看完一轮,其余 5 秒。
    右栏那颗「加到 x:xx,时长 n 秒」按钮和真正的插入逻辑共用这一个数,
    避免文案说 5 秒、插进去却是别的。 */
const addSecFor = recommendedCardDuration;

// 导出面板按需加载:里面带着导出选项、进度浮窗与库模式的服务端导出
const VideoExport = lazy(() => import("./components/VideoExport").then((m) => ({ default: m.VideoExport })));

const LEFT_PANEL_WIDTH_KEY = "overlayStudioLeftPanelWidth";
const RIGHT_PANEL_WIDTH_KEY = "overlayStudioRightPanelWidth";
// 效果库草稿只存「改过的参数」,没改的跟着卡的默认值走 —— 卡更新默认文字后,没动过的地方能看到新内容。
// 旧格式(两个 legacy 键)存的是整份参数,默认值被冻结在里面,分不清哪些是改过的,只能丢弃。
const LIBRARY_DRAFT_KEY = "overlayStudioLibraryDiffs";
const LEGACY_LIBRARY_DRAFT_KEYS = ["overlayStudioLibraryDrafts", "overlayStudioLibraryDraftsV43"];
const JSON_EXPORT_DIRECTORY_KEY = "overlayStudioJsonExportDirectory";

function restoreLibraryDrafts() {
  let saved: Record<string, Record<string, unknown>> = {};
  try {
    saved = JSON.parse(localStorage.getItem(LIBRARY_DRAFT_KEY) ?? "{}");
    LEGACY_LIBRARY_DRAFT_KEYS.forEach((key) => localStorage.removeItem(key));
  } catch { /* corrupted draft / storage unavailable */ }
  return Object.fromEntries(EFFECTS.map(effect => [effect.id, { ...effect.defaults, ...(saved[effect.id] ?? {}) }]));
}

/** 只留和默认值不同的参数 */
function libraryDraftDiffs(paramsById: Record<string, Record<string, unknown>>) {
  const out: Record<string, Record<string, unknown>> = {};
  for (const effect of EFFECTS) {
    const params = paramsById[effect.id];
    if (!params) continue;
    const defaults = effect.defaults as Record<string, unknown>;
    const diff = Object.fromEntries(Object.entries(params).filter(([key, value]) => JSON.stringify(value) !== JSON.stringify(defaults[key])));
    if (Object.keys(diff).length) out[effect.id] = diff;
  }
  return out;
}

function restoredPanelWidth(key: string, fallback: number) {
  try {
    const saved = Number(localStorage.getItem(key));
    return Number.isFinite(saved) && saved > 0 ? saved : fallback;
  } catch {
    return fallback;
  }
}

/**
 * 拖播放头之后,把**卡内录屏**也拉回正确位置。
 *
 * 卡内 <video> 是 autoPlay 自己走的,只在挂载时起播 —— 顺着播不会错,
 * 但一旦拖动播放头(卡片重新挂载 / 或本来就在播),它还停在"从挂载算起"的位置,
 * 时间轴显示 45s、画面其实是录屏的头几秒。导出端是按时间轴逐帧对位的,
 * 于是**编辑台里看到的和导出的对不上**(实际碰到过)。
 * 拖完拉一把,两边就一致了。
 */
const alignCardVideos = (t: number) => {
  document.querySelectorAll<HTMLVideoElement>("video[data-fx-video]").forEach((v) => {
    const d = v.duration;
    if (!Number.isFinite(d) || d <= 0) return;
    const ts = Number(v.dataset.tStart) || 0;
    const clip = Number(v.dataset.fxClip) || 0;
    const clipEnd = Number(v.dataset.fxEnd) || 0;
    const rate = Number(v.dataset.fxRate) || 1;
    let want = clip + Math.max(0, t - ts) * rate;
    // 短素材循环:超出的部分按"素材可播长度"取模,和导出端同一套算法
    const end=clipEnd>clip?Math.min(d,clipEnd):d;
    if (v.hasAttribute("data-fx-loop") && want >= end) {
      const span = Math.max(end - clip, 0.1);
      want = clip + ((want - clip) % span);
    }
    const to = Math.min(Math.max(want, 0), Math.max(0,end - 0.001));
    if (Math.abs(v.currentTime - to) > 0.2) v.currentTime = to;
  });
};

export default function App() {
  // 明牌双模式:编辑台(视频+时间轴,像剪映)/ 效果库(挑卡调样式)
  const [tab, setTab] = useState<StudioTab>("edit");
  // 被外部站点(Juwei 工具页)打开:库模式由宿主传 mode='embed' + project;独立站读 ?embed=1&project=<工程编号>。
  // 两种入口都在 embed/context.ts 里归一,这里只取结果。
  const { embed, embedFile } = useMemo(() => {
    const launch = launchOptions();
    return { embed: launch.mode === "embed", embedFile: launch.mode === "embed" ? launch.project : null };
  }, []);
  const [leftPanelWidth, setLeftPanelWidth] = useState(() =>
    restoredPanelWidth(LEFT_PANEL_WIDTH_KEY, 320),
  );
  const [rightPanelWidth, setRightPanelWidth] = useState(() =>
    restoredPanelWidth(RIGHT_PANEL_WIDTH_KEY, 340),
  );
  const [resizingPanel, setResizingPanel] = useState<"left" | "right" | null>(null);
  const appBodyRef = useRef<HTMLDivElement | null>(null);
  const [selectedId, setSelectedId] = useState(EFFECTS[0].id);
  const libraryStyle = "";
  // 每个动效各自保存一份参数,切换不丢
  const [paramsById, setParamsById] = useState<Record<string, any>>(restoreLibraryDrafts);
  useEffect(() => {
    const timer = window.setTimeout(() => {
      try { localStorage.setItem(LIBRARY_DRAFT_KEY, JSON.stringify(libraryDraftDiffs(paramsById))); } catch { /* storage unavailable */ }
    }, 350);
    return () => window.clearTimeout(timer);
  }, [paramsById]);
  const [playToken, setPlayToken] = useState(0);
  const [libraryClock, setLibraryClock] = useState(startPreview);
  const libraryPlaying = libraryClock.startedAt !== null;
  const restartPreview = () => {
    setLibraryClock(startPreview());
    setPlayToken(t => t + 1);
  };
  const [showGuides, setShowGuides] = useState(true);
  const [showPerson, setShowPerson] = useState(true);
  // 导入的本地视频(object URL):编辑台=停在首帧等播放;效果库=静音循环当背景
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  // 视频落盘期间锁住导入按钮。以前这里没有任何状态:传一条几百 MB 的口播要几十秒,
  // 界面全程毫无反应(画面里的视频还先被清掉了),换谁都会再点一次 —— 而同一个素材
  // 传第二遍正好是把后台搞死的那个操作。别的三个上传入口早就有这个锁,只有它漏了。
  const [videoBusy, setVideoBusy] = useState(false);
  // 本地服务在不在。页面是加载进浏览器内存的,服务停了它照样显示、按钮照样能点,
  // 只有真去请求后台才露馅 —— 用户完全没办法自己看出来。所以定时探一下,明着说。
  const [online, setOnline] = useState(true);
  const [videoDur, setVideoDur] = useState(0);
  // 预览视频声音；编辑台和效果库共用此开关。
  const [muted, setMuted] = useState(false);
  // 视频画面缩放:同一滑条支持缩小和放大(1 = 原始)
  const [videoScale, setVideoScale] = useState(1);
  // 动画速度倍率:加速/放慢所有卡片动画(导出同步生效)
  const [animSpeed, setAnimSpeed] = useState(1);
  // 特效整体缩放(1 = 100%)
  const [fxScale, setFxScale] = useState(1);
  // 导出透明动效层
  const [exportSec, setExportSec] = useState(6);
  const [exporting, setExporting] = useState(false);
  const [exportDialog, setExportDialog] = useState(false);
  const [includeWebm, setIncludeWebm] = useState(false);
  const [compatibilityMode, setCompatibilityMode] = useState(() => {
    try { return localStorage.getItem("overlayStudioExportCompatibilityMode") === "1"; }
    catch { return false; }
  });
  const changeCompatibilityMode = (enabled: boolean) => {
    setCompatibilityMode(enabled);
    try { localStorage.setItem("overlayStudioExportCompatibilityMode", enabled ? "1" : "0"); }
    catch { /* Keep the choice for this session when storage is unavailable. */ }
  };
  const [fastPng, setFastPng] = useState(false);
  const [streaming, setStreaming] = useState(false);
  const [parallelFrames, setParallelFrames] = useState(false);
  const [projectDir,setProjectDir]=useState(()=>{try{return localStorage.getItem(PROJECT_DIRECTORY_KEY)||'';}catch{return '';}});
  const [savingJson,setSavingJson]=useState(false);
  const [jsonSaveOpen,setJsonSaveOpen]=useState(false);
  const [jsonSaveDir,setJsonSaveDir]=useState('');
  const [jsonLastDir,setJsonLastDir]=useState(()=>{try{return localStorage.getItem(JSON_EXPORT_DIRECTORY_KEY)||'';}catch{return '';}});
  const [choosingExportDir,setChoosingExportDir]=useState(false);
  const jsonIntent=useRef(false), exportIntent=useRef(false);
  const [exportDir, setExportDir] = useState(() => {
    try { return localStorage.getItem("overlayStudioExportDir") ?? ""; }
    catch { return ""; }
  });
  const [defaultExportDir, setDefaultExportDir] = useState("");
  useEffect(() => {
    fetch(apiUrl("/api/export-folder"))
      .then(async (response) => (response.headers.get("content-type") ?? "").includes("json") ? response.json() : null)
      .then((data) => { if (data?.ok && typeof data.dir === "string") setDefaultExportDir(data.dir); })
      .catch(() => { /* Static preview has no local export service. */ });
  }, []);
  const changeExportDir = (dir: string) => {
    setExportDir(dir);
    try {
      if (dir) localStorage.setItem("overlayStudioExportDir", dir);
      else localStorage.removeItem("overlayStudioExportDir");
    } catch { /* The current session still keeps the choice. */ }
  };
  // 导出进度(每秒轮询 /api/export-status)
  const seenExportRef=useRef(0);
  const lastExportRef=useRef<Record<string,unknown>|null>(null);
  const [exportResult,setExportResult]=useState<{ok?:boolean;mov?:string;error?:string;cancelled?:boolean}|null>(null);
  const cancelExport=async()=>{try{const r=await fetch(apiUrl('/api/export-cancel'),{method:'POST'});const d=await r.json();if(!d.ok)alert(d.error);}catch(e){alert(String(e));}};
  const [exportProg, setExportProg] = useState<ExportProgressState | null>(null);

  // ---- 编辑台:时间轴 ----
  const [overlay, setOverlayState] = useState<OverlayDoc | null>(null);
  // 所有导入、取回、恢复、撤销与新建入口共用身份初始化，保存时不再换编号。
  const setOverlay = useCallback((update: SetStateAction<OverlayDoc | null>) => {
    setOverlayState(current => {
      const next = typeof update === "function" ? update(current) : update;
      return next && !next.projectId ? {...next, projectId: crypto.randomUUID()} : next;
    });
  }, []);
  useEffect(() => {
    try { setProjectDir(localStorage.getItem(`${PROJECT_DIRECTORY_KEY}:${overlay?.projectId}`)
      || localStorage.getItem(PROJECT_DIRECTORY_KEY) || ''); } catch { /* 当前会话保留选择 */ }
  }, [overlay?.projectId]);
  const activeStyle = overlay ? overlay.style ?? "" : libraryStyle;
  // 画幅的唯一出口:分层关掉竖版时,哪怕导入的编排里写着 ratio:"v" 也按横版走。
  // 只关侧栏那个开关是不够的 —— 用户导入一份竖版 JSON 照样能把画布变竖。
  // 4:3 是专业版的第三档画幅(1440×1080),基础版整段不存在
  const docRatio: StageRatio =
    ((TIER.verticalRatio && overlay?.ratio === "v") || (TIER.ratioFourThree && overlay?.ratio === "4:3"))
      ? overlay.ratio
      : "h";
  const [curT, setCurT] = useState(0);
  const curTRef = useRef(0);
  curTRef.current = curT;
  const [playing, setPlaying] = useState(false);
  const [seekToken, setSeekToken] = useState(0);
  const [pausedSeekToken, setPausedSeekToken] = useState(0);
  const audibleCards=useMemo(()=>overlay?visibleCards(overlay):undefined,[overlay]);
  useCardAudio(audibleCards, curT, tab === "edit" && playing && !muted, seekToken, overlay?.breath === true);
  const [selCardId, setSelCardId] = useState<string | null>(null);
  const [lastDeletedCard, setLastDeletedCard] = useState<{ card: OverlayCard; index: number } | null>(null);
  const [centerOnKindSwap, setCenterOnKindSwap] = useState(() => {
    try { return localStorage.getItem("overlayStudioCenterOnKindSwap") !== "0"; }
    catch { return true; }
  });
  const handleCenterOnKindSwap = (center: boolean) => {
    setCenterOnKindSwap(center);
    try { localStorage.setItem("overlayStudioCenterOnKindSwap", center ? "1" : "0"); }
    catch { /* 本次会话仍然生效 */ }
  };
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const videoPickerRef = useRef<HTMLInputElement | null>(null);
  const [bulkNotice, setBulkNotice] = useState("");
  useEffect(() => {
    if (!bulkNotice) return;
    const timer = window.setTimeout(() => setBulkNotice(""), 5500);
    return () => window.clearTimeout(timer);
  }, [bulkNotice]);

  // ---- 学习闭环:记住本次导入的「AI 初选」,导出时连同终选一起落盘 ----
  const originRef = useRef<OverlayDoc | null>(null);

  // ---- 检查器:导入 JSON 时自动跑,只提醒不阻断;忽略标记写进卡片随 JSON 持久化 ----
  const [lintIssues, setLintIssues] = useState<LintIssue[]>([]);
  const [lintCollapsed, setLintCollapsed] = useState(false);

  // ---- 字幕稿(SRT):点句跳转 / 标记覆盖情况 ----
  const [srt, setSrt] = useState<SrtLine[] | null>(null);
  const [selSrtIndex, setSelSrtIndex] = useState<number | null>(null);

  // ---- 自动保存:编排随手存进浏览器,下次打开自动恢复 ----
  const [storageReady, setStorageReady] = useState(false);
  const [restoreWarning, setRestoreWarning] = useState("");
  /** ?project=<工程编号>:从工程库(或 Juwei 库模式)打开的稿,自动保存要原地写回这份工程 */
  const [libraryId, setLibraryId] = useState("");
  /** 库工程的乐观锁版本号:保存时带上,服务端发现对不上会回 409 而不是静默覆盖 */
  const [libraryVersion, setLibraryVersion] = useState(0);
  const [pendingImport, setPendingImport] = useState<{doc:OverlayDoc; dropped?:{kind:string;n:number}[]} | null>(null);
  const [leftOpen,setLeftOpen]=useState(false), [rightOpen,setRightOpen]=useState(false);
  // 「学一下」是这套工具里唯一一个用户发现不了的能力 —— 不主动说,它就等于不存在。
  // 每次导出都会落一份 review-log(初选 vs 终选),但用户不说那三个字就没人去读。
  // 第 1 次和第 3 次导出各提醒一次:第 1 次让他知道有这回事,第 3 次他已经攒够改动了。
  const WELCOME_KEY = "overlayStudioWelcomed";
  const LEARN_TIP_KEY = "overlayStudioLearnTipCount";
  const maybeShowLearnTip = () => {
    let n = 1;
    try {
      n = Number(localStorage.getItem(LEARN_TIP_KEY) || 0) + 1;
      localStorage.setItem(LEARN_TIP_KEY, String(n));
    } catch {
      return; // 隐私模式等禁用 localStorage:不提醒总比每次都弹强
    }
    if (n !== 1 && n !== 3) return;
    setTimeout(() => {
      alert(
        "💡 刚才这份「AI 排的 vs 你改完的」已经存下来了。\n\n" +
          "对 AI 助手说一句「学一下」,它会对比两版、把你改了两次以上的地方问你确认,\n" +
          "写进 skill 目录的《我的偏好.md》和《经验规则.md》。下一期就按你的排法生成。\n\n" +
          "跑几期之后,那份偏好表里的取值就全是你自己的了 —— \n" +
          "出厂的《我的偏好.default.md》是中性的,风格得你自己长出来。",
      );
    }, 400); // 让下载/导出的动作先走完,别打断
  };

  // ---- 外壳外观:两根正交的轴,都挂在 <html> 上 ----
  //   风格 data-form    = 形状骨架(App.css「风格骨架」一节)
  //   配色 data-palette = 颜色取值表(index.css)
  // 只换编辑台外壳,画布/卡片/导出画面完全不受影响。
  const FORM_KEY = "overlayStudioForm";
  const PALETTE_KEY = "overlayStudioPalette";
  const LEGACY_SKIN_KEY = "overlayStudioSkin"; // 单轴时代的旧键,读到就迁移
  // 老用户开机时把旧皮肤 id 拆成两轴;拆完删掉旧键,只会跑这一次
  const restoreLook = () => {
    try {
      const legacy = localStorage.getItem(LEGACY_SKIN_KEY);
      if (legacy !== null) {
        const hit = LEGACY_SKIN_MAP[legacy] ?? { form: "", palette: "" };
        localStorage.setItem(FORM_KEY, hit.form);
        localStorage.setItem(PALETTE_KEY, hit.palette);
        localStorage.removeItem(LEGACY_SKIN_KEY);
        return hit;
      }
      const form = localStorage.getItem(FORM_KEY) ?? "";
      const palette = localStorage.getItem(PALETTE_KEY) ?? "";
      // 存档里是已下架的取值就回落默认
      return {
        form: FORMS.some((f) => f.id === form) ? form : "",
        palette: PALETTES.some((c) => c.id === palette) ? palette : "",
      };
    } catch {
      return { form: "", palette: "" };
    }
  };
  const [look] = useState(restoreLook);
  const [form, setForm] = useState<string>(look.form);
  const [palette, setPalette] = useState<string>(look.palette);
  // 换风格 = 连它的「原配」配色一起换上。
  // 曾经在这里加过「你手动挑过配色就不换」的判断,结果是:只要挑过一次配色,
  // 自动匹配就再也不触发,功能等于不存在。换风格本来就是「整套换掉」的动作,
  // 想要别的配色,换完再点一下配色下拉就行。
  const pickForm = (id: string) => {
    setForm(id);
    setPalette(FORMS.find((f) => f.id === id)?.mate ?? "");
  };

  useEffect(() => {
    const el = document.documentElement;
    if (form) el.dataset.form = form;
    else delete el.dataset.form;
    if (palette) el.dataset.palette = palette;
    else delete el.dataset.palette;
    try {
      localStorage.setItem(FORM_KEY, form);
      localStorage.setItem(PALETTE_KEY, palette);
    } catch {
      // 隐私模式:外观只在本次会话生效
    }
  }, [form, palette]);

  // 首次挂载:恢复上次的编排 + 字幕稿 + 视频
  // 首次打开引导:什么都没有的新用户,先把 60 秒示例端到面前。
  // 空画布 + 一排陌生按钮是最劝退的第一屏;示例一载入,时间轴/画布/参数面板一眼就懂。
  // 只在「没有任何存档」时提一次(WELCOME_KEY 记一次性标记,和「学一下」提示同一套做法)。
  const loadDemoRef = useRef<() => void>(() => {});
  useEffect(() => {
    // 标记要等真正弹过再写:StrictMode 下 effect 会挂载两次,先写标记的话,
    // 第一次写完、第二次看到标记退出,而第一次的定时器又被 cleanup 清掉 —— 谁都弹不出来
    const t = setTimeout(() => {
      try {
        if (localStorage.getItem(AUTOSAVE_KEY) || localStorage.getItem(WELCOME_KEY)) return;
        localStorage.setItem(WELCOME_KEY, "1");
      } catch {
        return; // 隐私模式:不打扰
      }
      if (
        window.confirm(
          "👋 第一次来?\n\n先载入一套 60 秒的示例编排吧 —— 按空格播放,点画布上的卡片改参数,\n时间轴、拖拽、导出都能直接上手试。\n\n(顶栏「🎬 示例」随时能再载入;取消则从空白开始)",
        )
      )
        loadDemoRef.current();
    }, 600);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 每 1.5 秒恢复导出状态并检查后台连接(切到别的标签页时不探,省得白费请求)。
  // 回到这个标签页立刻补探一次 —— 「昨天的页面被浏览器恢复了、服务其实没起」
  // 正是最常见的那一幕,这时候第一时间告诉他,别等他点了导入才失败。
  useEffect(() => {
    // 连着两次探不到才算掉线。一次就报会误伤:改 vite.config.ts 会让服务自己重启一下,
    // 导出跑满 CPU 时也可能慢一拍 —— 那几秒里弹一条「服务已停止」比不弹更让人慌。
    let miss = 0;
    const ping = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const r = await fetch(apiUrl("/api/export-status"), { cache: "no-store" });
        if (!r.ok) throw new Error(String(r.status));
        const status=await r.json();
        if(status.running){setExporting(true);setExportProg(status);}
        else if(status.result && status.startedAt!==seenExportRef.current){seenExportRef.current=status.startedAt;setExporting(false);setExportProg(null);setExportResult(status.result);}
        miss = 0;
        setOnline(true);
      } catch {
        miss += 1;
        if (miss >= 2) setOnline(false);
      }
    };
    ping();
    const id = window.setInterval(ping, 1500);
    document.addEventListener("visibilitychange", ping);
    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", ping);
    };
  }, []);

  /** 把一份存档/工程灌进编辑台:自动存档恢复与 ?project= / 库模式载入共用。 */
  const restoreStored = (raw: string) => {
    const saved = JSON.parse(raw);
    // 也走一遍 parseOverlay:导入 JSON 会做的字段迁移(letter-glitch 的 speed→flipMs 之类)
    // 和「认不出的卡跳过」,刷新恢复以前全跳过了 —— 升级后旧草稿翻动快 N 倍,就是这个原因。
    const { doc: migrated, dropped } = parseOverlay(saved);
    if (dropped?.length)
      console.warn("恢复上次编排时跳过了认不出的卡:", dropped.map((d) => `${d.kind}×${d.n}`).join(", "));
    if (!migrated) throw Error("自动存档格式有误。可先下载恢复副本，再导入有效工程。");
    setOverlay({...migrated, projectId: migrated.projectId || crypto.randomUUID()});
    originRef.current = migrated.reviewOrigin ?? saved.origin ?? null;
    if (migrated.srt) setSrt(migrated.srt);
    else if (Array.isArray(saved.srt) && saved.srt.length) setSrt(saved.srt);
    setSelCardId(migrated.cards[0]?.id ?? null);
    // 视频:落盘过的走 /_media/ 真实路径,刷新后直接恢复,不用重新导入。
    // 先探一下还在不在(用户可能清过 public/_media),不在就当没存过,别留个坏的 <video>。
    if (typeof saved.videoUrl === "string" && saved.videoUrl.startsWith("/")) {
      fetch(saved.videoUrl, { method: "HEAD" })
        .then((r) => r.ok && setVideoUrl(saved.videoUrl))
        .catch(() => {});
    }
  };

  useEffect(() => {
    // 被外部站点(Juwei 工具页)或独立站 ?project=<工程编号> 打开时,直接载入指定工程;
    // 带参数就只认参数,不再读本机最近存档,避免"点 A 卡片打开的是上次的稿"。
    const projectFile = launchOptions().project || new URLSearchParams(location.search).get("project");
    if (projectFile) {
      loadProject(projectFile)
        .then((data) => {
          restoreStored(JSON.stringify(data.doc));
          setLibraryId(data.id);
          setLibraryVersion(data.version);
        })
        .catch(() => {
          setRestoreWarning("指定的工程打不开，已停在本机最近一次自动存档。");
          try {
            const raw = localStorage.getItem(AUTOSAVE_KEY);
            if (raw) restoreStored(raw);
          } catch { /* 存档也读不了就空着 */ }
        })
        .finally(() => setStorageReady(true));
      return;
    }
    try {
      const raw = localStorage.getItem(AUTOSAVE_KEY);
      if (raw) restoreStored(raw);
    } catch {
      setRestoreWarning("自动存档读取失败，请先下载恢复副本");
    }
    setStorageReady(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 落盘过的预览视频自动当全局「口播视频」:运镜卡导出时要烤的,和预览里那条
  // 本来就是同一条。放在 effect 里而不是导入回调里,是因为「先导视频后导编排」
  // 和「先导编排后导视频」两种顺序都要覆盖到。已经手填过的不动。
  // 用户点过「清除」就不再往回填。以前的判断只看 `!overlay.cam`,清除把 cam 置空 →
  // 条件重新成立 → 立刻又填回去,那个「清除」按钮等于一个摆设。
  // 记的是「用户主动清过」这件事本身,不是「哪条视频挂过」:后者在刷新(存档里 cam 已带值,
  // 记号没机会写)和换编排(视频没变、记号还在,新编排永远挂不上)两种情况下都会失效。
  // 换视频 / 导入新编排 / 载入示例时把记号清掉:那是一次新的开始,该挂还得挂。
  const camClearedRef = useRef(false);
  useEffect(() => {
    if (!overlay || overlay.cam || !videoUrl?.startsWith("/")) return;
    if (camClearedRef.current) return;
    setOverlay((o) => (o && !o.cam ? { ...o, cam: videoUrl } : o));
  }, [overlay, videoUrl]);

  const autosaveOwner=useAutosaveOwner();
  const snapshot=useMemo(()=>overlay ? {overlay:projectDocument(overlay,srt,videoUrl,originRef.current),origin:originRef.current,srt,videoUrl:videoUrl?.startsWith('/')?videoUrl:undefined} : null,[overlay,srt,videoUrl]);
  const {status:saveStatus}=useProjectAutosave(snapshot,storageReady && !restoreWarning && autosaveOwner);
  const diskDocument=useMemo(()=>overlay?projectDocument(overlay,srt,videoUrl,originRef.current):null,[overlay,srt,videoUrl]);
  const liveDocument=useRef(diskDocument);liveDocument.current=diskDocument;
  const diskSaveStatus=useDiskAutosave(diskDocument,projectDir,storageReady && !restoreWarning && autosaveOwner,libraryId,libraryVersion);
  type Snap={overlay:OverlayDoc|null;srt:SrtLine[]|null;videoUrl:string|null;origin:OverlayDoc|null};
  const {pushHistory,undo,redo,undoRef}=useEditHistory<Snap>({overlay,srt,videoUrl,origin:originRef.current},snap=>{setOverlay(snap.overlay);setSrt(snap.srt);setVideoUrl(snap.videoUrl);originRef.current=snap.origin;setSelSrtIndex(null);setSelCardId(snap.overlay?.cards[0]?.id??null);setBulkNotice('');});

  // 编辑台总时长 = max(视频时长, 最后一张卡结束)
  const duration = useMemo(() => {
    const cardsEnd = overlay ? Math.max(...overlay.cards.map((c) => c.end), 0) : 0;
    return Math.max(cardsEnd, videoDur, ...(srt?.map(line => line.end) ?? []));
  }, [overlay, videoDur, srt]);

  useEffect(() => {
    const externalEnd = Math.max(videoDur, ...(srt?.map(line => line.end) ?? []), 0);
    setOverlay(doc => {
      if (!doc) return doc;
      const cards = resolvePersistentEnds(doc.cards, externalEnd);
      return cards === doc.cards ? doc : { ...doc, cards };
    });
  }, [overlay?.cards, videoDur, srt]);

  // 时钟(仅编辑台):有视频跟视频走(rAF 读 currentTime),没视频自走
  useEffect(() => {
    if (tab !== "edit" || !playing) return;
    const v = videoRef.current;
    let raf = 0;
    let last = performance.now();
    // 播放被浏览器拒绝时(极少见)老实退回暂停,不让 UI 假装在播
    if (v) v.play().catch(() => setPlaying(false));
    const tick = (now: number) => {
      if (v) {
        setCurT(v.currentTime);
        if (v.ended || v.currentTime >= duration) {
          setPlaying(false);
          return;
        }
      } else {
        // The first RAF timestamp can precede effect setup; never move the clock backwards.
        const dt = Math.max(0, (now - last) / 1000);
        last = now;
        let done = false;
        setCurT((t) => {
          const nt = t + dt;
          if (nt >= duration) {
            done = true;
            return duration;
          }
          return nt;
        });
        if (done) {
          setPlaying(false);
          return;
        }
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      if (v) v.pause();
    };
  }, [tab, playing, duration]);

  // 播放中移动播放头时保留在场卡片，暂停定位时按新帧还原进场动画。
  const seek = useCallback((t: number, pause = false) => {
    if (pause) setPlaying(false);
    if (pause || !playing) setPausedSeekToken(n => n + 1);
    setSeekToken(n => n + 1);
    curTRef.current = t;
    setCurT(t);
    if (videoRef.current) videoRef.current.currentTime = t;
  }, [playing]);

  useEffect(() => {
    if (tab !== "edit" || !seekToken) return;
    // 对齐刚挂载的卡内视频；连续拖动或恢复播放时始终读最新播放头。
    const align = () => alignCardVideos(curTRef.current);
    const frame = requestAnimationFrame(align);
    const timer = window.setTimeout(align, 260);
    return () => { cancelAnimationFrame(frame); clearTimeout(timer); };
  }, [seekToken, tab]);

  // 从效果库切回编辑台:把视频画面对回时间轴当前位置(效果库里它自己在循环)
  useEffect(() => {
    if (tab === "edit" && videoRef.current) {
      videoRef.current.currentTime = curTRef.current;
      if (!playing) videoRef.current.pause();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab]);

  // 最新播放状态存 ref,给全局快捷键读(避免每帧重挂监听)
  const selCardIdRef = useRef<string | null>(null);
  selCardIdRef.current = selCardId;
  const deleteRef = useRef<(id: string) => void>(() => {});
  const tabRef = useRef(tab);
  tabRef.current = tab;
  const durRef = useRef(0);
  durRef.current = duration;
  const togglePlayback = useCallback(() => {
    if (tabRef.current === "library") {
      const now = performance.now();
      // 在用户按键或点击时启动带声音的视频，兼容需要用户手势的浏览器。
      if (!libraryPlaying) void videoRef.current?.play().catch(() => {});
      setLibraryClock(clock => togglePreview(clock, now));
    } else if (durRef.current > 0) {
      setPlaying(value => !value);
    }
  }, [libraryPlaying]);

  // 全局快捷键(永远最高优先级;只在打字输入框里让位):
  // 空格 = 当前预览播放/暂停；← → = 快退/快进 0.5s，按住 Shift = 3s
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target instanceof HTMLElement ? e.target : document.body;
      const tag = el.tagName;
      // 滑杆等控件保留焦点，空格试听后还能继续用方向键微调。
      const inputType = tag === "INPUT" ? (el as HTMLInputElement).type : "";
      const typesText =
        el.isContentEditable ||
        tag === "TEXTAREA" ||
        (tag === "INPUT" && !["range", "number", "checkbox", "radio", "color", "button", "submit", "reset", "file"].includes(inputType));
      if ((e.code === "Space" || e.key === " ") && !typesText && !e.metaKey && !e.ctrlKey && !e.altKey) {
        if (e.defaultPrevented || e.isComposing || el.closest('dialog, [role="dialog"], [role="menu"]')) return;
        e.preventDefault();
        if (e.repeat) return;
        if (inputType === "number") el.blur(); // 提交右栏正在输入的精确数值
        togglePlayback();
        return;
      }
      const editingControl =
        el.isContentEditable ||
        tag === "TEXTAREA" ||
        tag === "SELECT" ||
        tag === "INPUT";
      // range/color/checkbox 也必须让浏览器自己接管键盘；否则方向键会被时间轴
      // 快进快捷键截走，看起来就像右栏控件失灵。
      if (editingControl) return;

      if ((e.metaKey || e.ctrlKey) && e.code === "KeyZ") {
        // ⌘Z 撤销 / ⇧⌘Z 重做(时间轴改动)
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
      } else if (
        (e.code === "Backspace" || e.code === "Delete") &&
        tabRef.current === "edit" &&
        selCardIdRef.current
      ) {
        // Delete = 删除选中的卡
        e.preventDefault();
        deleteRef.current(selCardIdRef.current);
      } else if (e.code === "ArrowLeft" || e.code === "ArrowRight") {
        // 两个模式都可用:效果库里用它挪 ➕ 的插入位置
        e.preventDefault();
        const step = (e.shiftKey ? 3 : 0.5) * (e.code === "ArrowLeft" ? -1 : 1);
        const nt = Math.min(Math.max(0, curTRef.current + step), durRef.current);
        seek(nt);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [togglePlayback, undo, redo, seek]);

  const applyImportedProject = (doc:OverlayDoc, keepCurrent:boolean, dropped?:{kind:string;n:number}[]) => {
    pushHistory(true);camClearedRef.current=false;
    const next={...doc,projectId:doc.projectId||crypto.randomUUID(),srt:doc.srt??(keepCurrent?srt??[]:[])};
    setOverlay(next);setSrt(next.srt.length?next.srt:null);originRef.current=next.reviewOrigin??structuredClone({...next,reviewOrigin:undefined});
    setSelCardId(next.cards[0]?.id??null);setSelSrtIndex(null);setLastDeletedCard(null);setTab('edit');seek(0,true);
    if(!keepCurrent || doc.previewVideo){setVideoUrl(doc.previewVideo??null);setVideoDur(0);}
    setLintIssues([...(dropped??[]).map(d=>({level:'error' as const,rule:'unknown-kind',message:`跳过了 ${d.n} 张「${d.kind}」——  认不出这种卡,其余卡已正常导入。注意:再导出 JSON 时这几张不会带回去,原文件留好`})),...lintOverlay(next,LINT_CFG,{ duration: durRef.current || undefined })]);
    setLintCollapsed(false);setPendingImport(null);setRestoreWarning('');
  };
  const handleImportJson = async (file:File|null) => {
    if(!file)return;
    try {if(file.size>32*1024*1024)throw new Error('JSON 超过 32 MB，请先按片段拆分编排后分别导入');
      const {doc,error,dropped}=parseOverlay(await file.text());if(!doc||error)throw new Error(error);
      if(!doc.projectName)doc.projectName=file.name.replace(/(?:\.overlay)?\.json$/i,'');
      if(overlay?.cards.length||srt?.length||videoUrl)setPendingImport({doc,dropped});else applyImportedProject(doc,false,dropped);
    }catch(e){alert('JSON 导入失败：'+String(e));}
  };

  /** 检查面板「忽略」:有卡的问题把规则写进那张卡(用户主动决定,随 JSON 保存);
   *  没卡的问题(如 quiet-gap)只从本次列表移除 */
  const handleLintIgnore = (issue: LintIssue) => {
    if (!issue.cardId || !overlay) {
      setLintIssues((arr) => arr.filter((x) => x !== issue));
      return;
    }
    const next: OverlayDoc = {
      ...overlay,
      cards: overlay.cards.map((c) => {
        if (c.id !== issue.cardId || c.lintOff === true) return c;
        const off = Array.from(
          new Set([...(Array.isArray(c.lintOff) ? c.lintOff : []), issue.rule]),
        );
        return { ...c, lintOff: off };
      }),
    };
    pushHistory(true);
    setOverlay(next);
    setLintIssues(lintOverlay(next, LINT_CFG, { duration: durRef.current || undefined }));
  };

  /** 检查面板「定位」:有卡选中那张卡并跳到进场时刻;只有时间点(空白段)就直接跳时间 */
  const handleLintLocate = (issue: LintIssue) => {
    const c = issue.cardId ? overlay?.cards.find((x) => x.id === issue.cardId) : undefined;
    if (!c && issue.at == null) return;
    setTab("edit");
    if (c) {
      setSelCardId(c.id);
      seek(c.start + 0.01);
    } else {
      seek(issue.at! + 0.01);
    }
  };

  /** 载入内置演示编排(public/demo/):示例 SRT + 示例 JSON,不需要自己的视频 */
  const handleLoadDemo = async () => {
    if ((overlay || srt?.length || videoUrl) && !confirm("载入示例会替换当前编排(可撤销),继续吗?")) return;
    try {
      const [jsonText, srtText] = await Promise.all([
        fetch(assetUrl("demo/demo-overlay.json")).then((r) => r.text()),
        fetch(assetUrl("demo/demo.srt")).then((r) => r.text()),
      ]);
      const { doc, error, dropped } = parseOverlay(jsonText);
      if (error || !doc) {
        alert(`❌ 示例载入失败:${error}`);
        return;
      }
      // 内置示例是按本档生成的,理论上不该有认不出的卡。真出现了就是发行版做漏了 ——
      // 留这行 warn 当信号,别让示例悄悄少几张卡还没人发现。
      if (dropped?.length)
        console.warn("[示例] 跳过了认不出的卡:", dropped.map((d) => `${d.kind}×${d.n}`).join(", "));
      const lines = parseSrt(srtText);
      pushHistory(true);
      camClearedRef.current = false;
      setSrt(lines.length ? lines : null);
      setOverlay({...doc,projectId:doc.projectId||crypto.randomUUID()});
      originRef.current = structuredClone(doc);
      setSelCardId(doc.cards[0]?.id ?? null);
      setSelSrtIndex(null);
      setTab("edit");
      seek(0, true);
      setLintIssues(lintOverlay(doc, LINT_CFG, { duration: durRef.current || undefined }));
      setLintCollapsed(false);
    } catch (e) {
      alert(`❌ 示例载入失败:${e}`);
    }
  };

  /** 字幕稿就位之后要做的事。拖进来的 SRT 和自动转写出来的走同一条路。
   *
   *  但「跳到编辑台、选中第一句」只属于**用户主动导入字幕**那一次。
   *  自动转写是换视频的副产物:人只是换了条片子,标签页不该被拽走 ——
   *  这正是这台编辑台最不该有的「东西自己变了」。所以默认只把字幕稿填上。 */
  const applySrtText = (text: string, opts?: { fromImport?: boolean }) => {
    let parsed;
    try {parsed=parseSrtDetailed(text);} catch(e){alert(String(e));return;}
    const {lines,warnings}=parsed;
    if(opts?.fromImport && warnings.length && !confirm(`有 ${warnings.length} 条字幕无效：\n${warnings.slice(0,5).join("\n")}\n继续导入 ${lines.length} 条有效字幕？`))return;
    if (!lines.length) {
      alert("❌ SRT 解析失败:没读到任何字幕条。");
      return;
    }
    pushHistory(true);
    setSrt(lines);
    setOverlay(o => o ?? {version: 1, captionsVisible:true, cards: [],projectId:crypto.randomUUID()});
    setRestoreWarning('');
    if (!opts?.fromImport) return;
    setSelCardId(null);
    setSelSrtIndex(0);
    seek(lines[0].start, true);
    setTab("edit");
  };
  const handleImportSrt = async (file: File | null) => {
    if (!file) return;
    applySrtText(await file.text(), { fromImport: true });
  };

  const handleExportJson = () => {
    if (overlay && !jsonIntent.current) {
      setJsonSaveDir(projectDir || jsonLastDir || exportDir || defaultExportDir);
      setJsonSaveOpen(true);
    }
  };
  const saveExportJson = async (chooseOther: boolean):Promise<boolean> => {
    if(!overlay || jsonIntent.current)return false;
    jsonIntent.current=true;setSavingJson(true);
    const doc=projectDocument(overlay,srt,videoUrl,originRef.current);
    try {
      const dir=jsonSaveDir.trim().replace(/^"(.*)"$/, '$1');
      const file=chooseOther ? await exportProjectJson(doc,dir) : await saveProjectFile('json',dir,doc);
      if(!file)return false;
      const separator=Math.max(file.lastIndexOf('/'),file.lastIndexOf('\\'));
      const savedDir=chooseOther && separator>0 ? file.slice(0,separator) : !chooseOther ? dir : '';
      if(savedDir){setJsonLastDir(savedDir);try{localStorage.setItem(JSON_EXPORT_DIRECTORY_KEY,savedDir);}catch{/* 本次会话仍可继续保存 */}}
      setJsonSaveOpen(false);
      setBulkNotice('工程 JSON 已保存：'+file);
      fetch(apiUrl('/api/review-log'),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({savedAt:new Date().toISOString(),origin:originRef.current,final:doc})}).catch(()=>{});
      return true;
    }catch(e){alert('保存工程 JSON 失败：'+String(e));return false;}
    finally{jsonIntent.current=false;setSavingJson(false);}
  };

  /** 只清字幕稿。整条清空走 handleClearOverlay,那个连卡片一起清。 */
  const handleClearSrt = () => {
    pushHistory(true);
    setSrt(null);
  };

  /** 改一句字幕的文字。时间不动 —— 转写的时间戳是逐字对齐的,准;错的只是字。
   *  改成空的就当没改:空字幕条导出成 SRT 会被解析器当坏块丢掉,那一句就凭空消失了。 */
  const fmtSec = (sec: number) => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, "0")}`;
  const handleEditSrtLine = (i: number, text: string) => {
    const t = text.replace(/\s*\n\s*/g, " ").trim();
    if (!srt || !srt[i] || !t || t === srt[i].text) return;
    const line = srt[i];
    // 字幕卡里的同一句一起改,和字幕稿算同一步 —— ⌘Z 一下两边一起回去,
    // 不会出现「字幕稿撤回了、成片里的字还是新的」这种半截状态。
    let missed = 0;
    const cards = overlay?.cards.map((c) => {
      if (c.kind !== "caption-track" || typeof c.params.lines !== "string") return c;
      const r = syncCaptionLine(c.params.lines, line.start, line.end, t);
      if (!r.hit) {
        missed++;
        return c;
      }
      return { ...c, params: { ...c.params, lines: r.table } };
    });
    pushHistory(true);
    setSrt(srt.map((l, k) => (k === i ? { ...l, text: t } : l)));
    if (overlay && cards) setOverlay({ ...overlay, cards });
    if (missed)
      alert(
        `字幕稿已改好,但字幕卡里没找到这一句(${fmtSec(line.start)} 起)。\n\n` +
          "多半是排编排时把相邻几句合并过,时间对不上。\n" +
          "选中字幕卡,在右栏字幕表里手动改一下那一行。",
      );
  };

  const handleClearOverlay = () => {
    // 「清空」清的是这一条编排:卡片 + 字幕稿 + 自动存档。以前只清卡片,字幕稿原样留着,
    // 下一条片子的卡就长在上一条的字幕上 —— 这也是「清除不干净」的一份。
    // 导入的视频不在此列,它有自己的「清除」按钮,不该被这里顺手带走。
    if (!confirm(`清空这条编排?\n\n卡片和字幕稿都会清掉(导入的视频不受影响)。\n可以用 ${/Mac|iPhone|iPad/.test(navigator.platform) ? "⌘" : "Ctrl+"}Z 撤销。`))
      return;
    pushHistory(true);
    try{if (autosaveOwner) localStorage.removeItem(AUTOSAVE_KEY);}catch{/* The save status reports storage errors. */}
    setOverlay(null);
    setSrt(null);
    setSelCardId(null);
    setSelSrtIndex(null);
    seek(0, true);
  };

  loadDemoRef.current = handleLoadDemo;

  // 当前时间点应显示的卡片(编辑台)
  // 提前 0.05s 挂载:进场动画要等 2 帧才触发,提前量让"可见的出现"正卡在 start 上
  // 版式运镜首尾相接的卡先串起来(后一张从前一张的框位变过去),导出那边同样处理
  setDocStyleKits(overlay?.styleKits);
  const activeCards = useMemo(
    () =>
      overlay
        ? withStyleDoc(withCamChain(withLayoutChain(
            visibleCards(overlay),
            curT,
          ), docRatio, overlay.emph), docRatio, curT).filter((c) => curT >= c.start - 0.05 && curT < c.end)
        : [],
    [overlay, curT, docRatio],
  );
  const renderCards = useMemo(() => {
    if (!overlay) return [];
    const renderDoc = withSrtCaptionTrack(overlay, srt);
    const baseRuntimeCaption = renderDoc.cards.find((c) => c.id === SRT_CAPTION_CARD_ID);
    const activeSrtIndex = srt?.findIndex((line) => curT >= line.start && curT < line.end) ?? -1;
    const activeSrtStyle = activeSrtIndex >= 0 && srt ? resolvedSrtStyle(srt[activeSrtIndex]) : null;
    // 运行时字幕也走 CardShell，给拖拽逻辑当前句的位置，鼠标落下时才能从现值继续拖。
    // 真正的视觉位移仍由 CaptionTrack 的 --hud-ox/oy 完成；CardShell 本身是 display:contents。
    const runtimeCaption = baseRuntimeCaption && activeSrtStyle
      ? {
          ...baseRuntimeCaption,
          params: {
            ...baseRuntimeCaption.params,
            offsetX: activeSrtStyle.offsetX,
            offsetY: activeSrtStyle.offsetY,
            __captionSize: activeSrtStyle.captionSize,
          },
        }
      : baseRuntimeCaption;
    return runtimeCaption && curT >= runtimeCaption.start - 0.05 && curT < runtimeCaption.end
      ? [...activeCards, runtimeCaption]
      : activeCards;
  }, [overlay, srt, curT, activeCards]);

  const selCard = overlay?.cards.find((c) => c.id === selCardId) ?? null;
  // 已在本会话换过卡的旧草稿,可以从首次换卡前的撤销记录补齐初始快照。
  const beforeFirstSwap = selCard?.kindBackups && !selCard.initialKind
    ? undoRef.current.map((s) => s.overlay?.cards.find((c) => c.id === selCard.id))
      .filter((c) => c && !c.kindBackups).at(-1)
    : undefined;
  const initialKind = selCard?.initialKind ?? (beforeFirstSwap
    ? { kind: beforeFirstSwap.kind, params: beforeFirstSwap.params, seg: beforeFirstSwap.seg }
    : undefined);
  // 「第几层」只在和它同时出现的卡里数 —— 全局第几张对观众没意义,同屏谁压谁才有
  const layerInfo = (() => {
    if (!overlay || !selCard) return undefined;
    const co = overlay.cards.filter(
      (c) => c.start < selCard.end && c.end > selCard.start,
    );
    return { index: co.findIndex((c) => c.id === selCard.id) + 1, total: co.length };
  })();

  // 编辑选中卡片的参数(编辑台)
  // 一次改一批参数(预设应用走这里):必须用函数式 setOverlay。
  // 以前是 setOverlay({...overlay, …}),循环里连着调 N 次会 N 次都从同一份旧
  // overlay 出发 —— 只有最后一个 key 生效,应用预设看着就像"点了没反应"。
  const patchCardParams = (patch: Record<string, unknown>, forceHistory = false) => {
    if (!selCardId) return;
    if ("captionY" in patch) patch = { captionBottom: undefined, centerOnStage: false, ...patch };
    // 手动选落位时退出居中覆盖;拖动 offset 则继续以画面中心为基准微调。
    if ("position" in patch || "side" in patch) patch = { centerOnStage: false, ...patch };
    pushHistory(forceHistory);
    setOverlay((o) => {
      if (!o) return o;
      const colorPatch = patch.__localTextColor === false ? {} : ("color" in patch || "textColor" in patch)
        ? { __localTextColor: true, __textColorRev: nextTextColorRevision(o) }
        : {};
      return {
        ...o,
        cards: o.cards.map((c) =>
          c.id === selCardId ? { ...c, params: { ...c.params, ...patch, ...colorPatch } } : c,
        ),
      };
    });
  };
  const handleCardParamChange = (key: string, value: unknown) => {
    patchCardParams({ [key]: value });
  };
  const previewApplySetting = (key: string | string[], scope: BulkScope, selectedIds: string[]) => {
    if (!selCard || !overlay) return 0;
    const targetIds = bulkTargetIds(overlay.cards, selCard, scope, selectedIds);
    const keys = Array.isArray(key) ? key : [key];
    const preview = keys.reduce((cards, setting) =>
      applyCardSetting(cards, selCard, setting, undefined, targetIds), overlay.cards);
    return preview.filter((card, index) => card !== overlay.cards[index]).length;
  };
  const handleApplySetting = (key: string | string[], scope: BulkScope, selectedIds: string[]) => {
    if(!selCard || !overlay)return;
    const keys = Array.isArray(key) ? key : [key];
    const targetIds = bulkTargetIds(overlay.cards, selCard, scope, selectedIds);
    pushHistory(true);
    setOverlay(o => o ? {
      ...o,
      cards: keys.reduce((cards, setting) =>
        applyCardSetting(cards, selCard, setting, setting === "color" ? nextTextColorRevision(o) : undefined, targetIds), o.cards),
    } : o);
    const what = keys.some((item) => /offset|Offset|position|Position/.test(item)) ? "位置" :
      keys.some((item) => /scale|Scale|size|Size/.test(item)) ? "大小" : "设置";
    const preview = keys.reduce((cards, setting) =>
      applyCardSetting(cards, selCard, setting, setting === "color" ? nextTextColorRevision(overlay) : undefined, targetIds), overlay.cards);
    const count = preview.filter((card, index) => card !== overlay.cards[index]).length;
    setBulkNotice(`${what}已同步到 ${count} 张卡片`);
  };

  // 更换选中卡片的特效类型:内容搬家(标题/条目/节奏/落位/通用设置全部翻译到新卡)
  const handleCardKindChange = (kind: string, restore = false) => {
    if (!overlay || !selCardId) return;
    if (!EFFECTS.some((e) => e.id === kind)) return;
    const cur = overlay.cards.find((c) => c.id === selCardId);
    if (!cur || cur.kind === kind || !canSwapCardKind(cur.kind, kind)) return;
    pushHistory(true);
    setOverlay({
      ...overlay,
      cards: overlay.cards.map((c) =>
        c.id === selCardId
          ? swapOverlayCard({ ...c, initialKind }, kind, !restore && centerOnKindSwap, TIER.kindSwapCarry)
          : c,
      ),
    });
    // 选中卡可能已不在当前播放头处。落在起点边界容易被视频 seek 的帧精度
    // 推到卡片出现前一帧；暂停并跳到卡片中点，换完即可稳定看到新卡。
    seek((cur.start + cur.end) / 2, true);
  };

  const handleRestoreInitialKind = () => {
    if (!overlay || !selCard || !initialKind) return;
    const source = { ...selCard, initialKind };
    const restored = restoreInitialCard(source);
    if (restored === source) return;
    pushHistory(true);
    setOverlay({ ...overlay, cards: overlay.cards.map((c) => c.id === selCard.id ? restored : c) });
    seek((selCard.start + selCard.end) / 2, true);
  };

  // 全局底色同步到所有卡。透明会批量关掉「显示底板」；之后仍可单独重开某张卡。
  const handleGlobalTheme = (theme: "dark" | "light" | "transparent") => {
    if (!overlay) return;
    pushHistory(true);
    if (theme === "transparent") {
      setSrt((lines) => lines?.map((line) => ({
        ...line,
        style: { ...(line.style ?? {}), surface: false },
      })) ?? null);
      setOverlay({
        ...overlay,
        canvasTransparent: true,
        cards: overlay.cards.map((c) => ({
          ...c,
          params: { ...c.params, surface: false },
        })),
      });
      return;
    }
    const palette = theme === "light"
      ? { background: "#f5f2ec", color: "#1a2540" }
      : { background: "#17191d", color: "#f6f5ef" };
    setSrt((lines) => lines?.map((line) => ({
      ...line,
      style: { ...(line.style ?? {}), surface: true },
    })) ?? null);
    setOverlay({
      ...overlay,
      theme,
      canvasTransparent: undefined,
      cards: overlay.cards.map((c) => ({
        ...c,
        params: { ...c.params, theme, surface: true, ...palette },
      })),
    });
  };

  // 删除卡片(时间轴选中后 Delete / 右栏按钮)
  const handleDeleteCard = (id: string) => {
    const index = overlay?.cards.findIndex((card) => card.id === id) ?? -1;
    const removed = index >= 0 ? overlay?.cards[index] : undefined;
    if (!removed) return;
    pushHistory(true);
    setLastDeletedCard({ card: { ...removed, params: { ...removed.params } }, index });
    setOverlay((o) =>
      o ? { ...o, cards: o.cards.filter((c) => c.id !== id) } : o,
    );
    setSelCardId((cur) => (cur === id ? null : cur));
  };

  // 全局设置里给一整套风格选配方:写进整片,这套风格的卡单独选过的配方也改回跟随整片(可撤销)
  const handleStyleKitAll = (style: string, recipe: StyleRecipe | undefined) => {
    if (!overlay) return;
    pushHistory(true);
    setOverlay((o) => {
      if (!o) return o;
      const kits = { ...o.styleKits };
      if (recipe) kits[style] = recipe; else delete kits[style];
      const cards = o.cards.map((c) => {
        if (styleSetOf(c.kind)?.id !== style) return c;
        const def = EFFECTS.find((e) => e.id === c.kind);
        const { recipeData: _drop, ...params } = c.params;
        return { ...c, params: { ...params, recipe: (def?.defaults as Record<string, unknown> | undefined)?.recipe ?? "" } };
      });
      return { ...o, cards, styleKits: Object.keys(kits).length ? kits : undefined };
    });
  };

  const handleMinimalMode = (enabled: boolean) => {
    if (!overlay) return;
    pushHistory(true);
    setOverlay({ ...overlay, minimalMode: enabled ? true : undefined });
  };
  deleteRef.current = handleDeleteCard; // 给全局快捷键(Delete)用

  const handleRestoreDeletedCard = () => {
    if (!lastDeletedCard) return;
    const { card, index } = lastDeletedCard;
    pushHistory(true);
    setOverlay((current) => {
      if (!current) return { version: 1, captionsVisible:true, cards: [card] };
      if (current.cards.some((item) => item.id === card.id)) return current;
      const cards = current.cards.slice();
      cards.splice(Math.min(index, cards.length), 0, card);
      return { ...current, cards };
    });
    setSelCardId(card.id);
    setLastDeletedCard(null);
    seek(card.start + 0.01);
  };

  // 时间轴色块拖拽:直接写回某张卡的起止时间
  const handleCardTimes = (id: string, start: number, end: number) => {
    pushHistory();
    setOverlay((o) =>
      o
        ? {
            ...o,
            // 常驻卡(钉板等)手动拖了结尾 → 切回「手动」,否则自动延长会把结尾又弹回去
            cards: o.cards.map((c) => (c.id !== id ? c : {
              ...c, start, end,
              params: PERSISTENT_KINDS.has(c.kind) && Math.abs(end - c.end) > 0.001
                ? { ...c.params, durationMode: "manual" } : c.params,
            })),
          }
        : o,
    );
  };

  /**
   * 叠放:把选中卡片在 cards 数组里挪位置。
   * 画布是按数组顺序画的(backdropFirst 只把底幕类提到最前),**排在后面的压在上面**。
   * 只在"和它时间上有重叠"的卡之间挪 —— 跟不同时出现的卡换先后没有任何视觉意义,
   * 白白把数组搅乱。挪不动(上面/下面没有重叠的卡了)就原样返回。
   */
  const handleCardLayer = (dir: "up" | "down" | "top" | "bottom") => {
    if (!overlay || !selCardId) return;
    const cards = overlay.cards.slice();
    const i = cards.findIndex((c) => c.id === selCardId);
    if (i < 0) return;
    const me = cards[i];
    const hit = (c: OverlayCard) => c.id !== me.id && c.start < me.end && c.end > me.start;
    let j = -1;
    if (dir === "up") for (let k = i + 1; k < cards.length; k++) { if (hit(cards[k])) { j = k; break; } }
    if (dir === "top") for (let k = cards.length - 1; k > i; k--) { if (hit(cards[k])) { j = k; break; } }
    if (dir === "down") for (let k = i - 1; k >= 0; k--) { if (hit(cards[k])) { j = k; break; } }
    if (dir === "bottom") for (let k = 0; k < i; k++) { if (hit(cards[k])) { j = k; break; } }
    if (j < 0) return;
    pushHistory();
    cards.splice(i, 1);
    // 往上挪:插到目标后面(删掉自己后目标退了一格,插在 j 正好就是它后面)
    // 往下挪:插到目标前面(目标索引比自己小,删除不影响它,插在 j 就是它前面)
    cards.splice(j, 0, me);
    setOverlay({ ...overlay, cards });
  };

  // 编辑选中卡片的出现/消失时间(秒)
  const handleCardTimeChange = (key: "start" | "end", value: number) => {
    if (!overlay || !selCardId || !Number.isFinite(value)) return;
    pushHistory();
    setOverlay({
      ...overlay,
      cards: overlay.cards.map((c) => {
        if (c.id !== selCardId) return c;
        const next = { ...c, [key]: value, params: key === "end" && PERSISTENT_KINDS.has(c.kind)
          ? { ...c.params, durationMode: "manual" } : c.params };
        return next.end > next.start ? next : c;
      }),
    });
  };

  // 画布直接拖拽/滚轮:给卡片参数打补丁(不触发重放)
  const handleNudge = (cardId: string | null, patch: Record<string, unknown>) => {
    if (cardId === SRT_CAPTION_CARD_ID) {
      const index = srt?.findIndex((line) => curT >= line.start && curT < line.end) ?? -1;
      if (index < 0) return;
      const stylePatch: Partial<SrtLineStyle> = {};
      if (typeof patch.offsetX === "number") stylePatch.offsetX = patch.offsetX;
      if (typeof patch.offsetY === "number") stylePatch.offsetY = patch.offsetY;
      if (typeof patch.captionSize === "number") stylePatch.captionSize = patch.captionSize;
      if (!Object.keys(stylePatch).length) return;
      pushHistory();
      setSrt((lines) =>
        lines?.map((line, i) =>
          i === index ? { ...line, style: { ...(line.style ?? {}), ...stylePatch } } : line,
        ) ?? null,
      );
      return;
    }
    if (cardId) {
      pushHistory();
      setOverlay((o) =>
        o
          ? {
              ...o,
              cards: o.cards.map((c) =>
                c.id === cardId ? { ...c, params: { ...c.params, ...patch } } : c,
              ),
            }
          : o,
      );
    } else {
      setParamsById((prev) => ({
        ...prev,
        [selectedId]: { ...prev[selectedId], ...patch },
      }));
    }
  };

  // 效果库 → 时间轴:把当前效果(带调好的参数)插到当前时刻
  const handleAddToTimeline = () => {
    const start = Math.round(curTRef.current * 10) / 10;
    const baseCards = overlay?.cards ?? [];
    let n = baseCards.length + 1;
    while (baseCards.some((c) => c.id === `card-${n}`)) n++;
    const card = {
      id: `card-${n}`,
      kind: selectedId,
      start,
      // 整段演示类的卡默认给足 15 秒,其他卡 5 秒
      end: start + addSecFor(selectedId, paramsById[selectedId]),
      params: { ...paramsById[selectedId], ...(PERSISTENT_KINDS.has(selectedId) ? { durationMode: "project" } : {}) },
    };
    pushHistory(true);
    setOverlay((o) =>
      o
        ? { ...o, cards: [...o.cards, card] }
        : { version: 1 as const, captionsVisible:true, projectId:crypto.randomUUID(), theme: paramsById[selectedId]?.theme, style: activeStyle || undefined, cards: [card] },
    );
    setSelCardId(card.id);
    // 以前这里 setTab("edit") 把人甩回编辑台:点一下整个界面就变了,是最容易
    // 让人失去方向的一种反馈,想连着加三张卡也得来回切。时间轴两个模式都常驻,
    // 新卡在轨道上直接看得见,不用换页确认。
  };

  const lastOnlyCardRef = useRef<string | undefined>(undefined);
  // 库模式:顶栏工程名双击就地改名,只改名字、编号不变(编号是宿主拼 URL 用的)
  const renameEmbedProject = async (name: string) => {
    const id = embedFile;
    if (!id) return;
    const prev = overlay?.projectName || "";
    const apply = (next: string) => setOverlay((o) => (o ? { ...o, projectName: next } : o));
    apply(name); // 先在本地生效,失败再退回去
    try {
      const saved = await renameProject(id, name);
      apply(saved);
      const notify = launchOptions().onRenamed;
      if (notify) notify({ id, name: saved });
      else if (window.parent !== window) window.parent.postMessage({ type: "overlay:renamed", id, name: saved }, "*");
    } catch (e) {
      apply(prev);
      alert(`❌ 工程改名失败:${e instanceof Error ? e.message : String(e)}`);
    }
  };
  const backToOverlayList = () => {
    const onBack = launchOptions().onBack;
    if (onBack) onBack();
    else if (window.parent !== window) window.parent.postMessage({ type: "overlay:back" }, "*");
    else history.back();
  };
  const retryExport = () => handleExport(lastOnlyCardRef.current);
  const handleExport = async (onlyCardId?: string) => {
    if (embed) {
      // 库模式(嵌在 Juwei 页面里):导出走导出面板里的服务端任务,成品自动入资产库
      setExportDialog(true);
      return;
    }
    if (exporting || exportIntent.current) return;
    if (tab === "edit" && (!overlay || (overlay.cards.length === 0 && !srt?.length))) {
      alert("时间轴上还没有卡片:先 📥 导入 JSON,或去 ✨ 效果库 ➕ 加入卡片。");
      return;
    }
    lastOnlyCardRef.current = onlyCardId;
    // 单卡导出先校验(带口播画面的卡不能单出),别等选完文件夹才报错
    if (onlyCardId) {
      try { buildExportJob({doc:overlay,scale:fxScale,srt,library:false,effectId:selectedId,params:paramsById[selectedId],seconds:exportSec,speed:animSpeed,videoScale,onlyCardId}); }
      catch (e) { alert(e instanceof Error ? e.message : String(e)); return; }
    }
    if (tab === "edit" && overlay?.ratio === "v" && !overlay.cam &&
        overlay.cards.some(card => effectiveTier(card.params) !== "still")) {
      alert("竖屏运镜需要先导入口播原视频，才能把工作台里缩小后的人物画面写入 MOV。请先导入视频，再导出。");
      return;
    }
    let destination: string | null = null;
    exportIntent.current=true;setChoosingExportDir(true);
    try{destination=await chooseSaveFolder(projectDir || exportDir || defaultExportDir,'导出透明 MOV');}
    catch(e){alert('选择导出位置失败：'+String(e));}
    finally{exportIntent.current=false;setChoosingExportDir(false);}
    if(!destination)return;
    changeExportDir(destination);
    setExportResult(null);
    setExporting(true);
    // 完成时发系统通知(切去别的应用也能收到);先申请权限
    if ("Notification" in window && Notification.permission === "default")
      Notification.requestPermission().catch(() => {});
    // 每秒轮询导出进度,驱动右下角进度浮窗
    const poll = window.setInterval(async () => {
      try {
        const r = await fetch(apiUrl("/api/export-status"));
        const p = await r.json();
        if (p.running) setExportProg(p);
      } catch {
        /* 服务器重启等瞬时失败,忽略 */
      }
    }, 1000);
    // 学习闭环:定稿导出时也落一份「初选 vs 终选」日志
    if (tab === "edit" && overlay) {
      fetch(apiUrl("/api/review-log"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          savedAt: new Date().toISOString(),
          origin: originRef.current,
          final: overlay,
        }),
      }).catch(() => {});
      maybeShowLearnTip();
    }
    try {
      // 导出帧率:默认 NTSC 29.97fps(30000/1001),相机/手机原片按 30 导会越走越快 ——
      // 166s 累计漂移约 5 帧,片尾能看出动效和口型对不上。原片是录屏或 50/60 帧的,
      // 在「全局设置 → 导出帧率」选成一致的(存在编排里,随工程走)。
      const body=buildExportJob({doc:tab==='library'?{...(overlay??{version:1 as const,cards:[]}),style:activeStyle||undefined}:overlay,scale:fxScale,srt,library:tab==='library',effectId:selectedId,params:paramsById[selectedId],seconds:exportSec,speed:animSpeed,videoScale,onlyCardId});
      lastExportRef.current={...body,outputDir:destination,outputs:includeWebm?['mov','webm']:['mov'],fastPng,compatibilityMode,parallelFrames,exportMode:streaming?'stream':'sequence'};
      const res = await fetch(apiUrl("/api/export"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(lastExportRef.current),
      });
      // 线上试玩版没有导出后端(逐帧渲染要本地无头 Chrome + ffmpeg):给友好提示,不甩报错。
      // 判断依据只能是「返回的不是 JSON」—— 静态托管会回 HTML(404 或 SPA 回退)。
      // 不能用 !res.ok:本地导出失败时服务端返回的是 500 + JSON,里面带着真正的
      // 失败原因,当成"线上版"会把这条信息直接丢掉,客户和你都不知道到底为什么失败。
      if (!(res.headers.get("content-type") ?? "").includes("json")) {
        alert(
          "🌐 当前是线上试玩版,不支持导出。\n\n导出透明 MOV 需要在本地运行:\n  git clone 仓库 → npm install → npm run dev\n\n完整步骤见 README「快速开始」。",
        );
        return;
      }
      const data = await res.json();
      setExportResult(data);
      if (data.cancelled) return;
      if (data.ok) {
        if ("Notification" in window && Notification.permission === "granted")
          new Notification("✅ 动效层导出完成", {
            body: data.mov ? `MOV 已就绪:${String(data.mov).split("/").pop()}` : "PNG 序列已就绪",
          });
        if (!data.mov) {
          alert(
            "⚠️ 只导出了 PNG 序列,没有生成 MOV。\n\n" +
              "原因:本机没有装 ffmpeg(合成透明视频要用它)。\n\n" +
              "装好之后重新导出即可:\n" +
              "  macOS:   brew install ffmpeg\n" +
              "  Windows: winget install --id Gyan.FFmpeg -e\n\n" +
              `PNG 序列已经在这儿了:\n${data.dir}`,
          );
          return;
        }
        const files = [
          data.mov ? `🎞 透明 MOV(剪映直接拖):\n${data.mov}` : null,
          data.webm ? `🌐 透明 WebM(小体积):\n${data.webm}` : null,
          data.dir ? `🖼 PNG 序列 ${data.frames} 帧 @ ${data.fps}fps:\n${data.dir}` : null,
        ]
          .filter(Boolean)
          .join("\n\n");
        alert(`✅ 导出完成!\n\n${files}`);
      } else {
        alert(exportFailureMessage(data));
      }
    } catch (e) {
      alert(`❌ 导出失败:${e}`);
    } finally {
      window.clearInterval(poll);
      setExporting(false);
      setExportProg(null);
    }
  };


  // 和 AI 助手交接编排的固定位置。synced 用来显示「有改动没同步」。
  //
  // 取回走的检查和「📥 导入 JSON」是同一套(parseOverlay 做字段迁移、跳过认不出的卡,
  // 然后自动体检)—— 少了它,AI 写回一份带老字段或新卡的 JSON 会直接白屏,
  // 而不是给一句看得懂的话。没有跟导入合成一个函数,是因为两处有两个**故意**的差别:
  //   1. 取回不问「要替换当前编排吗」—— 用户刚点的就是取回,再问一遍是噪音;
  //   2. 取回**不动 originRef**。那是「AI 初选快照」,取回拿到的是 AI 改的第二版、
  //      第三版,认成初选的话复盘基准就一路往后漂(这正是 535 行那个老毛病的来历)。
  const overlayFile = useOverlayFile(diskDocument, srt, (raw) => {
    const { doc, error, dropped } = parseOverlay(raw);
    if (error || !doc) {
      alert(`❌ 取回的编排读不出来:${error ?? "格式不对"}\n\n文件还在,没有改动你手上这份。`);
      return false;
    }
    pushHistory(true);
    camClearedRef.current = false;
    const sameProject = !doc.projectId || doc.projectId === overlay?.projectId;
    setOverlay({...doc, projectId:doc.projectId || overlay?.projectId || crypto.randomUUID()});
    setSrt(doc.srt ?? (sameProject ? srt : null));
    if (!sameProject) { setVideoUrl(doc.previewVideo ?? null); originRef.current = doc.reviewOrigin ?? structuredClone(doc); }
    setRestoreWarning('');
    setSelCardId(doc.cards[0]?.id ?? null);
    setTab("edit");
    seek(0, true);
    setLintIssues([
      ...(dropped ?? []).map((d) => ({
        level: "error" as const,
        rule: "unknown-kind",
        message: `跳过了 ${d.n} 张「${d.kind}」——  认不出这种卡。注意:再同步回去时这几张不会带上,原文件留好`,
      })),
      ...lintOverlay(doc, LINT_CFG, { duration: durRef.current || undefined }),
    ]);
    setLintCollapsed(false);
    return true;
  });

  // 完成本期之后那句提醒。学一下不自动跑:编辑台没法替客户跟 AI 开口,
  // 而且学习会改他的偏好文件,得他自己说。这里只把那三个字递到他手边。
  const [finishedEpisode, setFinishedEpisode] = useState<{ dest: string; learnLog: boolean; copied?: boolean } | null>(null);
  const handleArchive = async () => {
    const name = window.prompt(
      "完成本期,开新一期\n\n" +
        "这一期的编排和字幕会存进 exports/归档/,并记下「AI 排的 vs 你改完的」,\n" +
        "然后清空编辑台。\n\n给这一期起个名字(留空就只用日期):",
      "",
    );
    if (name === null) return; // 点了取消
    const archivedDocument = JSON.stringify(diskDocument);
    const done = await overlayFile.archive(name.trim());
    if (!done) return;
    if (archivedDocument !== JSON.stringify(liveDocument.current)) {
      alert(`已存进 ${done.dest}。收尾期间有新编辑，当前编辑台已保留，请另行保存。`);
      return;
    }
    pushHistory(true);
    if (autosaveOwner) localStorage.removeItem(AUTOSAVE_KEY);
    setOverlay(null);
    setSrt(null);
    setVideoUrl(null); originRef.current = null;
    setSelCardId(null);
    seek(0, true);
    setFinishedEpisode(done);
  };

  const handleVideo = async (file: File | null) => {
    if (videoBusy) return;
    camClearedRef.current = false; // 换了视频,之前那次「清除」不作数
    // 记住换之前的主视频:下面落盘成功后,如果全局「口播视频」(overlay.cam)就是它,要跟着换。
    // 以前不换 —— 自动挂载只在 cam 为空时生效,换视频后 cam 还指着上一条:预览里运镜卡
    // 圆窗放的是新视频(预览用 videoUrl),导出烤进去的却是旧的(导出用 doc.cam),而且没有任何提示。
    // 只在「cam 等于旧主视频」时换:用户在侧栏手动选过别的口播视频,那是他的选择,不动。
    const prevUrl = videoUrl;
    setVideoUrl((prev) => {
      if (prev?.startsWith("blob:")) URL.revokeObjectURL(prev);
      return null;
    });
    if (!file) {
      setVideoDur(0);
      setPlaying(false);
      return;
    }
    setPlaying(false);
    setVideoBusy(true);
    // 先落盘换一个真实路径:刷新后能自动恢复,无头 Chrome 导出时也读得到。
    // 线上试玩版没有这个后端,退回 blob 地址 —— 那种情况下刷新仍需重新导入。
    try {
      const r = await fetch(apiUrl("/api/media"), {
        method: "POST",
        headers: { "x-filename": encodeURIComponent(file.name) },
        body: file,
      });
      // 非 2xx 也要把响应体读出来:后台写盘失败时会认真回一句原因(500 + JSON),
      // 以前 `r.ok ? … : null` 直接把它扔了,页面一声不吭退回 blob,用户以为导入成功了
      const d = await r.json().catch(() => null);
      if (d?.ok && d.url) {
        if (overlay?.projectId !== liveDocument.current?.projectId) { alert("视频上传期间工程已切换，当前工程保持不变。请在需要的工程中重新导入视频。"); return; }
        setVideoUrl(d.url);
        setOverlay((o) => (o && o.cam && o.cam === prevUrl ? { ...o, cam: d.url } : o));
        return;
      }
      alert(
        `❌ 视频落盘失败:${d?.error ?? `HTTP ${r.status}`}\n\n` +
          "先用临时地址预览;这种情况下刷新要重新导入,导出时也带不上口播。",
      );
    } catch (e) {
      // 本地服务没在跑的时候会走到这儿。以前这里一声不吭地退回 blob,用户不知道后台已经
      // 掉线,只会觉得「刷新一次素材就没了」。和其他三个上传入口一样弹一句人话;
      // 顶部横幅交给心跳去判(它要连续两次探不到才报,这里一次失败就翻旗会闪一下又消失)。
      alert(`❌ 视频落盘失败:${uploadErrText(e)}`);
    } finally {
      setVideoBusy(false);
    }
    setVideoUrl(URL.createObjectURL(file));
  };

  // 效果库当前效果。selectedId 一直来自 EFFECTS,理论上找得到,
  // 但别再用 ! 假装 —— 真找不到就退回第一张,不要往下传 undefined。
  const effect = useMemo(
    () => EFFECTS.find((e) => e.id === selectedId) ?? EFFECTS[0],
    [selectedId],
  );
  const params = paramsById[selectedId];
  const previewClock = tab === "library" ? libraryClock : null;
  useLibraryAudio(selectedId, params, exportSec, previewClock, !!overlay?.breath);

  const handleParamChange = (key: string, value: unknown) => {
    setParamsById((prev) => ({
      ...prev,
      [selectedId]: { ...prev[selectedId], [key]: value,
        ...((key === "color" || key === "textColor") ? {
          __localTextColor: true,
          __textColorRev: nextTextColorRevision(overlay, Object.values(prev).map((p) => Number(p.__textColorRev))),
        } : {}),
        ...(key === "captionY" ? {captionBottom: undefined, centerOnStage: false} : {}) },
    }));
    // 参数实时更新画面，重播交给明确的重播按钮；连续输入不打断当前动画。
  };

  const handleSelect = (id: string) => {
    setSelectedId(id);
    restartPreview();
    if (tab === "library") void videoRef.current?.play().catch(() => {});
  };
  const replayLibrary = () => {
    restartPreview();
    if (tab === "library" && videoRef.current) {
      videoRef.current.currentTime = 0;
      void videoRef.current.play().catch(() => {});
    }
  };

  // 参数面板:编辑台改选中的卡,效果库改当前效果
  const inEdit = tab === "edit";
  const panelEffect =
    // 这里以前的 ! 是「整页白屏」的根因:编排里只要有一张本档没有的卡,
    // 查出来就是 undefined。现在照实传下去,由 ParamsPanel 说清楚是哪张。
    inEdit && selCard ? EFFECTS.find((e) => e.id === selCard.kind) : effect;
  const panelParams = inEdit && selCard ? selCard.params : params;
  const panelOnChange = inEdit && selCard ? handleCardParamChange : handleParamChange;
  // 批量改(预设):编辑台走一次 setOverlay,单卡预览合成一次 setParamsById
  const panelOnChangeMany = (patch: Record<string, unknown>) => {
    if (inEdit && selCard) return patchCardParams(patch, true);
    setParamsById((prev) => ({ ...prev, [selectedId]: { ...prev[selectedId], ...patch,
      ...(patch.__localTextColor !== false && ("color" in patch || "textColor" in patch) ? {
        __localTextColor: true,
        __textColorRev: nextTextColorRevision(overlay, Object.values(prev).map((p) => Number(p.__textColorRev))),
      } : {}) } }));
    // 一次改多项也保持当前预览时刻。
  };

  const selSrtLine = selSrtIndex == null ? null : srt?.[selSrtIndex] ?? null;
  const handleSrtTextChange = handleEditSrtLine;
  const handleSrtStyleChange = (index: number, patch: Partial<SrtLineStyle>) => {
    pushHistory();
    setSrt((lines) =>
      lines?.map((line, i) =>
        i === index ? { ...line, style: { ...(line.style ?? {}), ...patch, ...(patch.textColor ? {__textColorRev:nextTextColorRevision({...overlay,srt:lines})} : {}) } } : line,
      ) ?? null,
    );
  };
  const handleApplySrtStyleToAll = () => {
    if (!selSrtLine) return;
    const style = {...resolvedSrtStyle(selSrtLine),__textColorRev:nextTextColorRevision({...overlay,srt:srt??[]})};
    pushHistory(true);
    setSrt((lines) => lines?.map((line) => ({ ...line, style: { ...style } })) ?? null);
  };

  const setPanelWidth = (side: "left" | "right", width: number, persist = false) => {
    const min = side === "left" ? 180 : 240;
    const bodyWidth = appBodyRef.current?.getBoundingClientRect().width ?? window.innerWidth;
    const other = side === "left" ? rightPanelWidth : leftPanelWidth;
    // 小窗口也允许侧栏调整；只保留一条可操作的中间预览区。
    const max = Math.max(min, Math.min(640, bodyWidth - other - 180));
    const next = Math.round(Math.min(max, Math.max(min, width)));
    if (side === "left") setLeftPanelWidth(next);
    else setRightPanelWidth(next);
    if (persist) {
      try {
        localStorage.setItem(side === "left" ? LEFT_PANEL_WIDTH_KEY : RIGHT_PANEL_WIDTH_KEY, String(next));
      } catch { /* 本次会话仍然生效 */ }
    }
  };

  const beginPanelResize = (side: "left" | "right", e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.preventDefault();
    const startX = e.clientX;
    const startWidth = side === "left" ? leftPanelWidth : rightPanelWidth;
    let latestWidth = startWidth;
    const root = document.documentElement;
    const previousCursor = root.style.cursor;
    const previousUserSelect = root.style.userSelect;
    root.style.cursor = "col-resize";
    root.style.userSelect = "none";
    setResizingPanel(side);

    const move = (event: PointerEvent) => {
      const delta = side === "left" ? event.clientX - startX : startX - event.clientX;
      const min = side === "left" ? 180 : 240;
      const bodyWidth = appBodyRef.current?.getBoundingClientRect().width ?? window.innerWidth;
      const other = side === "left" ? rightPanelWidth : leftPanelWidth;
      const max = Math.max(min, Math.min(640, bodyWidth - other - 180));
      latestWidth = Math.round(Math.min(max, Math.max(min, startWidth + delta)));
      if (side === "left") setLeftPanelWidth(latestWidth);
      else setRightPanelWidth(latestWidth);
    };
    const stop = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", stop);
      window.removeEventListener("pointercancel", stop);
      root.style.cursor = previousCursor;
      root.style.userSelect = previousUserSelect;
      setResizingPanel(null);
      setPanelWidth(side, latestWidth, true);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", stop);
    window.addEventListener("pointercancel", stop);
  };

  // 顶栏与嵌入侧栏共用的模式切换:进效果库时从头播放预览
  const switchTab = (next: StudioTab) => {
    if (next === "library" && tab !== next) {
      restartPreview();
      void videoRef.current?.play().catch(() => {});
    }
    setTab(next);
  };

  return (
    <div
      className={`app${embed ? " is-embed" : ""}`}
      /* 拖文件进窗口即导入:视频 → 垫底预览,JSON → 时间轴 */
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        const f = e.dataTransfer.files?.[0];
        if (!f) {
          alert("❌ 没有读到文件——请从「访达」把文件本体拖进来(从应用里直接拖可能拖不出文件)。");
          return;
        }
        if (f.type.startsWith("video/") || /\.(mp4|mov|webm|m4v)$/i.test(f.name)) {
          handleVideo(f);
        } else if (f.type === "application/json" || /\.json$/i.test(f.name)) {
          handleImportJson(f);
        } else if (/\.srt$/i.test(f.name)) {
          handleImportSrt(f);
        } else {
          alert(`❌ 不认识的文件类型:${f.name}(支持视频 mp4/mov/webm、overlay JSON 和 SRT 字幕)`);
        }
      }}
    >
      {!online && (
        <div className="offline-bar">
          ⚠️ 本地服务已停止 —— 这个页面还开着,但导入、上传、导出都不会成功。
          回到启动时那个终端窗口,重新运行 <code>npm run dev</code>(或再双击一次启动器),然后刷新本页。
        </div>
      )}
      <ProjectFonts assets={overlay?.fontAssets}/>
      {!autosaveOwner && <div className="save-warning">此页未取得自动保存权限（可能已有其他编辑页）。请手动另存本页编辑；关闭其他编辑页并刷新后再继续。</div>}
      {restoreWarning && <div className="save-warning">{restoreWarning}<button onClick={()=>{const raw=localStorage.getItem(AUTOSAVE_KEY)||localStorage.getItem(BACKUP_KEY)||'{}';const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([raw],{type:'application/json'}));a.download='工程恢复副本.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);}}>下载恢复副本</button><button onClick={()=>{try{const saved=JSON.parse(localStorage.getItem(BACKUP_KEY)||'{}');const result=parseOverlay(saved.overlay);if(!result.doc)throw new Error(result.error);applyImportedProject({...result.doc,srt:result.doc.srt??saved.srt},false);}catch(e){alert('恢复失败：'+String(e));}}}>恢复上一份存档</button><button onClick={()=>setRestoreWarning('')}>已保留副本，继续编辑</button></div>}
      {pendingImport && <div className="project-modal" role="dialog" aria-modal="true" aria-label="打开工程"><div><h2>打开工程</h2><p>选择是否保留当前字幕和预览视频。新文件自带的字幕优先使用。</p><button onClick={()=>applyImportedProject(pendingImport.doc,false,pendingImport.dropped)}>作为新工程打开</button><button onClick={()=>applyImportedProject(pendingImport.doc,true,pendingImport.dropped)}>保留当前字幕和视频</button><button onClick={()=>setPendingImport(null)}>取消</button></div></div>}
      {finishedEpisode && <div className="project-modal" role="dialog" aria-modal="true" aria-label="这期做完了"><div>
        <h2>✅ 这期做完了</h2>
        <p>已存进:<br/><code>{finishedEpisode.dest}</code><br/>编辑台已清空,可以开新一期了。</p>
        {finishedEpisode.learnLog && <p>跟 AI 说一句<b>「学一下」</b>,它会对比「它排的」和「你改完的」,把你的习惯问你确认后记下来 —— 下一期它会更懂你的口味。</p>}
        {finishedEpisode.learnLog && <button onClick={()=>{void navigator.clipboard?.writeText("学一下").then(()=>setFinishedEpisode(f=>f&&{...f,copied:true}),()=>{});}}>{finishedEpisode.copied ? "✓ 已复制" : "复制「学一下」"}</button>}
        <button onClick={()=>setFinishedEpisode(null)}>好的</button>
      </div></div>}
      {jsonSaveOpen && <div className="project-modal" role="dialog" aria-modal="true" aria-label="导出编排 JSON"><div>
        <h2>导出编排 JSON</h2>
        <label className="project-directory-label" htmlFor="json-save-dir">保存文件夹（也可粘贴完整路径）</label>
        <input id="json-save-dir" className="ctrl-input json-save-dir" value={jsonSaveDir} onChange={event=>setJsonSaveDir(event.target.value)} placeholder="请输入完整文件夹路径" disabled={savingJson}/>
        <button disabled={savingJson || !jsonSaveDir.trim()} onClick={()=>{void saveExportJson(false);}}>{savingJson ? '保存中…' : '保存到此位置'}</button>
        <button disabled={savingJson} onClick={()=>{void saveExportJson(true);}}>浏览其他文件夹…</button>
        <button disabled={savingJson} onClick={()=>setJsonSaveOpen(false)}>取消</button>
      </div></div>}
      <TopBar
        tab={tab}
        onTab={(next) => {
          switchTab(next);
        }}
        curT={curT}
        saveStatus={saveStatus.includes('失败')?saveStatus:(diskSaveStatus||saveStatus)}
        duration={duration}
        playing={inEdit ? playing : libraryPlaying}
        selectedCardNumber={inEdit && selCardId ? (overlay?.cards.findIndex((card) => card.id === selCardId) ?? -1) + 1 : 0}
        total={overlay?.cards.length ?? 0}
        selectedSrtNumber={inEdit && selSrtIndex != null ? selSrtIndex + 1 : 0}
        srtTotal={srt?.length ?? 0}
        videoPickerRef={videoPickerRef}
        muted={muted}
        onToggleMute={() => {
          setMuted((m) => !m);
          if (tab === "library" && libraryPlaying) void videoRef.current?.play().catch(() => {});
        }}
        onPlayPause={togglePlayback}
        onReset={() => seek(0, true)}
        onImportJson={handleImportJson}
        overlaySynced={overlayFile.synced}
        canSync={Boolean(overlay?.cards.length) || Boolean(srt?.length)}
        overlayNote={overlayFile.note}
        overlayBusy={overlayFile.busy}
        onSyncOverlay={overlayFile.sync}
        onPullOverlay={() => void overlayFile.pull()}
        onArchiveOverlay={() => void handleArchive()}
        overlayAiReady={overlayFile.aiReady}
        overlaySyncNudge={overlayFile.syncNudge}
        onExportJson={handleExportJson}
        hasSrt={(srt?.length ?? 0) > 0}
        onImportSrt={handleImportSrt}
        onLoadDemo={handleLoadDemo}
        effectName={effect.name}
        onReplay={replayLibrary}
        exporting={exporting || choosingExportDir || savingJson}
        hasVideo={videoUrl !== null}
        videoBusy={videoBusy}
        onVideo={handleVideo}
        includeWebm={includeWebm}
        onIncludeWebm={setIncludeWebm}
        compatibilityMode={compatibilityMode}
        onCompatibilityMode={changeCompatibilityMode}
        fastPng={fastPng}
        onFastPng={setFastPng}
        streaming={streaming}
        onStreaming={setStreaming}
        parallelFrames={parallelFrames}
        onParallelFrames={setParallelFrames}
        exportSec={exportSec}
        onExportSec={setExportSec}
        onExport={() => handleExport()}
        selCardSec={(() => { const c = selCardId && selCardId !== SRT_CAPTION_CARD_ID ? overlay?.cards.find(x => x.id === selCardId) : undefined; return c ? c.end - c.start : null; })()}
        onExportCard={() => selCardId && handleExport(selCardId)}
        globalTheme={overlay?.canvasTransparent ? "transparent" : (overlay?.theme ?? "dark")}
        videoScale={videoScale}
        onVideoScale={setVideoScale}
        animSpeed={animSpeed}
        onAnimSpeed={setAnimSpeed}
        onGlobalTheme={handleGlobalTheme}
        minimalMode={overlay?.minimalMode === true}
        onMinimalMode={handleMinimalMode}
        styleKits={overlay?.styleKits}
        usedStyles={[...new Set((overlay?.cards ?? []).map((c) => styleSetOf(c.kind)?.id).filter((s): s is string => !!s))]}
        onStyleKitAll={handleStyleKitAll}
        ratio={docRatio}
        onRatio={(r) => {pushHistory(true);setOverlay(o=>o?{...o,
          ratio:r==="v"||r==="4:3"?r:undefined,
          cards:switchRatioLayout(o.cards,docRatio,r)}:o);}}
        vtierBg={overlay?.vtierBg ?? ""}
        onVtierBg={(bg) => {pushHistory(true);setOverlay(o=>o?{...o,vtierBg:bg||undefined}:o);}}
        fxScale={fxScale}
        onFxScale={setFxScale}
        skin={overlay?.skin ?? ""}
        onSkin={(s) => setOverlay((o) => (o ? { ...o, skin: s || undefined } : o))}
        form={form}
        onForm={pickForm}
        palette={palette}
        onPalette={setPalette}
        hasDoc={!!overlay}
        font={overlay?.font ?? ""}
        onFont={(f) => {
          pushHistory(true);
          setOverlay((o) => (o ? { ...o, font: f || undefined } : o));
        }}
        exportFps={overlay?.exportFps ?? 29.97}
        onExportFps={(f) => {
          pushHistory(true);
          setOverlay((o) => (o ? { ...o, exportFps: f === 29.97 ? undefined : f } : o));
        }}
        glow={!!overlay?.glow}
        solid={!!overlay?.solid}
        onToggleGlow={() => {
          pushHistory(true);
          setOverlay((o) => (o ? { ...o, glow: !o.glow } : o));
        }}
        onToggleSolid={() => {
          pushHistory(true);
          setOverlay((o) => (o ? { ...o, solid: !o.solid } : o));
        }}
        breath={!!overlay?.breath}
        onToggleBreath={() => {
          pushHistory(true);
          setOverlay((o) => (o ? { ...o, breath: o.breath ? undefined : true } : o));
        }}
        emph={overlay?.emph ?? ""}
        onEmph={(m) => {
          pushHistory(true);
          setOverlay((o) => (o ? { ...o, emph: m === "plate" || m === "outline" || m === "bare" ? m : undefined } : o));
        }}
        inkColor={overlay?.inkColor ?? ""}
        onInkColor={(c) => {
          pushHistory(true);
          setOverlay((o) => (o ? {
            ...o,
            inkColor: c || undefined,
            inkColorRev: nextTextColorRevision({...o,srt:srt??[]}, Object.values(paramsById).map((p) => Number(p.__textColorRev))),
          } : o));
        }}
        onUnifyAccent={(accent) => {
          // 批量改写:把每张卡的 accent 参数直接改掉(不是盖一层),
          // 改完各卡参数面板显示的就是新值,之后还能单张调回去。force 压一步撤销。
          pushHistory(true);
          setOverlay((o) =>
            o
              ? {
                  ...o,
                  cards: o.cards.map((c) =>
                    "accent" in (c.params ?? {})
                      ? { ...c, params: { ...c.params, accent } }
                      : c,
                  ),
                }
              : o,
          );
        }}
        showGuides={showGuides}
        onToggleGuides={() => setShowGuides((v) => !v)}
        showPerson={showPerson}
        onTogglePerson={() => setShowPerson((v) => !v)}
        embed={embed}
        projectName={overlay?.projectName}
        onBack={backToOverlayList}
        onRenameName={renameEmbedProject}
      />
      <div className="mobile-panels"><button aria-expanded={leftOpen} onClick={()=>{setLeftOpen(!leftOpen);setRightOpen(false);}}>卡片与字幕</button><button aria-expanded={rightOpen} onClick={()=>{setRightOpen(!rightOpen);setLeftOpen(false);}}>参数设置</button></div>
      <div
        ref={appBodyRef}
        className={`app-body ${leftOpen?"left-open":""} ${rightOpen?"right-open":""}`}
        style={{
          "--left-panel-width": `${leftPanelWidth}px`,
          "--right-panel-width": `${rightPanelWidth}px`,
        } as CSSProperties}
      >
      <Sidebar
        tab={tab}
        effects={EFFECTS}
        selectedId={selectedId}
        onSelect={handleSelect}
        onReplay={replayLibrary}
        overlay={overlay}
        selCardId={selCardId}
        selSrtIndex={selSrtIndex}
        sideColor={overlay?.sideColor ?? ""}
        onSideColor={(c) => {pushHistory(true);setOverlay((o) => (o ? { ...o, sideColor: c || undefined } : o));}}
        srt={srt}
        captionsVisible={overlay?.captionsVisible !== false}
        onCaptionsVisible={(visible) => {
          pushHistory(true);
          setOverlay((o) => (o ? { ...o, captionsVisible: visible, autoSrt: visible } : o));
        }}
        curT={curT}
        onImportSrt={handleImportSrt}
        onClearSrt={handleClearSrt}
        onEditSrtLine={handleEditSrtLine}
        onSelectSrtLine={(index) => {
          setLastDeletedCard(null);
          setSelCardId(null);
          setSelSrtIndex(index);
          const line = srt?.[index];
          if (line) seek(line.start + 0.01);
        }}
        onSelectCard={(id) => {
          setLastDeletedCard(null);
          setSelSrtIndex(null);
          setSelCardId(id);
          const c = overlay?.cards.find((x) => x.id === id);
          if (c) seek(c.start + 0.01);
        }}
        onClearOverlay={handleClearOverlay}
        onTab={embed ? switchTab : undefined}
      />

      <div
        className={`panel-resize panel-resize-left ${resizingPanel === "left" ? "is-dragging" : ""}`}
        role="separator"
        aria-label="调整左侧窗口宽度"
        aria-orientation="vertical"
        aria-valuemin={180}
        aria-valuemax={640}
        aria-valuenow={leftPanelWidth}
        tabIndex={0}
        onPointerDown={(e) => beginPanelResize("left", e)}
        onDoubleClick={() => setPanelWidth("left", 320, true)}
        onKeyDown={(e) => {
          if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
          e.preventDefault();
          e.stopPropagation();
          setPanelWidth("left", leftPanelWidth + (e.key === "ArrowRight" ? 16 : -16), true);
        }}
      />

      <main className="stage-col">
        <PreviewClockContext.Provider value={previewClock}>
        <Canvas
          effect={effect}
          params={params}
          playToken={playToken}
          seekToken={pausedSeekToken}
          showGuides={showGuides}
          showPerson={showPerson}
          videoUrl={videoUrl}
          canvasTransparent={overlay?.canvasTransparent}
          minimalMode={overlay?.minimalMode}
          fxScale={fxScale}
          overlayCards={inEdit ? renderCards : null}
          now={curT}
          allCards={inEdit ? overlay?.cards : null}
          vtierBg={overlay?.vtierBg}
          playing={inEdit ? playing : libraryPlaying}
          overlayTheme={overlay?.theme}
          glow={overlay?.glow ?? false}
          solid={overlay?.solid ?? false}
          breath={overlay?.breath ?? false}
          emph={overlay?.emph}
          font={overlay?.font}
          ratio={docRatio}
          skin={overlay?.skin}
          docStyle={activeStyle}
          sideColor={overlay?.sideColor}
          inkColor={overlay?.inkColor}
          inkColorRev={overlay?.inkColorRev}
          videoMuted={muted}
          videoScale={videoScale}
          animSpeed={animSpeed}
          videoElRef={(el) => (videoRef.current = el)}
          onVideoMeta={setVideoDur}
          onImportVideo={() => videoPickerRef.current?.click()}
          onNudge={handleNudge}
          selectedCardId={selCardId}
          onPickCard={(id) => {
            if (id === SRT_CAPTION_CARD_ID) {
              const index = srt?.findIndex((line) => curT >= line.start && curT < line.end) ?? -1;
              if (index >= 0) {
                setLastDeletedCard(null);
                setSelCardId(null);
                setSelSrtIndex(index);
              }
              return;
            }
            setLastDeletedCard(null);
            setSelSrtIndex(null);
            setSelCardId(id);
          }}
        />
        </PreviewClockContext.Provider>
        {/* 时间线两个模式都常驻:效果库里它标记 ➕ 的插入位置 */}
        <TimelineBar
          compact={tab === "library"}
          duration={duration}
          t={curT}
          cards={overlay?.cards ?? []}
          selectedId={selCardId}
          shown={activeCards.length}
          onSeek={seek}
          onSelect={(id) => {
            setLastDeletedCard(null);
            setSelSrtIndex(null);
            setSelCardId(id);
          }}
          onTimes={handleCardTimes}
        />
      </main>

      <div
        className={`panel-resize panel-resize-right ${resizingPanel === "right" ? "is-dragging" : ""}`}
        role="separator"
        aria-label="调整右侧窗口宽度"
        aria-orientation="vertical"
        aria-valuemin={240}
        aria-valuemax={640}
        aria-valuenow={rightPanelWidth}
        tabIndex={0}
        onPointerDown={(e) => beginPanelResize("right", e)}
        onDoubleClick={() => setPanelWidth("right", 340, true)}
        onKeyDown={(e) => {
          if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
          e.preventDefault();
          e.stopPropagation();
          setPanelWidth("right", rightPanelWidth + (e.key === "ArrowLeft" ? 16 : -16), true);
        }}
      />

      {inEdit && selSrtLine && selSrtIndex != null ? (
        <SubtitlePanel
          line={selSrtLine}
          index={selSrtIndex}
          onTextChange={(text) => handleSrtTextChange(selSrtIndex, text)}
          onStyleChange={(patch) => handleSrtStyleChange(selSrtIndex, patch)}
          onApplyAll={handleApplySrtStyleToAll}
        />
      ) : <ParamsPanel
        ratio={docRatio}
        minimalMode={overlay?.minimalMode === true}
        globalBreath={overlay?.breath === true}
        effect={panelEffect}
        params={panelParams}
        onChange={panelOnChange}
        onChangeMany={panelOnChangeMany}
        styleKits={overlay?.styleKits}
        onStyleKit={inEdit && overlay ? (style, recipe) => {
          pushHistory(true);
          setOverlay((o) => {
            if (!o) return o;
            const next = { ...o.styleKits };
            if (recipe) next[style] = recipe; else delete next[style];
            return { ...o, styleKits: Object.keys(next).length ? next : undefined };
          });
        } : undefined}
        onApplyAll={inEdit && selCard ? handleApplySetting : undefined}
          onPreviewApply={inEdit && selCard ? previewApplySetting : undefined}
          projectCards={overlay?.cards ?? []}
        card={inEdit ? selCard : null}
        editMode={inEdit}
        onLayer={handleCardLayer}
        layer={layerInfo}
        onTimeChange={handleCardTimeChange}
        onKindChange={handleCardKindChange}
        centerOnKindSwap={centerOnKindSwap}
        onCenterOnKindSwap={handleCenterOnKindSwap}
        onRestoreKind={selCard?.previousKind && selCard.kindBackups?.[selCard.previousKind]
          ? () => handleCardKindChange(selCard.previousKind!, true) : undefined}
        onRestoreInitialKind={initialKind ? handleRestoreInitialKind : undefined}
        initialKindName={EFFECTS.find((e) => e.id === initialKind?.kind)?.name}
        onDelete={handleDeleteCard}
        deletedCard={lastDeletedCard?.card}
        onRestoreDeleted={handleRestoreDeletedCard}
        onAddToTimeline={handleAddToTimeline}
        addAt={curT}
        addSec={addSecFor(selectedId, paramsById[selectedId])}
        playhead={curT}
      />}
      </div>

      {/* 导出面板:独立站走本机导出,库模式(embed + 工程编号)走 Juwei 服务端任务并自动入资产库 */}
      <Suspense fallback={null}>
        <VideoExport
          open={exportDialog}
          close={() => setExportDialog(false)}
          selection={inEdit ? selCard : null}
          onSaveProject={() => {
            if (!overlay) return;
            if (embed) {
              // 库模式写不了用户本机目录:直接下载同名 JSON
              const doc = projectDocument(overlay, srt, videoUrl, originRef.current);
              const blob = new Blob([JSON.stringify(doc, null, 2)], { type: "application/json" });
              const url = URL.createObjectURL(blob);
              const a = document.createElement("a");
              a.href = url;
              a.download = `${overlay.projectName || "未命名工程"}.json`;
              a.click();
              setTimeout(() => URL.revokeObjectURL(url), 1000);
            } else {
              handleExportJson();
            }
          }}
          onExportJson={() => {
            if (embed) {
              if (!overlay) return;
              const doc = projectDocument(overlay, srt, videoUrl, originRef.current);
              const blob = new Blob([JSON.stringify(doc, null, 2)], { type: "application/json" });
              const url = URL.createObjectURL(blob);
              const a = document.createElement("a");
              a.href = url;
              a.download = `${overlay.projectName || "未命名工程"}.json`;
              a.click();
              setTimeout(() => URL.revokeObjectURL(url), 1000);
            } else {
              handleExportJson();
            }
          }}
          library={tab === "library"}
          document={overlay}
          projectDir={projectDir}
          title={effect.name}
          effectId={selectedId}
          params={paramsById[selectedId]}
          scale={fxScale}
          speed={animSpeed}
          videoScale={videoScale}
          onBusy={setExporting}
          onTimelineExport={() => {}}
          onConfigure={() => setExportDialog(true)}
          embed={embed}
          projectId={libraryId}
          onFps={(rate) => setOverlay((o) => (o && (o.exportFps ?? 29.97) !== rate ? { ...o, exportFps: rate } : o))}
        />
      </Suspense>

      {/* 导出进度浮窗(右下角):渲染帧数 + 预计剩余 + 合成阶段 */}
      {exporting && <ExportProgress prog={exportProg} onCancel={cancelExport} />}
      {!exporting && exportResult && <div className="export-result" role="status"><b>{exportResult.cancelled?"导出已取消":exportResult.ok?"导出完成":"导出失败"}</b><span>{exportResult.mov||exportResult.error}</span>{exportResult.mov && <button onClick={()=>fetch(apiUrl("/api/export-open"),{method:"POST"}).then(r=>r.json()).then(d=>{if(!d.ok)alert(d.error);})}>打开输出文件夹</button>}{!exportResult.ok && <button onClick={retryExport}>按当前设置重试</button>}<button onClick={()=>setExportResult(null)}>关闭</button></div>}
      {bulkNotice && <div className="bulk-notice" role="status">{bulkNotice}<button onClick={() => { if (!bulkNotice.startsWith('工程 JSON 已保存：')) undo(); setBulkNotice(""); }}>{bulkNotice.startsWith('工程 JSON 已保存：') ? '关闭' : '撤销'}</button></div>}

      {/* 检查器浮窗(左下角):导入 JSON 自动体检的结果,只提醒不阻断 */}
      {lintIssues.length > 0 && (
        <LintPanel
          issues={lintIssues}
          collapsed={lintCollapsed}
          onToggle={() => setLintCollapsed((v) => !v)}
          onClose={() => setLintIssues([])}
          onLocate={handleLintLocate}
          onIgnore={handleLintIgnore}
        />
      )}
    </div>
  );
}

function LintPanel({
  issues,
  collapsed,
  onToggle,
  onClose,
  onLocate,
  onIgnore,
}: {
  issues: LintIssue[];
  collapsed: boolean;
  onToggle: () => void;
  onClose: () => void;
  onLocate: (i: LintIssue) => void;
  onIgnore: (i: LintIssue) => void;
}) {
  const errors = issues.filter((i) => i.level === "error").length;
  return (
    <div className="lint-panel">
      <div className="lint-head" onClick={onToggle}>
        <span>
          🔍 体检:{errors > 0 && <b className="lint-err-count">{errors} 个必修</b>}
          {errors > 0 && issues.length > errors && " · "}
          {issues.length > errors && `${issues.length - errors} 个建议`}
        </span>
        <span className="lint-head-btns">
          <button
            onClick={(e) => {
              e.stopPropagation();
              onToggle();
            }}
          >
            {collapsed ? "展开" : "收起"}
          </button>
          <button
            onClick={(e) => {
              e.stopPropagation();
              onClose();
            }}
          >
            ✕
          </button>
        </span>
      </div>
      {!collapsed && (
        <div className="lint-list">
          {issues.map((i, idx) => (
            <div key={idx} className={`lint-item lint-${i.level}`}>
              <span className="lint-msg">
                {i.level === "error" ? "❌" : "⚠️"} {i.message}
              </span>
              <span className="lint-btns">
                {(i.cardId || i.at != null) && <button onClick={() => onLocate(i)}>定位</button>}
                <button title={i.cardId ? "写进这张卡,以后不再提醒" : "本次不再显示"} onClick={() => onIgnore(i)}>
                  忽略
                </button>
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function ExportProgress({ prog, onCancel }: { prog: ExportProgressState | null; onCancel:()=>void }) {
  const { pct, text, label } = exportProgressView(prog);
  return (
    <div className="export-prog" role="status">
      <div className="export-prog-head">
        <span>🎞 导出中</span><button onClick={onCancel}>取消导出</button>
        <b>{label}</b>
      </div>
      <div
        className="export-prog-bar"
        role="progressbar"
        aria-label="当前导出阶段"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pct ?? undefined}
      >
        <i style={{ width: `${pct ?? 2}%` }} />
      </div>
      <div className="export-prog-sub">{text}</div>
    </div>
  );
}
