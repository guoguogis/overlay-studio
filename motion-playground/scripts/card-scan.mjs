/**
 * 扫卡片注册块 + 读豁免名单:check-ship / check-added / check-self-position / 发行卡策略共用。
 * 单独成文件,是因为发行版会剥掉 check-ship(发行闸门),但另外几项检查对用户还有用。
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const FX_DIR = path.join(ROOT, "src/effects");

/** 从 { 开始取出配平的整块原文(跳过字符串里的花括号) */
export function sliceBlock(src, braceAt) {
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

/** 扫出每张卡的 id + 有没有显式写 ship + 是不是自用限定 */
export function scanCards(fxDir = FX_DIR) {
  const out = [];
  (function walk(d) {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p);
      else if (/\.tsx?$/.test(e.name)) {
        const src = fs.readFileSync(p, "utf8");
        const re = /export const (\w+Def)\s*:\s*EffectDef<[^>]*>\s*=\s*\{/g;
        let m;
        while ((m = re.exec(src))) {
          const brace = src.indexOf("{", m.index + m[0].length - 1);
          const blk = sliceBlock(src, brace);
          const id = (blk.match(/\bid:\s*"([a-z0-9-]+)"/) || [])[1];
          if (!id) continue;
          out.push({
            id,
            def: m[1],
            block: blk,
            file: path.relative(ROOT, p),
            abs: p,
            ship: (blk.match(/\bship:\s*"(dev|paid)"/) || [])[1] ?? null,
            selfUseOnly: /\bselfUseOnly:\s*true/.test(blk),
            addedAt: (blk.match(/\baddedAt:\s*"([^"]*)"/) || [])[1] ?? null,
          });
        }
      }
    }
  })(fxDir);
  return out.sort((a, b) => a.id.localeCompare(b.id));
}

export const readLedger = (file) =>
  new Set(fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")).ids ?? [] : []);

export const SET_IMPORT=name=>new RegExp(`^import \\{ ${name} \\} from "(\\.[^"]+)";[^\\n]*\\n?`,'m');
export const stripComments=src=>src.replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g,'');
const namesIn=list=>list.split(',').map(name=>name.trim()).filter(Boolean);
/** 风格目录写成 effects: xxxSet.effects,卡名单在它自己的 index.ts。找不到就停,不当它没有。 */
export function styleSetOf(root,registry,name){
 const from=registry.match(SET_IMPORT(name))?.[1];
 if(!from)throw new Error(`发行注册表找不到风格目录的 import: ${name}`);
 const dir=path.join(root,from);
 const file=path.join(dir,'index.ts');
 if(!fs.existsSync(file))throw new Error(`风格目录没有入口: ${file}`);
 const source=fs.readFileSync(file,'utf8');
 const list=stripComments(source).match(/effects:\s*\[([^\]]*)\]/);
 if(!list)throw new Error(`风格目录入口里找不到卡名单: ${file}`);
 return {name,dir,file,source,names:namesIn(list[1])};
}
/** 注册表的分组和卡名,直接写的数组和 xxxSet.effects 两种写法都认。 */
export function registryGroups(root){
 const registry=stripComments(fs.readFileSync(path.join(root,'registry.ts'),'utf8'));
 return [...registry.matchAll(/(?:title:\s*"([^"]+)",\s*)?effects:\s*(?:\[([^\]]*)\]|(\w+)\.effects)/g)]
  .map(match=>({title:match[1],names:match[3]?styleSetOf(root,registry,match[3]).names:namesIn(match[2])}));
}
export function registryNames(root) {
  return registryGroups(root).flatMap(group => group.names);
}
