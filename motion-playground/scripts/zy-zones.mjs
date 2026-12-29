#!/usr/bin/env node
/**
 * 量节目组内容卡落定时占的地方,写进 src/effects/hud/zongyi/zones.json(同屏让位靠它)。
 * 改了卡的版式、落位就重跑。用法:先起服务,node scripts/zy-zones.mjs [base]
 * 一个时间轴上一张卡接一张卡排开,跳到每张卡的中段量,比一张一张开页面快得多。
 */
import fs from "node:fs";
import os from "node:os";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { launchBrowser } from "./measure-stage.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const base = process.argv[2] ?? "http://localhost:5198";
const OUT = path.join(ROOT, "src/effects/hud/zongyi/zones.json");
const KEYS = ["layout", "side", "place", "textPlace"];
const SLOT = 7;
const SAMPLES = [3, 4];

// 控件和默认值从代码里读:借 tsx 跑一小段,这个脚本本身不用懂 TS
const tmp = path.join(os.tmpdir(), `zy-zones-${process.pid}.ts`);
fs.writeFileSync(tmp, `
import { zySet } from ${JSON.stringify(path.join(ROOT, "src/effects/hud/zongyi/index.ts"))};
console.log(JSON.stringify(zySet.effects.filter(d=>!["camera","caption","persistent"].includes(d.fn!)).map(d=>({id:d.id,defaults:d.defaults,opts:Object.fromEntries(d.controls.filter((c:any)=>${JSON.stringify(KEYS)}.includes(c.key)&&c.options).map((c:any)=>[c.key,c.options.map((o:any)=>o.value)]))}))));
`);
const dump = spawnSync("npx", ["tsx", "--tsconfig", "tsconfig.app.json", tmp], { cwd: ROOT, encoding: "utf8", maxBuffer: 1 << 26 });
fs.rmSync(tmp, { force: true });
if (dump.status !== 0) throw new Error(dump.stderr);
const defs = JSON.parse(dump.stdout.trim().split("\n").pop());

/* 量尺(measure-stage)把整屏的 svg 画布算成一整块,这里的卡画箭头、形状都铺一张整屏 svg,所以要量 svg 里真正的图形 */
function measure() {
  const stage = document.querySelector(".stage");
  if (!stage) return null;
  const sr = stage.getBoundingClientRect();
  const boxes = [];
  const add = (r) => { if (r.width > 0.5 && r.height > 0.5) boxes.push([r.left - sr.left, r.top - sr.top, r.right - sr.left, r.bottom - sr.top]); };
  const seen = (c) => c && c !== "none" && c !== "transparent" && !/rgba\([^)]*,\s*0\)/.test(c);
  const walk = (el) => {
    const cs = getComputedStyle(el);
    if (cs.display === "none" || cs.visibility === "hidden" || parseFloat(cs.opacity) === 0) return;
    const tag = el.tagName.toLowerCase();
    if (tag === "defs" || tag === "clippath" || tag === "mask") return;
    if (["path", "rect", "circle", "ellipse", "line", "polygon", "polyline", "text", "image"].includes(tag)) {
      if (seen(cs.fill) || seen(cs.stroke) || tag === "image") add(el.getBoundingClientRect());
    } else if (tag !== "svg" && tag !== "g") {
      const r = el.getBoundingClientRect();
      if (["img", "canvas", "video"].includes(tag) || seen(cs.backgroundColor) || cs.backgroundImage !== "none") add(r);
      for (const n of el.childNodes) {
        if (n.nodeType !== 3 || !n.nodeValue.trim()) continue;
        const range = document.createRange();
        range.selectNodeContents(n);
        for (const q of range.getClientRects()) add(q);
      }
    }
    for (const c of el.children) walk(c);
  };
  for (const c of stage.children) if (!c.classList.contains("stage-bg")) walk(c);
  if (!boxes.length) return { empty: true };
  return { bbox: boxes.reduce((a, b) => [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])]) };
}

const combos = (d) => {
  let list = [{}];
  for (const k of KEYS) if (d.opts[k]) list = list.flatMap((c) => d.opts[k].map((v) => ({ ...c, [k]: v })));
  return list;
};
const keyOf = (d, c) => KEYS.map((k) => String({ ...d.defaults, ...c }[k] ?? "")).join("|");

const browser = await launchBrowser();
const out = {};
for (const ratio of ["h", "v"]) {
  const size = ratio === "v" ? { w: 1080, h: 1920 } : { w: 1920, h: 1080 };
  const slots = defs.flatMap((d) => combos(d).map((c) => ({ d, c })));
  const doc = { version: 1, theme: "dark", emph: "plate", ratio: ratio === "v" ? "v" : undefined, cards: slots.map(({ d, c }, i) => ({ id: "c" + i, kind: d.id, start: i * SLOT, end: i * SLOT + 6, params: c })) };
  const page = await browser.newPage();
  await page.setViewport({ width: size.w, height: size.h, deviceScaleFactor: 1 });
  await page.evaluateOnNewDocument((s) => { window.__EXPORT_DOC = s; }, JSON.stringify(doc));
  await page.goto(`${base}/?export=1&mode=timeline&ratio=${ratio}`, { waitUntil: "networkidle0", timeout: 120000 });
  await page.waitForFunction("typeof window.__startExport==='function'");
  await page.evaluate(() => window.__startExport());
  for (let i = 0; i < slots.length; i++) {
    const { d, c } = slots[i];
    let bbox = null;
    for (const s of SAMPLES) {
      await page.evaluate((v) => new Promise((r) => { window.__setExportT?.(v); requestAnimationFrame(() => requestAnimationFrame(r)); }), i * SLOT + s);
      const m = await page.evaluate(measure);
      if (m && !m.empty) bbox = bbox ? [Math.min(bbox[0], m.bbox[0]), Math.min(bbox[1], m.bbox[1]), Math.max(bbox[2], m.bbox[2]), Math.max(bbox[3], m.bbox[3])] : m.bbox;
    }
    if (!bbox) { console.log("量不到", d.id, ratio, JSON.stringify(c)); continue; }
    const x0 = Math.max(0, bbox[0]), y0 = Math.max(0, bbox[1]), x1 = Math.min(size.w, bbox[2]), y1 = Math.min(size.h, bbox[3]);
    const w = x1 - x0, h = y1 - y0;
    // 铺满大半屏的不让:整张挪开只会缩到看不清
    if (w * h > size.w * size.h * 0.72) continue;
    const left = x0 <= 6, right = x1 >= size.w - 6;
    const edge = left && !right ? "left" : right && !left ? "right" : y1 >= size.h - 6 ? "bottom" : undefined;
    const e = [x0, y0, w, h].map(Math.round);
    if (edge) e.push(edge);
    ((out[d.id] ??= {})[ratio] ??= {})[keyOf(d, c)] = e;
  }
  await page.close();
}
await browser.close();
fs.writeFileSync(OUT, JSON.stringify(out) + "\n");
console.log("量完", Object.keys(out).length, "张卡", fs.statSync(OUT).size, "字节");
