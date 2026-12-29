import type { EffectDef } from "../src/effects/types";
import { parseMediaList } from "../src/effects/hud/mediaList";
import { EFFECTS } from "../src/effects/registry";
import { cameraSource } from "../src/effects/cameraSource";
import { vtierWindows } from "../src/stage";

type Definition = Pick<EffectDef, "videoSourceEnd"> & { id: string; defaults: Record<string, unknown>; controls: { key: string }[] };
type VideoJob = {
  mode?: string;
  effectId?: string;
  duration?: number;
  params?: Record<string, unknown>;
  doc?: {
    cam?: string;
    camShift?: number;
    ratio?: string;
    cards?: { kind: string; start?: number; end?: number; params?: Record<string, unknown> }[];
  } | null;
};

/** 保留从 0 抽到所需秒数的策略；全局口播只取最后有效消费者需要的上限。 */
export function collectVideoUses(job: VideoJob, definitions: Definition[] = EFFECTS): Map<string, number> {
  const { mode = "single", params = {}, doc, duration = 6 } = job;
  const need = new Map<string, number>();
  const VIDEO_RE = /\.(mp4|mov|webm|m4v)(\?|$)/i;
  const add = (src: unknown, sec: number) => {
    if (typeof src !== "string") return;
    // 多行素材清单的兜底。下面的 MEDIA_LISTS 认识的卡按它自己的字段名和条数上限走;
    // 认不出的卡(新卡、只留本地的卡,如 clip-ring / demo-dissect)在这儿按内容认 ——
    // 整串测扩展名永远不中($ 卡在行尾的起始秒上),整条会被跳过:
    // 预览有画面、导出那个素材窗是空的,而且不报错。踩过一次,别再靠一张会过期的卡片名单。
    if (/[\n|]/.test(src)) {
      for (const line of src.split("\n")) {
        const parts = line.split("|").map((part) => part.trim());
        // 素材不一定在第一列(demo-reel 的镜头表是「起秒|机位|素材|起播秒|小标题」):
        // 哪一列是视频就从哪一列起读,后一列当起播秒;一列都不是视频就照旧读第一列
        const at = Math.max(0, parts.findIndex((part) => VIDEO_RE.test(part)));
        const [one = "", clip = "0"] = parts.slice(at);
        add(one, (parseFloat(clip) || 0) + sec); // one 已不含 | 和换行,不会再递归下去
      }
      return;
    }
    if (VIDEO_RE.test(src)) need.set(src, Math.max(need.get(src) ?? 0, sec));
  };
  const clipKeyOf = (key: string) => {
    const video = key.match(/^videoSrc(\d+)$/);
    if (video) return `clipStart${video[1]}`;
    const image = key.match(/^img(\d+)$/);
    if (image) return `clip${image[1]}`;
    return "clipStart";
  };
  // 字段名和条数上限必须和组件里的解析一致,否则会少抽最后几块。
  // 表里没有的卡不会漏 —— add() 里的多行兜底会按内容认出来(只是不带条数上限,偏保守)。
  const MEDIA_LISTS: Record<string, { key: string; limit: number }> = {
    "video-showcase": { key: "clips", limit: 6 },
    "clip-parade": { key: "tiles", limit: 12 },
  };
  const neededEnd = (definition: Definition | undefined, key: string, effective: Record<string, unknown>, win: number, rate: number) => {
    // blind-duel 一条素材分两段播，取两个起点中靠后的那个。
    const broll = /^videoSrc\d+$/.test(key) ? Number(effective[`brollStart${key.slice(8)}`]) || 0 : 0;
    const clip = Math.max(0, Number(effective[clipKeyOf(key)]) || 0, broll);
    const limit = key === "src" || key === "videoSrc" ? Number(effective.clipEnd) : 0;
    const end = definition?.videoSourceEnd?.(key, effective, win) ?? clip + win * rate;
    return limit > clip ? Math.min(end, limit) : end;
  };
  const addList = (kind: string | undefined, effective: Record<string, unknown>, win: number) => {
    const list = kind ? MEDIA_LISTS[kind] : undefined;
    if (!list) return undefined;
    // Free layout renders its img1–3 slots, not the wall's multiline list.
    if (kind !== "clip-parade" || effective.layout !== "free") {
      for (const item of parseMediaList(String(effective[list.key] ?? ""), list.limit))
        add(item.src, Math.max(0, item.clip) + win);
    }
    return list.key;
  };
  if (mode === "timeline" && doc?.cards) {
    const shift = doc.camShift ?? 0;
    let globalCameraEnd = 0;
    for (const card of doc.cards) {
      const definition = definitions.find((effect) => effect.id === card.kind);
      // 与 parseOverlay 一样合并 defaults，空串等显式值仍覆盖默认值。
      const effective = { ...definition?.defaults, ...card.params };
      const camera = cameraSource(definition, effective, doc.cam);
      // 与导出页的提前挂载区间一致；完全落在本次导出范围外的卡不会消费口播。
      const overlapsExport = (card.start ?? 0) - 0.05 < duration && (card.end ?? duration) > 0;
      if (doc.cam && camera === doc.cam && overlapsExport)
        globalCameraEnd = Math.max(globalCameraEnd, Math.min(card.end ?? duration, duration));
      const win = Math.max(0, (card.end ?? 0) - (card.start ?? 0));
      const rate = Math.max(0.1, Number(effective.vidRate) || 1);
      const listKey = addList(card.kind, effective, win);
      for (const [key, value] of Object.entries(effective)) {
        if (key === listKey) continue;
        // 显式 camSrc 恰好等于全局来源时也由上面的有效消费区间统一计入。
        if (key === "camSrc" && value === doc.cam && camera === doc.cam) continue;
        add(value, key === "camSrc" ? (card.end ?? duration) + shift : neededEnd(definition, key, effective, win, rate));
      }
    }
    // 竖版让位:人沉下去 / 缩成小窗的时段,导出页会把全局口播画进人像框(含退场后的过渡)
    if (doc.ratio === "v" && doc.cam)
      for (const w of vtierWindows(doc.cards as { start: number; end: number; params: Record<string, unknown> }[]))
        if (w.start < duration) globalCameraEnd = Math.max(globalCameraEnd, Math.min(w.end, duration));
    // 抽帧器仍追加原有的 0.5s 边界余量。同源其他槽已通过 add 保留其最大需求。
    if (globalCameraEnd > 0) add(doc?.cam, globalCameraEnd + shift);
  } else {
    const definition = definitions.find((effect) => effect.id === job.effectId);
    const effective = { ...definition?.defaults, ...params };
    const listKey = addList(job.effectId, effective, duration);
    const rate = Math.max(0.1, Number(effective.vidRate) || 1);
    for (const [key, value] of Object.entries(effective)) {
      if (key === listKey) continue;
      add(value, key === "camSrc" ? duration : neededEnd(definition, key, effective, duration, rate));
    }
  }
  return need;
}

