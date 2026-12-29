#!/usr/bin/env node
/**
 * 死控件体检 · 面板上显示了、拖了/改了画面却一点不变的控件
 *
 *   node scripts/check-dead-controls.mjs [--port 5177] [--list-port 端口] [--jobs 6] [--only id1,id2] [--json 报告.json]
 *   --emph plate|bare|outline:按精修版(有底板/无底板)或描边样式渲染;不填 = 原版。精修版才生效的控件要用 --emph plate 查
 *
 * 前提:Studio 开发服务在跑(默认 5177)。别的对话同时在改代码时,开发服务会热更新把页面刷掉、
 * 大片报错 —— 那就另起一个不监听文件的服务专门给它用(冻结在启动那一刻的代码):
 *   npx vite --config scripts/vite-frozen.config.ts --port 5199 --strictPort
 * Chrome 用 CHROME_PATH,没设就用 /Applications 里的。
 *
 * 做法(差分):
 *   1. 按参数面板同样的隐藏规则,列出每张卡面板上真的看得到的控件
 *      (卡自带的 + 通用的大小/位置/速度/投影;音效和选素材文件的不查)。
 *   2. 用默认参数渲染,在冻结的虚拟时钟上取 0.5s / 1.5s / 4s 三帧,渲两遍确认画面可复现。
 *   3. 每次只改一个控件再渲,三帧都和默认一模一样 = 嫌疑。
 *   4. 嫌疑控件再换别的值试,再把卡上每个开关翻过来、模式类下拉(mode/variant/layout…)逐项切过去试 ——
 *      都不变 = 「没接上」;换到某个开关/模式才变 = 「有条件才生效」(面板该在条件不满足时收起)。
 *
 * 只看导出渲染(?export=1&mode=timeline);编辑台画布和导出走的是两套渲染,
 * 只在画布上坏、导出正常的控件这里查不出来。
 */
import crypto from "node:crypto";
import fs from "node:fs";
import puppeteer from "puppeteer";

const argv = process.argv.slice(2);
const opt = (name, fallback) => {
  const i = argv.indexOf(`--${name}`);
  return i >= 0 ? argv[i + 1] : fallback;
};
const EMPH = opt("emph", "");
const PORT = opt("port", "5177");
const PROTOCOL_TIMEOUT = Number(opt("ptimeout", "120000"));
const JOBS = Number(opt("jobs", "6"));
const ONLY = opt("only", "")?.split(",").filter(Boolean) ?? [];
const JSON_OUT = opt("json", "");
const BASE = `http://127.0.0.1:${PORT}`;
// 列控件要在页面里 import /src 源码,只有开发服务有;渲染可以指到打包后的预览服务(快得多)
const LIST_BASE = `http://127.0.0.1:${opt("list-port", PORT)}`;
const SAMPLES_MS = [500, 1500, 4000];
const STEP_MS = 100;
const CHROME =
  process.env.CHROME_PATH || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";

/* ---------- 页面里跑:冻结时钟 + 固定随机数 ---------- */
function pageInit() {
  // 随机数固定种子:同一组参数两次渲染必须一模一样
  let seed = 20261008;
  Math.random = () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  // CSS 动画由下面手动拨 currentTime,不用导出那套实测校正
  Object.defineProperty(window, "__fxClockRate", { get: () => 1, set: () => {}, configurable: true });
  window.__DIRECT_FRAME = true;
  const born = new WeakMap();
  let vms = 0;
  const raf = () => new Promise((r) => requestAnimationFrame(() => r()));
  const sync = () => {
    for (const a of document.getAnimations()) {
      if (!born.has(a)) born.set(a, vms);
      try {
        a.pause();
        a.currentTime = Math.max(0, vms - born.get(a)) * (a.playbackRate || 1);
      } catch {
        /* 已移除的动画 */
      }
    }
  };
  window.__chkStepTo = async (target, step) => {
    if (vms === 0 && target > 0) window.__startExport();
    while (vms < target) {
      vms = Math.min(target, vms + step);
      window.__setExportT(vms / 1000);
      await raf();
      sync();
    }
    await raf();
    sync();
    await document.fonts.ready;
    const imgs = [...document.images].filter((im) => im.getAttribute("src") && !im.complete);
    await Promise.all(imgs.map((im) => new Promise((r) => { im.onload = im.onerror = r; setTimeout(r, 3000); })));
    await raf();
    sync();
  };
}

