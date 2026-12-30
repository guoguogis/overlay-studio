/**
 * 导出产物格式：MOV 仍是默认成品，但**可以关掉**（只要 WebM）。
 *
 * - MOV = ProRes 4444 带 alpha，剪映 / PR / FCP 能直接用，也是唯一把音效混进成片的轨道；
 *   代价是体积（约 29MB/s）和编码时间都最大；
 * - WebM = VP9 带 alpha，体积小得多，浏览器 / 站内资产库友好，但剪映不认，且不带音轨。
 *
 * 省略 outputs 的 CLI 任务保留历史契约（MOV + WebM），老调用方行为不变。
 */
export function resolveExportOutputs(value) {
  if (value === undefined) return ["mov", "webm"];
  if (
    !Array.isArray(value) ||
    value.length === 0 ||
    value.some((format) => format !== "mov" && format !== "webm") ||
    new Set(value).size !== value.length
  ) {
    throw new Error('outputs 必须是 ["mov"]、["webm"] 或 ["mov", "webm"]');
  }
  const hasMov = value.includes("mov");
  const hasWebm = value.includes("webm");
  if (hasMov) return hasWebm ? ["mov", "webm"] : ["mov"];
  return ["webm"];
}

/** Opt-in until the supported renderer has passed complete animation RGBA checks. */
export function resolveFastPng(value) {
  if (value === undefined) return false;
  if (typeof value !== "boolean") throw new Error("fastPng 必须是 true 或 false");
  return value;
}

/** Explicitly preserving PNG files always selects the recoverable sequence path. */
export function resolveExportMode(value, keepFrames = false) {
  if (value !== undefined && value !== "sequence" && value !== "stream")
    throw new Error('exportMode 必须是 "sequence" 或 "stream"');
  return keepFrames ? "sequence" : (value ?? "sequence");
}

/** Windows renderer workaround; omitted jobs preserve the default backend. */
export function resolveCompatibilityMode(value) {
  if (value === undefined) return false;
  if (typeof value !== "boolean") throw new Error("compatibilityMode 必须是 true 或 false");
  return value;
}
