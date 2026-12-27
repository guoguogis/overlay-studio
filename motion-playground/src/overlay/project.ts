import { apiUrl } from "../apiBase";
import type { OverlayDoc } from "./types";
import type { SrtLine } from "./srt";

export function newProject(): OverlayDoc {
  return { version: 1, projectId: crypto.randomUUID(), cards: [] };
}

export function projectDocument(
  doc: OverlayDoc,
  srt: SrtLine[] | null,
  preview: string | null,
  origin: OverlayDoc | null,
): OverlayDoc {
  return {
    ...doc,
    layerOrder: "manual",
    srt: srt ?? [],
    previewVideo: preview?.startsWith("/") ? preview : undefined,
    reviewOrigin: origin ? { ...origin, reviewOrigin: undefined } : undefined,
  };
}

export async function projectFolder(body?: { dir: string; browse?: boolean }): Promise<string | null> {
  // 本地服务卡死时,这个请求也会一直挂着 —— 给个上限,别让保存弹窗一直空着文件夹
  const signal = AbortSignal.timeout(body?.browse ? 150_000 : 10_000);
  const response = await fetch(
    apiUrl("/api/project-folder"),
    body
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
          signal,
        }
      : { signal },
  ).catch((error: unknown) => {
    if (error instanceof DOMException && error.name === "TimeoutError")
      throw new Error("本地服务没有响应,请重启本地服务后重试");
    throw error;
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || "无法访问保存文件夹");
  return result.cancelled ? null : result.dir;
}
