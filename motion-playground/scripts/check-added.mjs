#!/usr/bin/env node
/**
 * 加入日期必填检查 · 侧栏「最近新增」的数据来源
 *
 *   npm run check:added              检查(收工/构建前跑)
 *   npm run check:added -- --accept  把当前没写的老卡一次性登记成豁免
 *
 * 「最近新增」按 def.addedAt 自动列出最近 30 天的卡,过期自动移出,不用手动换名单。
 * 前提是每张新卡都写了日期 —— 漏写的卡永远不会出现在「最近新增」里,而且没人会发现。
 *
 * 规则:新卡必须写 addedAt(YYYY-MM-DD,写注册那天),老卡进豁免名单不返工 ——
 * 和 check:ship 一个套路,只堵新债,不翻旧账。
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { scanCards, readLedger } from "./card-scan.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const LEDGER = path.join(ROOT, "scripts/added-grandfathered.json");
const ACCEPT = process.argv.includes("--accept");

const cards = scanCards();
const exempt = readLedger(LEDGER);
const today = new Date().toISOString().slice(0, 10);
const validDate = (d) => /^\d{4}-\d{2}-\d{2}$/.test(d) && Number.isFinite(Date.parse(d)) && d <= today;

if (ACCEPT) {
  const ids = cards.filter((c) => !c.addedAt).map((c) => c.id);
  fs.writeFileSync(
    LEDGER,
    JSON.stringify({ _: "没写 addedAt 的老卡,豁免不返工(不会出现在「最近新增」)。新卡必须写,不许往这加。补上后跑 --accept 会自动划掉。", ids }, null, 2) + "\n",
  );
  console.log(`✓ 已登记 ${ids.length} 张老卡豁免`);
  process.exit(0);
}

const missing = cards.filter((c) => !c.addedAt && !exempt.has(c.id));
const bad = cards.filter((c) => c.addedAt && !validDate(c.addedAt));
const paidOff = cards.filter((c) => c.addedAt && exempt.has(c.id));

if (paidOff.length)
  console.log(`· ${paidOff.length} 张豁免老卡已经补上 addedAt —— 跑 npm run check:added -- --accept 把它们从名单划掉`);

if (missing.length || bad.length) {
  if (missing.length) {
    console.error(`\n✗ ${missing.length} 张卡没写加入日期 addedAt:`);
    for (const c of missing) console.error(`   ${c.id}  (${c.file})`);
  }
  if (bad.length) {
    console.error(`\n✗ ${bad.length} 张卡的 addedAt 格式不对或写成了未来的日期:`);
    for (const c of bad) console.error(`   ${c.id}  "${c.addedAt}"  (${c.file})`);
  }
  console.error(`\n在卡的 def 里加一行 addedAt: "${today}"(写注册那天),侧栏「最近新增」靠它自动列出这张卡。\n`);
  process.exit(1);
}

console.log(
  `✓ ${cards.length} 张卡的加入日期都有交代` + (exempt.size ? `(其中 ${exempt.size} 张是豁免的老卡)` : ""),
);
