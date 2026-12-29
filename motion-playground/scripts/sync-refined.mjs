#!/usr/bin/env node
/**
 * 精修版卡名单:源码里有新动效分支(调用 useEmph())的卡 → src/effects/refinedIds.ts
 *
 *   node scripts/sync-refined.mjs           写入
 *   node scripts/sync-refined.mjs --check   只检查,名单和源码对不上就非 0 退出
 *
 * 效果库「我的 → ✦ 精修版」按这份名单筛卡。新移植的卡只要接上 useEmph(),跑一次 sync:cards 就自动进名单。
 * 原卡本身就是精修品质、不另做新动效的,在卡文件里写一行 `// @refined-classic` 也进名单。
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const FX = path.join(ROOT, "src/effects");
const OUT = path.join(FX, "refinedIds.ts");
const check = process.argv.includes("--check");

const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) =>
  e.isDirectory() ? walk(path.join(d, e.name)) : e.name.endsWith(".tsx") ? [path.join(d, e.name)] : []);
const ids = [];
for (const f of walk(FX)) {
  const s = fs.readFileSync(f, "utf8");
  if (!s.includes("useEmph()") && !s.includes("// @refined-classic")) continue;
  const m = s.match(/^ {2}id: "([a-z0-9-]+)"/m);
  if (m) ids.push(m[1]);
}
ids.sort();
const body = `// 由 scripts/sync-refined.mjs 生成,别手改。精修版 = 有新动效分支(醒目开垫底板 / 精修·无底板时走)的卡。\nexport const REFINED_IDS: ReadonlySet<string> = new Set([\n${ids.map((i) => `  "${i}",`).join("\n")}\n]);\n`;
const cur = fs.existsSync(OUT) ? fs.readFileSync(OUT, "utf8") : "";
if (check) {
  if (cur !== body) { console.error("✗ 精修版名单和源码不一致,请跑 npm run sync:cards"); process.exit(1); }
  console.log(`✓ 精修版名单一致:${ids.length} 张`);
} else {
  fs.writeFileSync(OUT, body);
  console.log(`✓ 精修版名单:${ids.length} 张`);
}
