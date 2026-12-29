/**
 * 专业风画面回归:所有卡、所有版式、横竖版,真开页面量。要临时服务,全跑约 3-5 分钟,所以不进 check:cards。
 *
 *   STUDIO_BASE=http://localhost:5203 npm run check:pro-frames                    # 全跑
 *   STUDIO_BASE=http://localhost:5203 npm run check:pro-frames -- pro-share pro-flow   # 只跑这几张
 *   ... -- --only exit / long / small                                              # 只查一项
 *
 * 查三件事,有问题退出码 1:
 *   exit:最后一帧和空帧比,差得明显的像素占比超过 EXIT_MAX 就算没退干净;退场走完前一刻还占 POP_MAX 以上算硬切。
 *   long:按操作规矩填偏长文案(名称 6-8 字、说明约 18 字、5-6 项),在卡的中段抽几个时刻,
 *         量文字有没有出画、被裁、叠字。相隔 0.25 秒的两帧都有问题才算,运动途中擦过不算。
 *
 *   small:停稳时手机上看不看得清。按示范文案量屏幕上的字号(字号 × 卡里的缩放),竖版不小于 MIN_PX.v、横版不小于 MIN_PX.h。
 *         透明度低于 0.5 的不算(衬底);隔 2.5 秒的两帧都小才算,翻页途中不算。
 *
 * 局限:量的是文字节点的屏幕位置,看不出图形被切、好不好看。透明度低于 0.35 的字不算(本来就是衬底)。
 * ALLOW 里的每一条都写了为什么放行,要加新的先想清楚是不是真的不用修。
 */
import { EFFECTS } from "../src/effects/registry";
import { launchBrowser } from "./measure-stage.mjs";
import { longParams } from "./pro-long-text";

const BASE = process.env.STUDIO_BASE ?? "http://localhost:5203";
const argv = process.argv.slice(2);
const only = argv.includes("--only") ? argv[argv.indexOf("--only") + 1] : "";
const picks = argv.filter((a, i) => !a.startsWith("--") && argv[i - 1] !== "--only").map((x) => (x.startsWith("pro-") ? x : `pro-${x}`));
const CONCURRENCY = 4;
const D = 16;
const EXIT_MAX = 0.001; // 尾帧:0.1% 的像素
const POP_MAX = 0.03; // 退场走完前一刻:还占 3% 以上就等于下一帧整块硬切
const EDGE = 4; // 出画容差 px
/** 1080 宽竖版到手机上约缩到 1/3,28px 约等于正文下限;横版 1920 宽铺满同一块屏幕更小,但大多横屏看,22px 是下限 */
const MIN_PX = { h: 22, v: 28 } as const;
const SIZES = { h: { width: 1920, height: 1080 }, v: { width: 1080, height: 1920 } } as const;
type Ratio = keyof typeof SIZES;

/** 有意放行:卡id/版式/画幅(* 通配)→ 原因 */
const ALLOW: Record<string, string> = {
  "pro-wipe/strip/*": "两份内容同坐标,分界线切开,被裁和重合就是这张卡的动法",
  "pro-wipe/window/*": "同上",
  "pro-flank/diagonal/*": "换页时词从遮罩里揭入揭出",
  "pro-flank/pillar/*": "同上",
  "pro-points/bleed/*": "大数字有意从画面边探出去,说明文字不出画",
  "pro-timeline/rail/*": "镜头沿线平移,邻近节点在画面边渐隐",
  "pro-wipe/door/*": "门板翻转,背面的字不可见但位置重合",
  "pro-underline/push/v": "偏长句时放大的重点词落下来碰到来源小字,只有填满来源才碰,短句没有;换版式即可",
  "pro-shelf/ring/v": "作品绕到画面边缘前已开始淡出",
};
const allowed = (id: string, layout: string, ratio: string) =>
  Object.keys(ALLOW).some((k) => { const [a, b, c] = k.split("/"); return a === id && (b === "*" || b === layout) && (c === "*" || c === ratio); });