/** Fast-path capability, not source discovery: unknown consumers retain the full cache. */
export function collectCameraIntervals(job: VideoJob, definitions: Definition[] = EFFECTS) {
  const intervals = new Map<string, [number, number][]>();
  if (job.mode !== "timeline" || !job.doc?.cards) return intervals;
  const supported = new Set(["punch-zoom", "cam-frame", "focus-card", "screen-demo", "demo-tour"]);
  const blocked = new Set<string>();
  const duration = job.duration ?? 6;
  const shift = job.doc.camShift ?? 0;
  for (const card of job.doc.cards) {
    const definition = definitions.find(d => d.id === card.kind);
    const effective = { ...definition?.defaults, ...card.params };
    const camera = cameraSource(definition, effective, job.doc.cam);
    if (camera) {
      if (!supported.has(card.kind)) blocked.add(camera);
      else {
        const start = Math.max(0, (card.start ?? 0) - 0.05);
        const end = Math.min(duration, card.end ?? duration);
        if (end > start) intervals.set(camera, [...(intervals.get(camera) ?? []), [start + shift, end + shift]]);
      }
    }
    // Reuse the complete collector for every other slot, including multiline lists.
    const other = collectVideoUses({ ...job, doc: { cards: [{ ...card, params: { ...effective, camSrc: "" } }] } }, definitions);
    for (const src of other.keys()) blocked.add(src);
  }
  // 竖版让位用的也是全局口播:把这几段并进快速抽帧区间,否则小窗里是空的
  const cam = job.doc.cam;
  if (job.doc.ratio === "v" && cam)
    for (const w of vtierWindows(job.doc.cards as { start: number; end: number; params: Record<string, unknown> }[])) {
      const start = w.start;
      const end = Math.min(duration, w.end);
      if (end > start) intervals.set(cam, [...(intervals.get(cam) ?? []), [start + shift, end + shift]]);
    }
  for (const src of blocked) intervals.delete(src);
  return intervals;
}
