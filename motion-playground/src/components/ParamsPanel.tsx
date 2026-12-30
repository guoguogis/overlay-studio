import { apiUrl } from "../apiBase";
import { SoundPicker } from "../audio/SoundPicker";
import { DemoTourRouteControl } from "./DemoTourRouteControl";
import { canApplyCardSetting } from "../overlay/applyCardSetting";
import { defaultStylePatch, pickStylePreset } from "../overlay/stylePresets";
import { Fragment, useEffect, useRef, useState, type ReactNode } from "react";
import { uploadErrText } from "../uploadErr";
import { TIER } from "../tierFlags";
import type { Control, EffectDef } from "../effects/types";
import { smallTextControls, smallTextSizeDefault, smallTextSizeKey } from "../effects/smallText";
import { EFFECT_GROUPS } from "../effects/registry";
import { REFINED_IDS } from "../effects/refinedIds";
import { EMPH_CONTROL } from "../effects/styles/emph";
import { BREATH_STILL } from "../effects/styles/breath";
import { isCaptionCardKind } from "../captions/timing.mjs";
import { kindColor } from "../effects/kindColor";
import type { OverlayCard } from "../overlay/types";
import { canSwapCardKind } from "../overlay/cardKind";
import { recommendedCardDuration } from "../overlay/recommendedDuration";
import { CUSTOM_FONTS } from "../fonts";
import type { BulkScope } from "../overlay/bulkScope";
import { StyleRecipePanel } from "./StyleRecipePanel";
import { styleSetOf } from "../effects/styleSets";
import type { StyleRecipe } from "../effects/styleRecipe";
import { chartNumber } from "../overlay/chartData";
import { parseDataItems } from "../effects/packs/params";
import { PERSISTENT_KINDS } from "../overlay/persistentDuration";
import { ACCENT_SWATCH, isAccentPalette } from "../effects/hud/accent";
interface ParamsPanelProps {
  /** 简约模式下外框固定为直角，隐藏不起作用的圆角滑块。 */
  minimalMode?: boolean;
  /** 整片呼吸感(doc.breath):单卡「呼吸感」开关没设时跟随它 */
  globalBreath?: boolean;
  /** 各套风格的整片配方 */
  styleKits?: Record<string, StyleRecipe>;
  onStyleKit?: (style: string, recipe: StyleRecipe | undefined) => void;
  onApplyAll?: (key: string | string[], scope: BulkScope, selectedIds: string[]) => void;
  onPreviewApply?: (key: string | string[], scope: BulkScope, selectedIds: string[]) => number;
  projectCards?: OverlayCard[];
  /** 一次改一批(应用预设):走一次状态更新,只占一步撤销 */
  onChangeMany?: (patch: Record<string, unknown>) => void;
  /** 查不到时是 undefined:编排里可能有本档没有的卡(基础版卡少),
      面板要能说清楚,不能崩 —— 见下面的 pp-empty 分支 */
  effect: EffectDef<any> | undefined;
  params: any;
  /** 画幅:竖版才给「竖版让位」这一栏 */
  ratio?: string;
  playhead?: number;
  onChange: (key: string, value: unknown) => void;
  /** 时间轴模式:当前选中的卡片(可编辑出现/消失时间) */
  card?: OverlayCard | null;
  /** 时间轴模式但没选卡:显示空状态引导 */
  editMode?: boolean;
  onTimeChange?: (key: "start" | "end", value: number) => void;
  /** 时间轴模式:把选中卡片替换成另一种特效 */
  onKindChange?: (kind: string) => void;
  centerOnKindSwap?: boolean;
  onCenterOnKindSwap?: (center: boolean) => void;
  onRestoreKind?: () => void;
  onRestoreInitialKind?: () => void;
  initialKindName?: string;
  /** 叠放:把选中卡片在渲染顺序里往上/下挪(只和同时出现的卡换先后) */
  onLayer?: (dir: "up" | "down" | "top" | "bottom") => void;
  /** 选中卡在"同时出现的卡"里排第几层(1 = 最底下) */
  layer?: { index: number; total: number };
  /** 时间轴模式:删除选中卡片 */
  onDelete?: (id: string) => void;
  /** 最近一次删除的卡片，用于在空状态中直接恢复 */
  deletedCard?: OverlayCard | null;
  onRestoreDeleted?: () => void;
  /** 效果库模式:把当前效果(连同调好的参数)插到时间轴的当前时刻 */
  onAddToTimeline?: () => void;
  /** 效果库模式:插入落点(秒),写进按钮文案让人按之前就知道加到哪 */
  addAt?: number;
  /** 效果库模式:插入后这张卡多长(秒),同样写进文案 */
  addSec?: number;
}

/** 落点文案用的 m:ss.s */
function fmt(t: number) {
  const m = Math.floor(t / 60);
  const s = (t % 60).toFixed(1).padStart(4, "0");
  return `${m}:${s}`;
}

/** 自己就是版式 / 会挪口播画面的卡,不能再放进分屏框 */
const SLOT_HOST_SKIP = new Set(["layout-shot", "pip-shrink", "focus-card", "screen-demo", "cam-frame", "demo-tour", "punch-zoom"]);

/** 所有卡片通用的大小滑块(画布滚轮同步改这个值)
    上限 2 → 3:贴边卡(封面叠放、截图墙这类)按自己的固定尺寸画,
    想让它在 1920×1080 里占到半屏,2 倍不够用。 */
const SCALE_CONTROL: Control = {
  key: "scale",
  label: "卡片大小",
  type: "range",
  min: 0.4,
  max: 3,
  step: 0.05,
  unit: "×",
};

const CAPTION_DETAIL_LABELS: Record<string, [string, string]> = {
  bounce: ["弹跳高度", "回弹力度"], reveal: ["逐字间隔", "上浮距离"],
  editorial: ["错落距离", "排版倾斜"], typewriter: ["打字速度", "光标显示（0 隐藏）"],
  karaoke: ["高亮速度", "高亮亮度"], wipe: ["擦入速度", "遮罩边缘"],
  wave: ["波浪高度", "波浪频率"], flip: ["翻转角度", "透视强度"],
  zoom: ["起始缩放", "推进速度"], slam: ["冲击强度", "震动幅度"],
  slide: ["滑入距离", "倾斜幅度"], drop: ["落下距离", "回弹高度"],
  tracking: ["起始字距", "最终字距"], focus: ["初始模糊", "变清速度"],
  glitch: ["错位强度", "闪动频率"], neon: ["发光强度", "光晕范围"],
  outline: ["描边粗细", "填色速度"], highlight: ["标记厚度", "标记透明度"],
  underline: ["下划线粗细", "文字间距"], split: ["拼合距离", "拼合速度"],
  shutter: ["开幕宽度", "展开速度"], orbit: ["旋入半径", "旋入角度"],
  elastic: ["拉伸幅度", "回稳速度"],
};

/** 竖版让位:默认不让；registry 的 vTier 只提供建议，不决定实际让位。 */
const VTIER_LABEL: Record<"still" | "half" | "full", string> = {
  still: "不让",
  half: "半让",
  full: "全让",
};
function vtierControl(suggested: "still" | "half" | "full" | undefined): Control {
  const hint = suggested && suggested !== "still" ? `；此卡建议${VTIER_LABEL[suggested]}` : "";
  return {
    key: "vTier",
    label: `竖版让位（同屏取最重${hint}）`,
    type: "select",
    options: [
      { label: "不让 · 人不动", value: "" },
      { label: "半让 · 人沉到下半屏", value: "half" },
      { label: "全让 · 人缩成角落小窗", value: "full" },
    ],
  };
}
/** 本卡让位底色:跟全局 / 自选颜色 / 图片 / 透明;只在这张卡让位时用 */
function vtierBgControls(mode: unknown): Control[] {
  return [
    {
      key: "vtierBgMode",
      label: "本卡让位底色（留空跟全局设置）",
      type: "select",
      options: [
        { label: "跟全局设置", value: "" },
        { label: "自选颜色", value: "color" },
        { label: "图片", value: "image" },
        { label: "透明", value: "transparent" },
      ],
    },
    ...(mode === "color" ? [{ key: "vtierBgColor", label: "本卡底色", type: "color" } as Control] : []),
    ...(mode === "image" ? [{ key: "vtierBgImg", label: "本卡背景图", type: "text", accept: "image/png,image/jpeg,image/webp" } as Control] : []),
  ];
}


const SPEED_CONTROL: Control = {
  key: "speed",
  label: "动画速度(此卡)",
  type: "range",
  min: 0.3,
  max: 3,
  step: 0.05,
  unit: "×",
};

// 单卡盖过顶栏整片「呼吸感」:没设跟随全局,关掉就是这张卡不微动(见 effects/styles/breath.tsx)
const BREATH_CONTROL: Control = { key: "breath", label: "呼吸感(此卡)", type: "toggle" };

/** 所有卡片通用的投影(把卡从画面里托出来;用 filter 不吃「文字光晕」总开关) */
const SHADOW_CONTROL: Control = {
  key: "shadow",
  label: "投影(把卡从画面里托出来)",
  type: "select",
  options: [
    { label: "无", value: "none" },
    { label: "柔和投影", value: "soft" },
    { label: "硬投影(参考片那种)", value: "hard" },
    { label: "深色描边", value: "outline" },
  ],
};

/** 中文输入法打出的全角竖线「｜」换成半角:卡里分隔多项(卡点秒、节点、标色词…)一律按半角 | 拆 */
const halfBar = (v: string) => v.replace(/｜/g, "|");

/* ---- 参数分组:内容 / 节奏 / 样式 / 落位与大小 ----
   一目了然的关键:先改什么字,再对什么节奏,再挑什么样式,最后摆哪里 */
type Group = "content" | "timing" | "style" | "layout";

const GROUP_META: { id: Group; label: string; en: string }[] = [
  { id: "content", label: "内容", en: "CONTENT" },
  { id: "timing", label: "节奏", en: "TIMING" },
  { id: "style", label: "样式", en: "STYLE" },
  { id: "layout", label: "落位与大小", en: "LAYOUT" },
];

function groupOf(c: Control): Group {
  if (c.key === "routeEdit") return "content";
  if (c.key === "bgLightness") return "style";
  if (["winSize", "winRatio", "camSize", "winW", "winX", "winY", "tilt", "safeBottom"].includes(c.key)) return "layout";
  // 卡内分块各自的位置 / 大小(发牌页头·牌区、传送带·出货台…)也归「落位与大小」
  if (["headX", "headY", "headScale", "gridX", "gridY", "gridScale", "flowX", "flowY", "trayX", "trayY", "zone", "boardW", "leftX", "leftY", "rightX", "rightY", "linkX", "linkY", "cardSize", "spotX", "spotY", "spotR", "card1X", "card1Y", "card2X", "card2Y", "card3X", "card3Y", "card4X", "card4Y"].includes(c.key)) return "layout";
  if (["keywordMode", "keywordIndex", "captionAlign"].includes(c.key)) return "content";
  if (["offsetX", "offsetY", "position", "side", "corner", "scale", "vTier", "vtierBgMode", "vtierBgColor", "vtierBgImg", "rotation", "captionBottom", "captionY", "boardWidth"].includes(c.key))
    return "layout";
  if (["speed", "sfx", "duration", "entrance", "exit", "easing", "captionSpeed", "captionSound", "captionVolume"].includes(c.key)) return "timing";
  if (["fontSize", "opacity", "blur", "glassAlpha", "radius", "borderRadius", "texture", "depth", "captionSize", "captionEmphasis"].includes(c.key)) return "style";
  if (c.key === "motion" || c.key === "popScale") return "timing";
  // 按规律兜底,免得新卡的位置/尺寸滑杆漏进「内容」:名字以 X/Y/W/H/Size/Scale/Width/Height 结尾的滑杆
  // 归「落位与大小」;字号和线条粗细是样式,不算
  if (c.type === "range" && /(X|Y|W|H|Size|Scale|Width|Height)$/.test(c.key))
    return /字号|粗细|描边/.test(c.label) ? "style" : "layout";
  if (c.type === "range" && (c.unit === "ms" || c.unit === "s")) return "timing";
  if (c.type === "select" || c.type === "toggle" || c.type === "color") return "style";
  return "content";
}

/* ---- 样式预设:仅复用外观与布局，保留当前卡的内容和时间。 ---- */
const PRESET_KEY = "fx-presets-v1";
type PresetStore = Record<string, { name: string; params: Record<string, unknown>; mode?: "style" | "full" }[]>;

function loadPresets(): PresetStore {
  try {
    return JSON.parse(localStorage.getItem(PRESET_KEY) ?? "{}");
  } catch {
    return {};
  }
}

