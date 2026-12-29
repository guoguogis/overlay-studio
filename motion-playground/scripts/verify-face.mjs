#!/usr/bin/env node
/**
 * 卡压不压脸:任意时刻,不只落定后。进场放大、甩动、退场横穿都算。任何成套风格都能用,卡从 registry 读,新卡自动进来。
 * 从头播到尾,每 0.1 秒截一次脸那块的透明 PNG,数真正画了东西的像素(旋转的外框、裁掉的部分不算)。
 *
 *   STUDIO_BASE=http://localhost:5199 node scripts/verify-face.mjs [卡id ...] [--set scrap] [--ratio h|v] [--json 结果.json] [--jobs 3]
 *   ... --doc overlay.json   按这条编排逐张量(交付前跑,文字长短和版式都是真的)
 *
 * 不写卡 id 时量分组带 set 的全部卡、横竖两版、每个版式(控件 layout / mode / variant / side 的每个选项)。
 *
 * 脸区的尺寸写在 stageAvoid.ts 的 faceGuard,说明也在那。
 *
 * 只有两种豁免:
 * - 铺满且有小头像的卡(def 有 pipAt):人已经不在满屏的位置。脚本会量它确实盖满(这个版式没盖满就当普通卡量)。
 * - 指向卡(def 写 faceExempt: "理由"):尖要到用户指定的目标。
 * 超过 TOL 像素算压脸,退出码非零。
 */
import fs from "node:fs";
import { launchBrowser } from "./measure-stage.mjs";

let FACE; // 从 stageAvoid.ts 的 faceGuard 读,和卡自己躲的是同一块
/** 约 55×55:胶带一个角、纸屑擦过可以,再大就看得出来 */
const TOL = 3000;
const COVER_MIN = 0.8;
const base = process.env.STUDIO_BASE ?? "http://localhost:5199";
const args = process.argv.slice(2);
const opt = (k) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : null; };
const VALUED = new Set(["--doc", "--set", "--ratio", "--json", "--jobs"]);
const only = args.filter((a, i) => !a.startsWith("--") && !VALUED.has(args[i - 1]));
const docFile = opt("--doc"), setId = opt("--set"), jsonOut = opt("--json");
const ratios = opt("--ratio") ? [opt("--ratio")] : ["h", "v"];
const jobs = Number(opt("--jobs") ?? 3);
const VIEW = { h: { width: 1920, height: 1080 }, v: { width: 1080, height: 1920 } };
const LAYOUT_KEYS = ["layout", "mode", "variant", "side"];

const countPixels = (b64) => new Promise((res, rej) => {
  const img = new Image();
  img.onload = () => {
    const c = document.createElement("canvas"); c.width = img.width; c.height = img.height;
    const x = c.getContext("2d", { willReadFrequently: true }); x.drawImage(img, 0, 0);
    const d = x.getImageData(0, 0, c.width, c.height).data; let n = 0;
    for (let i = 3; i < d.length; i += 4) if (d[i] > 40) n++;
    res(n / (c.width * c.height));
  };
  img.onerror = rej; img.src = `data:image/png;base64,${b64}`;
});

async function openPage(browser, ratio) {
  const page = await browser.newPage();
  await page.setViewport({ ...VIEW[ratio], deviceScaleFactor: 1 });
  return page;
}
async function load(page, doc, ratio) {
  await page.evaluateOnNewDocument((x) => { window.__EXPORT_DOC = x; }, JSON.stringify(doc));
  await page.goto(`${base}/?export=1&mode=timeline&ratio=${ratio}`, { waitUntil: "networkidle0", timeout: 60000 });
  await page.waitForFunction("typeof window.__startExport === 'function' || window.__EXPORT_ERROR", { timeout: 60000 });
  const err = await page.evaluate(() => window.__EXPORT_ERROR);
  if (err) throw new Error(err);
  await page.evaluate(() => window.__startExport());
}
const at = (page, s) => page.evaluate((x) => new Promise((r) => { window.__setExportT?.(x); requestAnimationFrame(() => requestAnimationFrame(r)); }), s);
const covered = async (page, clip) => {
  const b64 = await page.screenshot({ clip: { x: clip.x, y: clip.y, width: clip.w ?? clip.width, height: clip.h ?? clip.height, scale: 0.5 }, omitBackground: true, encoding: "base64", type: "png" });
  return page.evaluate(countPixels, b64);
};

