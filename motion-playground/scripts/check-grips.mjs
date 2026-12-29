#!/usr/bin/env node
/**
 * 缩放把手有没有被挡在成片之外 · 导出洁净度闸门
 *
 *   npm run check:grips
 *
 * 把手(拖它改大小的那个小三角)是**给鼠标抓的**,不是画面的一部分。
 * 但它在 CSS 里跟普通元素长得一样 —— 写的人只管长相,没人管导出,
 * 于是它会被原样烤进成片的每一帧。
 *
 * 历史:demo-dissect 的 .dds-grip 常显 opacity 0.75,一直烤进导出,
 * 到 2026-09-09 加第二个把手时才顺手发现(实测导出帧里 26×26 的绿三角)。
 * 一个漏了没人看得出来,两个就该上机器了。
 *
 * 判据:凡是 `cursor: nwse-resize` 的类(缩放把手的唯一标志,内容元素不会用它),
 * 都必须出现在某条 `.is-export … { display: none }` 规则里。
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const FILE = path.join(ROOT, "src/effects/hud/hud.css");
const css = fs.readFileSync(FILE, "utf8");

/** 拆成 { 选择器, 声明 } —— hud.css 没有嵌套语法,一层扫描就够 */
const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({
  sel: m[1].trim(),
  body: m[2],
}));

// 1. 找出所有缩放把手的类名
const grips = new Set();
for (const r of rules) {
  if (!/cursor:\s*nwse-resize/.test(r.body)) continue;
  for (const cls of r.sel.match(/\.[a-z][\w-]*/gi) ?? []) grips.add(cls);
}

// 2. 每个把手都要被某条导出规则藏掉
const hidden = new Set();
for (const r of rules) {
  if (!/\.is-export\b/.test(r.sel)) continue;
  if (!/display:\s*none/.test(r.body)) continue;
  for (const cls of r.sel.match(/\.[a-z][\w-]*/gi) ?? []) hidden.add(cls);
}

const missing = [...grips].filter((g) => !hidden.has(g));
if (missing.length) {
  console.error(`✗ ${missing.length} 个缩放把手会被烤进成片:${missing.join(", ")}\n`);
  console.error("把手是给鼠标抓的,不该出现在画面里。到 hud.css 那条总规则上登记一下:\n");
  console.error(`    .stage.is-export :is(${[...grips].join(", ")}) { display: none; }\n`);
  process.exit(1);
}
console.log(`✓ ${grips.size} 个缩放把手都挡在成片之外了`);
