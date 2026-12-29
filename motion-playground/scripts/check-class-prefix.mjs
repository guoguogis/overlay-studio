#!/usr/bin/env node
/**
 * 叙事卡类名前缀撞车检查
 *
 *   npm run check:class-prefix
 *
 * 叙事卡(src/effects/hud/narrative)的约定:每张卡的样式类名用自己的前缀(nv-xx-…),
 * 公共类才用 narrative.css 里定义的那几个(nv-plate / nv-kicker / nv-hi …)。
 * 所有卡的 CSS 是一起打包的,两张卡用了同一个前缀,一张卡的规则就会悄悄套到另一张身上 ——
 * 画面上只是「位置不对」「多出一截空白」,很难一眼看出是串了样式。
 *
 * 历史:2026-10-25 审查查出两起 —— criteria-swap 和 caption-stream 都用 nv-cs
 * (字幕卡的 .hud-anchor.nv-cs{bottom…} 把招聘卡锁到了画面底部);
 * waffle-fill 和 waterfall-bridge 都用 nv-wf(华夫格标题下多出 44px 空白)。
 *
 * 做法:扫每张卡 tsx 里出现的 nv-xx 类名,取前两段当前缀;同一前缀出现在两个文件里就报错。
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DIR = path.join(ROOT, "src/effects/hud/narrative");
// 公共底座文件:本来就跨卡共用,不算某张卡的前缀
const SHARED_FILES = new Set(["kit.tsx", "dataKit.ts", "dIcons.tsx"]);

// 公共类:narrative.css 里定义的类(nv-plate、nv-kicker-en …)+ 底座根类 nv
const commonCss = fs.readFileSync(path.join(DIR, "narrative.css"), "utf8");
const COMMON = new Set([...commonCss.matchAll(/\.(nv-[a-z0-9-]+)/g)].map((m) => m[1]));
const isCommon = (cls) => COMMON.has(cls);

/** 一个文件里用到的专属前缀(nv-xx),只看类名,不看 --nv-… 这类 CSS 变量 */
function prefixesOf(src) {
  const out = new Set();
  for (const m of src.matchAll(/(?<![\w-])nv-[a-z0-9]+(?:-[a-z0-9]+)*/g)) {
    const cls = m[0];
    if (isCommon(cls)) continue;
    out.add(cls.split("-").slice(0, 2).join("-"));
  }
  // 公共类的前两段(nv-kicker 来自 nv-kicker-en)也剔掉
  for (const c of COMMON) out.delete(c.split("-").slice(0, 2).join("-"));
  return out;
}

// 同名的 Foo.tsx + Foo.css 算同一张卡;css 只看选择器(.nv-xx…),
// 这样「别的卡的 css 里写了我的前缀」(caption-stream 那次就是)也能抓到
const SHARED_CSS = new Set(["narrative.css", "index.css"]);
const owners = new Map(); // 前缀 → [卡]
for (const f of fs.readdirSync(DIR).sort()) {
  const isTsx = f.endsWith(".tsx") && !SHARED_FILES.has(f);
  const isCss = f.endsWith(".css") && !SHARED_CSS.has(f);
  if (!isTsx && !isCss) continue;
  const card = f.replace(/\.(tsx|css)$/, "");
  const src = fs.readFileSync(path.join(DIR, f), "utf8");
  const found = isTsx ? prefixesOf(src) : prefixesOf([...src.matchAll(/\.(nv-[a-z0-9-]+)/g)].map((m) => m[1]).join(" "));
  for (const p of found) {
    if (!owners.has(p)) owners.set(p, []);
    if (!owners.get(p).includes(card)) owners.get(p).push(card);
  }
}

const clash = [...owners].filter(([, files]) => files.length > 1);
if (clash.length) {
  console.error(`✗ ${clash.length} 个类名前缀被两张以上的卡同时用了(样式会互相串):\n`);
  for (const [p, files] of clash) console.error(`   ${p}-…   ${files.map((c) => c + ".tsx/.css").join("  ·  ")}`);
  console.error(
    `\n怎么修:给后加的那张卡换一个没人用的前缀(比如 nv-cs → nv-crs),` +
      `\n  tsx 里的 className 和对应 .css 里的选择器、--nv-xx- 变量要一起改,` +
      `\n  改完截图看一眼落位(左列 / 居中 / 右侧)和间距有没有恢复正常。`,
  );
  process.exit(1);
}
console.log(`✓ 叙事卡类名前缀没有撞车(${owners.size} 个前缀)`);