/** 字小放行:这些字本来就不是给人读的 */
const ALLOW_SMALL: Record<string, string> = {};
const allowedSmall = (id: string, layout: string, ratio: string) =>
  Object.keys(ALLOW_SMALL).some((k) => { const [a, b, c] = k.split("/"); return a === id && (b === "*" || b === layout) && (c === "*" || c === ratio); });

const layoutsOf = (e: (typeof EFFECTS)[number]) => {
  const c = e.controls.find((x: { key: string }) => x.key === "layout") as { options?: { value: string }[] } | undefined;
  const list = (c?.options ?? []).map((o) => o.value).filter(Boolean);
  return list.length ? list : [""];
};

/** 量字号用:示范没填的小字位(来源、备注)也填一句中等长度,否则最容易小的字根本不上屏 */
const SMALL_KEYS = ["note", "source", "basis", "role", "label", "cats"];
const filledParams = (e: (typeof EFFECTS)[number]) => {
  const keys = e.controls.map((c: { key: string }) => c.key);
  const d = { ...(e.defaults as Record<string, unknown>), ...((e as { demo?: Record<string, unknown> }).demo ?? {}) };
  return Object.fromEntries(SMALL_KEYS.filter((k) => keys.includes(k) && !d[k]).map((k) => [k, k === "cats" ? "一类|二类|三类" : "一句来源或备注"]));
};

/* ---- 页面 ---- */
type Page = Awaited<ReturnType<Awaited<ReturnType<typeof launchBrowser>>["newPage"]>>;
async function openCard(page: Page, ratio: Ratio, kind: string | null, params: Record<string, unknown>, scale: number) {
  await page.setViewport({ ...SIZES[ratio], deviceScaleFactor: scale });
  const cards = kind ? [{ id: "a", kind, start: 0, end: D, params }] : [];
  const doc = JSON.stringify({ version: 1, theme: "dark", emph: "plate", ratio: ratio === "v" ? "v" : undefined, cards });
  // evaluateOnNewDocument 累积,每次换标签页太贵;覆盖式写同一个变量,后写的生效
  await page.evaluateOnNewDocument((s: string) => { (window as unknown as { __EXPORT_DOC: string }).__EXPORT_DOC = s; }, doc);
  await page.goto(`${BASE}/?export=1&mode=timeline&ratio=${ratio}`, { waitUntil: "load", timeout: 60000 });
  await page.waitForFunction("typeof window.__startExport === 'function'", { timeout: 30000 });
  await page.addStyleTag({ content: ".stage.is-export { background: #6f8290 !important; }" });
  await page.evaluate(() => (window as unknown as { __startExport: () => void }).__startExport());
}
const seek = (page: Page, s: number) => page.evaluate((sec: number) => new Promise<void>((r) => {
  (window as unknown as { __setExportT: (x: number) => void }).__setExportT(sec);
  requestAnimationFrame(() => requestAnimationFrame(() => r()));
}), s);

/** 这张图和纯底色差得明显的像素占比 */
async function diffFromBlank(page: Page, helper: Page) {
  const png = await page.screenshot({ encoding: "base64", type: "png" });
  return helper.evaluate(async (b64: string) => {
    const blob = await (await fetch(`data:image/png;base64,${b64}`)).blob();
    const bmp = await createImageBitmap(blob);
    const cv = new OffscreenCanvas(bmp.width, bmp.height);
    const ctx = cv.getContext("2d")!;
    ctx.drawImage(bmp, 0, 0);
    const d = ctx.getImageData(0, 0, bmp.width, bmp.height).data;
    const [r, g, b] = [0x6f, 0x82, 0x90];
    let hit = 0;
    for (let i = 0; i < d.length; i += 4) if (Math.abs(d[i] - r) + Math.abs(d[i + 1] - g) + Math.abs(d[i + 2] - b) > 12) hit++;
    return hit / (d.length / 4);
  }, png as string);
}

