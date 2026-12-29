#!/usr/bin/env node
/**
 * 落位/大小滑竿有没有真的接上 · 通用参数的注册闸门
 *
 *   npm run check:offsets
 *
 * 卡片声明了 offsetX/offsetY(OFFSET_CONTROLS)和 scale,面板上就会出现
 * 「位置微调」「大小」这几根滑竿 —— 但滑竿只是往 params 里写数,
 * **真正生效要靠组件把 --hud-ox / --hud-oy / --hud-scale 用起来**。
 * 中间这一环断了,面板照常显示、拖拽照常记录,画面一动不动。
 *
 * 断法有两种,这个脚本两种都查:
 *   1. 组件根节点没挂 .hud-anchor(框架的 transform 就在那条规则上),
 *      同时它自己的 CSS 也没消费 --hud-ox —— 于是偏移无处落地。
 *   2. 组件压根没调 offsetVars(params),CSS 变量根本没写进 style。
 *
 * 历史:icon-swarm(第八轮)、confetti-pop(2026-09-04)都栽在第 1 种。
 * 两次都是在编辑台里拖不动才发现的 —— 这种事不该靠人肉发现。
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const FX = path.join(ROOT, "src/effects");
// hud/ 下所有样式表(含 narrative/ 等子目录)一起查:有的卡把样式放在自己单独的表里,只读 hud.css 会误报「接不上」
const CSS = fs
  .readdirSync(path.join(FX, "hud"), { recursive: true })
  .filter((f) => f.endsWith(".css"))
  .map((f) => fs.readFileSync(path.join(FX, "hud", f), "utf8"))
  .join("\n");

function walk(dir, out = []) {
  for (const f of fs.readdirSync(dir)) {
    const p = path.join(dir, f);
    if (fs.statSync(p).isDirectory()) walk(p, out);
    else if (f.endsWith(".tsx")) out.push(p);
  }
  return out;
}

/** hud.css 里 .cls 的任意一条规则有没有提到某个变量 */
function cssConsumes(cls, varName) {
  const re = new RegExp(`\\.${cls}\\b[^{]*\\{[^}]*${varName}`, "s");
  return re.test(CSS);
}
const cssConsumesOffset = (c) => cssConsumes(c, "--hud-ox");
const cssConsumesScale = (c) => cssConsumes(c, "--hud-scale");

const bad = [];
const skipped = [];
for (const file of walk(FX)) {
  const src = fs.readFileSync(file, "utf8");
  const id = src.match(/\n\s*id:\s*"([a-z0-9-]+)"/)?.[1];
  if (!id) continue;

  // 有没有对外提供落位/大小滑竿
  // 「卡片大小」是面板给**每张卡**都画的通用滑杆(除非卡自己写 scalable: false),
  // 所以缩放这一项要对所有卡查,不能只查声明了 OFFSET_CONTROLS 的那些。
  const declaresNoScale = /scalable:\s*false/.test(src);
  const hasOffsetCtl = /OFFSET_CONTROLS/.test(src) || /key:\s*"offsetX"/.test(src);

  const callsOffsetVars = /offsetVars\(\s*\w+\s*\)/.test(src); // 传 params 或合并过默认值的 effective 都算
  // 根节点识别:把每处 className 后面 500 字符抠出来,剥掉 ${} 插值再分词;
  // 含 "hud" 这个裸 token 的就是根(内层元素不会带 hud)。
  // 不能假设 hud 排第一 —— clip-parade 的根是 "clp hud",fact-stack 中间还夹着插值。
  let rootTokens = [];
  for (const m of src.matchAll(/className=/g)) {
    // 窗口必须截到这个标签结束('>'),否则会把下一个标签的 hud 扫进来,
    // 把内层元素误当成根(confetti-pop 的 .cfp-bit 就是这么被认错的)
    let win = src.slice(m.index, m.index + 500);
    const gt = win.indexOf(">");
    if (gt > 0) win = win.slice(0, gt);
    const toks = win
      .replace(/\$\{[^{}]*\}/g, " ")
      .replace(/[`"'{}=<>/]/g, " ")
      .split(/\s+/)
      .filter(Boolean);
    if (toks.includes("hud")) { rootTokens = toks; break; }
  }
  const hasAnchor = rootTokens.some((t) => t.startsWith("hud-anchor")) || /hud-anchor/.test(src);
  const own =
    rootTokens.find((t) => /^[a-z][a-z0-9-]*$/.test(t) && t !== "hud" && !t.startsWith("hud-")) ?? "";
  // 和缩放一样:组件内联 style 里用了 --hud-ox 也算接上(screen-demo 精修版在内层窗口上消费)
  const cssOk = (own ? cssConsumesOffset(own) : false) || /--hud-ox/.test(src);

  // ── 缩放:面板默认给每张卡都画「卡片大小」,那就得真的接上,或者显式说明不吃 ──
  if (!declaresNoScale && own && !hasAnchor && !cssConsumesScale(own) && !/--hud-scale/.test(src)) {
    bad.push([
      id,
      file,
      `面板会画「卡片大小」滑杆,但 .${own} 既没挂 .hud-anchor、CSS 也没用 --hud-scale —— 拖了不动。` +
        `\n     要么接上 scale(var(--hud-scale,1)),要么在卡定义里写 scalable: false(满屏布局卡就该这样)`,
    ]);
  }

  if (!hasOffsetCtl) continue;
  if (!callsOffsetVars) {
    bad.push([id, file, "声明了落位滑竿,但组件没调 offsetVars(params) —— 变量根本没写进 style"]);
  } else if (!hasAnchor && !cssOk) {
    bad.push([
      id,
      file,
      `根节点没挂 .hud-anchor,.${own || "?"} 的 CSS 也没用 --hud-ox —— 滑竿和拖拽都会落空`,
    ]);
  } else if (!hasAnchor) {
    skipped.push(`${id}(自锚定,.${own} 自己消费了 --hud-ox)`);
  }
}

if (bad.length) {
  console.error("✗ 这些卡的「落位/大小」滑竿接不上:\n");
  for (const [id, file, why] of bad) {
    console.error(`  ── ${id} · ${path.relative(ROOT, file)}`);
    console.error(`     ${why}\n`);
  }
  console.error("修法二选一:根节点加 `hud-anchor hud-anchor--${position}`,");
  console.error("或者在 hud.css 里给这张卡的根类补上");
  console.error("  transform: translate(var(--hud-ox,0px), var(--hud-oy,0px)) scale(var(--hud-scale,1));");
  process.exit(1);
}
console.log(`✓ 落位与大小滑杆都接上了(其中 ${skipped.length} 张是自锚定的)`);
