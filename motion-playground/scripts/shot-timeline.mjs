/**
 * 整期编排抽帧(开发自查用):按时间轴渲染整份 overlay JSON 的若干时刻,垫在口播帧上
 *
 *   node scripts/shot-timeline.mjs <编排.json> <秒,秒,...> <输出目录> <视频>
 *
 * 前提:dev 服务在 5177。每个时刻从视频抽同一时刻的画面当底,和动效层合成。
 */
import puppeteer from "puppeteer";
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";

const [docPath, tlist, out, video] = process.argv.slice(2);
const doc = fs.readFileSync(docPath, "utf8");
const times = tlist.split(",").map(Number);
fs.mkdirSync(out, { recursive: true });
const browser = await puppeteer.launch({ headless: "new", args: ["--force-color-profile=srgb", "--disable-lcd-text"] });
const errs = [];
try {
  const page = await browser.newPage();
  await page.setViewport({ width: 1920, height: 1080, deviceScaleFactor: 1 });
  page.on("pageerror", (e) => errs.push(String(e).split("\n")[0]));
  await page.evaluateOnNewDocument((d) => { window.__EXPORT_DOC = d; }, doc);
  await page.goto("http://localhost:5177/?export=1&mode=timeline&spd=1", { waitUntil: "networkidle0", timeout: 60000 });
  await page.waitForFunction("typeof window.__startExport === 'function'", { timeout: 20000 });
  await page.evaluate(() => window.__startExport());
  await page.evaluate(() => {
    document.querySelectorAll("*").forEach((n) => {
      if (n.closest(".stage > *") == null && getComputedStyle(n).backgroundColor !== "rgba(0, 0, 0, 0)") n.style.background = "transparent";
    });
  });
  const files = [];
  for (const t of times) {
    await page.evaluate((tt) => window.__setExportT(tt), t);
    await new Promise((r) => setTimeout(r, 400));
    const f = path.join(out, `t${t.toFixed(2).padStart(7, "0")}.png`);
    await page.screenshot({ path: f, omitBackground: true });
    const bg = f + ".bg.jpg";
    execFileSync("ffmpeg", ["-loglevel", "error", "-y", "-ss", String(t), "-i", video, "-frames:v", "1", "-vf", "scale=1920:1080", bg]);
    execFileSync("ffmpeg", ["-loglevel", "error", "-y", "-i", bg, "-i", f, "-filter_complex", "overlay,drawbox=x=0:y=0:w=0:h=0", "-frames:v", "1", f + ".c.png"]);
    fs.renameSync(f + ".c.png", f);
    fs.unlinkSync(bg);
    files.push(f);
  }
  console.log(files.join("\n"));
} finally {
  await browser.close();
  if (errs.length) console.log("ERRORS:\n" + [...new Set(errs)].join("\n"));
}
