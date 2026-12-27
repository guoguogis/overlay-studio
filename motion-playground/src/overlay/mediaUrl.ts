import { launchOptions } from "../embed/context";

/**
 * 素材地址校验。
 *
 * 子路径部署(/juwei/tools/overlay-studio/)时,上传接口返回的地址带 BASE 前缀:
 * `/juwei/tools/overlay-studio/_media/xxx.mp4?v=...`。以前只认 `/_media/` 开头,
 * 于是从工程库重新打开时预览视频被当成外部地址丢掉 —— 表现就是「导入的视频没保存」。
 *
 * 库模式被打进 Juwei 后没有自己的 BASE_URL(构建期是 './'),前缀改由宿主传进来的
 * mediaBase 决定,所以这里把所有已知前缀都列出来,逐个剥。
 */
const BUILD_BASE = import.meta.env.BASE_URL || "/";

function knownBases(): string[] {
  const list = [launchOptions().mediaBase, BUILD_BASE];
  return list
    .map((base) => String(base || ""))
    .filter((base) => base && base !== "/")
    .map((base) => (base.endsWith("/") ? base : `${base}/`));
}

/** 去掉部署根路径,统一成站内绝对路径再判断 */
export function localMediaPath(url: string): string {
  for (const base of knownBases()) {
    if (url.startsWith(base)) return "/" + url.slice(base.length);
  }
  return url;
}

export function isLocalMedia(url: unknown, options: { demo?: boolean } = {}): url is string {
  if (typeof url !== "string" || !url.startsWith("/")) return false;
  const path = localMediaPath(url);
  return options.demo === false
    ? /^\/(?:_media|_projects)\//.test(path)
    : /^\/(?:_media|_projects|demo)\//.test(path);
}
