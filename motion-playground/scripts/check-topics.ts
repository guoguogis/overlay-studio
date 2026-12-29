#!/usr/bin/env npx tsx
/**
 * 效果库归类自检:每张卡都必须能从某个内容大类里找到(见 src/effects/topics.ts)。
 *
 *   npm run check:topics
 *
 * 新卡报「没有内容大类」时,三选一:放进 registry 的用途组 / 写 fn / 在 STYLE_CARD_GROUP 里加一行。
 */
import fs from "node:fs";
import { EFFECTS } from "../src/effects/registry";
import { autoUsageOf, indexOf } from "../src/effects/libraryIndex";
import { ALSO_TOPICS, STYLE_CARD_GROUP, TOPICS } from "../src/effects/topics";

const ids = new Set(EFFECTS.map((e) => e.id));
// 发行版裁掉了自用卡,手工表里那几行在那边本来就找不到;只在 dev(有 check-ship 的地方)查「表里写了卡库没有」
const isDev = fs.existsSync(new URL("./check-ship.mjs", import.meta.url));
const problems: string[] = [];

for (const e of EFFECTS) {
  if (!indexOf(e).topic) problems.push(`${e.id}:没有内容大类(不在用途组、没写 fn、手工表里也没有)`);
}
const byId = new Map(EFFECTS.map((e) => [e.id, e]));
for (const id of Object.keys(STYLE_CARD_GROUP)) {
  if (!ids.has(id)) { if (isDev) problems.push(`STYLE_CARD_GROUP 里的 ${id} 卡库里没有了,删掉这行`); }
  else if (autoUsageOf(byId.get(id)!)) problems.push(`STYLE_CARD_GROUP 里的 ${id} 已经能自动归类(在用途组或有 fn),删掉这行`);
}
for (const [id, also] of Object.entries(ALSO_TOPICS)) {
  if (!ids.has(id)) { if (isDev) problems.push(`ALSO_TOPICS 里的 ${id} 卡库里没有了,删掉这行`); }
  else if (also.includes(indexOf(byId.get(id)!).topic!)) problems.push(`ALSO_TOPICS 里的 ${id} 「也能讲」写成了它自己的主类`);
}

if (problems.length) {
  console.error(`✗ 效果库归类有 ${problems.length} 处问题:\n  ${problems.join("\n  ")}`);
  process.exit(1);
}
const counts = TOPICS.map((t) => `${t.name} ${EFFECTS.filter((e) => indexOf(e).topic === t.name).length}`).join(" · ");
console.log(`✓ ${EFFECTS.length} 张卡全部有内容大类:${counts}`);
