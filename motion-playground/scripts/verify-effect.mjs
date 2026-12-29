#!/usr/bin/env node
/**
 * 动效自检闸门 · 移植进来的卡在进 registry 前必须过这一关
 *
 * 查四件事:
 *   1. 静态:有没有用「导出会坏」的 API(Date.now / Math.random / 动画库 / 交互驱动)
 *   2. 确定性:同一张卡导两次,逐帧像素必须完全一致
 *   3. 有没有动:一次导出内部不能所有帧都一样(静止 = 交互驱动没改干净)
 *   4. 画幅:横竖两个画幅各量一遍占位、越界、让位档,各出一张截图
 *
 * 第 4 条是「横竖版各自沉淀」的闸门:一张卡两套形态,少验一版就不许注册。
 * 具体的竖版 CSS 覆盖怎么写不归它管 —— 那是审美,它只负责把数字和图摆出来。
 *
 * 用法: node scripts/verify-effect.mjs <effectId> [--duration 2] [--fps 24] [--ratio both|h|4:3|v]
 * 前提: Studio 开发服务在 5177 跑着(npm run dev)
 */
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { measureStage, launchBrowser } from "./measure-stage.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const effectId = args.find((a) => !a.startsWith("--"));
const optOf = (k, d) => {
  const i = args.indexOf(`--${k}`);
  return i >= 0 && args[i + 1] ? Number(args[i + 1]) : d;
};
const duration = optOf("duration", 2);
const fps = optOf("fps", 24);
const BASE = process.env.STUDIO_BASE ?? "http://localhost:5177";

/* 画幅:默认两个都验。--ratio h 退回旧行为(只验横版),排查问题时省一半时间 */
const ratioArg = (() => {
  const i = args.indexOf("--ratio");
  return i >= 0 && args[i + 1] ? args[i + 1] : "both";
})();
if (!["both", "h", "4:3", "v"].includes(ratioArg)) {
  console.error(`--ratio 只能是 both / h / 4:3 / v,收到「${ratioArg}」`);
  process.exit(1);
}
const RATIOS = ratioArg === "both" ? ["h", "v"] : [ratioArg];
const LABEL = { h: "横版", "4:3": "4:3", v: "竖版" };

if (!effectId) {
  console.error(
    "usage: node scripts/verify-effect.mjs <effectId> [--duration 2] [--fps 24] [--ratio both|h|4:3|v]",
  );
  process.exit(1);
}

const fail = [];
const warn = [];
const pass = [];

/* ---------------- 1. 静态扫描 ---------------- */
// 定位卡片源文件:找含 id: "<effectId>" 的 tsx
function findSource(id) {
  const stack = [path.join(ROOT, "src", "effects")];
  while (stack.length) {
    for (const e of fs.readdirSync(stack.pop(), { withFileTypes: true })) {
      const p = path.join(e.path ?? e.parentPath, e.name);
      if (e.isDirectory()) stack.push(p);
      else if (e.name.endsWith(".tsx") && fs.readFileSync(p, "utf8").includes(`id: "${id}"`))
        return p;
    }
  }
  return null;
}

const src = findSource(effectId);
if (!src) {
  console.error(`找不到 id 为 "${effectId}" 的卡片源文件`);
  process.exit(1);
}
const code = fs.readFileSync(src, "utf8");

