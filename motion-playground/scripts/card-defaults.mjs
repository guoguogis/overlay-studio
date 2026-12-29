import fs from "node:fs";
import crypto from "node:crypto";
import { sliceBlock } from "./card-scan.mjs";

/** 卡片默认值里不该出现的东西 —— 命中即不通过。
 *
 *  默认只拦「某一期专属」的痕迹(年月、期号)。**把你自己的账号名、常引用的人名
 *  加到下面**,就能拦住「为某一期写的文案不小心留在了默认值里」这类事:
 *
 *    [/你的账号名/, "个人账号名"],
 *
 *  为什么要拦:卡片的默认值是新用户第一眼看到的示例,该是「谁都看得懂怎么填」的
 *  通用样子,不是某一期口播的具体内容。 */
export const BANNED = [
  [/\b20\d{2}[-年.]\s?\d{1,2}[-月]/, "具体年月(像是某一期的内容)"],
  [/第\s?\d+\s?期/, "期号"],
];

/** 只看当前卡定义。简写 defaults 对应同一源文件中声明的对象。 */
export function readDefaults(card) {
  const inline = /\bdefaults\s*:\s*\{/.exec(card.block);
  if (inline) return sliceBlock(card.block, card.block.indexOf("{", inline.index));
  if (/(?:^|[,\n])\s*defaults\s*[,}]/.test(card.block)) {
    const src = fs.readFileSync(card.abs, "utf8");
    const matches = [...src.matchAll(/\bconst\s+defaults\s*(?::[^=;]+)?=\s*\{/g)];
    if (matches.length === 1)
      return sliceBlock(src, src.indexOf("{", matches[0].index + matches[0][0].length - 1));
  }
  throw new Error(`无法定位 ${card.id} 的默认值：${card.file}`);
}

const norm = (s) => s.replace(/\s+/g, " ").trim();
export const defaultHash = (s) => crypto.createHash("sha256").update(norm(s)).digest("hex").slice(0, 12);
