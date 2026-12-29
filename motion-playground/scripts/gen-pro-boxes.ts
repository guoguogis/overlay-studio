/**
 * 量专业风内容卡的范围,写成 src/effects/hud/pro/stageBox.ts,同屏让位靠它。卡本身不量 DOM,导出才逐帧确定。
 * 新卡、改版式或改默认落位后重跑(要临时服务,约 5 分钟):
 *   STUDIO_BASE=http://localhost:5203 npx tsx --tsconfig tsconfig.app.json scripts/gen-pro-boxes.ts
 *   ... scripts/gen-pro-boxes.ts --notes   只重量运镜卡的署名(约 1 分钟)
 *
 * 每张卡、每种版式、横竖版:默认文案和偏长文案各量停稳的两个时刻,取并集。量字、图形、素材和带底色的块。
 * 局限:只量默认托底档;用户拖开单块素材不算;雾面、底板的位置差一点按这份算。
 */
import fs from "node:fs";
import { EFFECTS } from "../src/effects/registry";
import { launchBrowser } from "./measure-stage.mjs";
import { longParams } from "./pro-long-text";
import { PRO_BOX } from "../src/effects/hud/pro/stageBox";

const BASE = process.env.STUDIO_BASE ?? "http://localhost:5203";
const SIZES = { h: { width: 1920, height: 1080 }, v: { width: 1080, height: 1920 } } as const;
type Ratio = keyof typeof SIZES;
const D = 16;
/** 整屏卡和运镜、字幕不进表 */
const SKIP = new Set(["pro-cover", "pro-chapter", "pro-case", "pro-gallery", "pro-split"]);
const cards = EFFECTS.filter((e) => e.id.startsWith("pro-") && !SKIP.has(e.id) && e.fn !== "camera" && e.fn !== "caption");
const layoutsOf = (e: (typeof EFFECTS)[number]) => {
  const c = e.controls.find((x: { key: string }) => x.key === "layout") as { options?: { value: string }[] } | undefined;
  return (c?.options ?? []).map((o) => o.value).filter(Boolean);
};