function PresetRow({
  effectId,
  defaults,
  controls,
  params,
  onChange,
  onChangeMany,
}: {
  effectId: string;
  defaults: Record<string, unknown>;
  controls: Control[];
  params: any;
  onChange: (key: string, value: unknown) => void;
  onChangeMany?: (patch: Record<string, unknown>) => void;
}) {
  const [store, setStore] = useState<PresetStore>(loadPresets);
  const [sel, setSel] = useState("");
  const [previousStyle, setPreviousStyle] = useState<Record<string, unknown> | null>(null);
  const mine = store[effectId] ?? [];
  const persist = (next: PresetStore) => {
    setStore(next);
    localStorage.setItem(PRESET_KEY, JSON.stringify(next));
  };
  const save = (mode: "style" | "full") => {
    const name = window.prompt(mode === "style" ? "给这套样式起个名字：" : "给完整模板起个名字：")?.trim();
    if (!name) return;
    const clean = mode === "style" ? pickStylePreset(controls, params)
      : Object.fromEntries(Object.entries(params).filter(([key,value]) => !key.startsWith("__") && key!=="layoutByRatio" && value!==undefined));
    persist({
      ...store,
      [effectId]: [...mine.filter((p) => p.name !== name), { name, params: clean, mode }],
    });
    setSel(name);
  };
  const writePatch = (patch: Record<string, unknown>) => {
    // 一次更新，编辑台只增加一步撤销。
    if (onChangeMany) onChangeMany(patch);
    else for (const [key, value] of Object.entries(patch)) onChange(key, value);
  };
  const changeStyle = (patch: Record<string, unknown>) => {
    if (!Object.keys(patch).length) return;
    const restoreKeys = new Set(Object.keys(patch));
    // Applying a position exits centering; a subtitle baseline also clears its
    // legacy bottom override. Undo must restore those dependent layout values.
    if ("position" in patch || "side" in patch || "captionY" in patch) restoreKeys.add("centerOnStage");
    if ("captionY" in patch) restoreKeys.add("captionBottom");
    setPreviousStyle(Object.fromEntries([...restoreKeys].map(key => [key, params[key]])));
    writePatch(patch);
  };
  const apply = (name: string) => {
    setSel(name);
    const p = mine.find((x) => x.name === name);
    if (!p) return;
    // 旧预设也重新过滤，不能把历史保存的业务数值或内部状态带回来。
    changeStyle(p.mode === "full" ? p.params : pickStylePreset(controls, p.params));
  };
  const del = () => {
    if (!sel || !window.confirm(`删除预设「${sel}」?`)) return;
    persist({ ...store, [effectId]: mine.filter((p) => p.name !== sel) });
    setSel("");
  };
  const resetStyle = () => {
    changeStyle(defaultStylePatch(controls, defaults, params));
    setSel("");
  };
  const undoStyle = () => {
    if (!previousStyle) return;
    writePatch(previousStyle);
    setPreviousStyle(null);
    setSel("");
  };
  return (
    <div className="ctrl">
      <div className="ctrl-head">
        <span>样式预设</span>
        <button className="preset-reset-btn" onClick={resetStyle} title="只恢复外观与布局，保留文案、数据、素材、时间和音效">
          ↺ 恢复默认
        </button>
      </div>
      <p className="ctrl-hint">应用字体、配色、大小与布局；保留文案、数据、素材、时间和音效。</p>
      <div className="preset-line">
        <select
          className="ctrl-input kind-select"
          value={sel}
          onChange={(e) => apply(e.target.value)}
        >
          <option value="">{mine.length ? "选一套应用…" : "还没有预设,调好后存一套"}</option>
          {mine.map((p) => (
            <option key={p.name} value={p.name}>
              {p.mode === "full" ? "完整 · " : "样式 · "}{p.name}
            </option>
          ))}
        </select>
        <button className="video-btn preset-btn" onClick={() => save("style")} title="保存当前外观与布局">
          💾
        </button>
        <button className="video-btn" onClick={() => save("full")} title="保存内容、样式、素材和节奏">存为完整模板</button>
        {sel && (
          <button className="video-btn preset-btn" onClick={del} title="删除选中的预设">
            🗑
          </button>
        )}
      </div>
      {previousStyle && <button className="preset-reset-btn" onClick={undoStyle}>撤销上次样式操作</button>}
    </div>
  );
}

const RECENT_MEDIA_KEY="overlayStudioRecentMediaV43";
function recentMedia():string[]{
  if(typeof localStorage==="undefined")return [];
  try{const raw=JSON.parse(localStorage.getItem(RECENT_MEDIA_KEY)??"[]");return Array.isArray(raw)?raw.filter((url):url is string=>typeof url==="string").slice(0,12):[];}catch{return [];}
}
function rememberMedia(url:string){
  if(typeof localStorage==="undefined")return;
  const next=[url,...recentMedia().filter(item=>item!==url)].slice(0,12);
  try{localStorage.setItem(RECENT_MEDIA_KEY,JSON.stringify(next));window.dispatchEvent(new Event("overlay-recent-media"));}catch{/* storage full */}
}