/** 读 registry:卡 id、版式、豁免。走开发服务的真模块,不靠正则读源码 */
async function readDefs(browser) {
  const page = await openPage(browser, "h");
  await page.goto(`${base}/?export=1&mode=timeline&ratio=h`, { waitUntil: "domcontentloaded" });
  const defs = await page.evaluate(async (setId, KEYS) => {
    const reg = await import("/src/effects/registry.ts");
    const groups = Object.values(reg).find((v) => Array.isArray(v) && v.some((g) => g?.set?.effects));
    return groups.filter((g) => g.set && (!setId || g.set.id === setId)).flatMap((g) => g.effects.map((d) => ({
      id: d.id,
      cover: typeof d.pipAt === "function",
      exempt: d.faceExempt ?? null,
      variants: (d.controls ?? []).filter((c) => KEYS.includes(c.key) && c.options).flatMap((c) => c.options.map((o) => ({ [c.key]: o.value }))),
    })));
  }, setId, LAYOUT_KEYS);
  FACE = await page.evaluate(async (V) => {
    const { faceGuard } = await import("/src/effects/stageAvoid.ts");
    return { h: faceGuard({ w: V.h.width, h: V.h.height }), v: faceGuard({ w: V.v.width, h: V.v.height }) };
  }, VIEW);
  await page.close();
  return defs;
}

async function measureCase(browser, c) {
  const page = await openPage(browser, c.ratio);
  const dur = 6, F = FACE[c.ratio];
  try {
    await load(page, { version: 1, theme: "dark", emph: "plate", ratio: c.ratio === "v" ? "v" : undefined, cards: [{ id: "a", kind: c.id, start: 0, end: dur, params: c.params }] }, c.ratio);
    if (c.cover) {
      await at(page, dur / 2);
      const whole = await covered(page, { x: 0, y: 0, ...VIEW[c.ratio] });
      if (whole >= COVER_MIN) return { ...c, whole, ok: true, note: `盖满 ${Math.round(whole * 100)}%` };
    }
    let worst = 0, when = 0, frames = 0;
    for (let t = 0.05; t < dur; t += 0.1) {
      await at(page, t);
      const px = (await covered(page, F)) * F.w * F.h;
      if (px > TOL) frames++;
      if (px > worst) { worst = px; when = t; }
    }
    return { ...c, worst: Math.round(worst), when: +when.toFixed(2), frames, ok: worst <= TOL };
  } catch (e) { return { ...c, ok: false, note: `量不了: ${String(e).slice(0, 160)}` }; }
  finally { await page.close(); }
}
const label = (c) => `${c.id}/${c.ratio}${Object.keys(c.params).length ? `/${Object.values(c.params).join(",")}` : ""}`;

const browsers = await Promise.all(Array.from({ length: jobs }, () => launchBrowser()));
const results = [];
if (docFile) {
  const doc = JSON.parse(fs.readFileSync(docFile, "utf8"));
  const ratio = doc.ratio === "v" ? "v" : "h", F = FACE[ratio];
  const defs = new Map((await readDefs(browsers[0])).map((d) => [d.id, d]));
  const freed = (c) => { const d = defs.get(c.kind); return d?.cover || d?.exempt; };
  const page = await openPage(browsers[0], ratio);
  await load(page, doc, ratio);
  for (const c of doc.cards) {
    if (freed(c)) continue;
    let worst = 0, when = 0;
    for (let t = c.start; t < c.end; t += 0.1) {
      if (doc.cards.some((o) => defs.get(o.kind)?.cover && o.start <= t && t < o.end)) continue; // 人不在满屏
      await at(page, t);
      const px = (await covered(page, F)) * F.w * F.h;
      if (px > worst) { worst = px; when = t; }
    }
    const r = { id: c.id, kind: c.kind, ratio, worst: Math.round(worst), when: +when.toFixed(2), ok: worst <= TOL };
    results.push(r);
    console.log(`${r.ok ? "✓" : "✗"} ${c.id} ${c.kind} ${r.worst}px t=${r.when}`);
  }
} else {
  const defs = await readDefs(browsers[0]);
  const queue = [];
  for (const d of defs) {
    if (only.length && !only.includes(d.id)) continue;
    for (const ratio of ratios) for (const params of d.variants.length ? d.variants : [{}]) queue.push({ id: d.id, ratio, params, cover: d.cover, exempt: d.exempt });
  }
  console.log(`${defs.length} 张卡,${queue.length} 个版式×画幅`);
  await Promise.all(browsers.map(async (b) => {
    while (queue.length) {
      const c = queue.shift();
      const r = await measureCase(b, c);
      results.push(r);
      const free = r.exempt && !r.ok ? `(豁免:${r.exempt})` : "";
      console.log(`${r.ok ? "✓" : r.exempt ? "·" : "✗"} ${label(r)}  ${r.note ?? `${r.worst}px t=${r.when} 超限${r.frames}帧`}${free}`);
    }
  }));
}
await Promise.all(browsers.map((b) => b.close()));
if (jsonOut) fs.writeFileSync(jsonOut, JSON.stringify(results, null, 1));
const bad = results.filter((r) => !r.ok && !r.exempt);
console.log(bad.length ? `\n${bad.length} 个版式压脸:\n${bad.map((r) => (r.kind ?? label(r))).join("\n")}` : "\n都不压脸");
process.exit(bad.length ? 1 : 0);
