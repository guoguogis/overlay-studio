import { launchOptions } from "./embed/context";

/**
 * 接口前缀。运行时读启动上下文，所以库模式被宿主接管后不必重新打包。
 *
 * - apiUrl：导出 / 素材上传 / 同步给 AI / review-log —— 仍由 Overlay Studio 服务承担；
 *   独立站是空串（同源 /api），挂到 Juwei 时是 /juwei/overlay-api。
 * - dataApiUrl：工程数据的增删改查。P1 起由 Juwei 后端接管（/juwei/api/v1/overlay），
 *   未配置时与 apiUrl 相同，行为与今天一致。
 */
const join = (base: string, path: string) => {
  const normalized = String(base || "").replace(/\/+$/, "");
  return normalized ? normalized + path.replace(/^\/api/, "") : path;
};

export const apiUrl = (path: string) => join(launchOptions().exportApiBase, path);

export const dataApiUrl = (path: string) => join(launchOptions().dataApiBase, path);