function measure() {
  const stage = document.querySelector(".stage")!;
  const S = stage.getBoundingClientRect();
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  const seen = (el: Element) => {
    for (let n: Element | null = el, a = 1; n && n !== stage; n = n.parentElement) {
      const st = getComputedStyle(n);
      a *= Number(st.opacity);
      if (st.visibility === "hidden" || st.display === "none" || a < 0.12) return false;
    }
    return true;
  };
  /** 外层 overflow 裁掉的部分看不见,不算:探出遮罩的大数字不该把范围撑到人身上 */
  const clipOf = (el: Element | null) => {
    let box = { l: S.left, t: S.top, r: S.right, b: S.bottom };
    for (let n = el; n && n !== stage; n = n.parentElement) {
      const st = getComputedStyle(n);
      if (st.overflowX === "visible" && st.overflowY === "visible") continue;
      const q = n.getBoundingClientRect();
      box = { l: Math.max(box.l, q.left), t: Math.max(box.t, q.top), r: Math.min(box.r, q.right), b: Math.min(box.b, q.bottom) };
    }
    return box;
  };
  const add = (r: DOMRect, el: Element | null) => {
    const k = clipOf(el);
    const a = Math.max(r.left, k.l), b = Math.max(r.top, k.t), c = Math.min(r.right, k.r), d = Math.min(r.bottom, k.b);
    if (c - a < 1 || d - b < 1) return;
    x0 = Math.min(x0, a - S.left); y0 = Math.min(y0, b - S.top); x1 = Math.max(x1, c - S.left); y1 = Math.max(y1, d - S.top);
  };
  const walker = document.createTreeWalker(stage, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  while (walker.nextNode()) {
    const n = walker.currentNode as Text;
    if (!n.data.trim() || !n.parentElement || !seen(n.parentElement)) continue;
    range.selectNodeContents(n);
    add(range.getBoundingClientRect(), n.parentElement);
  }
  stage.querySelectorAll("path,line,polyline,polygon,circle,rect,ellipse,img,video").forEach((el) => { if (seen(el)) add(el.getBoundingClientRect(), el); });
  stage.querySelectorAll(".pro-world,.pro-world *").forEach((el) => {
    const st = getComputedStyle(el);
    if (st.backgroundColor === "rgba(0, 0, 0, 0)" && st.backgroundImage === "none") return;
    const r = el.getBoundingClientRect();
    if (r.width * r.height > S.width * S.height * 0.85 || !seen(el)) return;
    add(r, el);
  });
  return x1 < 0 ? null : [x0, y0, x1, y1];
}

const browser = await launchBrowser();
const out: Record<string, Record<string, { h?: number[]; v?: number[] }>> = {};
type Job = { id: string; layout: string; ratio: Ratio; params: Record<string, unknown> };
const onlyNotes = process.argv.includes("--notes");
const jobs: Job[] = onlyNotes ? [] : cards.flatMap((e) => layoutsOf(e).flatMap((layout) => (["h", "v"] as Ratio[]).flatMap((ratio) => [
  { id: e.id, layout, ratio, params: { layout } },
  { id: e.id, layout, ratio, params: { ...longParams(e, D), layout } },
])));
console.log(`${cards.length} 张,${jobs.length} 次`);
const failed: Job[] = [];
async function run(j: Job) {
  const page = await browser.newPage();
  try {
    await page.setViewport({ ...SIZES[j.ratio], deviceScaleFactor: 0.25 });
    const doc = JSON.stringify({ version: 1, theme: "dark", emph: "plate", ratio: j.ratio === "v" ? "v" : undefined, cards: [{ id: "a", kind: j.id, start: 0, end: D, params: j.params }] });
    await page.evaluateOnNewDocument((s: string) => { (window as unknown as { __EXPORT_DOC: string }).__EXPORT_DOC = s; }, doc);
    await page.evaluateOnNewDocument("window.__name = (f) => f"); // tsx 给页内函数加的包裹
    await page.goto(`${BASE}/?export=1&mode=timeline&ratio=${j.ratio}`, { waitUntil: "load", timeout: 60000 });
    await page.waitForFunction("typeof window.__startExport === 'function'", { timeout: 30000 });
    await page.evaluate(() => (window as unknown as { __startExport: () => void }).__startExport());
    for (const at of [7, 10]) {
      await page.evaluate((s: number) => new Promise<void>((r) => { (window as unknown as { __setExportT: (x: number) => void }).__setExportT(s); requestAnimationFrame(() => requestAnimationFrame(() => r())); }), at);
      const b = (await page.evaluate(measure)) as number[] | null;
      if (!b) continue;
      const slot = ((out[j.id] ??= {})[j.layout] ??= {});
      const old = slot[j.ratio];
      slot[j.ratio] = old ? [Math.min(old[0], b[0]), Math.min(old[1], b[1]), Math.max(old[2], b[2]), Math.max(old[3], b[3])] : b;
    }
  } catch (e) { failed.push(j); console.log("失败", j.id, j.layout, j.ratio, String(e).slice(0, 80)); } finally { await page.close(); }
}
let next = 0;
await Promise.all(Array.from({ length: 3 }, async () => { for (;;) { const i = next++; if (i >= jobs.length) return; await run(jobs[i]); } }));
// 机器忙时会超时:失败的一个个补,补不上就报错退出,不写半份表
for (const j of failed.splice(0)) await run(j);
await browser.close();
if (failed.length) { console.error(`还有 ${failed.length} 次没量到,表没更新`); process.exit(1); }
/* ---- 运镜卡的署名:按版式、横竖版、角落,量相对窗口的范围,只量字 ---- */
function measureText() {
  const stage = document.querySelector(".stage")!;
  const S = stage.getBoundingClientRect();
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  const walker = document.createTreeWalker(stage, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  while (walker.nextNode()) {
    const n = walker.currentNode as Text;
    if (!n.data.trim()) continue;
    range.selectNodeContents(n);
    const r = range.getBoundingClientRect();
    if (r.width < 1) continue;
    x0 = Math.min(x0, r.left - S.left); y0 = Math.min(y0, r.top - S.top); x1 = Math.max(x1, r.right - S.left); y1 = Math.max(y1, r.bottom - S.top);
  }
  return x1 < 0 ? null : [x0, y0, x1, y1];
}
const notes: Record<string, Record<string, Record<string, Record<string, number[]>>>> = {};
const browser2 = await launchBrowser();
for (const [id, sides] of [["pro-pip", ["", "right"]], ["pro-cornercam", ["", "top-left", "top-right", "bottom-left", "bottom-right"]], ["pro-splitcam", ["", "left", "right"]]] as [string, string[]][]) {
  const e = EFFECTS.find((x) => x.id === id)!;
  for (const layout of layoutsOf(e)) for (const ratio of ["h", "v"] as Ratio[]) for (const side of sides) {
    const params = { layout, side, note: "张明远律师", role: "某某律师事务所合伙人" };
    const page = await browser2.newPage();
    try {
      await page.setViewport({ ...SIZES[ratio], deviceScaleFactor: 0.25 });
      await page.evaluateOnNewDocument((s: string) => { (window as unknown as { __EXPORT_DOC: string }).__EXPORT_DOC = s; }, JSON.stringify({ version: 1, theme: "dark", emph: "plate", ratio: ratio === "v" ? "v" : undefined, cards: [{ id: "a", kind: id, start: 0, end: D, params }] }));
      await page.evaluateOnNewDocument("window.__name = (f) => f");
      await page.goto(`${BASE}/?export=1&mode=timeline&ratio=${ratio}`, { waitUntil: "load", timeout: 60000 });
      await page.waitForFunction("typeof window.__startExport === 'function'", { timeout: 30000 });
      await page.evaluate(() => (window as unknown as { __startExport: () => void }).__startExport());
      await page.evaluate((s: number) => new Promise<void>((r) => { (window as unknown as { __setExportT: (x: number) => void }).__setExportT(s); requestAnimationFrame(() => requestAnimationFrame(() => r())); }), 8);
      const b = (await page.evaluate(measureText)) as number[] | null;
      if (b) {
        const w = e.camZoneAt!({ ...(e.defaults as Record<string, unknown>), ...params }, ratio, 0);
        ((notes[id] ??= {})[layout] ??= {})[ratio] ??= {};
        notes[id][layout][ratio]![side] = [b[0] - w.x, b[1] - w.y, b[2] - b[0], b[3] - b[1]].map(Math.round);
      }
    } finally { await page.close(); }
  }
}
await browser2.close();
const boxes = onlyNotes ? PRO_BOX : Object.fromEntries(Object.entries(out).map(([id, ls]) => [id, Object.fromEntries(Object.entries(ls).map(([l, r]) => [l, Object.fromEntries(Object.entries(r).map(([k, b]) => { const [a, c, d, e] = b!.map(Math.round); return [k, [a, c, d - a, e - c]]; }))]))]));
const rows = Object.keys(boxes).sort().map((id) => `  "${id}": ${JSON.stringify(boxes[id])},`);
const noteRows = Object.keys(notes).sort().map((id) => `  "${id}": ${JSON.stringify(notes[id])},`);
fs.writeFileSync(new URL("../src/effects/hud/pro/stageBox.ts", import.meta.url), `/** 内容卡占的范围 [x, y, 宽, 高],按版式、横竖版。脚本生成,别手改:scripts/gen-pro-boxes.ts */\nexport const PRO_BOX: Record<string, Record<string, { h?: number[]; v?: number[] }>> = {\n${rows.join("\n")}\n};\n\n/** 运镜卡署名的范围,相对窗口 [x, y, 宽, 高]:卡 → 版式 → 横竖 → 角落 */\nexport const PRO_NOTE: Record<string, Record<string, Partial<Record<"h" | "v", Record<string, number[]>>>>> = {\n${noteRows.join("\n")}\n};\n`);
