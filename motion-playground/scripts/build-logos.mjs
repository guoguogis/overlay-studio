/**
 * 素材库:品牌 logo 生成器(simple-icons → public/logos/*.svg)
 * 用法:node scripts/build-logos.mjs
 * 加新 logo:往 SLUGS 里加一个 simple-icons 的 slug,重跑即可。
 * 深色品牌色(黑底上看不清)自动改成白色描画。
 */
import * as icons from "simple-icons";
import { mkdirSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

// slug: simple-icons 的图标名(https://simpleicons.org 可查)
const SLUGS = [
  // AI 模型/公司(openai/microsoft/amazon/slack/vscode 被商标方从图标集下架,要用需手动落库)
  "anthropic", "claude", "claudecode", "googlegemini", "deepseek", "meta", "mistralai",
  "huggingface", "ollama", "perplexity", "qwen",
  // 大厂/平台
  "google", "apple", "nvidia", "tesla", "alibabadotcom",
  // 国内应用
  "wechat", "qq", "alipay", "bilibili", "xiaohongshu", "tiktok", "douban", "baidu", "meituan",
  // 开发/工具
  "github", "vercel", "figma", "notion", "obsidian", "discord", "telegram",
  "x", "youtube", "chromewebstore",
];

// 相对亮度:太暗的品牌色(苹果黑/X黑)在暗片上看不见 → 换白
function luminance(hex) {
  const n = parseInt(hex, 16);
  const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
}

const outDir = join(dirname(fileURLToPath(import.meta.url)), "..", "public", "logos");
mkdirSync(outDir, { recursive: true });

let ok = 0;
const missing = [];
for (const slug of SLUGS) {
  const key = "si" + slug.charAt(0).toUpperCase() + slug.slice(1);
  const icon = icons[key];
  if (!icon) {
    missing.push(slug);
    continue;
  }
  const fill = luminance(icon.hex) < 0.22 ? "#ffffff" : `#${icon.hex}`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="${fill}"><path d="${icon.path}"/></svg>\n`;
  writeFileSync(join(outDir, `${slug}.svg`), svg);
  ok++;
}
console.log(`写入 ${ok} 个 logo → public/logos/`);
if (missing.length) console.log("simple-icons 里没有(需手动找图):", missing.join(", "));
