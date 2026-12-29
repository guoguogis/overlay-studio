/**
 * 专业风雷同检查:全部卡默认版式、横竖版,量停稳帧(和空帧比),按「托底」「构图」两张图聚类,报同组张数。
 * 要临时服务,全跑约 2 分钟,所以不进 check:cards。
 *
 *   STUDIO_BASE=http://localhost:5203 npm run check:pro-same            # 有超限退出码 1
 *   ... -- --json 输出文件      # 另存每张卡的字块范围和脸区数据,调版式时用
 *
 * 托底图:把画面切成 24x14 格(竖版 14x24),每格取中位数亮度相对空帧的压暗量。中位数不受细字影响,量到的是压暗形状。
 * 构图图:每格里和该格中位数差得明显的像素占比,量到的是字和图形落在哪。
 * 托底按平均每格差连通聚类;构图按占格的重合度聚类(和组长重合够高算一组)。
 * 托底图全空(基本没压暗)的卡不进托底分组,单列「无托底」,靠构图分组管。
 * 另查盖脸:除 COVER_OK 外,脸区内字和线的像素不能超过 FACE_INK,压得最重的一成不能超过 FACE_DIM。
 *
 * 局限:只看默认版式、默认示范文案;差异是像素层面的,不代表好看,总览图还要人看。
 */
import fs from "node:fs";
import { EFFECTS } from "../src/effects/registry";
import { launchBrowser } from "./measure-stage.mjs";

const BASE = process.env.STUDIO_BASE ?? "http://localhost:5203";
const argv = process.argv.slice(2);
const jsonOut = argv.includes("--json") ? argv[argv.indexOf("--json") + 1] : "";
const WASH_LIMIT = 6; // 同一种托底最多几张
const INK_LIMIT = 6; // 同一构图最多几张
const WASH_DIST = 6; // 托底图平均每格差(亮度 0-255)
const INK_CELL = 0.03; // 一格里字和图形占比超过这个算「占了」
const INK_IOU = 0.42; // 和组长的重合度
const WASH_EMPTY = 3; // 全图平均压暗小于这个算没托底
const FACE_INK = 0.02;
const FACE_DIM = 40;
/** 文档允许盖人的卡,以及运镜、分屏这些本来就动人的 */
const COVER_OK = new Set(["pro-nameplate" /* 竖版要给字幕让位,贴在下巴下沿,第 5 批已记 */, "pro-cover", "pro-chapter", "pro-case", "pro-gallery", "pro-split", "pro-splitcam", "pro-pip", "pro-cornercam"]);
const FACE = { h: { x0: 660, x1: 1240, y0: 190, y1: 730 }, v: { x0: 200, x1: 880, y0: 915, y1: 1300 } };
const SIZES = { h: { width: 1920, height: 1080, gx: 24, gy: 14 }, v: { width: 1080, height: 1920, gx: 14, gy: 24 } } as const;
type Ratio = keyof typeof SIZES;
const SCALE = 0.25;
const CAPTION = new Set(["pro-sub", "pro-subbar", "pro-subfocus"]); // 默认字幕只有前几秒
const GRAY = 0.299 * 0x6f + 0.587 * 0x82 + 0.114 * 0x90;

const browser = await launchBrowser();
const helper = await browser.newPage();
await helper.goto(`${BASE}/favicon.ico`).catch(() => {});
await helper.evaluate("window.__name = (f) => f"); // tsx 给页内箭头函数加的包裹
const pro = EFFECTS.filter((e) => e.id.startsWith("pro-"));

type Sig = { id: string; wash: number[]; ink: number[]; washMean: number; box: number[]; faceInk: number; faceDim: number };

