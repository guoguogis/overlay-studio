import { apiUrl, dataApiUrl } from "../apiBase";

/** 保存请求的等待上限:本地服务卡住时宁可报错,也不要让弹窗一直停在「正在处理…」 */
const TIMEOUT_MS = { json: 60_000, pack: 600_000, autosave: 30_000 } as const;

/**
 * 工程库工程(numbered uuid)。两种后端共用一个客户端:
 *   - Juwei 后端(/api/v1/overlay):`{ code, data, message }`;
 *   - studio 自己的文件工程接口:`{ ok, doc, error }`。
 * 靠响应体形状判断,不在前端记「现在是哪个模式」——模式只要配错一次就会写坏数据。
 */
export class ProjectConflictError extends Error {
  version: number;
  updated: number;
  constructor(message: string, version: number, updated: number) {
    super(message);
    this.name = "ProjectConflictError";
    this.version = version;
    this.updated = updated;
  }
}

async function readBody(response: Response): Promise<any> {
  const payload: any = await response.json().catch(() => null);
  if (response.status === 409) {
    const data = payload?.data ?? {};
    throw new ProjectConflictError(
      payload?.message || payload?.error || "这份工程已在别处被改动",
      Number(data.version) || 0,
      Number(data.updated) || 0,
    );
  }
  if (!response.ok) {
    throw new Error(payload?.message || payload?.error || `保存服务返回 ${response.status}`);
  }
  if (payload && typeof payload.code === "number") {
    if (payload.code >= 400) throw new Error(payload.message || "工程接口出错");
    return payload.data;
  }
  if (payload?.ok === false) throw new Error(payload.error || "工程接口出错");
  return payload;
}

/** 读一份工程 → { id, name, version, doc } */
export async function loadProject(id: string): Promise<{ id: string; name: string; version: number; doc: unknown }> {
  const response = await fetch(dataApiUrl("/api/projects/" + encodeURIComponent(id)), {
    headers: { Accept: "application/json" },
    cache: "no-store",
    signal: AbortSignal.timeout(TIMEOUT_MS.json),
  });
  const data = await readBody(response);
  const doc = data?.doc ?? null;
  if (!doc) throw new Error("工程内容为空");
  return {
    id: String(data.id || id),
    name: String(data.name || data.title || ""),
    version: Number(data.version) || 0,
    doc,
  };
}

/** 库里的工程原地回写:工程编号不变,下次点开还是这份内容 */
export async function saveLibraryProject(
  id: string,
  doc: unknown,
  baseVersion = 0,
  keepalive = false,
): Promise<{ version: number; updated: number }> {
  const response = await fetch(dataApiUrl("/api/projects/" + encodeURIComponent(id)), {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ id, doc, baseVersion: baseVersion || undefined }),
    keepalive,
    signal: AbortSignal.timeout(TIMEOUT_MS.autosave),
  }).catch((error: unknown) => {
    if (error instanceof DOMException && error.name === "TimeoutError")
      throw new Error("工程回写没有响应(服务可能卡住了),请重启本地服务后重试");
    throw error;
  });
  const data = await readBody(response);
  return { version: Number(data?.version) || 0, updated: Number(data?.updated) || Date.now() };
}

/** 改名:只改名字,编号不变(编号是宿主页面拼 URL 用的) */
export async function renameProject(id: string, name: string): Promise<string> {
  const response = await fetch(dataApiUrl("/api/projects/" + encodeURIComponent(id)), {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ id, name }),
    signal: AbortSignal.timeout(TIMEOUT_MS.autosave),
  });
  const data = await readBody(response);
  return String(data?.name || name);
}

export async function saveProjectFile(
  kind: "json" | "pack" | "autosave",
  dir: string,
  doc: unknown,
  keepalive = false,
): Promise<string> {
  const response = await fetch(apiUrl("/api/project-save/" + kind), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ dir, doc }),
    keepalive,
    signal: AbortSignal.timeout(TIMEOUT_MS[kind]),
  }).catch((error: unknown) => {
    if (error instanceof DOMException && error.name === "TimeoutError")
      throw new Error("本地保存服务没有响应(进程可能卡住了),请重启本地服务后重新保存");
    throw error;
  });
  if (!(response.headers.get("content-type") ?? "").includes("json"))
    throw new Error("本地工程保存服务不可用");
  const data = await response.json();
  if (!response.ok || !data.ok) throw new Error(data.error || "工程保存失败");
  return data.file;
}
