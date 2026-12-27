/**
 * 导出产物 → Juwei 资产库。
 *
 * 动效工具嵌在 Juwei「动效排版」里时，导出完成后把透明成片（优先 WebM）连同
 * 导出阶段渲染好的封面帧一起交给 Juwei 的资产库接口；独立运行（部署根为 /）时
 * 没有资产库可写，直接跳过。
 */
import { apiUrl } from "./apiBase";

export interface SyncResult {
  ok: boolean;
  error?: string;
  url?: string;
  posterUrl?: string;
}

/** Juwei 接口基址：`<部署根>/tools/overlay-studio/` → `<部署根>/api/v1`；显式变量优先 */
export function juweiApiBase(): string {
  const env = import.meta.env as unknown as Record<string, string | undefined>;
  const explicit = String(env.VITE_JUWEI_API_BASE ?? "").replace(/\/+$/, "");
  if (explicit) return explicit;
  const base = String(import.meta.env.BASE_URL || "/");
  const marker = "/tools/overlay-studio/";
  const at = base.indexOf(marker);
  return at > 0 ? `${base.slice(0, at)}/api/v1` : "";
}

async function readExportFile(path: string): Promise<Blob> {
  const res = await fetch(apiUrl(path), { cache: "no-store" });
  if (!res.ok) throw new Error(res.status === 404 ? "找不到导出产物，请重新导出" : `读取导出产物失败（${res.status}）`);
  return await res.blob();
}

/**
 * 上传一次导出结果。调用方只在「导出成功 + 有视频产物 + 嵌入模式」时调用。
 * 封面缺失不算失败：Juwei 侧会回退到自家抽帧，只是可能抽到空白帧。
 */
export async function syncExportedAsset(opts: {
  title: string;
  format: "webm" | "mov";
  poster: boolean;
}): Promise<SyncResult> {
  const base = juweiApiBase();
  if (!base) return { ok: false, error: "当前不在 Juwei 中打开，未同步资产库" };
  const video = await readExportFile(`/api/export-file?kind=video&format=${opts.format}`);
  const poster = opts.poster ? await readExportFile("/api/export-file?kind=poster").catch(() => null) : null;
  const form = new FormData();
  form.append("title", opts.title);
  form.append("file", video, `${opts.title}.${opts.format}`);
  if (poster) form.append("poster", poster, `${opts.title}_poster.webp`);
  const res = await fetch(`${base}/upload/overlay-video`, {
    method: "POST",
    body: form,
    credentials: "include",
  });
  const body: any = await res.json().catch(() => null);
  if (!res.ok || body?.code !== 200) {
    throw new Error(String(body?.message || body?.error || `资产库返回 ${res.status}`));
  }
  return { ok: true, url: String(body?.data?.url || ""), posterUrl: String(body?.data?.poster_url || "") };
}