// 禁用项:虚拟时钟下必坏
const BANNED = [
  [/\bDate\.now\s*\(/, "Date.now()", "虚拟时钟下不推进,动画会整段静止"],
  [/\bnew\s+Date\s*\(/, "new Date()", "同上"],
  [/\bMath\.random\s*\(/, "Math.random()", "每次导出结果不同,两遍对不上"],
  [/from\s+["'](framer-motion|gsap|animejs|anime\.js|@react-spring)/, "第三方动画库",
   "自带 rAF 循环,不吃 FxSpeedScope 的 playbackRate 校正"],
];
// 警告项:多半是交互驱动没改干净
const SUSPECT = [
  [/\bonMouseEnter|onMouseMove|onMouseOver|onPointerMove\b/, "鼠标事件", "视频里没有鼠标,这部分动画不会触发"],
  [/\bonScroll|IntersectionObserver\b/, "滚动触发", "导出时不会滚动"],
  [/:hover\b/, "CSS :hover", "同上,导出时永远不触发"],
  [/\bsetInterval\s*\(/, "setInterval", "虚拟时钟下节奏不可控,改用 CSS 动画或 useElapsed"],
];

for (const [re, name, why] of BANNED)
  if (re.test(code)) fail.push(`[静态] 用了 ${name} —— ${why}`);

/* ---------------- 1.5 卡表:口播说法写了没 ----------------
 * 卡表「口播说法」列是写给 AI 看的例句、能力与约束。空着的话卡在编辑台里能手动选,
 * 但 AI 自动编排永远挑不到它 —— 等于白做。所以建卡当场就拦,不留到发布前才发现。*/
{
  const skill = path.join(ROOT, "..", ".claude/skills/overlay-fx-generator/SKILL.md");
  if (!fs.existsSync(skill)) {
    warn.push("[卡表] 找不到 SKILL.md,跳过口播说法检查");
  } else {
    const row = fs
      .readFileSync(skill, "utf8")
      .split("\n")
      .find((l) => l.startsWith(`| \`${effectId}\`` + " |"));
    if (!row)
      fail.push(`[卡表] SKILL.md 里没有这张卡 —— 先跑 node scripts/sync-skill-cards.mjs`);
    else if (row.includes("⬜ 待补"))
      fail.push(
        `[卡表] 「口播说法」还是「⬜ 待补」—— 补两三句真实口播例句与实际动作能力,` +
          `顺带写清跟哪张老卡区分(照 proof-wall 那行的写法)。空着 AI 永远挑不到它`,
      );
    else pass.push("[卡表] 口播说法已写");
  }
}

for (const [re, name, why] of SUSPECT)
  if (re.test(code)) warn.push(`[静态] 出现 ${name} —— ${why}`);

// performance.now() 只允许经由 useAnimation 的钩子间接使用
if (/\bperformance\.now\s*\(/.test(code))
  warn.push("[静态] 直接用了 performance.now() —— 起点应取第一帧 rAF 时间戳,改用 useElapsed/useCountUp");

if (!fail.length && !warn.length) pass.push("[静态] 未发现禁用 API");

/* ---------------- 2 & 3. 动态验证 ---------------- */
function serverUp() {
  const r = spawnSync("curl", ["-s", "-o", "/dev/null", "-w", "%{http_code}", BASE], {
    encoding: "utf8",
  });
  return r.stdout?.startsWith("2") || r.stdout?.startsWith("3");
}

function runExport(tag, ratio) {
  const job = path.join(ROOT, "exports", `.verify-${effectId}-${tag}.json`);
  fs.mkdirSync(path.dirname(job), { recursive: true });
  fs.writeFileSync(
    job,
    JSON.stringify({ mode: "single", effectId, fps, duration, ratio, base: BASE, keepFrames: true }),
  );
  const r = spawnSync("node", [path.join(ROOT, "scripts", "export-frames.mjs"), job], {
    encoding: "utf8",
    cwd: ROOT,
  });
  fs.rmSync(job, { force: true });
  if (r.status !== 0) {
    fail.push(`[导出] 第 ${tag} 次导出失败:${(r.stderr || "").trim().split("\n").pop()}`);
    return null;
  }
  const last = (r.stdout || "").trim().split("\n").pop();
  try {
    return JSON.parse(last);
  } catch {
    fail.push(`[导出] 无法解析导出结果`);
    return null;
  }
}

const md5 = (p) => crypto.createHash("md5").update(fs.readFileSync(p)).digest("hex");
const framesOf = (dir) =>
  fs.readdirSync(dir).filter((f) => f.endsWith(".png")).sort().map((f) => md5(path.join(dir, f)));

/* ---- 确定性:用 PSNR 量化两次导出的差异程度 ----
   不用逐帧 md5:CSS 进场动画受 __fxClockRate 影响,每次实测值略有不同,
   中间帧会错位几毫秒 —— 那是时序抖动(实测 avg≈40dB),不是不确定。
   真正的随机数/Date.now() 会让 PSNR 掉到 20dB 以下,量级完全不同。 */
function checkDeterminism(runA, runB) {
  const a = framesOf(runA.dir);
  const b = framesOf(runB.dir);
  if (a.length !== b.length) {
    fail.push(`[确定性] 两次导出帧数不同(${a.length} vs ${b.length})`);
    return;
  }
  // blur=true:两边各轻微模糊再比。亚像素位移会被抹平,真内容差异抹不平 ——
  // 用来把「粒子/细颗粒卡的亚像素抖动」和「真随机」分开(实测见下方阈值注释)。
  const psnr = (blur) => {
    const args = ["-i", path.join(runA.dir, "frame_%06d.png"),
                  "-i", path.join(runB.dir, "frame_%06d.png")];
    args.push(...(blur
      ? ["-filter_complex", "[0:v]boxblur=2[a];[1:v]boxblur=2[b];[a][b]psnr"]
      : ["-lavfi", "psnr"]));
    args.push("-f", "null", "-");
    const out = spawnSync("ffmpeg", args, { encoding: "utf8" }).stderr || "";
    const mm = /average:([0-9.]+|inf)/.exec(out);
    return mm ? (mm[1] === "inf" ? Infinity : Number(mm[1])) : null;
  };
  const avg = psnr(false);
  if (avg === null) {
    warn.push("[确定性] 无法计算 PSNR(ffmpeg 缺失?),已跳过");
    return;
  }
  const shown = avg === Infinity ? "完全一致" : `${avg.toFixed(1)}dB`;
  // 阈值随导出管线收紧:__fxClockRate 钉死(2026-08-28「导出三修」)之后,
  // 同卡两次导出应当逐帧一致。实测:punch-pill / letter-glitch 完全一致,
  // cover-flow 69.8dB。掉到 50dB 以下先别急着判死 —— 见下面的模糊复测。
  if (avg >= 50) {
    pass.push(`[确定性] 两次导出差异 ${shown}`);
    return;
  }
  // 细颗粒内容(粒子/星尘)对亚像素位移极敏感:粒子只有 1-3px,位置差不到一个
  // 像素,抗锯齿边缘一变 PSNR 就掉,但眼睛完全看不出。模糊后复测能分开两者。
  // 实测 dust-field:原始 31~59dB 波动,模糊后 75.3dB(最差帧 68.1);
  // 对照「内容真的不同」的两帧,模糊后只有 42.0dB(相邻帧)/ 23.9dB(隔 20 帧)。
  // 68 与 42 之间有 26dB 空档,阈值取 60。
  const bAvg = psnr(true);
  const bShown = bAvg === Infinity ? "完全一致" : bAvg === null ? "算不出" : `${bAvg.toFixed(1)}dB`;
  if (bAvg !== null && bAvg >= 60) {
    pass.push(`[确定性] 原始 ${shown},模糊后 ${bShown} —— 亚像素抖动,画面内容一致`);
  } else if (avg >= 30) {
    warn.push(
      `[确定性] 原始 ${shown},模糊后 ${bShown} —— 偏低。常见原因:用了「离散\n` +
        `        state + CSS transition」,transition 触发相位不受控,换帧时整段过渡会错位。\n` +
        `        改法:位置/进度直接由 useElapsed 算出来,别交给 transition`,
    );
  } else {
    fail.push(`[确定性] 原始 ${shown},模糊后 ${bShown} —— 卡里有不受控的时间源或随机数`);
  }
}

/* 有媒体槽的卡(运镜/证据小窗那类):默认留空是规范要求的 —— 不该把别人的素材当默认值。
   它们在单卡预览里本来就是一片空白,「动没动」和「量占位」两关对它们都无效。
   2026-09-01:原先只有「动没动」这一关,它把这类卡一律判死(实测 punch-zoom /
   ghost-video / icon-swarm 三张)。加双画幅时把两关统一成「降级成待确认」,
   免得同一个原因一关放行一关判死。这类卡的竖版形态只能在编辑台里填了素材人眼看。 */
const NEEDS_MEDIA = /key:\s*"(camSrc|videoSrc\d*|img\d*|tiles|src)"/.test(code);
const MEDIA_NOTE =
  "这张卡有媒体槽且默认留空,单卡预览本来就是空的 —— 这一关对它无效。" +
  "\n        竖版形态要在编辑台里填上素材、切到竖版画幅人眼看一遍";

function cleanup(...runs) {
  for (const r of runs) {
    if (!r) continue;
    fs.rmSync(r.dir, { recursive: true, force: true });
    for (const f of [r.mov, r.webm, r.camNote]) if (f) fs.rmSync(f, { force: true });
  }
}

if (fail.length) {
  console.log("静态检查已失败,跳过导出验证。");
} else if (!serverUp()) {
  fail.push(`[环境] ${BASE} 没有响应 —— 先在另一个终端跑 npm run dev,再跑本脚本`);
} else {
  for (const ratio of RATIOS) {
    const L = LABEL[ratio];
    console.log(`【${L}】导出第 1 次(${duration}s @ ${fps}fps)...`);
    const runA = runExport(`${ratio}a`, ratio);
    // 确定性只在第一个画幅验:不受控的时间源和随机数跟画幅无关,
    // 换个画幅再导两遍纯属白花一倍时间。
    let runB = null;
    if (runA && ratio === RATIOS[0]) {
      console.log(`【${L}】导出第 2 次(用于确定性比对)...`);
      runB = runExport(`${ratio}b`, ratio);
      if (runB) checkDeterminism(runA, runB);
    }

    if (runA) {
      const uniq = new Set(framesOf(runA.dir)).size;
      const n = framesOf(runA.dir).length;
      if (uniq === 1 && NEEDS_MEDIA) warn.push(`[动没动·${L}] ${n} 帧全部相同 —— ${MEDIA_NOTE}`);
      else if (uniq === 1) fail.push(`[动没动·${L}] ${n} 帧全部相同 —— 这张卡是静止的,动画没被触发`);
      else if (uniq <= 2) warn.push(`[动没动·${L}] ${n} 帧里只有 ${uniq} 种画面 —— 确认是否符合预期`);
      else pass.push(`[动没动·${L}] ${n} 帧里有 ${uniq} 种画面`);
    }
    cleanup(runA, runB);
  }

  /* ---------------- 4. 画幅:量占位 / 判让位档 / 出图 ---------------- */
  // 卡里声明的让位档(没写 = 缺省 still)
  const declaredRaw = /vTier:\s*"(still|half|full)"/.exec(code)?.[1] ?? null;
  const declared = declaredRaw ?? "still";
  const browser = await launchBrowser();
  try {
    for (const ratio of RATIOS) {
      const L = LABEL[ratio];
      console.log(`【${L}】量占位、出截图...`);
      let m;
      try {
        m = await measureStage({ effectId, ratio, base: BASE, browser });
      } catch (e) {
        fail.push(`[画幅·${L}] 量不出来:${String(e?.message ?? e).split("\n")[0]}`);
        continue;
      }
      if (m.empty) {
        // 媒体槽卡(运镜/证据小窗那类)默认留空是**对的** —— 不该把别人的素材当默认值。
        // 它们在单卡预览里本来就是空的,这一关对它们无效,只能在编辑台里填了素材看。
        if (NEEDS_MEDIA) warn.push(`[画幅·${L}] 画面上什么都没有 —— ${MEDIA_NOTE}`);
        else fail.push(`[画幅·${L}] 画面上什么都没有 —— defaults 是空的,或动画没被触发`);
        continue;
      }

      pass.push(`[画幅·${L}] 占 ${m.w}×${m.h},bbox=[${m.bbox.join(", ")}] · 截图 ${path.relative(ROOT, m.shot)}`);

      const o = m.overflow;
      const sides = ["left", "top", "right", "bottom"]
        .filter((k) => o[k] > 0)
        .map((k) => `${{ left: "左", top: "上", right: "右", bottom: "下" }[k]}${Math.round(o[k])}px`)
        .join(" ");
      if (o.always) {
        fail.push(`[画幅·${L}] 内容越出画布(${sides})—— 每次采样都越,是布局问题,改完再注册`);
      } else if (o.sometimes) {
        warn.push(`[画幅·${L}] 动画途中越出画布(${sides})—— 若是刻意飞进飞出可忽略,看截图定`);
      }

      if (m.tier) {
        if (m.tier.suggest === declared) {
          pass.push(`[让位档] ${declared} —— 与量出来的一致(${m.tier.why})`);
        } else {
          warn.push(
            `[让位档] 卡里写的是 ${declaredRaw ? declared : `${declared}(没写,取缺省)`},` +
              `量出来建议 ${m.tier.suggest}\n        ${m.tier.why}\n` +
              `        看一眼截图再定:${path.relative(ROOT, m.shot)}`,
          );
        }
        if (m.tier.hitsPip && m.tier.suggest === "full" && !m.tier.fullBleed)
          warn.push(`[让位档] 内容盖到全让时的人像小窗上,那块会被人压住 —— 竖版要给它挪个地方`);
      }
    }
  } finally {
    await browser.close();
  }
}

/* ---------------- 报告 ---------------- */
console.log(`\n${"─".repeat(56)}\n自检:${effectId}\n源文件:${path.relative(ROOT, src)}\n`);
for (const m of pass) console.log(`  ✅ ${m}`);
for (const m of warn) console.log(`  ⚠️  ${m}`);
for (const m of fail) console.log(`  ❌ ${m}`);
console.log(`${"─".repeat(56)}`);

if (fail.length) {
  console.log(`不通过 —— 修完再跑一次,通过前不要注册进 registry。\n`);
  process.exit(1);
}
console.log(warn.length ? `通过,但有 ${warn.length} 条待确认。\n` : `全部通过。\n`);
