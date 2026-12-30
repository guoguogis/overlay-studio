import { StrictMode } from "react";
import { createRoot, type Root } from "react-dom/client";
// 设计令牌（--bg-app / --ink / --accent …）与配色表都在 index.css：
// 独立站由 main.tsx 引入，库模式没有 main.tsx，必须在这里补上，否则整个编辑器没有底色。
import "../index.css";
import "../captions/captions.css";
import App from "../App";
import { CrashGate } from "../CrashGate";
import { EulaGate } from "../EulaGate";
import { bindRoot, configureLaunch, resetLaunch, type LaunchOptions } from "./context";

/**
 * 库模式入口：把编辑台挂进宿主页面的一个容器里（Juwei 工具页用）。
 *
 * 为什么是 Shadow DOM：studio 的 CSS 是全局的，`index.css` / `App.css` 里用 `--bg-base`、
 * `--text-0` 这些变量名，而 Juwei 自己也用同名的 `--bg-*`。直接挂进页面会互相串味。
 * 构建期把 `:root` 改写成 `:host`（见 vite.lib.config.ts），运行时把 CSS 注入 Shadow 内部，
 * 两边就各自独立了。
 *
 * 宿主负责：
 *   1. 给容器一个确定高度（编辑器按 100% 铺满）；
 *   2. 在离开详情页时调用 handle.unmount()；
 *   3. 传入 cssUrl（overlay-editor.css 的同源地址）。
 */
export type MountOptions = LaunchOptions & {
  /** 要打开的工程编号 */
  project: string;
  /** overlay-editor.css 的地址；留空表示样式已由宿主自己注入 */
  cssUrl?: string;
};

export type EditorHandle = {
  unmount: () => void;
};

const BASE_CSS = `
/* width 必须显式给满：宿主容器是 flex 时，:host 作为 flex item 的宽度是 auto，
   会按内容宽度收缩（顶部工具栏多长就多宽），右边留出一大条空白。 */
:host { display: block; width: 100%; min-width: 0; height: 100%; }
#root { width: 100%; height: 100%; min-height: 0; overflow: hidden; }
#overlay-portal { position: relative; z-index: 2147483000; }
`;

let styleLoaded = new Map<string, Promise<string>>();

function loadCss(href: string): Promise<string> {
  const cached = styleLoaded.get(href);
  if (cached) return cached;
  const request = fetch(href, { cache: "no-cache" })
    .then((res) => {
      if (!res.ok) throw new Error(`样式加载失败（${res.status}）：${href}`);
      return res.text();
    })
    .catch((error) => {
      styleLoaded.delete(href);
      throw error;
    });
  styleLoaded.set(href, request);
  return request;
}

export async function mountEditor(container: HTMLElement, options: MountOptions): Promise<EditorHandle> {
  const cssText = options.cssUrl ? await loadCss(options.cssUrl) : "";
  const host = document.createElement("div");
  host.setAttribute("data-overlay-editor", "");
  host.style.height = "100%";
  container.appendChild(host);

  const shadow = host.attachShadow({ mode: "open" });
  const baseStyle = document.createElement("style");
  baseStyle.textContent = BASE_CSS;
  shadow.appendChild(baseStyle);
  if (cssText) {
    const appStyle = document.createElement("style");
    appStyle.setAttribute("data-overlay-css", "");
    appStyle.textContent = cssText;
    shadow.appendChild(appStyle);
  }
  const portal = document.createElement("div");
  portal.id = "overlay-portal";
  shadow.appendChild(portal);
  const mountPoint = document.createElement("div");
  mountPoint.id = "root";
  shadow.appendChild(mountPoint);

  // 主题属性写在宿主节点上（对应构建期把 :root 改写成 :host 的那批规则）
  bindRoot(host, portal);
  configureLaunch({ ...options, mode: "embed" });

  const root: Root = createRoot(mountPoint);
  root.render(
    <StrictMode>
      <CrashGate>{options.eula ? <EulaGate><App /></EulaGate> : <App />}</CrashGate>
    </StrictMode>,
  );

  return {
    unmount() {
      root.unmount();
      host.remove();
      resetLaunch();
    },
  };
}

export { configureLaunch, resetLaunch, launchOptions } from "./context";
export type { LaunchOptions } from "./context";
