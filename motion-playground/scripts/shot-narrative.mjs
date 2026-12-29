/**
 * 叙事卡逐帧截图(开发自查用)
 *
 *   node scripts/shot-narrative.mjs <kind> '<params json>' <秒,秒,...> <输出目录> [背景图] [h|v]
 *
 * 前提:dev 服务在 5177。每个时刻注入 __t(卡内时间),截一张;再拼成一张联系表 sheet.jpg。
 * 背景图可选:垫一帧口播画面,看卡在真实画面上的样子。
 */
import puppeteer from "puppeteer";
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";

const [kind, pjson, tlist, out, bg, ratioArg] = process.argv.slice(2);
const ratio = ratioArg === "v" ? "v" : "h";
const STAGE = ratio === "v" ? { w: 1080, h: 1920 } : { w: 1920, h: 1080 };
const times = tlist.split(",").map(Number);
fs.mkdirSync(out, { recursive: true });
const bgData = "transparent";

const browser = await puppeteer.launch({ headless: "new", args: ["--force-color-profile=srgb", "--disable-lcd-text"] });
const errs = [];
try {
  const page = await browser.newPage();
  await page.setViewport({ width: STAGE.w, height: STAGE.h, deviceScaleFactor: 1 });
  page.on("pageerror", (e) => errs.push(String(e).split("\n")[0]));
  page.on("console", (m) => m.type() === "error" && errs.push(m.text().slice(0, 200)));
  const files = [];
  for (const t of times) {
    const p = { ...JSON.parse(pjson), __t: t, __start: 0 };
    const url = `http://localhost:5177/?export=1&spd=1&ratio=${ratio}&effect=${encodeURIComponent(kind)}&p=${encodeURIComponent(JSON.stringify(p))}`;
    await page.goto(url, { waitUntil: "load", timeout: 30000 });
    await page.waitForFunction("typeof window.__startExport === 'function'", { timeout: 15000 });
    await page.evaluate((tt) => { window.__startExport(); window.__setExportT?.(tt); }, t);
    await new Promise((r) => setTimeout(r, 300));
    await page.evaluate((b) => {
      let el = document.querySelector(".stage");
      while (el && el !== document.documentElement) { el.style.background = "transparent"; el = el.parentElement; }
      document.querySelectorAll("*").forEach((n) => {
        const c = getComputedStyle(n).backgroundColor;
        if (n.closest(".stage > *") == null && c && c !== "rgba(0, 0, 0, 0)") n.style.background = "transparent";
      });
      document.documentElement.style.background = b;
      document.documentElement.style.backgroundSize = "cover";
      document.body.style.background = "transparent";
    }, bgData);
    await page.evaluate((tt) => {
      const d = document.createElement("div");
      d.textContent = "t=" + tt;
      d.style.cssText = "position:fixed;right:12px;top:10px;z-index:99999;font:bold 30px monospace;color:#ff0;background:#000a;padding:2px 10px";
      document.body.appendChild(d);
    }, t);
    await new Promise((r) => setTimeout(r, 350));
    const f = path.join(out, `t${String(t.toFixed(2)).padStart(6, "0")}.png`);
    await page.screenshot({ path: f, omitBackground: true });
    if (bg) execFileSync("ffmpeg", ["-loglevel", "error", "-y", "-i", bg, "-i", f, "-filter_complex", `[0:v]scale=${STAGE.w}:${STAGE.h}:force_original_aspect_ratio=increase,crop=${STAGE.w}:${STAGE.h}[b];[b][1:v]overlay`, "-frames:v", "1", f + ".png"]), fs.renameSync(f + ".png", f);
    files.push(f);
  }
  // 联系表:每格 960 宽,3 列
  const cols = Math.min(3, files.length);
  const inputs = files.flatMap((f) => ["-i", f]);
  const n = files.length;
  const scaled = files.map((_, i) => `[${i}:v]scale=${STAGE.w / 2}:-1[s${i}]`).join(";");
  const layout = files.map((_, i) => `${(i % cols) === 0 ? "0" : Array.from({ length: i % cols }, () => "w0").join("+")}_${Math.floor(i / cols) === 0 ? "0" : Array.from({ length: Math.floor(i / cols) }, () => "h0").join("+")}`).join("|");
  const fc = n === 1 ? `${scaled};[s0]null[o]` : `${scaled};${files.map((_, i) => `[s${i}]`).join("")}xstack=inputs=${n}:layout=${layout}:fill=black[o]`;
  execFileSync("ffmpeg", ["-loglevel", "error", "-y", ...inputs, "-filter_complex", fc, "-map", "[o]", "-q:v", "3", path.join(out, "sheet.jpg")]);
  console.log("sheet:", path.join(out, "sheet.jpg"));
} finally {
  await browser.close();
  if (errs.length) console.log("ERRORS:\n" + [...new Set(errs)].join("\n"));
}
