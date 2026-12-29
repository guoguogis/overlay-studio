#!/usr/bin/env node
/**
 * selfPosition 漏写检查
 *
 *   npm run check:self-position
 *
 * 卡自己用锚点定位(用了 NvRoot,或根节点挂了 hud-anchor)时,卡定义里必须写 selfPosition: true。
 * 漏写的话,编辑台和导出会再给它套一层左右槽(.slot,自带 left/right 120px 和 scale(--hud-scale)),
 * 落位算两次、「大小」滑杆乘两次 —— 画面上表现为位置偏了、缩放比别的卡猛。
 *
 * 历史:2026-10-25 审查查出 week-fill / bar-shift / growth-bars / logo-pop / attention-fanout 五张漏写。
 *
 * 建这道门时(2026-10-25)扫过全库:自带锚点的老卡全都写了,没有合法例外,所以不设豁免名单。
 * 以后真遇到「自带锚点但必须进槽」的卡,照 check-ship 的 grandfathered 做法加名单,别直接放宽规则。
 */
import fs from "node:fs";
import { scanCards } from "./card-scan.mjs";

/** 从 { 开始取出配平的整块原文(跳过字符串里的花括号) */
function sliceBlock(src, braceAt) {
  let depth = 0;
  let quote = null;
  for (let i = braceAt; i < src.length; i++) {
    const c = src[i];
    if (quote) {
      if (c === "\\") i++;
      else if (c === quote) quote = null;
      continue;
    }
    if (c === '"' || c === "'" || c === "`") quote = c;
    else if (c === "{") depth++;
    else if (c === "}" && --depth === 0) return src.slice(braceAt, i + 1);
  }
  return src.slice(braceAt);
}

/** 卡定义块里有没有 selfPosition: true */
function defHasSelfPosition(src, defName) {
  const m = new RegExp(`export const ${defName}\\s*:\\s*EffectDef<[^>]*>\\s*=\\s*\\{`).exec(src);
  if (!m) return false;
  const blk = sliceBlock(src, src.indexOf("{", m.index + m[0].length - 1));
  return /\bselfPosition:\s*true\b/.test(blk);
}

/** 组件自己锚定:用了 NvRoot,或 className 里写了 hud-anchor */
const selfAnchored = (src) => /<NvRoot\b/.test(src) || /className=[^>]*\bhud-anchor\b/.test(src);

let n = 0;
const bad = [];
for (const c of scanCards()) {
  const src = fs.readFileSync(c.abs, "utf8");
  if (!selfAnchored(src)) continue;
  n++;
  if (!defHasSelfPosition(src, c.def)) bad.push(c);
}

if (bad.length) {
  console.error(`\n✗ ${bad.length} 张卡自己带锚点(NvRoot / hud-anchor),却没写 selfPosition: true:`);
  for (const c of bad) console.error(`   ${c.id}  (${c.file})`);
  console.error(
    `\n不写的话编辑台和导出会再给它套一层左右槽,落位算两次、「大小」滑杆乘两次。` +
      `\n怎么修:在卡定义(export const xxxDef: EffectDef<…> = { … })里加一行 selfPosition: true,` +
      `\n  再截 position=left/center/right 三张图,确认位置和大小都对。`,
  );
  process.exit(1);
}
console.log(`✓ 自带锚点的 ${n} 张卡都写了 selfPosition`);