/** 量字:每个看得见的字的屏幕位置,算出画和互叠 */
function measureText(edge: number) {
  const stage = document.querySelector(".stage")!;
  const sr = stage.getBoundingClientRect();
  const out: string[] = [];
  const clipped: string[] = [];
  const chars: { l: number; t: number; r: number; b: number; node: number; ch: string; txt: string }[] = [];
  const walker = document.createTreeWalker(stage, NodeFilter.SHOW_TEXT);
  let idx = 0;
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const txt = (n.nodeValue ?? "").trim();
    if (!txt) continue;
    const owner = n.parentElement!;
    let op = 1;
    let hidden = false;
    let clip = { l: -1e5, t: -1e5, r: 1e5, b: 1e5 };
    for (let el: Element | null = owner; el && el !== stage.parentElement; el = el.parentElement) {
      const cs = getComputedStyle(el);
      op *= parseFloat(cs.opacity);
      if (cs.display === "none" || cs.visibility === "hidden") hidden = true;
      if (cs.overflowX !== "visible" || cs.overflowY !== "visible") {
        if (el !== stage) { const r = el.getBoundingClientRect(); clip = { l: Math.max(clip.l, r.left), t: Math.max(clip.t, r.top), r: Math.min(clip.r, r.right), b: Math.min(clip.b, r.bottom) }; }
      }
      const ins = /^inset\(([^)]*)\)/.exec(cs.clipPath);
      if (ins && el !== owner) {
        const q = ins[1].split(/\s+/).map(parseFloat);
        const [ct, cr, cb, cl] = [q[0], q[1] ?? q[0], q[2] ?? q[0], q[3] ?? q[1] ?? q[0]];
        const r = el.getBoundingClientRect();
        clip = { l: Math.max(clip.l, r.left + (r.width * cl) / 100), t: Math.max(clip.t, r.top + (r.height * ct) / 100), r: Math.min(clip.r, r.right - (r.width * cr) / 100), b: Math.min(clip.b, r.bottom - (r.height * cb) / 100) };
      }
      // 翻到背面的页:行内 transform 判断不了合成结果,用 backface 属性加矩阵判断
      if (cs.backfaceVisibility === "hidden" && cs.transform !== "none") {
        const m = new DOMMatrix(cs.transform);
        if (m.m33 < 0) hidden = true;
      }
    }
    if (hidden || op < 0.35) continue;
    idx++;
    const raw = n.nodeValue ?? "";
    const range = document.createRange();
    let badOut = 0, badClip = 0, total = 0;
    for (let i = 0; i < raw.length && i < 300; i++) {
      if (!raw[i].trim()) continue;
      range.setStart(n, i);
      range.setEnd(n, i + 1);
      const r = range.getBoundingClientRect();
      if (r.width < 1 || r.height < 1) continue;
      total++;
      const box = { l: r.left - sr.left, t: r.top - sr.top, r: r.right - sr.left, b: r.bottom - sr.top };
      // 字的中心在裁切框外才算被裁:中文字框比行高高,边缘擦到不算
      const cx = (r.left + r.right) / 2, cy = (r.top + r.bottom) / 2;
      if (cx < clip.l || cx > clip.r || cy < clip.t || cy > clip.b) { badClip++; continue; }
      if (box.l < -edge || box.t < -edge || box.r > sr.width + edge || box.b > sr.height + edge) badOut++;
      // 叠字按字面算:字框比字本身高不少,缩一圈再比
      const inX = (box.r - box.l) * 0.06, inY = (box.b - box.t) * 0.16;
      chars.push({ l: box.l + inX, r: box.r - inX, t: box.t + inY, b: box.b - inY, node: idx, ch: raw[i], txt });
    }
    // 一整段都在框外 = 平移、换页时还没轮到它,看不见,不算
    if (badOut + badClip >= total && badClip) continue;
    if (badOut && total) out.push(`「${txt.slice(0, 14)}」${badOut}/${total}字`);
    if (badClip && total) clipped.push(`「${txt.slice(0, 14)}」${badClip}/${total}字`);
  }
  const pairs = new Map<string, number>();
  for (let i = 0; i < chars.length; i++) for (let j = i + 1; j < chars.length; j++) {
    const a = chars[i], b = chars[j];
    if (a.node === b.node) continue;
    const w = Math.min(a.r, b.r) - Math.max(a.l, b.l);
    const h = Math.min(a.b, b.b) - Math.max(a.t, b.t);
    if (w <= 0 || h <= 0) continue;
    const small = Math.min((a.r - a.l) * (a.b - a.t), (b.r - b.l) * (b.b - b.t));
    if (w * h < small * 0.3) continue;
    const key = `「${a.txt.slice(0, 10)}」x「${b.txt.slice(0, 10)}」`;
    pairs.set(key, (pairs.get(key) ?? 0) + 1);
  }
  const overlap = [...pairs].filter(([, n]) => n >= 2).map(([k, n]) => `${k}${n}处`);
  return { out, clipped, overlap };
}

