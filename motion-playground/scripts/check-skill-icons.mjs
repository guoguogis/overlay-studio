#!/usr/bin/env node
/**
 * 说明书点名的矢量图标,必须真的存在。
 *
 * 2026-09-11 全量体检抓到:SKILL.md 点名 `trend-up` / `trend-down` 两个图标,
 * vecIcons.tsx 里根本没有 —— AI 照着说明书填,画面上就是空的。同时 13 个真有的
 * 图标说明书没提,等于白造。这是「说明书点名了自己没有的卡」那个老 bug 换了地方。
 *
 * 手维护的名单一定会漂,所以这里改成机器对。
 * 用法:node scripts/check-skill-icons.mjs        (漂了就非零退出)
 *       node scripts/check-skill-icons.mjs --fix  (直接把名单写回 SKILL.md)
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SRC = path.join(ROOT, "src/effects/hud/vecIcons.tsx");
const FIX = process.argv.includes("--fix");

// dev 的 skill 是真源;三套生成副本由 sync-agent-skills.mjs 铺开,不在这儿查
const SKILL = path.join(ROOT, "../.claude/skills/overlay-fx-generator/SKILL.md");

// 两种写法都要认:`grid:` 和 `"trend-up":` —— 带横杠的名字在 JS 里必须打引号,
// 只认不带引号的会静默漏掉 6 个(2026-09-11 踩过:漏了涨跌箭头,还据此误删了说明书里的真名字)
const srcBody = fs.readFileSync(SRC, "utf8");
// 只扫 ICONS 这个对象字面量,到顶格的 `};` 为止 —— 不设终点会一路扫到文件尾,
// 将来文件里任何缩进两格的对象都会被当成图标名混进来,而 --fix 会把它写回 SKILL.md
const _from = srcBody.slice(srcBody.search(/ICONS[^=]*=\s*\{/));
const _end = _from.search(/^\};/m);
const real = [...(_end > 0 ? _from.slice(0, _end) : _from)
  .matchAll(/^ {2}"?([a-z][a-zA-Z0-9-]*)"?:/gm)].map((m) => m[1]).sort();

if (real.length < 10) {
  console.error("❌ 没能从 vecIcons.tsx 解析出图标名,先检查这个脚本的正则");
  process.exit(2);
}

const md = fs.readFileSync(SKILL, "utf8");
// 名单到该行第一个分号为止 —— 分号后面还有别的卡名(ecosystem-hub 等),不能算进名单
const LINE_RE = /^(.*可用名字[^:：]*[:：])([^;；\n]*)(.*)$/m;
const hit = md.match(LINE_RE);
if (!hit) {
  console.error("❌ SKILL.md 里找不到「可用名字:」那一行");
  process.exit(2);
}

const named = [...hit[2].matchAll(/`([a-z][a-zA-Z0-9-]*)`/g)].map((m) => m[1]);
const ghost = named.filter((n) => !real.includes(n));
const missing = real.filter((n) => !named.includes(n));

if (!ghost.length && !missing.length) {
  console.log(`✅ 说明书的矢量图标名单和源码一致(${real.length} 个)`);
  process.exit(0);
}

if (ghost.length) console.log(`❌ 说明书点名但源码里没有:${ghost.join(" ")}`);
if (missing.length) console.log(`⚠️  源码有但说明书没提(${missing.length} 个):${missing.join(" ")}`);

if (!FIX) {
  console.log("\n   修:node scripts/check-skill-icons.mjs --fix");
  process.exit(1);
}

const list = real.map((n) => `\`${n}\``).join(" ");
fs.writeFileSync(SKILL, md.replace(LINE_RE,
  (_m, head, _old, tail) =>
    head.replace(/可用名字[^:：]*[:：]$/, `可用名字(${real.length} 个,以 \`src/effects/hud/vecIcons.tsx\` 为准):`) + list + tail));
console.log(`\n✅ 已写回 SKILL.md:${real.length} 个图标名`);