async function measure(id: string, ratio: Ratio): Promise<Sig> {
  const { width, height, gx, gy } = SIZES[ratio];
  const page = await browser.newPage();
  try {
    await page.setViewport({ width, height, deviceScaleFactor: SCALE });
    const doc = JSON.stringify({ version: 1, theme: "dark", emph: "plate", ratio: ratio === "v" ? "v" : undefined, cards: [{ id: "a", kind: id, start: 0, end: 10, params: {} }] });
    await page.evaluateOnNewDocument((s: string) => { (window as unknown as { __EXPORT_DOC: string }).__EXPORT_DOC = s; }, doc);
    await page.goto(`${BASE}/?export=1&mode=timeline&ratio=${ratio}`, { waitUntil: "load", timeout: 60000 });
    await page.waitForFunction("typeof window.__startExport === 'function'", { timeout: 30000 });
    await page.addStyleTag({ content: ".stage.is-export { background: #6f8290 !important; }" });
    await page.evaluate(() => (window as unknown as { __startExport: () => void }).__startExport());
    await page.evaluate((at: number) => new Promise<void>((r) => { (window as unknown as { __setExportT: (x: number) => void }).__setExportT(at); requestAnimationFrame(() => requestAnimationFrame(() => r())); }), CAPTION.has(id) ? 2.5 : 7.5);
    const png = await page.screenshot({ encoding: "base64", type: "png" });
    const sig = await helper.evaluate(async (b64: string, gx: number, gy: number, GRAY: number, face: { x0: number; x1: number; y0: number; y1: number }, W: number) => {
      const bmp = await createImageBitmap(await (await fetch(`data:image/png;base64,${b64}`)).blob());
      const cv = new OffscreenCanvas(bmp.width, bmp.height);
      const ctx = cv.getContext("2d")!;
      ctx.drawImage(bmp, 0, 0);
      const { data, width, height } = ctx.getImageData(0, 0, bmp.width, bmp.height);
      const luma = (i: number) => 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
      const wash: number[] = [], ink: number[] = [];
      let bx0 = 1e9, by0 = 1e9, bx1 = -1, by1 = -1;
      const k = width / W;
      let fInk = 0, fN = 0; const fDim: number[] = [];
      const fx1 = Math.min(width - 2, Math.floor(face.x1 * k)), fy1 = Math.min(height, Math.floor(face.y1 * k));
      for (let gyi = 0; gyi < gy; gyi++) for (let gxi = 0; gxi < gx; gxi++) {
        const x0 = Math.floor((gxi * width) / gx), x1 = Math.floor(((gxi + 1) * width) / gx);
        const y0 = Math.floor((gyi * height) / gy), y1 = Math.floor(((gyi + 1) * height) / gy);
        const vals: number[] = [];
        for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) vals.push(luma((y * width + x) * 4));
        vals.sort((a, b) => a - b);
        const med = vals[vals.length >> 1];
        wash.push(Math.abs(GRAY - med));
        let hit = 0;
        for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) if (Math.abs(luma((y * width + x) * 4) - med) > 22) {
          hit++;
          if (Math.abs(luma((y * width + x) * 4) - med) > 45) { bx0 = Math.min(bx0, x); bx1 = Math.max(bx1, x); by0 = Math.min(by0, y); by1 = Math.max(by1, y); }
        }
        ink.push(hit / vals.length);
      }
      for (let y = Math.floor(face.y0 * k); y < fy1; y++) for (let x = Math.floor(face.x0 * k); x < fx1; x++) {
        const l = luma((y * width + x) * 4);
        fN++; fDim.push(Math.abs(GRAY - l));
        if (Math.abs(l - luma((y * width + x + 2) * 4)) > 30) fInk++; // 相邻像素突变 = 字或线,渐变不算
      }
      fDim.sort((a, b) => a - b);
      const medF = fDim[Math.floor(fDim.length * 0.9)]; // 脸区里压得最重的一成也不能太暗
      return { wash, ink, box: [bx0 / k, by0 / k, bx1 / k, by1 / k].map(Math.round), faceInk: fInk / fN, faceDim: medF };
    }, png as string, gx, gy, GRAY, FACE[ratio], width);
    return { id, ...sig, washMean: sig.wash.reduce((a, b) => a + b, 0) / sig.wash.length };
  } finally { await page.close(); }
}

