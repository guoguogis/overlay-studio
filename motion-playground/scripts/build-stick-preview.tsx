/**
 * 火柴人姿势库预览 · 从代码生成,不手写
 *
 *   npm run preview:stick        生成 docs/火柴人姿势库.html
 *
 * 动作和道具都是从 stickPoses.ts / stickProps.tsx 直接读的 ——
 * 加了新动作或新道具,重跑一次就出现在页面上,不会跟代码走散。
 * 道具用 react-dom/server 渲染成静态 SVG,姿势数据内联给页面自己插值(循环动作会动)。
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { renderToStaticMarkup } from "react-dom/server";
import { ACT_SAYS, ACT_ZH, BONES, POSES, type Pose } from "../src/effects/hud/stickPoses";
import { PROPS, propXY } from "../src/effects/hud/stickProps";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT = path.join(ROOT, "docs/火柴人姿势库.html");

/** 每个道具配一个合适的姿势,看起来才像那么回事 */
const PROP_POSE: Record<string, string> = {
  camera: "shoot", chair: "sit", box: "carry", rock: "pushA",
  laptop: "sit", coffee: "stand", book: "stand", mic: "raise",
  paper: "stand", bulb: "scratchA", money: "stand", clock: "facepalm",
  trophy: "cheerA", bag: "walkA", phone: "stand", cone: "sit",
};
const ANCHOR_ZH: Record<string, string> = {
  hand: "手上", hands: "双手中间", head: "头顶", ground: "地面",
};

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const bones = (p: Pose) =>
  `<circle cx="${p.head[0]}" cy="${p.head[1]}" r="16"/>` +
  BONES.map(([a, b]) => `<line x1="${p[a][0]}" y1="${p[a][1]}" x2="${p[b][0]}" y2="${p[b][1]}"/>`).join("");

/* ── 道具卡:服务端把 draw() 渲染成静态 SVG ── */
const propCards = Object.entries(PROPS).map(([key, d]) => {
  const pose = POSES[PROP_POSE[key] ?? "stand"] ?? POSES.stand;
  const [x, y] = d.anchor === "ground" ? [0, 0] : propXY(d.anchor, pose);
  const svg = renderToStaticMarkup(d.draw(x, y));
  // 坐姿在卡片里总是带椅子(椅子跟姿势绑定,不占道具槽),示意图要一致
  const seat =
    (PROP_POSE[key] ?? "").startsWith("sit") && key !== "chair"
      ? renderToStaticMarkup(PROPS.chair.draw(0, 0))
      : "";
  const man = `<g stroke="var(--line)" stroke-width="7" stroke-linecap="round" fill="none">${bones(pose)}</g>`;
  return `<div class="cell">
    <svg viewBox="58 8 184 218">
      <line x1="66" y1="212" x2="234" y2="212" stroke="var(--border)" stroke-width="3" stroke-linecap="round"/>
      ${seat}${d.behind ? svg + man : man + svg}
    </svg>
    <div class="nm">${esc(d.zh)}</div>
    <div class="key">${key} · ${ANCHOR_ZH[d.anchor] ?? d.anchor}</div>
    <div class="say">${esc(d.says)}</div>
  </div>`;
}).join("\n");

/* ── 动作卡:骨架交给页面自己插值,循环动作会动 ── */
const actKeys: string[] = [];
const seen = new Set<string>();
for (const k of Object.keys(POSES)) {
  const base = k.replace(/[AB]$/, "");
  if (!seen.has(base)) { seen.add(base); actKeys.push(base); }
}
const actCards = actKeys.map((k) => {
  const loop = !!(POSES[k + "A"] && POSES[k + "B"]);
  return `<div class="cell${loop ? " isloop" : ""}" data-act="${k}">
    <svg viewBox="58 8 184 218">
      <line x1="66" y1="212" x2="234" y2="212" stroke="var(--border)" stroke-width="3" stroke-linecap="round"/>
      <g class="mn" stroke="var(--line)" stroke-width="7" stroke-linecap="round" fill="none">
        <circle r="16"/>${BONES.map(() => "<line/>").join("")}
      </g>
    </svg>
    <div class="nm">${loop ? '<span class="loopdot"></span>' : ""}${esc(ACT_ZH[k] ?? k)}</div>
    <div class="key">${k}</div>
    <div class="say">${esc(ACT_SAYS[k] ?? "")}</div>
  </div>`;
}).join("\n");