/** 媒体路径控件:选文件 → 上传进 public/demo/ → 自动填路径(预览和导出都可用) */
function MediaRow({
  label,
  accept,
  noun,
  value,
  onChange,
  onDelete,
  focus,
  allowSymbol,
}: {
  label: string;
  accept: string;
  noun: string;
  value: unknown;
  onChange: (v: unknown) => void;
  /** 整块删除:连同这一槽位的标签/起始秒一起清掉。只清路径的话,
      像 clip-parade 这种「有图**或**有标签就画」的卡会留下一个带标签的空黑框。 */
  onDelete?: () => void;
  focus?: { x: number; y: number; onChange: (x: number, y: number) => void };
  allowSymbol?: boolean;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [mediaDuration,setMediaDuration]=useState<number|null>(null);
  const [recent,setRecent]=useState(recentMedia);
  const mediaValue=Boolean(value) && (!allowSymbol || /^\/|^https?:\/\/|\.(?:png|jpe?g|webp|gif|svg|mp4|mov|webm)(?:\?|$)/i.test(String(value)));
  useEffect(()=>{const refresh=()=>setRecent(recentMedia());window.addEventListener("overlay-recent-media",refresh);return()=>window.removeEventListener("overlay-recent-media",refresh);},[]);
  useEffect(() => setLoadError(false), [value]);
  useEffect(() => setMediaDuration(null), [value]);
  const pick = async (file: File | null) => {
    if (!file) return;
    if (accept === "image/png,image/webp" && !["image/png", "image/webp"].includes(file.type)) {
      alert("请上传 PNG 或 WebP 物体图片。");
      return;
    }
    setUploading(true);
    try {
      const res = await fetch(apiUrl(`/api/upload-demo?name=${encodeURIComponent(file.name)}`), {
        method: "POST",
        body: file,
      });
      const data = await res.json();
      if (data.ok){onChange(data.src);rememberMedia(data.src);}
      else alert(`❌ 上传失败:${data.error}`);
    } catch (e) {
      alert(`❌ 上传失败:${uploadErrText(e)}`);
    } finally {
      setUploading(false);
    }
  };
  return (
    <div className="ctrl">
      <div className="ctrl-head">
        <span>{label}</span>
      </div>
      {allowSymbol && <input className="ctrl-input" aria-label={`${label}图标名或表情`} placeholder="矢量图标名、Emoji，或选择图片" value={String(value??"")} onChange={event=>onChange(event.target.value)} />}
      <input
        ref={fileRef}
        type="file"
        accept={accept}
        style={{ display: "none" }}
        onChange={(e) => {
          pick(e.target.files?.[0] ?? null);
          if (fileRef.current) fileRef.current.value = "";
        }}
      />
      <div className="video-row">
        <button
          className="video-btn"
          disabled={uploading}
          onClick={() => fileRef.current?.click()}
        >
          {uploading ? "⏳ 上传中…" : value ? `📁 换${noun}` : `📁 选择${noun}`}
        </button>
        {/* 传错了要能撤:清空路径 = 这个位子空出来(空位不渲染,不会留空框) */}
        {Boolean(value) && (
          <button className="video-btn video-btn--clear" onClick={() => onChange("")}>
            ✕ 清除
          </button>
        )}
        {onDelete && (
          <button
            className="video-btn video-btn--clear"
            title="连标签一起删掉,这一块就不画了"
            onClick={onDelete}
          >
            🗑 删掉这一块
          </button>
        )}
      </div>
      {Boolean(value) && <div className="demo-src">{String(value)}</div>}
      {mediaValue && ((accept.startsWith("video/") && !accept.includes("image/")) || /\.(mp4|mov|webm)(\?|$)/i.test(String(value))
        ? <video className="ctrl-media-preview" src={String(value)} muted controls onLoadedMetadata={event=>setMediaDuration(event.currentTarget.duration)} onError={() => setLoadError(true)} />
        : <img className="ctrl-media-preview" src={String(value)} alt={`${label}预览`} onError={() => setLoadError(true)}
          style={focus ? { objectFit: "cover", objectPosition: `${focus.x}% ${focus.y}%`, cursor: "crosshair" } : undefined}
          onClick={focus ? e => { const rect=e.currentTarget.getBoundingClientRect(); focus.onChange(
            Math.round((e.clientX-rect.left)/rect.width*100), Math.round((e.clientY-rect.top)/rect.height*100)); } : undefined} />)}
      {focus && Boolean(value) && <small className="ctrl-hint">点击缩略图可调整裁切焦点。</small>}
      {mediaDuration!==null && Number.isFinite(mediaDuration) && <small className="ctrl-hint">素材时长：{mediaDuration.toFixed(2)} 秒</small>}
      {loadError && <small className="ctrl-list-error" role="alert">素材无法加载，请重新选择。</small>}
      {recent.length>0&&<details className="ctrl-help"><summary>最近使用的素材（可复用）</summary>
        <div className="ctrl-recent-media">{recent.filter(url=>(/\.(mp4|mov|webm|m4v)(\?|$)/i.test(url)?accept.includes("video"):accept.includes("image"))).map(url=><button type="button" className="video-btn" key={url}
          title={url} onClick={()=>onChange(url)}>{(url.split("/").pop()?.split("?")[0]??url).slice(-25)}</button>)}</div>
      </details>}
      {!allowSymbol && <details className="ctrl-help"><summary>输入已有素材路径</summary>
        <input className="ctrl-input" aria-label={`${label}素材路径`} value={String(value ?? "")} onChange={e => onChange(e.target.value)} />
      </details>}
    </div>
  );
}

/**
 * 批量上传:一次选多张图,按**文件名顺序**依次填进 img1、img2……
 * 为什么要一次写进去:逐个 onChange 会被 React 的批处理吃掉,只剩最后一个 key 生效,
 * 所以这里攒成一个 patch 交给 onChangeMany(和预设那边同一个坑)。
 */
function MediaBulkRow({
  keys,
  onChangeMany,
}: {
  keys: string[];
  onChangeMany: (patch: Record<string, unknown>) => void;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState("");
  const pick = async (files: FileList | null) => {
    if (!files?.length) return;
    // 文件选择框给的顺序各系统不一样,统一按文件名排,谁先弹出来是可预期的
    const list = Array.from(files).sort((a, b) =>
      a.name.localeCompare(b.name, "zh-Hans-CN", { numeric: true }),
    );
    const over = list.length - keys.length;
    if (over > 0 && !confirm(`选了 ${list.length} 张,这张卡最多 ${keys.length} 张。\n只用前 ${keys.length} 张(按文件名排),继续?`))
      return;
    const use = list.slice(0, keys.length);
    const patch: Record<string, unknown> = {};
    // 没选到的槽位清空 = 这一批就是全部,不会混着上一批的残图
    for (const k of keys) patch[k] = "";
    for (let i = 0; i < use.length; i++) {
      setBusy(`${i + 1}/${use.length}`);
      try {
        const res = await fetch(apiUrl(`/api/upload-demo?name=${encodeURIComponent(use[i].name)}`), {
          method: "POST",
          body: use[i],
        });
        const data = await res.json();
        if (data.ok) patch[keys[i]] = data.src;
        else alert(`❌ ${use[i].name} 上传失败:${data.error}`);
      } catch (e) {
        alert(`❌ ${use[i].name} 上传失败:${uploadErrText(e)}`);
      }
    }
    setBusy("");
    onChangeMany(patch);
  };
  return (
    <div className="ctrl">
      <div className="ctrl-head">
        <span>批量上传(一次选多张)</span>
      </div>
      <input
        ref={fileRef}
        type="file"
        multiple
        accept="image/*,video/mp4,video/quicktime,video/webm"
        style={{ display: "none" }}
        onChange={(e) => {
          pick(e.target.files);
          if (fileRef.current) fileRef.current.value = "";
        }}
      />
      <div className="video-row">
        <button className="video-btn" disabled={Boolean(busy)} onClick={() => fileRef.current?.click()}>
          {busy ? `⏳ 上传中 ${busy}…` : `📁 一次选最多 ${keys.length} 张`}
        </button>
      </div>
      <div className="demo-src">按文件名顺序填进下面的槽位,并覆盖原有的图。</div>
    </div>
  );
}

/**
 * 素材清单批量上传:一次选多张,按**文件名顺序**追加成 tiles 的新行。
 *
 * 为什么不复用 MediaBulkRow:那个是按 img1/img2… 槽位填的,而 clip-parade /
 * clip-ring 这类「一行一块」的卡只有一个 textarea —— 过去没有上传口,
 * 只能手打路径(2026-09-04 有人直接问「怎么不做个导入」)。
 * 追加不覆盖:分几批加素材是常态;要重来用「清空」。
 */
function TilesUploadRow({
  value,
  onChange,
}: {
  value: unknown;
  onChange: (v: unknown) => void;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState("");
  const lines = String(value ?? "")
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);
  const pick = async (files: FileList | null) => {
    if (!files?.length) return;
    // 文件选择框给的顺序各系统不一样,统一按文件名排,谁先上环是可预期的
    const list = Array.from(files).sort((a, b) =>
      a.name.localeCompare(b.name, "zh-Hans-CN", { numeric: true }),
    );
    const added: string[] = [];
    for (let i = 0; i < list.length; i++) {
      setBusy(`${i + 1}/${list.length}`);
      try {
        const res = await fetch(apiUrl(`/api/upload-demo?name=${encodeURIComponent(list[i].name)}`), {
          method: "POST",
          body: list[i],
        });
        const data = await res.json();
        if (data.ok) added.push(String(data.src));
        else alert(`❌ ${list[i].name} 上传失败:${data.error}`);
      } catch (e) {
        alert(`❌ ${list[i].name} 上传失败:${uploadErrText(e)}`);
      }
    }
    setBusy("");
    // 攒完一次写回:逐条 onChange 会被 React 批处理吃掉(和 MediaBulkRow 同一个坑)
    if (added.length) onChange([...lines, ...added].join("\n"));
  };
  return (
    <div className="ctrl">
      <div className="ctrl-head">
        <span>导入素材(可多选)</span>
      </div>
      <input
        ref={fileRef}
        type="file"
        multiple
        accept="image/*,video/mp4,video/quicktime,video/webm"
        style={{ display: "none" }}
        onChange={(e) => {
          pick(e.target.files);
          if (fileRef.current) fileRef.current.value = "";
        }}
      />
      <div className="video-row">
        <button className="video-btn" disabled={Boolean(busy)} onClick={() => fileRef.current?.click()}>
          {busy ? `⏳ 上传中 ${busy}…` : "📁 选图/视频(可多选)"}
        </button>
        {lines.length > 0 && (
          <button className="video-btn video-btn--clear" onClick={() => onChange("")}>
            ✕ 清空
          </button>
        )}
      </div>
      <div className="demo-src">
        {lines.length ? `已有 ${lines.length} 块 —— 新选的按文件名顺序追加在后面` : "还没有素材;选中的文件会按文件名顺序逐行填进下面"}
      </div>
      {/* 逐条删除:传错一个不该被迫「清空」重来(下面的 textarea 也能手删,
          但一行里还夹着起始秒和标签,手删容易连边上那行一起划掉) */}
      {lines.length > 0 && (
        <ul className="tiles-list">
          {lines.map((l, i) => (
            <li key={i}>
              <span title={l}>{i + 1}. {l}</span>
              <button
                className="tiles-del"
                title="删掉这一块"
                onClick={() => onChange(lines.filter((_, j) => j !== i).join("\n"))}
              >
                🗑
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}


function NumericEntry({ label, value, onChange }: { label: string; value: number; onChange: (v: number) => void }) {
  const [draft, setDraft] = useState(String(value));
  const [focused, setFocused] = useState(false);
  useEffect(() => { if (!focused) setDraft(String(value)); }, [value, focused]);
  const commit = () => {
    const parsed = Number(draft);
    if (draft.trim() && Number.isFinite(parsed)) onChange(parsed);
    else setDraft(String(value));
    setFocused(false);
  };
  return <input aria-label={`${label}精确数值`} className="ctrl-input ctrl-number-input" type="number" step="any"
    value={draft} onFocus={() => setFocused(true)} onChange={e => setDraft(e.target.value)}
    onBlur={commit} onKeyDown={e => { if (e.key === "Enter") e.currentTarget.blur(); if (e.key === "Escape") { setDraft(String(value)); e.currentTarget.blur(); } }} />;
}

function ColorEntry({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  const [draft, setDraft] = useState(value);
  const [recent, setRecent] = useState<string[]>(() => {
    try { return JSON.parse(localStorage.getItem("overlayStudioRecentColors") ?? "[]"); } catch { return []; }
  });
  useEffect(() => setDraft(value), [value]);
  const apply = (next: string) => {
    if (!/^#[0-9a-fA-F]{6}$/.test(next)) return;
    onChange(next);
    const colors = [next.toLowerCase(), ...recent.filter(c => c.toLowerCase() !== next.toLowerCase())].slice(0, 8);
    setRecent(colors);
    try { localStorage.setItem("overlayStudioRecentColors", JSON.stringify(colors)); } catch { /* storage unavailable */ }
  };
  return <div className="ctrl-color-entry">
    <input aria-label={label} type="color" className="ctrl-color" value={value} onChange={e => apply(e.target.value)} />
    <input aria-label={`${label}色值`} className="ctrl-input" value={draft} onChange={e => setDraft(e.target.value)}
      onBlur={() => /^#[0-9a-fA-F]{6}$/.test(draft) ? apply(draft) : setDraft(value)}
      onKeyDown={e => { if (e.key === "Enter") e.currentTarget.blur(); }} />
    <div className="ctrl-recent-colors">{recent.map(color => <button type="button" key={color}
      title={`使用最近颜色 ${color}`} style={{ background: color }} onClick={() => apply(color)} />)}</div>
  </div>;
}

function ListEntry({ label, value, config, onChange }: {
  label: string; value: string; config: { max: number; labels?: string[] }; onChange: (v: string) => void;
}) {
  const [advanced, setAdvanced] = useState(false);
  const entries = value ? value.split("|") : [];
  const write = (next: string[]) => onChange(next.join("|"));
  return <div className="ctrl" data-control="items">
    <div className="ctrl-head"><span>{label}</span><span className="ctrl-val">{entries.length}/{config.max} 项</span></div>
    {entries.length > config.max && <small className="ctrl-list-error">超出上限，预览只显示前 {config.max} 项。请删除多余项。</small>}
    {entries.map((entry, i) => <div className="ctrl-list-row" key={i}>
      <input className="ctrl-input" aria-label={config.labels?.[i] ?? `第 ${i + 1} 项`}
        placeholder={config.labels?.[i] ?? `第 ${i + 1} 项`} value={entry}
        onChange={e => write(entries.map((part, index) => index === i ? e.target.value : part))} />
      <button type="button" className="video-btn" title="上移" disabled={i === 0} onClick={() => { const next=[...entries]; [next[i-1],next[i]]=[next[i],next[i-1]]; write(next); }}>↑</button>
      <button type="button" className="video-btn" title="下移" disabled={i === entries.length - 1} onClick={() => { const next=[...entries]; [next[i+1],next[i]]=[next[i],next[i+1]]; write(next); }}>↓</button>
      <button type="button" className="video-btn" title="删除此项" onClick={() => write(entries.filter((_, index) => index !== i))}>×</button>
    </div>)}
    <div className="ctrl-list-actions"><button type="button" className="video-btn" disabled={entries.length >= config.max} onClick={() => write([...entries, ""])}>＋ 增加一项</button>
      <button type="button" className="video-btn" onClick={() => setAdvanced(!advanced)}>{advanced ? "收起批量输入" : "批量输入"}</button></div>
    {advanced && <textarea className="ctrl-input ctrl-textarea" aria-label={`${label}批量输入`} rows={3} value={value} onChange={e => onChange(e.target.value)} />}
  </div>;
}

function DataPairsEntry({value,onChange}:{value:string;onChange:(value:string)=>void}) {
  const entries=value?value.split("|"):[];
  const parts=(entry:string)=>{const at=entry.search(/[:：]/);return at<0?[entry,""]:[entry.slice(0,at),entry.slice(at+1)];};
  const write=(next:string[])=>onChange(next.join("|"));
  const paste=(raw:string)=>{
    const lines=raw.trim().split(/\r?\n/).filter(Boolean);
    if(!lines.some(line=>line.includes("\t")))return false;
    write(lines.map(line=>{const [label,value]=line.split("\t");return `${label.trim()}:${String(value??"").trim()}`;}));
    return true;
  };
  return <div className="ctrl" data-control="data-pairs"><div className="ctrl-head"><span>数据项</span><span className="ctrl-val">{entries.length}/4 项</span></div>
    {entries.length>4&&<small className="ctrl-list-error">只显示前 4 项，请删除多余数据。</small>}
    {entries.map((entry,i)=>{const [label,number]=parts(entry);return <div className="ctrl-list-row ctrl-structured-row" key={i}>
      <input className="ctrl-input" aria-label={`第 ${i+1} 项名称`} placeholder="名称" value={label} onChange={event=>write(entries.map((item,j)=>j===i?`${event.target.value}:${number}`:item))} />
      <input className="ctrl-input" aria-label={`第 ${i+1} 项数值`} placeholder="例如 -12.5%、1,200" value={number} onChange={event=>write(entries.map((item,j)=>j===i?`${label}:${event.target.value}`:item))} />
      <button type="button" className="video-btn" title="上移" disabled={i===0} onClick={()=>{const next=[...entries];[next[i-1],next[i]]=[next[i],next[i-1]];write(next);}}>↑</button>
      <button type="button" className="video-btn" title="下移" disabled={i===entries.length-1} onClick={()=>{const next=[...entries];[next[i+1],next[i]]=[next[i],next[i+1]];write(next);}}>↓</button>
      <button type="button" className="video-btn" title="删除" onClick={()=>write(entries.filter((_,j)=>j!==i))}>×</button>
    </div>;})}
    <button type="button" className="video-btn" disabled={entries.length>=4} onClick={()=>write([...entries,":"])}>＋ 增加数据项</button>
    <textarea className="ctrl-input ctrl-textarea" aria-label="粘贴表格数据或批量输入" rows={2} placeholder="可粘贴表格中的名称、数值两列；也可输入 名称:数值|名称:数值"
      value={value} onPaste={event=>{if(paste(event.clipboardData.getData("text")))event.preventDefault();}}
      onChange={event=>{if(!paste(event.target.value))onChange(event.target.value);}} />
  </div>;
}

type RowsConfig = { separator: "|" | "\n"; fields: string[]; fieldSeparator?: string; max?: number; media?: boolean | ((row:string)=>number|null) };
const ROWS_BY_CARD: Record<string, Record<string, RowsConfig>> = {
  "flow-chart": { branches: {separator:"\n",fields:["来源节点","分支条件","目标节点"],fieldSeparator:"|",max:8} },
  "info-board": { rows: {separator:"\n",fields:["行类型（可加 @ 倍数）","字段 A","字段 B","字段 C"],fieldSeparator:"|",
    media:row=>/^(img|ent)(?:@|\|)/.test(row)?1:null} },
  "chat-volley": { msgs: { separator: "\n", fields: ["发送方 L/R", "消息文字"], fieldSeparator: "|" } },
  "demo-rail": { steps: { separator: "\n", fields: ["中文", "英文", "图标名"], fieldSeparator: "|" } },
  "replicate-loop": { stops: { separator: "\n", fields: ["中文", "图标名"], fieldSeparator: "|" } },
  "entity-chips": { chips: { separator: "\n", fields: ["牌面 light/dark", "名称", "身份或英文"], fieldSeparator: "|", max: 3 } },
  "icon-swarm": { items: { separator: "\n", fields: ["文字", "图标名"], fieldSeparator: "|" } },
  "screen-demo": { zooms: { separator: "\n", fields: ["开始秒", "焦点 X%", "焦点 Y%", "倍率", "过渡秒"], fieldSeparator: "|" } },
  "clip-parade": { tiles: { separator: "\n", fields: ["素材", "起始秒", "标签"], fieldSeparator: "|", max: 12, media: true } },
  "demo-tour": { stops: { separator: "\n", fields: ["X%", "Y%", "倍率"], fieldSeparator: "," } },
  "action-band": { cards: { separator: "|", fields: ["标题", "正文"], fieldSeparator: "~" } },
  "card-swap": { cards: { separator: "|", fields: ["标签", "标题", "描述"], fieldSeparator: "," } },
  "timeline-h": { stops: { separator: "|", fields: ["日期", "标题", "副标"], fieldSeparator: "," } },
};

function DelimitedRowsEntry({ label, value, config, onChange }: { label: string; value: string; config: RowsConfig; onChange: (v: string) => void }) {
  const [advanced,setAdvanced]=useState(false);
  const [uploading,setUploading]=useState<number|null>(null);
  const rows=value ? value.split(config.separator) : [];
  const fields=(row:string)=>config.fieldSeparator ? row.split(config.fieldSeparator) : [row];
  const write=(next:string[])=>onChange(next.join(config.separator));
  const change=(index:number,column:number,nextValue:string)=>write(rows.map((row,i)=>{
    if(i!==index)return row;
    const parts=fields(row);parts[column]=nextValue;
    return parts.join(config.fieldSeparator??"");
  }));
  const upload=async(index:number,column:number,file:File|null)=>{
    if(!file)return;
    setUploading(index);
    try{
      const response=await fetch(apiUrl(`/api/upload-demo?name=${encodeURIComponent(file.name)}`),{method:"POST",body:file});
      const data=await response.json();
      if(!data.ok)throw new Error(data.error??"上传失败");
      change(index,column,data.src);rememberMedia(data.src);
    }catch(error){alert(`素材上传失败：${uploadErrText(error)}`);}finally{setUploading(null);}
  };
  return <div className="ctrl" data-control="structured-rows">
    <div className="ctrl-head"><span>{label}</span><span className="ctrl-val">{rows.filter(Boolean).length}{config.max?`/${config.max}`:""} 项</span></div>
    {config.max && rows.length>config.max && <small className="ctrl-list-error">超出上限，预览只显示前 {config.max} 项。</small>}
    {rows.map((row,i)=><div className="ctrl-list-row ctrl-structured-row" key={i}>
      {config.fields.map((field,j)=><input key={j} className="ctrl-input" aria-label={`第 ${i+1} 项${field}`} placeholder={field} value={fields(row)[j]??""} onChange={event=>change(i,j,event.target.value)} />)}
      {config.media && (typeof config.media==="function"?config.media(row):0)!==null && (()=>{
        const column=typeof config.media==="function"?config.media(row)!:0;
        const src=fields(row)[column]??"";
        return <><label className="video-btn" title="选择素材">{uploading===i?"上传中":"选素材"}<input type="file" accept="image/*,video/*" hidden onChange={event=>upload(i,column,event.target.files?.[0]??null)} /></label>
          {src.startsWith("/")&&(/\.(png|jpe?g|webp|gif)(?:\?|$)/i.test(src)?<img className="ctrl-row-thumb" src={src} alt={`第 ${i+1} 项素材`} />:<video className="ctrl-row-thumb" src={src} muted />)}</>;
      })()}
      <button type="button" className="video-btn" title="上移" disabled={i===0} onClick={()=>{const next=[...rows];[next[i-1],next[i]]=[next[i],next[i-1]];write(next);}}>↑</button>
      <button type="button" className="video-btn" title="下移" disabled={i===rows.length-1} onClick={()=>{const next=[...rows];[next[i+1],next[i]]=[next[i],next[i+1]];write(next);}}>↓</button>
      <button type="button" className="video-btn" title="删除" onClick={()=>write(rows.filter((_,index)=>index!==i))}>×</button>
    </div>)}
    <div className="ctrl-list-actions"><button type="button" className="video-btn" disabled={Boolean(config.max&&rows.length>=config.max)} onClick={()=>write([...rows,""])}>＋ 增加一项</button>
      <button type="button" className="video-btn" onClick={()=>setAdvanced(!advanced)}>{advanced?"收起批量输入":"批量输入"}</button></div>
    {advanced&&<textarea className="ctrl-input ctrl-textarea" rows={4} value={value} onChange={event=>onChange(event.target.value)} />}
  </div>;
}

function TimingOverview({card,controls,params}:{card:OverlayCard;controls:Control[];params:Record<string,unknown>}) {
  const span=card.end-card.start;
  const markers=controls.flatMap(control=>{
    // Only absolute action offsets belong on this track. Clip in-points and
    // durations use seconds too, but are not moments within the card.
    if(control.type!=="range" || !["s","ms"].includes(control.unit??"") || !/At(?:Ms)?$/.test(control.key))return [];
    const value=Number(params[control.key]);
    return Number.isFinite(value) ? [{label:control.label,time:value/(control.unit==="ms"?1000:1)}] : [];
  });
  for(const key of ["times","stepTimes","itemTimes","wordTimes","karaokeTimes"]){
    if(typeof params[key]!=="string" || !params[key].trim())continue;
    params[key].split("|").forEach((part,index)=>{
      const time=Number(part.trim());
      markers.push({label:`${key} 第 ${index+1} 项`,time:part.trim()?time:NaN});
    });
  }
  if(!markers.length)return null;
  const sorted=markers.map(point=>point.time).filter(Number.isFinite).sort((a,b)=>a-b);
  const duplicate=sorted.some((value,index)=>index>0&&Math.abs(value-sorted[index-1])<.001);
  const invalid=markers.some(point=>!Number.isFinite(point.time)||point.time<0||point.time>span);
  return <div className="ctrl timing-overview">
    <div className="ctrl-head"><span>动作时间线（距本卡开始）</span><span className="ctrl-val">{span.toFixed(1)}s</span></div>
    <div className="timing-overview-track">{markers.slice(0,32).filter(point=>Number.isFinite(point.time)).map((point,index)=><i key={index}
      title={`${point.label}：${point.time.toFixed(2)} 秒`} style={{left:`${Math.max(0,Math.min(100,point.time/span*100))}%`}} />)}</div>
    <small className="ctrl-hint">悬停标记可查看对应动作；最多显示前 32 个。</small>
    {invalid&&<small className="ctrl-list-error">有时间点无效、为负数或晚于本卡结束，请检查该字段。</small>}
    {duplicate&&<small className="ctrl-list-error">多个动作落在同一时间点；如需逐项出现，请拉开间隔。</small>}
  </div>;
}

function KaraokeTimesEntry({ label, value, words, intervalMs, onChange }: {
  label: string; value: string; words: string; intervalMs: number; onChange: (v: string) => void;
}) {
  const segments = words.split("|").filter(Boolean);
  const parsed = value.split("|").map(part => Number(part.trim()));
  const valid = Boolean(value.trim()) && parsed.length === segments.length && parsed.every((time, i) =>
    Number.isFinite(time) && time >= 0 && (i === 0 || time >= parsed[i - 1]));
  const times = valid ? parsed : segments.map((_, i) => Math.round((.3 + i * intervalMs / 1000) * 100) / 100);
  return <div className="ctrl" data-control="word-times">
    <div className="ctrl-head"><span>{label}</span><span>{segments.length} 词</span></div>
    {value && !valid && <small className="ctrl-list-error">时间点数量或顺序不正确，预览暂用均匀节奏。</small>}
    {segments.map((word, i) => <div key={i} className="ctrl-list-row"><span className="ctrl-word-label">{word}</span>
      <NumericEntry label={`${word}开始秒数`} value={times[i]} onChange={next => onChange(times.map((time, index) => index === i ? next : time).join("|"))} />
      <span>s</span></div>)}
    <button className="video-btn" onClick={() => onChange("")}>恢复均匀节奏</button>
  </div>;
}

function StepStatesEntry({ params, onChange, onChangeMany }: {
  params: Record<string, unknown>; onChange: (key: string, value: unknown) => void;
  onChangeMany?: (patch: Record<string, unknown>) => void;
}) {
  const items = String(params.items ?? "").split("|").filter(Boolean);
  const states = String(params.stepStates ?? "").split("|");
  const times = String(params.stepTimes ?? "").split("|");
  const write = (key: string, values: string[]) => onChangeMany ? onChangeMany({ [key]: values.join("|") }) : onChange(key, values.join("|"));
  return <div className="ctrl" data-control="stepStates"><div className="ctrl-head"><span>逐项状态与出现时间</span></div>
    {items.map((item,i) => <div key={i} className="ctrl-step-row"><span>{item}</span>
      <select className="ctrl-input" aria-label={`${item}状态`} value={states[i] || "auto"} onChange={e => write("stepStates",items.map((_,j)=>j===i?e.target.value:states[j]||"auto"))}>
        <option value="auto">按时间自动</option><option value="pending">未完成</option><option value="done">已完成</option><option value="skip">跳过</option>
      </select>
      <NumericEntry label={`${item}出现秒数`} value={times[i]?.trim() && Number.isFinite(Number(times[i])) ? Number(times[i]) : .5+i*.4}
        onChange={value => write("stepTimes",items.map((_,j)=>String(j===i?value:times[j]?.trim() && Number.isFinite(Number(times[j])) ? Number(times[j]) : .5+j*.4)))} />
      <small>s</small>
    </div>)}
  </div>;
}

function FormulaOperatorsEntry({ params, onChange }: { params: Record<string, unknown>; onChange: (value: string) => void }) {
  const items = String(params.items ?? "").split("|").filter(Boolean);
  const values = String(params.formulaOperators ?? "").split("|");
  return <div className="ctrl"><div className="ctrl-head"><span>运算符</span></div>
    {items.slice(1).map((item,i) => <div className="ctrl-step-row" key={i}><span>{items[i]} → {item}</span>
      <select className="ctrl-input" value={values[i] || (i===items.length-2?"=":"+")}
        onChange={e => onChange(items.slice(1).map((_,j)=>j===i?e.target.value:values[j]|| (j===items.length-2?"=":"+")).join("|"))}>
        {["+","−","×","÷","="].map(symbol=><option key={symbol} value={symbol}>{symbol}</option>)}
      </select></div>)}
  </div>;
}

function MarksEntry({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const [advanced,setAdvanced]=useState(false);
  const rows=value.trim()?value.trim().split(/\r?\n/):[];
  const parts=rows.map(row=>row.split("|"));
  const write=(next:string[][])=>onChange(next.map(row=>row.join("|")).join("\n"));
  const change=(index:number,field:number,text:string)=>write(parts.map((row,i)=>i===index?row.map((part,j)=>j===field?text:part):row));
  return <div className="ctrl" data-control="marks"><div className="ctrl-head"><span>画面标注</span><span>{rows.length} 条</span></div>
    {parts.map((row,i)=><div key={i} className="ctrl-mark-row">
      <label>图序<NumericEntry label={`第 ${i+1} 条图序`} value={Number(row[0])||1} onChange={n=>change(i,0,String(n))} /></label>
      <select className="ctrl-input" aria-label={`第 ${i+1} 条类型`} value={row[1]||"box"} onChange={e=>change(i,1,e.target.value)}>
        <option value="box">方框</option><option value="line">划线</option></select>
      {["左 %","上 %","宽 %",...(row[1]==="box"?["高 %"]:[])].map((label,j)=><label key={label}>{label}<NumericEntry label={`第 ${i+1} 条${label}`}
        value={Number(row[j+2])||0} onChange={n=>change(i,j+2,String(n))} /></label>)}
      <button className="video-btn" title="删除标注" onClick={()=>write(parts.filter((_,j)=>j!==i))}>删除</button>
    </div>)}
    <div className="ctrl-list-actions"><button className="video-btn" onClick={()=>write([...parts,["1","box","20","20","30","15"]])}>＋ 方框</button>
      <button className="video-btn" onClick={()=>write([...parts,["1","line","20","20","30"]])}>＋ 划线</button>
      <button className="video-btn" onClick={()=>setAdvanced(!advanced)}>{advanced?"收起批量输入":"批量输入"}</button></div>
    {advanced&&<textarea className="ctrl-input ctrl-textarea" value={value} onChange={e=>onChange(e.target.value)} rows={4} />}
    <small className="ctrl-hint">添加后可在画面上拖动标注和右下角控制点。</small>
  </div>;
}
function ControlRow({
  control,
  value,
  onChange,
  onApplyAll,
}: {
  control: Control;
  value: unknown;
  onChange: (v: unknown) => void;
  onApplyAll?: () => void;
}) {
  const applyButton = onApplyAll ? <button type="button" className="apply-all-btn" aria-label={`选择${control.label}批量应用范围`} title="选择应用范围并预览影响数量" onClick={e => { e.preventDefault(); onApplyAll(); }}>批量应用…</button> : null;
  if (control.type === "range") {
    const parsed = Number(value);
    const num = Number.isFinite(parsed) ? parsed : 0;
    return (
      <label className="ctrl" data-control={control.key}>
        <div className="ctrl-head">
          <span>{control.label}</span>{applyButton}
          <span className="ctrl-val">{control.unit ?? ""}</span>
        </div>
        <div className="ctrl-number-row">
          <input aria-label={`${control.label}滑杆`} type="range" min={control.min} max={control.max}
            step={control.step} value={Math.min(control.max, Math.max(control.min, num))}
            onChange={(e) => onChange(Number(e.target.value))} />
          <NumericEntry label={control.label} value={num} onChange={onChange} />
        </div>
        {(num < control.min || num > control.max) && <small className="ctrl-hint">当前值超出滑杆范围，仍按输入值保存。</small>}
      </label>
    );
  }

  if (control.type === "color") {
    const v = /^#[0-9a-fA-F]{6}$/.test(String(value ?? "")) ? String(value) : "#000000";
    return (
      <label className="ctrl" data-control={control.key}>
        <div className="ctrl-head">
          <span>{control.label}</span>{applyButton}
          <span className="ctrl-val">{value === "" ? "跟随整套" : v}</span>
        </div>
        <ColorEntry label={control.label} value={v} onChange={onChange} />
      </label>
    );
  }

  if (control.type === "text") {
    if (control.list) return <ListEntry label={control.label} value={String(value ?? "")} config={control.list} onChange={onChange} />;
    if (control.key === "font") return <div className="ctrl" data-control="font"><div className="ctrl-head"><span>{control.label}</span></div>
      <select className="ctrl-input" aria-label={control.label} value={String(value ?? "")} onChange={e => onChange(e.target.value)}>
        <option value="">跟随全局字体</option>
        {String(value ?? "") && !CUSTOM_FONTS.includes(String(value)) && <option value={String(value)}>{String(value)}（工程字体）</option>}
        {CUSTOM_FONTS.map(font => <option key={font} value={font} style={{ fontFamily: font }}>{font}</option>)}
      </select></div>;
    return (
      <label className="ctrl" data-control={control.key}>
        <div className="ctrl-head">
          <span>{control.label}</span>{applyButton}
        </div>
        <input
          type="text"
          className="ctrl-input"
          value={String(value ?? "")}
          onChange={(e) => onChange(halfBar(e.target.value))}
        />
      </label>
    );
  }

  if (control.type === "textarea") {
    // div 而非 label:help 折叠面板的点击不能触发 label 的聚焦转发
    return (
      <div className="ctrl" data-control={control.key}>
        <div className="ctrl-head">
          <span>{control.label}</span>{applyButton}
        </div>
        {control.help && (
          <details className="ctrl-help">
            <summary>📖 语法速查</summary>
            <pre>{control.help}</pre>
          </details>
        )}
        <textarea
          className="ctrl-input ctrl-textarea"
          rows={control.rows ?? 6}
          value={String(value ?? "")}
          onChange={(e) => onChange(halfBar(e.target.value))}
        />
      </div>
    );
  }

  if (control.type === "select") {
    // 旧编排可能保存了 still；它与空值都是“不让”，面板只显示同一个选项。
    const selectedValue = control.key === "vTier" && (value == null || value === "still") ? "" : control.key === "emph" && value == null ? "auto" : value;
    const customColor = /^#[0-9a-fA-F]{6}$/.test(String(selectedValue ?? ""));
    const accentPalette = isAccentPalette(control.options);
    const colorPicker = accentPalette ? (
      <div className={`ctrl-accent-custom${customColor ? " is-on" : ""}`}>
        <span>自定义颜色{customColor ? "（已启用）" : ""}</span>
        <ColorEntry label={`${control.label}自定义颜色`}
          value={customColor ? String(selectedValue) : ACCENT_SWATCH[String(selectedValue)] ?? "#5fa0fa"}
          onChange={onChange} />
      </div>
    ) : null;
    // 选项多的用原生下拉(分段按钮放不下);音效选中即试听
    if (control.options.length > 8) {
      return (
        <div className="ctrl" data-control={control.key}>
          <div className="ctrl-head">
            <span>{control.label}</span>{applyButton}
          </div>
          <select
            className="ctrl-input kind-select"
            value={String(selectedValue ?? "")}
            onChange={(e) => {
              const v = e.target.value;
              onChange(v);
              if (control.key === "sfx" && v && v !== "none") {
                const a = new Audio(`/sfx/${v}.mp3`);
                a.volume = 0.6;
                a.play().catch(() => {});
              }
            }}
          >
            {customColor && <option value={String(selectedValue)}>自定义颜色 {String(selectedValue)}</option>}
            {control.options.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
          {colorPicker}
        </div>
      );
    }
    return (
      <div className="ctrl" data-control={control.key}>
        <div className="ctrl-head">
          <span>{control.label}</span>{applyButton}
        </div>
        <div className="seg">
          {control.options.map((opt) => (
            <button
              key={opt.value}
              className={`seg-btn ${selectedValue === opt.value ? "is-on" : ""}`}
              onClick={() => onChange(opt.value)}
            >
              {opt.label}
            </button>
          ))}
        </div>
        {colorPicker}
      </div>
    );
  }

  // toggle
  return (
    <label className="ctrl ctrl-toggle" data-control={control.key}>
      <span>{control.label}</span>{applyButton}
      <button
        className={`switch ${value ? "is-on" : ""}`}
        role="switch"
        aria-checked={Boolean(value)}
        onClick={() => onChange(!value)}
      >
        <span className="switch-knob" />
      </button>
    </label>
  );
}

/** 按 key 选择渲染器:videoSrc = 录屏选择器,img* = 图片选择器,其余走通用控件 */
function renderControl(
  c: Control,
  params: any,
  onChange: (key: string, value: unknown) => void,
  imgKeys: string[] = [],
  onChangeMany?: (patch: Record<string, unknown>) => void,
  onApplyAll?: (key: string | string[]) => void,
  effectId?: string,
  ratio?: string,
) {
  if (effectId === "demo-tour" && c.key === "stops")
    return <DemoTourRouteControl params={params} ratio={ratio} onChange={onChange} onChangeMany={onChangeMany} />;
  if(c.key==="items" && (effectId==="cyber-data" || effectId?.endsWith("-sem-bars")))
    return <DataPairsEntry key={c.key} value={String(params.items??"")} onChange={value=>onChange(c.key,value)} />;
  const rowsConfig=ROWS_BY_CARD[effectId??""]?.[c.key] ?? (c.key==="times" && c.type==="text" ? { separator: "|" as const, fields: ["距本卡开始（秒）"] } : undefined);
  if(rowsConfig)return <DelimitedRowsEntry key={c.key} label={c.label} value={String(params[c.key]??"")} config={rowsConfig} onChange={v=>onChange(c.key,v)} />;
  if (c.key === "marks") return <MarksEntry key={c.key} value={String(params.marks??"")} onChange={v=>onChange(c.key,v)} />;
  if (c.key === "stepStates") return <StepStatesEntry key={c.key} params={params} onChange={onChange} onChangeMany={onChangeMany} />;
  if (c.key === "formulaOperators") return <FormulaOperatorsEntry key={c.key} params={params} onChange={v => onChange(c.key,v)} />;
  if (c.key === "wordTimes" || c.key === "karaokeTimes") return <KaraokeTimesEntry key={c.key} label={c.label}
    value={String(params[c.key] ?? "")} words={String(c.key === "wordTimes" ? params.words ?? "" : params.karaokeSegments ?? "")}
    intervalMs={c.key === "wordTimes" ? Number(params.wordMs ?? 420) : 400}
    onChange={v => onChange(c.key, v)} />;
  // videoSrc / videoSrc2 / videoSrc3… 都走上传器(多段录屏拼接用)
  if (/^videoSrc\d*$/.test(c.key))
    return (
      <MediaRow
        key={c.key}
        label={c.key === "videoSrc" ? "录屏视频" : c.label}
        accept="video/*"
        noun="录屏文件"
        value={params[c.key]}
        onChange={(v) => onChange(c.key, v)}
      />
    );
  // Lottie 动画文件(.json)。⚠️ 只服务 lottie-play 卡,而那张卡标了 ship:"dev" 不出仓 ——
  // 将来若把卡发行,这段要跟着一起处理(见 LottiePlay.tsx 顶部的说明)。
  if (c.key === "lottieSrc")
    return (
      <MediaRow
        key={c.key}
        label={c.label}
        accept=".json,application/json"
        noun="Lottie 文件"
        value={params[c.key]}
        onChange={(v) => onChange(c.key, v)}
      />
    );
  // bgSrc:clip-parade 的底幕素材(自己的动态背景),同样收视频和图
  if (c.key === "src" || c.key === "bgSrc")
    return (
      <MediaRow
        key={c.key}
        label={c.label}
        accept="video/*,image/*"
        noun="视频/图"
        value={params[c.key]}
        onChange={(v) => onChange(c.key, v)}
      />
    );
  if (c.key === "camSrc")
    return (
      <MediaRow
        key={c.key}
        label="口播视频(烤进导出 · 需 H264)"
        accept="video/*"
        noun="口播文件"
        value={params[c.key]}
        onChange={(v) => onChange(c.key, v)}
      />
    );
  // 其余 xxxSrc(beforeSrc、afterSrc、outSrc、addSrc…)兜底走上传口,收图和视频;
  // 自带 accept 的(如 imgSrc)留给下面按 accept 处理
  if (/Src$/.test(c.key) && !(c.type === "text" && c.accept))
    return (
      <MediaRow
        key={c.key}
        label={c.label}
        accept="image/*,video/mp4,video/quicktime,video/webm"
        noun="图/视频"
        value={params[c.key]}
        onChange={(v) => onChange(c.key, v)}
      />
    );
  // 头像 / 图标类字段(leftImg、rightImg、bImg):走上传口,不用手贴路径
  if (/Img$/.test(c.key))
    return (
      <MediaRow
        key={c.key}
        label={c.label}
        accept="image/*"
        noun="图片"
        value={params[c.key]}
        onChange={(v) => onChange(c.key, v)}
      />
    );
  if (effectId === "hand-lift" && ["leftIcon", "rightIcon"].includes(c.key))
    return <MediaRow key={c.key} label={c.label} accept="image/*" noun="图标图片"
      value={params[c.key]} onChange={v=>onChange(c.key,v)} allowSymbol />;
  if (/^img\d/.test(c.key)) {
    // 整块删除:同号的 label/clip 一起清掉,那一格才真的消失
    const n = c.key.replace(/^img/, "");
    const slotKeys = [c.key, `label${n}`, `clip${n}`].filter((k) => k in params);
    const canDelete = Boolean(onChangeMany) && slotKeys.length > 1 && slotKeys.some((k) => params[k]);
    const row = (
      <MediaRow
        key={c.key}
        label={c.label}
        accept={c.type === "text" && c.accept ? c.accept : "image/*,video/mp4,video/quicktime,video/webm"}
        noun={c.type === "text" && c.accept ? "图片" : "图/视频"}
        value={params[c.key]}
        onChange={(v) => onChange(c.key, v)}
        onDelete={
          canDelete
            ? () =>
                onChangeMany!(
                  Object.fromEntries(slotKeys.map((k) => [k, k.startsWith("clip") ? 0 : ""])),
                )
            : undefined
        }
        focus={c.key === "img1" && onChangeMany && typeof params.focusX === "number" && typeof params.focusY === "number"
          ? { x: params.focusX, y: params.focusY, onChange: (x, y) => onChangeMany({ focusX: x, focusY: y }) } : undefined}
      />
    );
    // 多槽位的卡(截图墙、照片环绕…)在第一个槽前面多给一个「一次选多张」
    if (c.key === imgKeys[0] && imgKeys.length > 1 && onChangeMany)
      return [
        <MediaBulkRow key="__imgbulk" keys={imgKeys} onChangeMany={onChangeMany} />,
        row,
      ];
    return row;
  }
  // 「一行一块」的素材清单:上传口在上,手改起始秒的 textarea 在下
  // clips 是 video-showcase 用的同一种格式(路径|起始秒|标签),共用这个口
  if (c.key === "tiles" || c.key === "clips")
    return [
      <TilesUploadRow
        key="__tiles-upload"
        value={params[c.key]}
        onChange={(v) => onChange(c.key, v)}
      />,
      <ControlRow
        key={c.key}
        control={c}
        value={params[c.key]}
        onChange={(v) => onChange(c.key, v)}
      />,
    ];
  if (c.type === "text" && c.accept) return <MediaRow key={c.key} label={c.label} accept={c.accept}
    noun={c.accept.startsWith("video/") ? "视频" : "图片"} value={params[c.key]} onChange={v => onChange(c.key, v)} />;
  return (
    <ControlRow
      key={c.key}
      control={c}
      value={params[c.key]}
      onChange={(v) => c.key === "recipe" && onChangeMany
        ? onChangeMany({ recipe: v, recipeData: undefined })
        : onChange(c.key, v)}
      onApplyAll={onApplyAll && !["offsetX", "offsetY", "scale"].includes(c.key) && canApplyCardSetting(c) ? () => onApplyAll(c.key) : undefined}
    />
  );
}

/** 右栏每个参数区按需展开，避免一次把几十项控制同时堆到用户眼前。 */
function CollapsibleSection({
  title,
  en,
  defaultOpen = false,
  children,
  className = "",
}: {
  title: string;
  en: string;
  defaultOpen?: boolean;
  children: ReactNode;
  className?: string;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <section className={`pp-sec pp-disclosure ${className}`}>
      <button
        type="button"
        className="pp-sec-head"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
      >
        <span>{title}</span>
        <i>{en}</i>
        <b className="pp-disclosure-chevron" aria-hidden="true">⌄</b>
      </button>
      {open && <div className="pp-sec-body">{children}</div>}
    </section>
  );
}

export function ParamsPanel({
  effect,
  params,
  minimalMode = false,
  globalBreath = false,
  onChange,
  onChangeMany,
  styleKits,
  onStyleKit,
  onApplyAll,
  onPreviewApply,
  projectCards = [],
  card,
  editMode,
  onLayer,
  layer,
  onTimeChange,
  onKindChange,
  centerOnKindSwap,
  onCenterOnKindSwap,
  onRestoreKind,
  onRestoreInitialKind,
  initialKindName,
  onDelete,
  deletedCard,
  onRestoreDeleted,
  onAddToTimeline,
  addAt = 0,
  addSec = 5,
  ratio,
  playhead,
}: ParamsPanelProps) {
  // 「更换特效」搜索词(卡片越来越多,先搜再换)
  const [kindQuery, setKindQuery] = useState("");
  const [paramQuery, setParamQuery] = useState("");
  const [pendingApply, setPendingApply] = useState<string | string[] | null>(null);
  const [bulkScope, setBulkScope] = useState<BulkScope>("same-kind");
  const [selectedTargetIds, setSelectedTargetIds] = useState<string[]>([]);
  const requestApply = (key: string | string[]) => {
    setPendingApply(key);
    setSelectedTargetIds(card ? [card.id] : []);
  };
  // 加入时间轴之后不再跳回编辑台,所以按钮自己要给一下「加成功了」的回执
  const [justAdded, setJustAdded] = useState(false);
  const addedTimer = useRef<number | null>(null);
  // 选中的卡这一档没有(基础版卡少,别人用专业版做的编排里就会有)。
  // 以前这里是 EFFECTS.find(...)! 直接当它一定在,结果 effect.controls 读了个
  // undefined —— **整页白屏**,连哪张卡出问题都看不到。画布和导出早就写了
  // `if (!def) return null` 跳过,只有这块面板会炸。
  if (card && !effect) {
    return (
      <aside className="panel panel-right">
        <div className="pp-head">
          <span className="pp-kicker">单卡参数 · Card</span>
        </div>
        <div className="pp-empty">
          这张卡是 <b>{card.kind}</b>,
          <br />
          你这个版本里没有。
          <br />
          <br />
          它在画面上不会出现。用上面的
          <br />
          「更换特效」换一张,或直接删掉。
        </div>
      </aside>
    );
  }

  // 兜底:上面两种情况之外 effect 一定在(效果库那条路查不到会退回 EFFECTS[0])。
  // 写出来是为了让类型检查替我们盯着下面几十处 effect.xxx —— 以后再有人往
  // 这块传 undefined,是编译期报错,不是用户那边白屏。
  if (!effect) return null;

  // 编辑台没选卡:给一个明确的空状态,而不是显示无关参数
  if (editMode && !card) {
    return (
      <aside className="panel panel-right">
        <div className="pp-head">
          <span className="pp-kicker">单卡参数 · Card</span>
        </div>
        {deletedCard ? (
          <div className="pp-empty pp-empty--deleted">
            <b>此卡片已被删除</b>
            <button className="video-btn" onClick={onRestoreDeleted}>恢复卡片</button>
          </div>
        ) : (
          <div className="pp-empty">
            在<b>时间轴色块</b>或<b>左栏卡片列表</b>里
            <br />
            点选一张卡,这里就能调它的
            <br />
            内容 / 节奏 / 样式 / 落位。
          </div>
        )}
      </aside>
    );
  }

  // 所有控件(含通用大小/速度)按组归类,顺序:内容 → 节奏 → 样式 → 落位
  // 发行版功能开关:基础版关掉的控件直接不进面板(见 tierFlags.ts)
  const workflow = effect.stylePack?.component ?? "";
  const workflowControls: Control[] = ["semantic-steps", "semantic-checklist", "mission"].includes(workflow) || ["variety-mission", "cyber-mission"].includes(effect.id)
    ? [{ key: "stepStates", label: "逐项状态与出现时间", type: "text" }] : workflow === "semantic-formula"
      ? [{ key: "formulaOperators", label: "运算符", type: "text" }] : workflow === "semantic-proscons"
        ? [{ key: "pros", label: "优点", type: "text", list: { max: 4 } }, { key: "cons", label: "缺点", type: "text", list: { max: 4 } }] : [];
  // 精修卡都给「卡片样式」下拉,单卡盖过顶栏「醒目」;卡自己声明过的不重复加
  const emphControls: Control[] = REFINED_IDS.has(effect.id) && !effect.controls.some((c) => c.key === "emph") ? [EMPH_CONTROL] : [];
  const ownBase = [...emphControls, ...effect.controls, ...workflowControls].filter(
    (c) => (TIER.glassControl || (c.key !== "glass" && c.key !== "glassAlpha"))
      && !(effect.stylePack && c.key === "variant")
      && !(minimalMode && (c.key === "radius" || c.key === "borderRadius"))
      && !(effect.id === "phone-shot" && Boolean(params.videoSrc) && (/^img\d$/.test(c.key) || c.key === "stepMs"))
      && !(effect.id === "demo-tour" && Boolean(params.imgSrc) && ["videoSrc", "vidRate", "clipStart", "clipEnd"].includes(c.key))
      && !(effect.id === "screen-demo" && params.winRatio !== "auto" && c.key === "orient")
      && !(effect.id === "clip-parade" && (params.layout === "grid"
        ? /^(img|label|clip|x|y|w)[123]$/.test(c.key) || c.key === "tileTilt"
        : ["tiles", "cols"].includes(c.key)))
      && !(effect.id === "clip-parade" && params.bg === "none" && ["bgAlpha", "bgFeather", "bgInsetX"].includes(c.key))
      && !(effect.id === "variety-photo" && params.variant !== "split" && c.key === "img2")
      && !(effect.stylePack && params.surface === false && ["background","glassAlpha","radius","borderRadius","blur"].includes(c.key))
      && !((effect.id === "cost-cut" || effect.id === "compare-bars") && params.autoData !== false
        && ["oldPct", "newPct", "barAPct", "barBPct"].includes(c.key))
      && !(effect.id === "drop-arrow" && params.autoData !== false && c.key === "pct")
      && !(effect.id === "qa-transcript" && params.layout !== "chat" && c.key === "hostName")
      && !(effect.id === "layout-shot" && /^[cd](Style|Media|Kicker|Title|Lines)$/.test(c.key)
        && !(params.layout === "center-sides" || (params.layout === "center-pair" && c.key.startsWith("c"))))
      && !(c.key === "keywordIndex" && params.keywordMode !== "index")
      && !(c.key === "captionDirection" && !["caption-slide", "caption-wipe", "caption-shutter"].includes(effect.id)),
  ).map(c => {
    const captionLabels = effect.id.startsWith("caption-") ? CAPTION_DETAIL_LABELS[effect.id.slice(8)] : undefined;
    if (captionLabels && c.key === "captionDetailA") return { ...c, label: captionLabels[0] };
    if (captionLabels && c.key === "captionDetailB") return { ...c, label: captionLabels[1] };
    const nameMap: Record<string, Record<string, string>> = {
      "variety-versus": { title: "左方名称", subtitle: "右方名称" },
      "variety-qa": { title: "问题", subtitle: "答案" },
      "variety-vote": { items: "投票双方", progress: "A 方占比" },
      "variety-nameplate": { title: "嘉宾姓名", subtitle: "身份／头衔", number: "编号" },
      "variety-award": { title: "获奖人", subtitle: "奖项", number: "名次" },
    };
    const label = nameMap[effect.id]?.[c.key] ?? c.label;
    if (c.type === "text" && ["words", "karaokeSegments"].includes(c.key))
      return { ...c, label, list: { max: 40 } };
    if (c.key !== "items" || c.type !== "text") return label === c.label ? c : { ...c, label };
    const component = effect.stylePack?.component;
    const max = component === "semantic-quote" ? 1
      : ["semantic-compare", "semantic-decision", "semantic-balance"].includes(component ?? "") || effect.id === "variety-vote" ? 2 : 4;
    const labels = component === "semantic-compare" ? ["方案 A", "方案 B"]
      : component === "semantic-quote" ? ["引用正文"]
      : effect.id === "variety-vote" ? ["A 方名称", "B 方名称"] : undefined;
    return { ...c, label, list: { max, labels } };
  });
  const sizeControls = smallTextControls(effect);
  const sizesByField = new Map(sizeControls.map((control) => [control.key.slice("__smallTextSize_".length), control]));
  const own = ownBase.flatMap((control) => {
    const size = sizesByField.get(control.key);
    return size ? [control, size] : [control];
  });
  // 通用控件给卡自带的同名控件让位:比如 warp-title 自带 speed(穿梭速度),
  // 再叠通用 SPEED_CONTROL 就是两个滑杆写同一个参数 + React 重复 key
  const ownKeys = new Set(own.map((c) => c.key));
  const universal = [
    ...(TIER.shadowControl ? [SHADOW_CONTROL] : []),
    // 明确声明不吃缩放的卡(满屏布局卡)不画这根滑杆 —— 画出来拖不动比没有更糟
    ...(effect.scalable === false ? [] : [SCALE_CONTROL]),
    // 声明不吃位置的卡(满屏 / 自管落位)不画这两根 —— 同 scalable
    ...(effect.movable === false ? [] : [
      { key: "offsetX", label: "水平位置", type: "range", min: -1920, max: 1920, step: 1, unit: "px" } as Control,
      { key: "offsetY", label: "垂直位置", type: "range", min: -1920, max: 1920, step: 1, unit: "px" } as Control,
    ]),
    SPEED_CONTROL,
    // 单卡呼吸感:只在编排里的卡上给,不吃呼吸层的卡(常驻层、运镜、字幕…)不画
    ...(card && editMode && !BREATH_STILL.has(effect.id) && !isCaptionCardKind(effect.id) ? [BREATH_CONTROL] : []),
    // 竖版才给:让位是竖屏特有的问题,横版面板不该多这一栏
    ...(TIER.verticalRatio && ratio === "v" ? [vtierControl(effect.vTier)] : []),
    ...(TIER.verticalRatio && ratio === "v" && card && editMode && (params.vTier === "half" || params.vTier === "full") ? vtierBgControls(params.vtierBgMode) : []),
  ].filter((c) => !ownKeys.has(c.key));
  const all: Control[] = [...own, ...universal].filter(c => !["sfx","sfxVolume","captionSound","captionVolume"].includes(c.key) && !effect.hideControls?.includes(c.key))
    .filter(c => !paramQuery || `${c.label} ${c.key}`.toLowerCase().includes(paramQuery.trim().toLowerCase()));
  // 这张卡有几个图片槽位(img1、img2…):有两个以上才给「一次选多张」
  const imgKeys = effect.controls
    .map((c) => c.key)
    .filter((k) => /^img\d+$/.test(k))
    .sort((a, b) => Number(a.slice(3)) - Number(b.slice(3)));
  const grouped = new Map<Group, Control[]>();
  for (const c of all) {
    const g = groupOf(c);
    if (!grouped.has(g)) grouped.set(g, []);
    grouped.get(g)!.push(c);
  }
  const compatibleGroups = card
    ? EFFECT_GROUPS.map((g) => ({
        ...g,
        effects: g.effects.filter((e) => canSwapCardKind(card.kind, e.id)),
      }))
    : [];
  const hasReplacement = compatibleGroups.some((g) => g.effects.some((e) => e.id !== card?.kind));
  const renderGroup = (id: Group, defaultOpen = false) => {
    const items = grouped.get(id);
    const meta = GROUP_META.find((group) => group.id === id);
    if (!items?.length || !meta) return null;
    return (
      <CollapsibleSection key={`${id}:${Boolean(paramQuery)}`} title={meta.label} en={meta.en} defaultOpen={defaultOpen || Boolean(paramQuery)}>
        {items.map((control) => (
          <Fragment key={control.key}>
            {renderControl(
              control,
              { ...effect.defaults, ...Object.fromEntries(sizeControls.map((control) => {
                const field = control.key.slice("__smallTextSize_".length);
                return [smallTextSizeKey(field), smallTextSizeDefault(effect.id, field, params)];
              })), ...Object.fromEntries(Object.entries(params).filter(([, value]) => value !== undefined)), offsetX: params.offsetX ?? 0, offsetY: params.offsetY ?? 0, scale: params.scale ?? 1, speed: params.speed ?? 1, breath: params.breath ?? globalBreath },
              onChange,
              imgKeys,
              onChangeMany,
              onApplyAll ? requestApply : undefined,
              effect.id,
              ratio,
            )}
            {(["color","textColor"].includes(control.key)) && effect.defaults && control.key in effect.defaults &&
              <div className="ctrl-hint">文字色：{params.__localTextColor===true?"本卡覆盖":"跟随全局／卡片默认"}
                {onChangeMany && <button type="button" className="video-btn" onClick={()=>onChangeMany({
                  [control.key]:(effect.defaults as Record<string,unknown>)[control.key],__localTextColor:false,__textColorRev:0,
                })}>跟随全局文字色</button>}
              </div>}
            {control.key==="font"&&<small className="ctrl-hint">{params.font?"本卡字体覆盖":"跟随工程字体"}</small>}
            {control.key==="breath"&&<div className="ctrl-hint">{params.breath===undefined?"跟随顶栏「呼吸感」":"本卡单独设置"}
              {params.breath!==undefined&&<button type="button" className="video-btn" onClick={()=>onChange("breath",undefined)}>跟随全局</button>}
            </div>}
            {params[control.key] !== undefined && effect.defaults && control.key in effect.defaults
              && params[control.key] !== (effect.defaults as Record<string, unknown>)[control.key] && (
              <button type="button" className="preset-reset-btn ctrl-reset-one"
                onClick={() => onChange(control.key, (effect.defaults as Record<string, unknown>)[control.key])}>↺ 恢复「{control.label}」默认</button>
            )}
            {control.key === "keyword" && String(params.keyword ?? "").trim() && (() => {
              const original=String(params.title ?? "");
              const word=String(params.keyword).trim();
              const count=original.split(word).length-1;
              return <small className={count ? "ctrl-hint" : "ctrl-list-error"}>{count ? `原文匹配 ${count} 处${params.keywordMode==='index' ? `；当前选择第 ${params.keywordIndex ?? 1} 处` : ''}` : '强调词未出现在原文中，画面不会高亮。'}</small>;
            })()}
            {control.key === "keyword" && <button type="button" className="video-btn" onMouseDown={event=>event.preventDefault()} onClick={()=>{
              const field=document.querySelector<HTMLInputElement | HTMLTextAreaElement>('[data-control="title"] input, [data-control="title"] textarea');
              if(field && field.selectionStart !== null && field.selectionEnd !== null && field.selectionEnd>field.selectionStart)
                onChange('keyword',field.value.slice(field.selectionStart,field.selectionEnd));
            }}>将原文中选中的文字设为强调词</button>}
            {["title", "subtitle", "quote", "heading", "text"].includes(control.key) && typeof params[control.key] === "string" && (()=>{
              const source=String(params[control.key]);
              const count=Array.from(source.replace(/\s/g,"")).length;
              const lines=source.split(/\r?\n/).length;
              const limit=effect.id.startsWith("caption-") ? (ratio==="v"?30:50) : (ratio==="v"?24:42);
              const warning=count>limit||lines>3;
              return <small className={warning?"ctrl-list-error":"ctrl-hint"}>{count} 字／{lines} 行；建议{limit}字以内、最多 3 行{warning?"。请检查画面是否遮挡人物或平台按钮。":"。"}</small>;
            })()}
            {control.key === "karaokeSegments" && String(params.karaokeSegments ?? "").trim() && String(params.karaokeSegments ?? "").replaceAll("|", "") !== String(params.title ?? "") &&
              <small className="ctrl-list-error">逐词分段拼接后与字幕原文不同，预览暂用均匀节奏。</small>}
            {card && playhead !== undefined && control.type === "range" && ["s", "ms"].includes(control.unit ?? "") && (
              <div className="ctrl-timing-help">
                <span>距本卡开始 {Number(params[control.key] ?? 0)}{control.unit}</span>
                <button type="button" className="video-btn" onClick={() => onChange(control.key,
                  Math.max(0, Math.round((playhead - card.start) * (control.unit === "ms" ? 1000 : 10)) / (control.unit === "ms" ? 1 : 10)))}>用当前播放头设定</button>
                {Number(params[control.key]) / (control.unit === "ms" ? 1000 : 1) > card.end - card.start &&
                  <small className="ctrl-list-error">动作晚于卡片结束，将不会完整显示。</small>}
              </div>
            )}
            {onApplyAll && ["vTier", "offsetY", "scale"].includes(control.key) && (
              <div className="ctrl apply-all-row">
                <button type="button" className="apply-all-btn"
                  title={ control.key === "vTier" ? "将当前竖版让位设置应用于所有卡片" : control.key === "offsetY" ? "将当前卡片的水平和垂直位置一起应用到编辑台所有卡片"
                    : "将当前卡片大小应用到编辑台所有卡片"}
                  onClick={() => requestApply(control.key === "vTier" ? "vTier" : control.key === "offsetY" ? ["offsetX", "offsetY"] : "scale")}>
                  {control.key === "offsetY" ? "批量同步位置…"
                    : control.key === "scale" ? "批量同步大小…"
                    : "批量同步让位…"}
                </button>
              </div>
            )}
          </Fragment>
        ))}
        {id==="timing"&&card&&<TimingOverview card={card} controls={effect.controls} params={params} />}
      </CollapsibleSection>
    );
  };

  return (
    <aside className="panel panel-right">
      {/* 头部:我在调哪张卡 */}
      <div className="pp-head">
        <span className="pp-kicker">{card ? `单卡参数 · ${card.id}` : "效果模板"}</span>
        <span className="pp-name">
          <i className="fx-dot" style={{ background: kindColor(effect.id) }} />
          {effect.name}
          <em>{effect.description.split(" · ")[0]}</em>
        </span>
      </div>

      <div className="ctrl-list">
        <input className="ctrl-input" type="search" aria-label="搜索参数" placeholder="🔍 搜索这张卡的参数"
          value={paramQuery} onChange={e => setParamQuery(e.target.value)} />
        {!card && <small className="ctrl-hint">效果库试配会自动保存在本机。点击重播可重新看入场。</small>}
        {effect.id === "phone-shot" && Boolean(params.videoSrc) && <small className="ctrl-hint">当前使用视频，图片与翻页设置已收起；清除视频后可继续编辑图片。</small>}
        {effect.id === "demo-tour" && Boolean(params.imgSrc) && <small className="ctrl-hint">当前使用截图，录屏设置已收起；清除截图后可继续编辑录屏。</small>}
        {["ghost-video","screen-demo","demo-tour"].includes(effect.id) && Number(params.clipEnd)>0 && Number(params.clipEnd)<=Number(params.clipStart??0) &&
          <small className="ctrl-list-error">素材截止秒必须晚于起播秒；当前设置会按素材结尾播放。</small>}
        {effect.stylePack && params.surface === false && <small className="ctrl-hint">底板已关闭，底板色、透明度、羽化和圆角参数已收起；重新打开底板后原值会恢复。</small>}
        {["cyber-spectrum","cyber-data","variety-ranking","bar-race","rank-bars","diverge-lines"].includes(effect.id) &&
          <small className="ctrl-hint">{effect.id==="cyber-spectrum"?"当前频谱为装饰动画，不读取真实音频。":"请核对画面是否由所填数字驱动；装饰条仅用于示意。"}</small>}
        {effect.id === "compare-bars" && params.autoData !== false &&
          (chartNumber(String(params.barAVal ?? "")) === null || chartNumber(String(params.barBVal ?? "")) === null) &&
          <small className="ctrl-list-error">条形图数值无法解析；请填数字、K、M、万或亿，或关闭自动计算使用示意长度。</small>}
        {effect.id === "drop-arrow" && params.autoData !== false &&
          (chartNumber(String(params.fromVal ?? "")) === null || chartNumber(String(params.toVal ?? "")) === null || chartNumber(String(params.fromVal ?? "")) === 0) &&
          <small className="ctrl-list-error">无法计算降幅：前后值应为可解析数字，前值不能为 0。</small>}
        {(["semantic-bars", "data"].includes(effect.stylePack?.component ?? "")) && parseDataItems(String(params.items ?? "")).some(item => item.value === null) &&
          <small className="ctrl-list-error">数据项请写成“名称:数值”（可用负数、千位逗号或 %）；无法解析的项不会画成 0。</small>}
        {pendingApply && card && onApplyAll && <div className="ctrl bulk-scope-panel" role="dialog" aria-label="批量应用范围">
          <b>批量应用：{(Array.isArray(pendingApply) ? pendingApply : [pendingApply]).join("、")}</b>
          <select className="ctrl-input" value={bulkScope} onChange={e => setBulkScope(e.target.value as BulkScope)}>
            <option value="selected">勾选的卡片</option><option value="same-kind">同类卡片</option>
            <option value="segment">同段卡片</option><option value="all">全工程兼容卡片</option>
          </select>
          {bulkScope === "selected" && <div className="bulk-target-list">{projectCards.map(candidate => <label key={candidate.id}>
            <input type="checkbox" checked={selectedTargetIds.includes(candidate.id)} onChange={e => setSelectedTargetIds(previous =>
              e.target.checked ? [...previous, candidate.id] : previous.filter(id => id !== candidate.id))} />
            {candidate.id} · {EFFECT_GROUPS.flatMap(group => group.effects).find(e => e.id === candidate.kind)?.name ?? candidate.kind}
          </label>)}</div>}
          <span>将修改 {onPreviewApply?.(pendingApply, bulkScope, selectedTargetIds) ?? 0} 张卡片；应用后可撤销。</span>
          <div className="ctrl-list-actions"><button className="video-btn" onClick={() => setPendingApply(null)}>取消</button>
            <button className="video-btn" disabled={!onPreviewApply?.(pendingApply, bulkScope, selectedTargetIds)}
              onClick={() => { onApplyAll(pendingApply, bulkScope, selectedTargetIds); setPendingApply(null); }}>应用</button></div>
        </div>}
        {/* 先改文案，再调落位与外观；节奏和更换特效留在后面。 */}
        {renderGroup("content", true)}
        {renderGroup("layout")}
        {renderGroup("style")}
        <SoundPicker key={`sound-${card?.id ?? effect.id}`} kind={effect.id} params={params} onChange={onChange} onChangeMany={onChangeMany} onApplyVolume={onApplyAll ? () => requestApply("volume") : undefined} />
        {["frost-screen","glass-pane"].includes(effect.id) ? (
          <div className="tb-prefs-hint">成片叠加：玻璃色会导出；透明 MOV 无法虚化后期放在下方的原视频。需要模糊原片时，请在剪辑软件对原视频加模糊。</div>
        ) : ["screen-demo","demo-tour","phone-shot","clip-parade","proof-shot","variety-photo"].includes(effect.id) ? (
          <div className="tb-prefs-hint">成片叠加：此卡会把选择的图片或视频一并烤进透明 MOV；其底板可遮挡原片。</div>
        ) : null}
        {/* 换卡 + 时间:单卡最常用的两个动作,固定在最上面 */}
        {card && onKindChange && hasReplacement && (
          <CollapsibleSection title="更换特效" en="SWAP">
            <input
              className="ctrl-input"
              type="search"
              placeholder="🔍 先搜再换:名字 / 用途"
              value={kindQuery}
              disabled={!hasReplacement}
              onChange={(e) => setKindQuery(e.target.value)}
              style={{ marginBottom: 6 }}
            />
            <select
              className="ctrl-input kind-select"
              value={card.kind}
              disabled={!hasReplacement}
              onChange={(e) => {
                onKindChange(e.target.value);
                setKindQuery("");
              }}
            >
              {(() => {
                const kw = kindQuery.trim().toLowerCase();
                const hit = (e: EffectDef<any>) =>
                  !kw ||
                  e.id.toLowerCase().includes(kw) ||
                  e.name.toLowerCase().includes(kw) ||
                  e.description.toLowerCase().includes(kw) ||
                  e.id === card.kind; // 当前卡永远在列表里,select 才不会失配
                return compatibleGroups.map((g) => {
                  const list = (kw && g.title.toLowerCase().includes(kw)
                    ? g.effects
                    : g.effects.filter(hit));
                  if (list.length === 0) return null;
                  return (
                    <optgroup key={g.title} label={g.title}>
                      {list.map((e) => (
                        <option key={e.id} value={e.id}>
                          {e.name} · {e.description}
                        </option>
                      ))}
                    </optgroup>
                  );
                });
              })()}
            </select>
            <label className="kind-swap-center">
              <input type="checkbox" checked={centerOnKindSwap ?? true}
                onChange={(e) => onCenterOnKindSwap?.(e.target.checked)} />
              换卡后居中显示
            </label>
            {onRestoreKind && (
              <button className="video-btn kind-swap-restore" onClick={() => {
                onRestoreKind();
                setKindQuery("");
              }}>
                ↶ 恢复上一次卡片
              </button>
            )}
            <button className="video-btn kind-swap-initial" disabled={!onRestoreInitialKind}
              title={initialKindName ? `恢复最初的 ${initialKindName} 及其原始参数` : "首次换卡后可恢复"}
              onClick={() => { onRestoreInitialKind?.(); setKindQuery(""); }}>
              ↶ 恢复最初卡片{initialKindName ? ` · ${initialKindName}` : ""}
            </button>
            <div className="tb-prefs-hint" style={{ marginTop: 6 }}>
              {hasReplacement
                ? centerOnKindSwap
                  ? "换卡后移到画面中央，重置位移和大小；原卡参数可恢复。"
                  : "换卡时保留原位移和大小；原卡参数可恢复。"
                : "当前卡片暂无可直接替换的兼容类型，可到效果库添加其他卡片。"}
            </div>
          </CollapsibleSection>
        )}
        {card && onTimeChange && (
          <CollapsibleSection title="出现与消失" en="TIMING" defaultOpen>
          {PERSISTENT_KINDS.has(card.kind) && <label className="ctrl">持续到
            <select className="ctrl-input" value={String(params.durationMode ?? "manual")} onChange={event => onChange("durationMode", event.target.value)}>
              <option value="manual">手动设定结束时间</option>
              <option value="chapter">下一章开始</option>
              <option value="project">工程结束</option>
            </select>
            <small className="ctrl-hint">工程和章节时间改变后，结束时间会自动更新。</small>
          </label>}
          {card.kind === "chapter-bar" && <div className="ctrl">
            <button className="video-btn" type="button" onClick={() => {
              const chapters = projectCards.filter(candidate => candidate.kind === "section-head")
                .sort((a, b) => a.start - b.start)
                .map(candidate => `${String(candidate.params.zh ?? candidate.params.title ?? "章节").replaceAll("|", " ").replaceAll("*", "").trim()} ${candidate.start}`);
              if (chapters.length) onChange("chapters", chapters.join(" | "));
            }} disabled={!projectCards.some(candidate => candidate.kind === "section-head")}>从时间轴章节标题生成章节表</button>
            <small className="ctrl-hint">读取「章节标题」卡的中文标题和出现时间；生成后仍可手动修改。</small>
          </div>}
          {card.kind === "pin-board" && <label className="ctrl">各要点出现时间（距本卡开始，秒，用 | 分隔）
            <input className="ctrl-input" value={String(params.itemTimes ?? "")} placeholder="例如 0.5 | 4.2 | 8.1；留空用固定间隔" onChange={event => onChange("itemTimes", event.target.value)} />
          </label>}
          <div className="ctrl time-ctrl">
            <div className="ctrl-head">
              <span>出现 → 消失(秒)</span>
              <span className="ctrl-val">{(card.end - card.start).toFixed(1)}s</span>
            </div>
            <div className="time-fields">
              <input
                type="number"
                className="ctrl-input"
                step={0.1}
                min={0}
                value={card.start}
                onChange={(e) => onTimeChange("start", Number(e.target.value))}
              />
              <span className="time-sep">→</span>
              <input
                type="number"
                className="ctrl-input"
                step={0.1}
                min={0}
                value={card.end}
                disabled={PERSISTENT_KINDS.has(card.kind) && params.durationMode && params.durationMode !== "manual"}
                onChange={(e) => onTimeChange("end", Number(e.target.value))}
              />
            </div>
            {playhead !== undefined && <small className="ctrl-hint">播放头：工程 {playhead.toFixed(1)} 秒／距本卡开始 {Math.max(0, playhead - card.start).toFixed(1)} 秒</small>}
            {["variety-countdown", "clip-parade"].includes(effect.id) && recommendedCardDuration(effect.id, params) > card.end - card.start + 0.01 && (
              <div className="ctrl-list-error" role="alert">
                这张卡的最后动作需要约 {recommendedCardDuration(effect.id, params)} 秒，当前只有 {(card.end - card.start).toFixed(1)} 秒。
                <button type="button" className="video-btn" onClick={() => onTimeChange("end", card.start + recommendedCardDuration(effect.id, params))}>延长到建议时长</button>
                {effect.id==="variety-countdown"&&<button type="button" className="video-btn" onClick={()=>{
                  const count=Math.max(1,Math.min(99,Number.parseInt(String(params.number??"3"),10)||3));
                  onChange("countdownBeatSec",Math.max(.15,Math.round((card.end-card.start-.7)/count*100)/100));
                }}>压缩每拍时长</button>}
                {effect.id==="clip-parade"&&<button type="button" className="video-btn" onClick={()=>onChange("paradeAt",
                  Math.max(0,Math.round((card.end-card.start-1-Math.max(0,Number(params.paradeStepMs)||140)/1000*3)*10)/10))}>提前收队</button>}
              </div>
            )}
          </div>
          </CollapsibleSection>
        )}
        {card && (
          <CollapsibleSection title="讲过后处理" en="AFTER">
          <div className="ctrl">
            <div className="ctrl-head">
              <span>讲过变浅时刻(秒,空 = 不变浅)</span>
            </div>
            <input
              type="number"
              className="ctrl-input"
              step={0.1}
              min={0}
              placeholder="到这秒后压暗让位,但不退场"
              value={typeof params.dimAt === "number" ? params.dimAt : ""}
              onChange={(e) =>
                onChange("dimAt", e.target.value === "" ? undefined : Number(e.target.value))
              }
            />
            {typeof params.dimAt === "number" && (
              <div className="dim-mode-row">
                {[
                  ["both", "变浅+缩小"],
                  ["fade", "只变浅"],
                  ["shrink", "只缩小"],
                ].map(([v, label]) => (
                  <button
                    key={v}
                    className={`dim-mode-btn${((params.dimMode as string) || "both") === v ? " is-on" : ""}`}
                    onClick={() => onChange("dimMode", v === "both" ? undefined : v)}
                  >
                    {label}
                  </button>
                ))}
              </div>
            )}
          </div>
          </CollapsibleSection>
        )}

        {/* 放进分屏框:和版式运镜卡同时出现时,整张卡缩进它的 A / B 框、跟着框走 */}
        {card && !SLOT_HOST_SKIP.has(effect.id) && (
          <CollapsibleSection title="放进分屏框" en="IN LAYOUT">
            {renderControl(
              { key: "inSlot", label: "和版式运镜卡同时出现时放进哪个框", type: "select", options: [
                { label: "不放(照常铺满画面)", value: "" },
                { label: "A 框", value: "a" },
                { label: "B 框(二变三才有,没有就进 A 框)", value: "b" },
              ] },
              { ...params, inSlot: params.inSlot ?? "" },
              (k, v) => onChange(k, v === "" ? undefined : v),
              imgKeys,
              onChangeMany,
            )}
            {(params.inSlot === "a" || params.inSlot === "b") && (
              <>
                {renderControl({ key: "slotZoom", label: "在框里放大", type: "range", min: 100, max: 400, step: 5, unit: "%" }, { ...params, slotZoom: params.slotZoom ?? 100 }, onChange, imgKeys, onChangeMany)}
                {renderControl({ key: "slotFx", label: "框里取景 · 左右", type: "range", min: 0, max: 100, step: 1, unit: "%" }, { ...params, slotFx: params.slotFx ?? 50 }, onChange, imgKeys, onChangeMany)}
                {renderControl({ key: "slotFy", label: "框里取景 · 上下", type: "range", min: 0, max: 100, step: 1, unit: "%" }, { ...params, slotFy: params.slotFy ?? 50 }, onChange, imgKeys, onChangeMany)}
              </>
            )}
          </CollapsibleSection>
        )}

        {effect.stylePack && effect.stylePack.variants.length > 1 && <CollapsibleSection title={effect.name} en="VARIANTS" className="pp-style-pack">
          {renderControl({ key: "variant", label: "组件变体", type: "select", options: effect.stylePack.variants }, params, onChange, imgKeys, onChangeMany)}
        </CollapsibleSection>}

        {/* 预设:这张卡的常用参数组合(存本机,长期有效) */}
        {TIER.presets && <CollapsibleSection title="常用预设" en="PRESETS">
          <PresetRow
            key={`${effect.id}:${card?.id ?? "library"}`}
            effectId={effect.id}
            defaults={effect.defaults as Record<string, unknown>}
            controls={[...effect.controls, ...workflowControls, ...sizeControls]}
            params={params}
            onChange={onChange}
            onChangeMany={onChangeMany}
          />
        </CollapsibleSection>}

        {styleSetOf(effect.id) && <CollapsibleSection title="风格配方" en="RECIPE">
          <StyleRecipePanel set={styleSetOf(effect.id)!} effect={effect} params={params} onChangeMany={onChangeMany} styleKits={styleKits} onStyleKit={onStyleKit} />
        </CollapsibleSection>}


        {/* 内容已置顶，节奏属于进阶调整。 */}
        {renderGroup("timing", true)}

        {/* 叠放:画布按数组顺序画,排在后面的压在上面。这里只在"同时出现的卡"之间挪,
            跟不见面的卡换先后没有视觉意义。挪到头了按钮自动变灰。 */}
        {card && onLayer && layer && layer.total > 1 && (
          <CollapsibleSection title="叠放" en="LAYER">
            <div className="ctrl">
              <div className="video-row">
                <button
                  className="video-btn"
                  disabled={layer.index >= layer.total}
                  onClick={() => onLayer("up")}
                  title="压到上面一张的前面"
                >
                  ⬆ 上移一层
                </button>
                <button
                  className="video-btn"
                  disabled={layer.index <= 1}
                  onClick={() => onLayer("down")}
                  title="退到下面一张的后面"
                >
                  ⬇ 下移一层
                </button>
              </div>
              <div className="video-row">
                <button
                  className="video-btn"
                  disabled={layer.index >= layer.total}
                  onClick={() => onLayer("top")}
                >
                  ⏫ 置顶
                </button>
                <button
                  className="video-btn"
                  disabled={layer.index <= 1}
                  onClick={() => onLayer("bottom")}
                >
                  ⏬ 置底
                </button>
              </div>
              <div className="demo-src">
                这一刻同屏 {layer.total} 张,它排第 {layer.index} 层(第 {layer.total} 层在最上面)
              </div>
            </div>
          </CollapsibleSection>
        )}

        {card && onDelete && (
          <button className="del-card-btn" onClick={() => onDelete(card.id)}>
            🗑 删除这张卡(Delete)
          </button>
        )}
      </div>

      {/* 效果库的终点动作:挑卡 → 看画面 → 调参 → 加入,一条从左到右的流水线,
          按钮就长在流水线末端(以前它在顶栏,跟画布比例那些「只改怎么看」的
          配置混在一起)。文案写全落点和时长,按之前就知道会发生什么。
          加完不跳回编辑台 —— 时间轴本来两个模式都常驻,新卡在轨道上看得见,
          停在原地才能连着加好几张。 */}
      {!editMode && onAddToTimeline && (
        <div className="pp-foot">
          <button
            className={`pp-add-btn ${justAdded ? "is-done" : ""}`}
            onClick={() => {
              onAddToTimeline();
              setJustAdded(true);
              if (addedTimer.current !== null) window.clearTimeout(addedTimer.current);
              addedTimer.current = window.setTimeout(() => setJustAdded(false), 1400);
            }}
          >
            {justAdded ? "✓ 已加入,可以接着加下一张" : `＋ 加到 ${fmt(addAt)},时长 ${addSec} 秒`}
          </button>
        </div>
      )}
    </aside>
  );
}