const mean = (a: number[], b: number[]) => a.reduce((s, v, i) => s + Math.abs(v - b[i]), 0) / a.length;
/** 托底:连通聚类,平均每格差小于 dist 就连起来 */
function clusterWash(list: Sig[]) {
  const parent = list.map((_, i) => i);
  const find = (x: number): number => (parent[x] === x ? x : (parent[x] = find(parent[x])));
  for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) if (mean(list[i].wash, list[j].wash) < WASH_DIST) parent[find(i)] = find(j);
  const groups = new Map<number, string[]>();
  list.forEach((s, i) => { const r = find(i); groups.set(r, [...(groups.get(r) ?? []), s.id.slice(4)]); });
  return [...groups.values()].filter((g) => g.length > 1).sort((a, b) => b.length - a.length);
}
/** 构图:占了哪些格(有字或图形),和组里第一张的重合度(交集/并集)够高就算一组。不用连通,稀疏的卡会连成一大串 */
function clusterInk(list: Sig[]) {
  const occ = list.map((s) => s.ink.map((v) => v > INK_CELL));
  const iou = (a: boolean[], b: boolean[]) => {
    let i = 0, u = 0;
    a.forEach((v, k) => { if (v && b[k]) i++; if (v || b[k]) u++; });
    return u ? i / u : 1;
  };
  const order = list.map((_, i) => i).sort((x, y) => occ[y].filter(Boolean).length - occ[x].filter(Boolean).length);
  const groups: { seed: number; ids: string[] }[] = [];
  for (const i of order) {
    if (!occ[i].some(Boolean)) continue;
    const g = groups.find((x) => iou(occ[x.seed], occ[i]) >= INK_IOU);
    if (g) g.ids.push(list[i].id.slice(4));
    else groups.push({ seed: i, ids: [list[i].id.slice(4)] });
  }
  return groups.map((g) => g.ids).filter((g) => g.length > 1).sort((a, b) => b.length - a.length);
}

let bad = 0;
const dump: Record<string, unknown> = {};
for (const ratio of ["h", "v"] as Ratio[]) {
  const out: Sig[] = new Array(pro.length);
  let next = 0;
  await Promise.all(Array.from({ length: 4 }, async () => {
    for (;;) {
      const i = next++;
      if (i >= pro.length) return;
      try { out[i] = await measure(pro[i].id, ratio); } catch { out[i] = await measure(pro[i].id, ratio); }
    }
  }));
  const washed = out.filter((s) => s.washMean >= WASH_EMPTY);
  const empty = out.filter((s) => s.washMean < WASH_EMPTY).map((s) => s.id.slice(4));
  const wg = clusterWash(washed);
  const ig = clusterInk(out);
  console.log(`\n== ${ratio === "h" ? "横版" : "竖版"} ==`);
  console.log(`托底分组(同组上限 ${WASH_LIMIT}):${wg.map((g) => `${g.length}张[${g.join(" ")}]`).join(" ") || "无"}`);
  console.log(`无托底 ${empty.length} 张:${empty.join(" ")}`);
  console.log(`构图分组(同组上限 ${INK_LIMIT}):${ig.map((g) => `${g.length}张[${g.join(" ")}]`).join(" ") || "无"}`);
  for (const g of wg) if (g.length > WASH_LIMIT) { bad++; console.log(`[超限] 托底 ${g.length} 张`); }
  for (const g of ig) if (g.length > INK_LIMIT) { bad++; console.log(`[超限] 构图 ${g.length} 张`); }
  for (const s of out) if (!COVER_OK.has(s.id) && (s.faceInk > FACE_INK || s.faceDim > FACE_DIM)) {
    bad++;
    console.log(`[压脸] ${s.id} 高对比 ${(s.faceInk * 100).toFixed(1)}% 压暗 ${s.faceDim.toFixed(0)}`);
  }
  dump[ratio] = Object.fromEntries(out.map((s) => [s.id, { box: s.box, washMean: +s.washMean.toFixed(1), faceInk: +s.faceInk.toFixed(3), faceDim: +s.faceDim.toFixed(0) }]));
}
await browser.close();
if (jsonOut) fs.writeFileSync(jsonOut, JSON.stringify(dump, null, 0));
console.log(bad ? `\n不过:${bad} 项` : "\n通过");
process.exit(bad ? 1 : 0);