/* ---------- 页面里跑:按面板规则列控件 + 给每个控件挑备选值 ---------- */
async function listTasks(only) {
  const { EFFECTS } = await import("/src/effects/registry.ts");
  const { smallTextControls } = await import("/src/effects/smallText.tsx");
  const { TIER } = await import("/src/tierFlags.ts");
  const HIDDEN_ALWAYS = ["sfx", "sfxVolume", "captionSound", "captionVolume"];
  const SCALE = { key: "scale", label: "卡片大小", type: "range", min: 0.4, max: 3, step: 0.05 };
  const SPEED = { key: "speed", label: "动画速度(此卡)", type: "range", min: 0.3, max: 3, step: 0.05 };
  const SHADOW = { key: "shadow", label: "投影", type: "select",
    options: ["none", "soft", "hard", "outline"].map((value) => ({ label: value, value })) };
  const OX = { key: "offsetX", label: "水平位置", type: "range", min: -1920, max: 1920, step: 1 };
  const OY = { key: "offsetY", label: "垂直位置", type: "range", min: -1920, max: 1920, step: 1 };

  const isNum = (s) => typeof s === "string" && s.trim() !== "" && Number.isFinite(Number(s));
  const alts = (c, d) => {
    switch (c.type) {
      case "range": {
        const lo = c.min, hi = c.max, v = typeof d === "number" ? d : lo;
        const far = v - lo > hi - v ? lo : hi;
        const other = far === lo ? hi : lo;
        const snap = (x) => Math.round(x / c.step) * c.step;
        return [far, snap((v + far) / 2), other].filter((x, i, a) => x !== v && a.indexOf(x) === i);
      }
      case "toggle": return [!d];
      case "select": return c.options.map((o) => o.value).filter((x) => x !== d);
      case "color": return [/^#?(0{2}|[0-4])[0-9a-f]?f/i.test(String(d)) ? "#ff00ff" : "#00ff00", "#00ffff"];
      default: {
        if (c.key === "font") return ["Georgia", "Courier New"];
        const s = String(d ?? "");
        if (isNum(s)) return [String(Number(s) * 2 + 7), ""];
        if (s.includes("|")) return [["测试改字WX", ...s.split("|").slice(1)].join("|"), ""];
        // 空的「1|2|3」类字段(卡点秒/序号)填字会被当成非法数字忽略,所以再试一组数
        return s ? ["测试改字WX", ""] : ["测试改字WX", "1.2|2.4|3.6"];
      }
    }
  };

  const tasks = [];
  for (const e of EFFECTS) {
    if (only.length && !only.includes(e.id)) continue;
    const p = e.defaults ?? {};
    const own = e.controls.filter((c) =>
      (TIER.glassControl || (c.key !== "glass" && c.key !== "glassAlpha"))
      && !(c.type === "text" && c.accept)
      && c.key !== "reflowOnDrag" // 「拖动时跟着位置重新排版」只在卡被拖到边上时才有区别,默认位置测不出来
      && !(c.key === "keywordIndex" && p.keywordMode !== "index")
      && !(c.key === "captionDirection" && !["caption-slide", "caption-wipe", "caption-shutter"].includes(e.id))
      && !(e.stylePack && p.surface === false && ["background", "glassAlpha", "radius", "borderRadius", "blur"].includes(c.key))
      && !((e.id === "cost-cut" || e.id === "compare-bars") && p.autoData !== false && ["oldPct", "newPct", "barAPct", "barBPct"].includes(c.key))
      && !(e.id === "drop-arrow" && p.autoData !== false && c.key === "pct")
      && !(e.id === "clip-parade" && (p.layout === "grid"
        ? /^(img|label|clip|x|y|w)[123]$/.test(c.key) || c.key === "tileTilt"
        : ["tiles", "cols"].includes(c.key)))
      && !(e.id === "clip-parade" && p.bg === "none" && ["bgAlpha", "bgFeather", "bgInsetX"].includes(c.key))
      && !(e.id === "variety-photo" && p.variant !== "split" && c.key === "img2"),
    );
    const ownAll = [...own, ...smallTextControls(e)];
    const ownKeys = new Set(ownAll.map((c) => c.key));
    const universal = [
      ...(TIER.shadowControl ? [SHADOW] : []),
      ...(e.scalable === false ? [] : [SCALE]),
      OX, OY, SPEED,
    ].filter((c) => !ownKeys.has(c.key));
    const controls = [...ownAll, ...universal]
      .filter((c) => !HIDDEN_ALWAYS.includes(c.key) && !e.hideControls?.includes(c.key))
      .map((c) => {
        const d = p[c.key] ?? ({ scale: 1, speed: 1, offsetX: 0, offsetY: 0, shadow: "none" })[c.key];
        return { key: c.key, label: c.label, type: c.type, alts: alts(c, d) };
      })
      .filter((c) => c.alts.length);
    // 第二轮要切换的「状态」:每个开关翻过来,以及模式类下拉(mode/variant/layout…)的每个其他选项
    const MODE_KEY = /^(mode|variant|layout|style|kind|form|look|shape|type)$|(Mode|Style|Layout|Variant)$/;
    const states = [
      ...e.controls.filter((c) => c.type === "toggle").map((c) => ({ key: c.key, value: !p[c.key], label: `${c.label}=${!p[c.key] ? "开" : "关"}` })),
      ...e.controls.filter((c) => c.type === "select" && MODE_KEY.test(c.key)).flatMap((c) =>
        c.options.filter((o) => o.value !== p[c.key]).map((o) => ({ key: c.key, value: o.value, label: `${c.label}=${o.label}` }))),
      // 内容类:空着的文字填上、多行文本加一行(字号/对齐这类控件要有字才看得出;
      // 加的那行要明显比原行短,一样长的话对齐方式怎么改都看不出来)
      ...e.controls.filter((c) => (c.type === "text" && !c.accept) || c.type === "textarea").flatMap((c) => {
        const v = String(p[c.key] ?? "");
        if (!v) return [{ key: c.key, value: "测试改字WX", label: `${c.label}=填了内容` }];
        return c.type === "textarea" ? [{ key: c.key, value: `${v}\n短`, label: `${c.label}=多行` }] : [];
      }),
    ];
    tasks.push({ id: e.id, name: e.name, controls, states });
  }
  return tasks;
}

/* ---------- 渲一帧组,返回每个采样时刻的画面指纹 ----------
   传了 ref 就是「找不同」:哪一帧和 ref 不一样就立刻停(后面的帧不用渲了,省大半时间)。 */
async function render(page, kind, params, ref, mask) {
  const doc = { cards: [{ id: "c1", kind, start: 0, end: 30, params }], ...(EMPH ? { emph: EMPH } : {}) };
  const url = `${BASE}/?export=1&mode=timeline&doc=${encodeURIComponent(JSON.stringify(doc))}`;
  await page.goto(url, { waitUntil: "load", timeout: 30000 });
  await page.waitForFunction("typeof window.__startExport === 'function'", { timeout: 15000 });
  const hashes = [];
  for (const [i, ms] of SAMPLES_MS.entries()) {
    if (process.env.CHK_DEBUG) console.log("  render", kind, JSON.stringify(params), ms);
    await page.evaluate((t, s) => window.__chkStepTo(t, s), ms, STEP_MS);
    const png = await page.screenshot({ clip: { x: 0, y: 0, width: 1920, height: 1080 }, optimizeForSpeed: true });
    hashes.push(crypto.createHash("sha1").update(png).digest("hex"));
    if (ref && mask[i] && hashes[i] !== ref[i]) return { hashes, differs: true };
  }
  return { hashes, differs: false };
}

/** 和 ref 比有没有变化 */
const changed = async (page, kind, params, ref, mask) => (await render(page, kind, params, ref, mask)).differs;

async function checkCard(page, task) {
  const base = (await render(page, task.id, {})).hashes;
  const again = (await render(page, task.id, {})).hashes;
  // 两次默认渲染不一致的时刻没法比,剔掉
  const mask = base.map((h, i) => h === again[i]);
  const out = { id: task.id, name: task.name, total: task.controls.length, dead: [], conditional: [], noisy: false };
  if (!mask.some(Boolean)) {
    out.noisy = true;
    return out;
  }
  const stateBase = new Map();
  for (const c of task.controls) {
    let alive = false;
    for (const v of c.alts) {
      if (await changed(page, task.id, { [c.key]: v }, base, mask)) { alive = true; break; }
    }
    if (alive) continue;
    // 换状态再试:看是不是「某个开关打开 / 某个模式下 / 有内容时才生效」
    const needs = [];
    for (const st of task.states) {
      if (st.key === c.key) continue;
      const k = `${st.key}=${st.value}`;
      if (!stateBase.has(k)) {
        const a = (await render(page, task.id, { [st.key]: st.value })).hashes;
        const b = (await render(page, task.id, { [st.key]: st.value })).hashes;
        stateBase.set(k, { ref: a, mask: a.map((h, i) => mask[i] && h === b[i]) });
      }
      const sb = stateBase.get(k);
      if (!sb.mask.some(Boolean)) continue;
      for (const v of c.alts.slice(0, 2)) {
        if (await changed(page, task.id, { [st.key]: st.value, [c.key]: v }, sb.ref, sb.mask)) {
          needs.push(st.label);
          break;
        }
      }
    }
    const rec = { key: c.key, label: c.label, type: c.type };
    if (needs.length) out.conditional.push({ ...rec, needs });
    else out.dead.push(rec);
  }
  return out;
}

/* ---------- 主流程 ---------- */
// 每路一个浏览器:同一浏览器里的后台标签页 rAF 会被暂停,时钟推进会卡死
const launch = () => puppeteer.launch({
  headless: "new",
  executablePath: CHROME,
  protocolTimeout: PROTOCOL_TIMEOUT,
  args: ["--force-color-profile=srgb", "--disable-lcd-text", "--disable-frame-rate-limit",
    "--disable-gpu-vsync", "--disable-background-timer-throttling", "--disable-renderer-backgrounding"],
});
const browsers = [];
const results = [];
try {
  const browser = await launch();
  browsers.push(browser);
  const probe = await browser.newPage();
  await probe.goto(`${LIST_BASE}/?export=1&mode=timeline&doc=${encodeURIComponent('{"cards":[]}')}`, { waitUntil: "load" });
  const tasks = await probe.evaluate(listTasks, ONLY);
  await probe.close();
  const totalControls = tasks.reduce((n, t) => n + t.controls.length, 0);
  console.log(`共 ${tasks.length} 张卡、${totalControls} 个面板控件,并行 ${JOBS} 路`);

  let next = 0, done = 0;
  const t0 = Date.now();
  const worker = async () => {
    const own = await launch();
    browsers.push(own);
    const page = await own.newPage();
    await page.setViewport({ width: 1920, height: 1080, deviceScaleFactor: 1 });
    await page.evaluateOnNewDocument(pageInit);
    while (next < tasks.length) {
      const task = tasks[next++];
      // 偶发的导航超时/页面被刷掉:同一张卡重试一次
      let r;
      for (let attempt = 0; attempt < 2 && !r?.dead; attempt++) {
        try {
          r = await checkCard(page, task);
        } catch (err) {
          r = { id: task.id, name: task.name, error: String(err).split("\n")[0] };
        }
      }
      results.push(r);
      done++;
      const flag = r.error ? `出错 ${r.error}` : r.noisy ? "画面不可复现,跳过"
        : r.dead.length || r.conditional.length ? `没接上 ${r.dead.length} · 有条件 ${r.conditional.length}` : "ok";
      console.log(`[${done}/${tasks.length}] ${Math.round((Date.now() - t0) / 1000)}s ${task.id} ${flag}`);
    }
    // 不 await page.close():出过错的页偶尔关不掉,会把整个脚本吊住;最后关浏览器一起收
  };
  await Promise.all(Array.from({ length: Math.min(JOBS, tasks.length) }, worker));
} finally {
  await Promise.all(browsers.map((b) => b.close().catch(() => {})));
}

results.sort((a, b) => a.id.localeCompare(b.id));
console.log("\n==== 没接上(改了画面完全不变) ====");
for (const r of results) for (const c of r.dead ?? []) console.log(`${r.id}\t${c.key}\t${c.label}`);
console.log("\n==== 有条件才生效(条件不满足时面板照样显示) ====");
for (const r of results) for (const c of r.conditional ?? []) console.log(`${r.id}\t${c.key}\t${c.label}\t需要 ${c.needs.join(" 或 ")}`);
const noisy = results.filter((r) => r.noisy).map((r) => r.id);
const errs = results.filter((r) => r.error);
if (noisy.length) console.log(`\n画面不可复现、没法判断:${noisy.join(", ")}`);
if (errs.length) console.log(`\n出错:\n${errs.map((r) => `${r.id}\t${r.error}`).join("\n")}`);
if (JSON_OUT) fs.writeFileSync(JSON_OUT, JSON.stringify(results, null, 2));
const deadN = results.reduce((n, r) => n + (r.dead?.length ?? 0), 0);
process.exitCode = deadN ? 1 : 0;
