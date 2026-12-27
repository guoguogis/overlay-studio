/**
 * 编辑器的运行时上下文：启动参数 + 自己的 DOM 根。
 *
 * 两种打开方式共用同一份编辑器代码：
 *   - standalone：Overlay Studio 自己的页面，参数从 location.search 读（`?embed=1&project=…`）；
 *   - embed：被别的站点（Juwei 工具页）挂进一个容器，参数由宿主在 mount 时传进来。
 *
 * 因此组件里不再直接看 window.location，也不再假设 documentElement / document.body 就是自己的根：
 * 库模式下编辑器活在 Shadow DOM 里，主题属性要写在宿主节点上，浮层要 portal 到 Shadow 内部的容器，
 * 否则 Juwei 自己的 `--bg-*` 变量与全局样式会把两边一起染花。
 */

export type LaunchMode = "standalone" | "embed";

export type LaunchOptions = {
  mode?: LaunchMode;
  /** 要打开的工程编号（库模式由宿主给；独立站取 ?project=） */
  project?: string | null;
  /** 工程数据接口前缀（'' = 同源 /api）；库模式指向 Juwei 的 /api/v1/overlay */
  dataApiBase?: string;
  /** 导出、素材等仍由 Overlay Studio 服务承担的接口前缀 */
  exportApiBase?: string;
  /** 素材 / 示例 / 音效等静态资源的根（带结尾斜杠） */
  mediaBase?: string;
  /** 是否先过使用协议（库模式由宿主决定，默认不过） */
  eula?: boolean;
  /** 顶栏「返回列表」——库模式交给宿主换页 */
  onBack?: () => void;
  /** 改名回传——库模式交给宿主同步列表 */
  onRenamed?: (payload: { id: string; name: string }) => void;
};

type Launch = Required<Omit<LaunchOptions, "onBack" | "onRenamed">> &
  Pick<LaunchOptions, "onBack" | "onRenamed">;

/** 构建期默认值：独立站与库产物各自由 vite 配置注入 */
function trimSlash(value: string): string {
  return String(value || "").replace(/\/+$/, "");
}

const ENV = {
  // 库产物把两者一起指到 studio 的代理前缀（/juwei/overlay-api）——P1 之前工程数据也走它
  dataApiBase: trimSlash(import.meta.env.VITE_DATA_API_BASE ?? import.meta.env.VITE_API_BASE ?? ""),
  exportApiBase: trimSlash(import.meta.env.VITE_API_BASE ?? ""),
  // 库产物构建时由 OVERLAY_MEDIA_BASE 指定（/juwei/tools/overlay-studio/）
  mediaBase: String(import.meta.env.VITE_MEDIA_BASE ?? import.meta.env.BASE_URL ?? "/"),
};

function fromLocation(): Launch {
  const query = new URLSearchParams(typeof location === "undefined" ? "" : location.search);
  const isEmbed = query.get("embed") === "1";
  return {
    mode: isEmbed ? "embed" : "standalone",
    project: isEmbed ? query.get("project") : null,
    dataApiBase: ENV.dataApiBase,
    exportApiBase: ENV.exportApiBase,
    mediaBase: ENV.mediaBase,
    eula: !isEmbed,
  };
}

let launch: Launch = fromLocation();
let rootEl: HTMLElement | null = null;
let portalEl: HTMLElement | null = null;

export function launchOptions(): Launch {
  return launch;
}

/** 宿主挂载前调用；只覆盖明确给了值的字段 */
export function configureLaunch(patch: LaunchOptions): void {
  const next: Launch = { ...launch };
  if (patch.mode !== undefined) next.mode = patch.mode;
  if (patch.project !== undefined) next.project = patch.project;
  if (patch.dataApiBase !== undefined) next.dataApiBase = trimSlash(patch.dataApiBase);
  if (patch.exportApiBase !== undefined) next.exportApiBase = trimSlash(patch.exportApiBase);
  if (patch.mediaBase !== undefined) next.mediaBase = String(patch.mediaBase || "/");
  if (patch.eula !== undefined) next.eula = patch.eula;
  if (patch.onBack !== undefined) next.onBack = patch.onBack;
  if (patch.onRenamed !== undefined) next.onRenamed = patch.onRenamed;
  launch = next;
}

/** 卸载时复位，避免下次挂载沿用上一次的宿主回调 */
export function resetLaunch(): void {
  launch = fromLocation();
  rootEl = null;
  portalEl = null;
}

/**
 * 主题属性（data-form / data-palette）与导出态类的落点：
 * 独立站是 <html>，库模式是 Shadow 的宿主节点（配合构建期把 `:root` 改写成 `:host`）。
 */
export function bindRoot(host: HTMLElement | null, portal: HTMLElement | null = null): void {
  rootEl = host;
  portalEl = portal;
}

export function rootElement(): HTMLElement {
  return rootEl ?? document.documentElement;
}

/** 浮层 portal 的容器：库模式下必须落在 Shadow 内部，否则拿不到 Shadow 里的样式 */
export function portalRoot(): HTMLElement {
  return portalEl ?? document.body;
}

/** 把相对路径拼到素材根上（示例编排 / 音效 / demo 都走它） */
export function assetUrl(relative: string): string {
  const base = launch.mediaBase || "/";
  const path = String(relative || "").replace(/^\/+/, "");
  return base.endsWith("/") ? base + path : `${base}/${path}`;
}