/** 量字号:屏幕上的字号 = 计算字号 × 外层缩放(矩形高 / 布局高)。竖排、躺倒的字也按这个比 */
function measureSmall(min: number) {
  const stage = document.querySelector(".stage")!;
  const walker = document.createTreeWalker(stage, NodeFilter.SHOW_TEXT);
  const out: { txt: string; px: number }[] = [];
  const sr = stage.getBoundingClientRect();
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const txt = (n.nodeValue ?? "").trim();
    if (!txt) continue;
    const owner = n.parentElement!;
    let op = 1, hidden = false;
    for (let el: Element | null = owner; el && el !== stage.parentElement; el = el.parentElement) {
      const cs = getComputedStyle(el);
      op *= parseFloat(cs.opacity);
      if (cs.display === "none" || cs.visibility === "hidden") hidden = true;
    }
    if (hidden || op < 0.5) continue;
    const range = document.createRange();
    range.selectNodeContents(n);
    const r = range.getBoundingClientRect();
    if (r.width < 1 || r.right < sr.left || r.left > sr.right || r.bottom < sr.top || r.top > sr.bottom) continue;
    const box = owner.getBoundingClientRect();
    const h = (owner as HTMLElement).offsetHeight, w = (owner as HTMLElement).offsetWidth;
    const k = h > 0 && w > 0 ? Math.max(box.height / h, box.width / w) : 1;
    const px = parseFloat(getComputedStyle(owner).fontSize) * Math.min(1.2, k);
    // 单位符号跟着大数字走,上标和名次号单个字,不是正文
    if (px < min - 1 && !/^[%％\d]$/.test(txt)) out.push({ txt, px: Math.round(px) });
  }
  return out;
}

/* ---- 跑 ---- */
const pro = EFFECTS.filter((e) => e.id.startsWith("pro-") && (!picks.length || picks.includes(e.id)));
type Job = { kind: "exit" | "long" | "small"; id: string; layout: string; ratio: Ratio };
const jobs: Job[] = [];
for (const e of pro) for (const layout of layoutsOf(e)) for (const ratio of ["h", "v"] as Ratio[]) {
  if (!only || only === "exit") jobs.push({ kind: "exit", id: e.id, layout, ratio });
  if (!only || only === "long") jobs.push({ kind: "long", id: e.id, layout, ratio });
  if (!only || only === "small") jobs.push({ kind: "small", id: e.id, layout, ratio });
}

const problems: string[] = [];
let exitBad = 0, longBad = 0, smallBad = 0, waived = 0, broken = 0;
const browser = await launchBrowser();
const helper = await browser.newPage();
await helper.goto(`${BASE}/favicon.ico`).catch(() => {});
let next = 0;
const SAMPLE_T = [3.5, 6, 8.5, 11, 13.5];

async function worker() {
  for (;;) {
    const job = jobs[next++];
    if (!job) return;
    if (await run(job)) continue;
    await run(job, true); // 偶尔页面没响应,重来一次
  }
}