const html = `<meta charset="utf-8">
<title>火柴人姿势库</title>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500&display=swap">
<style>
:root{--bg:#eceef1;--surface:#fff;--ink:#15181d;--muted:#666d78;--line:#1b1e24;
  --border:#d3d7dd;--accent:#b8551f;--accent-soft:#f0e0d6}
@media (prefers-color-scheme:dark){:root{--bg:#101114;--surface:#191b1f;--ink:#e9eaec;
  --muted:#8b919b;--line:#e9eaec;--border:#2a2d33;--accent:#e07a41;--accent-soft:#33231a}}
/* 道具画的时候用的是编辑台那套变量,这页得把它们映射过来,否则描边解析不出来 = 整个道具看不见 */
:root{--hud-ink:var(--line);--hud-acc:var(--accent);--hud-node:var(--surface);--hud-faint:var(--border)}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--ink);padding:32px 24px 64px;
  font:15px/1.6 system-ui,-apple-system,"PingFang SC",sans-serif}
.wrap{max-width:1080px;margin:0 auto;display:flex;flex-direction:column;gap:26px}
h1{font-size:22px;font-weight:600;margin:0}
h2{font-size:13px;font-weight:500;margin:0;font-family:"IBM Plex Mono",ui-monospace,monospace;
  text-transform:uppercase;letter-spacing:.09em;color:var(--muted)}
.lede{margin:6px 0 0;color:var(--muted);max-width:64ch}
.lede em{color:var(--ink);font-style:normal;font-weight:500}
.head{display:flex;align-items:baseline;gap:10px;padding-bottom:3px;border-bottom:1px solid var(--border)}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(158px,1fr));gap:8px}
.cell{background:var(--surface);border:1px solid var(--border);border-radius:8px;padding:6px 6px 8px;text-align:center}
.cell.isloop{border-color:color-mix(in srgb,var(--accent) 45%,var(--border))}
.cell svg{display:block;width:100%;height:auto}
.nm{font-size:13.5px;display:flex;align-items:center;justify-content:center;gap:5px}
.key{font-family:"IBM Plex Mono",ui-monospace,monospace;font-size:10.5px;color:var(--muted);opacity:.75}
.say{font-size:11px;color:var(--muted);margin-top:3px;line-height:1.3;min-height:2.6em}
.loopdot{width:5px;height:5px;border-radius:50%;background:var(--accent);display:inline-block}
.note{font-size:12.5px;color:var(--muted);font-family:"IBM Plex Mono",ui-monospace,monospace}
</style>
<div class="wrap">
  <header>
    <h1>火柴人姿势库</h1>
    <p class="lede">这页是 <code>stick-fall</code> 能演的全部内容,由代码直接生成 ——
    加了新动作或新道具,重跑 <code>npm run preview:stick</code> 就出现在这。<br>
    灰字是<em>口播说法</em>:生成动效时靠它匹配你的原话。说法对不上的,再像也用不出来。</p>
  </header>
  <section style="display:flex;flex-direction:column;gap:10px">
    <div class="head"><h2>动作</h2><span class="note">${actKeys.length} 个 · 橙点是循环动作,会自己来回演</span></div>
    <div class="grid">${actCards}</div>
  </section>
  <section style="display:flex;flex-direction:column;gap:10px">
    <div class="head"><h2>道具</h2><span class="note">${Object.keys(PROPS).length} 个 · 挂点自动,配的姿势只是示意</span></div>
    <div class="grid">${propCards}</div>
  </section>
</div>
<script>
const POSES=${JSON.stringify(POSES)};
const BONES=${JSON.stringify(BONES)};
const J=["head","neck","hip","elL","haL","elR","haR","knL","ftL","knR","ftR"];
const lerp=(a,b,t)=>{const o={};for(const j of J)o[j]=[a[j][0]+(b[j][0]-a[j][0])*t,a[j][1]+(b[j][1]-a[j][1])*t];return o};
const cells=[...document.querySelectorAll(".cell[data-act]")].map(el=>{
  const k=el.dataset.act,a=POSES[k+"A"],b=POSES[k+"B"];
  return {g:el.querySelector(".mn"),frames:a&&b?[a,b]:[POSES[k]]};
});
let last=0,clock=0;
function frame(now){
  clock+=Math.max(0,Math.min(64,now-last||16));last=now;
  cells.forEach(({g,frames},i)=>{
    const p=frames.length>1?lerp(frames[0],frames[1],(Math.sin(clock/330+i*0.7)+1)/2):frames[0];
    const kids=g.children;
    kids[0].setAttribute("cx",p.head[0]);kids[0].setAttribute("cy",p.head[1]);
    BONES.forEach(([x,y],n)=>{const l=kids[n+1];
      l.setAttribute("x1",p[x][0]);l.setAttribute("y1",p[x][1]);
      l.setAttribute("x2",p[y][0]);l.setAttribute("y2",p[y][1]);});
  });
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
</script>`;

fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, html);
console.log(`✓ 火柴人姿势库已生成:${path.relative(ROOT, OUT)}(${actKeys.length} 个动作 / ${Object.keys(PROPS).length} 个道具)`);
