/** 本地真实组件回归：全卡风格目标、渲染错误、样图。 */
import fs from "node:fs";
import path from "node:path";
import { launchBrowser } from "./measure-stage.mjs";
const targets = JSON.parse(fs.readFileSync(new URL("../src/effects/styles/targets.json", import.meta.url)));
const selectedStyle = process.argv.find(arg => arg.startsWith("--style="))?.slice(8);
const vertical = process.argv.includes("--vertical");
const out = path.resolve(process.env.STYLE_OUTPUT || `../新功能/风格模板/实际组件验证${vertical ? "/vertical" : ""}`);
fs.mkdirSync(out, { recursive: true });
const browser = await launchBrowser();
const page = await browser.newPage();
await page.setViewport({ width: 1600, height: 1180, deviceScaleFactor: 1 });
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
try {
  await page.goto(`http://localhost:5177/?style-gallery=1${vertical ? "&ratio=v" : ""}${selectedStyle ? `&style=${encodeURIComponent(selectedStyle)}` : ""}`, { waitUntil: "networkidle0" });
  await page.waitForSelector('[data-fx-kind="section-head"]');
  await page.evaluate(() => document.fonts.ready);
  await new Promise((r) => setTimeout(r, 1400));
  await page.screenshot({ path: path.join(out, "11套-章节标题.png"), fullPage: true });
  const only = process.argv.find((arg) => arg.startsWith("--effect="))?.slice(9);
  const selected = only?.split(",");
  if (selected?.some(id => !targets[id])) throw new Error(`Unknown effect in: ${only}`);
  const ids = selected ?? ( process.argv.includes("--all") ? Object.keys(targets) : ["section-head","rank-bars","quote-cite","info-board","paper-placeholder"].filter((id) => targets[id]));
  const results = [];
  for (const id of ids) {
    await page.select('select[aria-label="动效"]', id);
    await page.$eval('input[aria-label="定位到秒"]', (el, value) => { el.dataset.sampleTime=value; }, id === 'confetti-pop' ? '2' : '6');
    await page.focus('input[aria-label="定位到秒"]');
    await page.$eval('input[aria-label="定位到秒"]', (el) => { const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; setter.call(el, el.dataset.sampleTime || '6'); el.dispatchEvent(new Event('input', { bubbles:true })); });
    await new Promise((r) => setTimeout(r, 750));
    const data = await page.evaluate(({ id, target }) => Array.from(document.querySelectorAll('.style-gallery-preview .stage')).map((stage) => {
      const root = stage.querySelector(`[data-fx-kind="${id}"]`);
      const nodes = root ? [...root.querySelectorAll(target.selector)] : [];
      const lowContrast = [];
      const rgb = (s) => { const c=(s.match(/[\d.]+/g)||[]).map(Number); if(s.startsWith("color(srgb")) for(let i=0;i<3;i++)c[i]*=255; return c; };
      const lum = (c) => c.slice(0,3).map(v => { v/=255; return v<=.04045?v/12.92:((v+.055)/1.055)**2.4; }).reduce((v,x,i)=>v+x*[.2126,.7152,.0722][i],0);
      for (const surface of nodes) for (const el of [surface,...surface.querySelectorAll('*')]) {
        const ownText=[...el.childNodes].filter(n=>n.nodeType===3).map(n=>n.textContent.trim()).join('');
        if(!ownText || el.tagName==='svg' || !el.getBoundingClientRect().width) continue;
        let a=el, visible=true, bg;
        while(a && a!==stage) { const cs=getComputedStyle(a); if(Number(cs.opacity)<.25 || cs.visibility==='hidden') {visible=false;break;} const c=rgb(cs.backgroundColor); if(!bg && c.length && (c.length===3 || c[3]>.95))bg=c; a=a.parentElement; }
        const fg=rgb(getComputedStyle(el).color);
        if(!visible || !bg || !fg.length)continue;
        const l1=lum(fg),l2=lum(bg), contrast=(Math.max(l1,l2)+.05)/(Math.min(l1,l2)+.05);
        if(contrast<2.5)lowContrast.push({text:ownText.slice(0,38),class:el.getAttribute('class'),contrast:Math.round(contrast*100)/100});
      }
      return { lowContrast, style: stage.dataset.style || "HUD", roots: root ? 1 : 0, targets: nodes.length, ink: getComputedStyle(stage).getPropertyValue('--hud-ink').trim(), surfaces: nodes.slice(0,2).map((el) => { const s = getComputedStyle(el); const b = el.getBoundingClientRect(); return { bg:s.backgroundColor,radius:s.borderRadius,shadow:s.boxShadow,width:Math.round(b.width),height:Math.round(b.height) }; }) };
    }), { id, target: targets[id] });
    results.push({ id, stages: data });
    if (["rank-bars","quote-cite","info-board"].includes(id)) await page.screenshot({ path:path.join(out, `11套-${id}.png`),fullPage:true });
    if (results.length % 20 === 0) console.log(`Checked ${results.length}/${ids.length}`);
  }
  fs.writeFileSync(path.join(out,"render-coverage.json"), JSON.stringify({ results, errors },null,2));
  const missing = results.filter((r) => r.stages.some((s) => !s.roots || (!s.targets && targets[r.id].mode !== "camera")));
  const contrastWarnings = results.filter(r => r.stages.some(s => s.style !== "HUD" && s.lowContrast.length)).map(r => ({ id:r.id, examples:r.stages.filter(s=>s.style!=="HUD"&&s.lowContrast.length).map(s=>({style:s.style,items:s.lowContrast.slice(0,3)})) }));
  fs.writeFileSync(path.join(out,"contrast-warnings.json"),JSON.stringify(contrastWarnings,null,2));
  console.log(JSON.stringify({ checked:results.length, contrastWarnings:contrastWarnings.map(r=>r.id), missing:missing.map((r)=>r.id), errors, out },null,2));
  if (missing.length || errors.length) process.exitCode=1;
} finally { await browser.close(); }