async function run(job: Job, last = false) {
  {
    const e = pro.find((x) => x.id === job.id)!;
    const tag = `${job.id}/${job.layout || "-"}/${job.ratio}`;
    const page = await browser.newPage();
    try {
      if (job.kind === "small") {
        await openCard(page, job.ratio, job.id, { ...filledParams(e), layout: job.layout }, 0.25);
        const seen = new Map<string, number>();
        let prev = new Set<string>();
        for (const t of [8, 10.5, 13]) {
          await seek(page, t);
          const a = await page.evaluate(measureSmall, MIN_PX[job.ratio]);
          const now = new Set(a.map((x) => x.txt));
          for (const x of a) if (prev.has(x.txt)) seen.set(x.txt, x.px);
          prev = now;
        }
        if (seen.size && !allowedSmall(job.id, job.layout, job.ratio)) {
          smallBad++;
          problems.push(`[字小] ${tag} ${[...seen].slice(0, 5).map(([x, px]) => `「${x.slice(0, 10)}」${px}px`).join(" ")}${seen.size > 5 ? ` 等${seen.size}处` : ""}`);
        }
      } else if (job.kind === "exit") {
        await openCard(page, job.ratio, job.id, { layout: job.layout }, 0.25);
        await seek(page, 8);
        await seek(page, D - 0.1); // 退场走完(kit 的 EXIT_LEAD)前一刻
        const pop = await diffFromBlank(page, helper);
        if (pop > POP_MAX) {
          exitBad++;
          problems.push(`[硬切] ${tag} 退场走完前还有 ${(pop * 100).toFixed(2)}% 像素`);
        }
        await seek(page, D - 1 / 30); // 导出的最后一帧
        const diff = await diffFromBlank(page, helper);
        if (diff > EXIT_MAX) {
          exitBad++;
          problems.push(`[退场] ${tag} 尾帧还有 ${(diff * 100).toFixed(2)}% 像素`);
        }
      } else {
        await openCard(page, job.ratio, job.id, { ...longParams(e), layout: job.layout }, 1);
        const seen = { out: new Set<string>(), clipped: new Set<string>(), overlap: new Set<string>() };
        for (const t of SAMPLE_T) {
          await seek(page, t);
          const a = await page.evaluate(measureText, EDGE);
          await seek(page, t + 0.25);
          const b = await page.evaluate(measureText, EDGE);
          // 字串一样、两帧都有才算(出画量可能变,比字串前缀)
          const head = (s: string) => s.split("」")[0];
          for (const k of ["out", "clipped"] as const) for (const s of a[k]) if (b[k].some((x) => head(x) === head(s))) seen[k].add(s);
          for (const s of a.overlap) if (b.overlap.some((x) => x.replace(/\d+处$/, "") === s.replace(/\d+处$/, ""))) seen.overlap.add(s);
        }
        const msg = [...[...seen.out].map((s) => `出画${s}`), ...[...seen.clipped].map((s) => `被裁${s}`), ...[...seen.overlap].map((s) => `叠字${s}`)];
        if (msg.length) {
          if (allowed(job.id, job.layout, job.ratio)) waived++;
          else { longBad++; problems.push(`[长文案] ${tag} ${msg.slice(0, 4).join(" ")}${msg.length > 4 ? ` 等${msg.length}处` : ""}`); }
        }
      }
      return true;
    } catch (err) {
      if (!last) return false;
      broken++;
      problems.push(`[没跑成] ${tag} ${String(err).slice(0, 120)}`);
      return true;
    } finally {
      await page.close();
    }
  }
}
await Promise.all(Array.from({ length: CONCURRENCY }, worker));
await browser.close();

problems.sort();
for (const p of problems) console.log(p);
console.log(`\n共 ${jobs.length} 项:退场不过 ${exitBad},长文案不过 ${longBad},字小 ${smallBad},放行 ${waived},没跑成 ${broken}`);
process.exit(problems.length ? 1 : 0);
