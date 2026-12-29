#!/usr/bin/env npx tsx
/**
 * 卡表自检:SKILL.md 卡表「关键 params」写的每个参数,这张卡必须真的有。
 * AI 只看这张表填参数,表里写错名字,填进去的内容一声不响就丢了(2026-11 盲测:top/bottom、word、btn 都是这样)。
 * 对照的是运行时的 controls 和 defaults,新卡、所有风格都自动覆盖。
 *
 *   npm run check:card-table
 *
 * 老 HUD 卡的历史差异在 card-table-grandfathered.json,只许减不许加。
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { EFFECTS } from "../src/effects/registry";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SKILL = path.resolve(ROOT, "../.claude/skills/overlay-fx-generator/SKILL.md");
const OLD = path.join(ROOT, "scripts/card-table-grandfathered.json");
const md = fs.readFileSync(SKILL, "utf8");
const region = md.slice(md.indexOf("<!-- CARDS:AUTO-BEGIN"), md.indexOf("<!-- CARDS:AUTO-END -->"));

/** 取括号外的 `key`:括号里的是说明和取值,不是参数名 */
function topKeys(cell: string) {
  const keys: string[] = [];
  let depth = 0;
  for (let i = 0; i < cell.length; i++) {
    const c = cell[i];
    if (c === "(" || c === "(") depth++;
    else if (c === ")" || c === ")") depth = Math.max(0, depth - 1);
    else if (c === "`" && depth === 0) {
      const end = cell.indexOf("`", i + 1);
      if (end < 0) break;
      const word = cell.slice(i + 1, end);
      if (/^[a-zA-Z_]\w*$/.test(word)) keys.push(word);
      i = end;
    }
  }
  return keys;
}

const byId = new Map(EFFECTS.map((e) => [e.id, e]));
const wrong: string[] = [];
for (const line of region.split("\n")) {
  const m = line.match(/^\| `([a-z0-9-]+)` \|/);
  if (!m) continue;
  const def = byId.get(m[1]);
  if (!def) continue; // 下架卡在禁用区
  const cells = line.split(/(?<!\\)\|/);
  // 参数列可能含未转义的 |，从参数列起取到行尾。
  const hasV = /^\s*(still|half|full)\b/.test(cells[2] ?? "");
  const params = cells.slice(hasV ? 5 : 4).join("|");
  const known = new Set([...def.controls.map((c) => c.key), ...Object.keys(def.defaults as object)]);
  for (const k of topKeys(params)) if (!known.has(k)) wrong.push(`${m[1]}.${k}`);
}

const old = new Set<string>(fs.existsSync(OLD) ? JSON.parse(fs.readFileSync(OLD, "utf8")) : []);
if (process.argv.includes("--baseline")) {
  fs.writeFileSync(OLD, `${JSON.stringify(wrong.filter((w) => !/^(scrap|zy|pro|lin)-/.test(w)).sort(), null, 1)}\n`);
  console.log(`已记录 ${wrong.length} 条老卡差异`);
  process.exit(0);
}
const fresh = wrong.filter((w) => !old.has(w));
if (fresh.length) {
  console.error(`✗ 卡表写了卡上没有的参数(${fresh.length} 处),改源码 label 后跑 sync:cards,或改人工行:\n  ${fresh.join("\n  ")}`);
  process.exit(1);
}
console.log(`✓ 卡表参数都对得上${old.size ? `(老卡历史差异 ${wrong.length} 处,见 card-table-grandfathered.json)` : ""}`);
