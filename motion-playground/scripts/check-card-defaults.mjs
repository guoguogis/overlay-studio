#!/usr/bin/env node
/**
 * 卡片默认文案过审检查 · 防止「为某一期文案写死的内容」跟着卡片进仓库
 *
 *   npm run check:defaults            检查(收工/构建前跑)
 *   npm run check:defaults -- --accept  人工确认后登记
 *
 * 拦两类问题:
 *  1. 硬拦:默认值里出现个人标识 / 他人署名 / 具体日期期号 —— 直接不通过
 *  2. 软拦:新卡没过审、或老卡默认值被改动 —— 要求人眼看一遍再 --accept
 *
 * 为什么要人眼过一遍:「这段文案是通用示例还是那一期的内容」机器判断不了,
 * 但「有没有人看过」机器管得住。新卡漏审会在这里被卡住,不会溜进发行版。
 */
import { scanCards, registryNames } from "./card-scan.mjs";
import { BANNED, readDefaults, defaultHash as hash } from "./card-defaults.mjs";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const FX_DIR = path.join(ROOT, "src/effects");
const LEDGER = path.join(ROOT, "scripts/defaults-reviewed.json");
const ACCEPT = process.argv.includes("--accept");

const definitions = scanCards(FX_DIR);
const scanned = new Set(definitions.map(card => card.def));
const missing = registryNames(FX_DIR).filter(name => !scanned.has(name));
if (missing.length) throw new Error("注册表中的卡未被默认值扫描识别：" + missing.join(", "));
const cards = definitions.map(card => ({ id: card.id, file: card.file.split(path.sep).join("/"), text: readDefaults(card) }));
const ledger = fs.existsSync(LEDGER) ? JSON.parse(fs.readFileSync(LEDGER, "utf8")) : {};
const banned = [];
const unreviewed = [];
const changed = [];

for (const c of cards) {
  for (const [re, why] of BANNED) {
    const hit = c.text.match(re);
    if (hit) banned.push({ ...c, why, hit: hit[0] });
  }
  const h = hash(c.text);
  if (!ledger[c.id]) unreviewed.push({ ...c, h });
  else if (ledger[c.id].hash !== h) changed.push({ ...c, h });
}

if (ACCEPT) {
  if (banned.length) {
    console.error("✗ 有硬问题没解决,不能登记:");
    for (const b of banned) console.error(`   ${b.id}(${b.file}) — ${b.why}:「${b.hit}」`);
    process.exit(1);
  }
  const next = {};
  for (const c of cards) next[c.id] = { hash: hash(c.text), file: c.file };
  fs.writeFileSync(LEDGER, JSON.stringify(next, null, 2) + "\n");
  const n = unreviewed.length + changed.length;
  console.log(`✓ 已登记 ${cards.length} 张卡的默认文案${n ? `(其中 ${n} 张是新的或有改动)` : ""}`);
  process.exit(0);
}

let bad = false;

if (banned.length) {
  bad = true;
  console.error(`\n✗ ${banned.length} 处个人内容 / 署名 / 期号,必须改掉:`);
  for (const b of banned) console.error(`   ${b.id}(${b.file}) — ${b.why}:「${b.hit}」`);
}

const pending = [...unreviewed.map((c) => ({ ...c, tag: "新卡,没过审" })),
                 ...changed.map((c) => ({ ...c, tag: "默认值改过,要重新过审" }))];
if (pending.length) {
  bad = true;
  console.error(`\n✗ ${pending.length} 张卡等着人眼过一遍默认文案:`);
  for (const c of pending) {
    console.error(`\n── ${c.id} (${c.tag}) · ${c.file}`);
    console.error(c.text.split("\n").map((l) => "   " + l).join("\n"));
  }
  console.error(
    "\n看的是一件事:这些默认值是「谁都能看懂怎么填」的通用示例,\n" +
    "还是某一期口播里的具体内容?后者要改成通用示例。\n" +
    "确认没问题后运行:  npm run check:defaults -- --accept\n"
  );
}

if (!bad) console.log(`✓ ${cards.length} 张卡的默认文案都过审了,没有个人内容`);
process.exit(bad ? 1 : 0);
