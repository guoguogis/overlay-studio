import { useEffect, useState } from "react";
import { EFFECTS } from "../registry";
import { MotionStyleContext } from "./context";
import { motionStyleVars } from "./catalog";
import { StageRatioContext } from "../../stage";
import "../../App.css";
import "../hud/hud.css";
import "./motionStyles.css";
import "./gallery.css";

/** 同一画面中的标题、标签、实体、公式、警告，用实际组件与时间轴复核。 */
export function PaperScene() {
  const cases = {
    original: {label:"截图中的组合",rows:"chip|完整的标准文档|doc\nicons|brain 这个模型,brain 另一个模型|都没关系\nformula|refresh|执行的手 = 随时可换\nstat|PRICE UP|哪天涨价 · 不给用|warn"},
    text: {label:"标题 / 引用 / 术语",rows:"head|先看事实|再作判断|EVIDENCE\nquote|*好的问题*，比仓促的答案更重要。|林老师\nterm|MENTAL MODEL|思维模型|用一种结构理解关系\nnote|SOURCE · 研究笔记"},
    numbers: {label:"数值 / 比例 / 趋势",rows:"kv|完成数量|128|本周\ncount||128|次\nbar|完成率|72|72%\nring|占比|48|48%\ndots|样本|20|12\nspark|趋势|up|持续增长\nmult|效率|3倍|×3"},
    comparison: {label:"比较 / 变化 / 时间线",rows:"vs|72|28|两种方法\ncompare|方法一 72|方法二 28|完成率\nshift|流程|手动|自动\nstrike|更换模型|先写标准\nline|观察 ✓ 事实;判断 ✓ 关系;执行 ✗ 待办"},
    evidence: {label:"人物 / 图像证据",rows:"ent||林老师|研究者\nimg|/logos/openai.svg|图像保留原内容\nicons|brain 模型,doc 文档|证据与工具"},
    conclusion: {label:"标签 / 清单 / 结论",rows:"tag|核心结论\ncheck|检查事实\npill|标准化|可替换\nstamp|结论成立|VERIFIED\nseal|开始执行|NEXT STEP\nimg||证据图片位置"},
  };
  const [caseId,setCaseId]=useState<keyof typeof cases>("original");
  const [style,setStyle]=useState("paper");
  const [time,setTime]=useState(0);
  const [playing,setPlaying]=useState(true);
  const [token,setToken]=useState(0);
  const [video,setVideo]=useState("");
  useEffect(()=>()=>{if(video)URL.revokeObjectURL(video)},[video]);
  useEffect(()=>{
    if(!playing)return;
    let raf=0;const start=performance.now();
    const tick=()=>{const t=Math.min(10,(performance.now()-start)/1000);(window as any).__fxExportMs=t*1000;setTime(t);if(t<10)raf=requestAnimationFrame(tick);else setPlaying(false)};
    raf=requestAnimationFrame(tick);return()=>cancelAnimationFrame(raf);
  },[playing,token]);
  const flowStudy = new URLSearchParams(location.search).has("flow");
  const cards: {kind:string;params:Record<string,string|number>}[]=[
    {kind:"section-head",params:{en:"SWAPPABLE HANDS",zh:"写成*标准*，手才能换",sub:"",offsetY:0}},
    {kind:"info-board",params:{bg:"none",density:"loose",position:"left",offsetY:80,rows:cases[caseId].rows,times:cases[caseId].rows.split("\n").map((_,i)=>String(1+i)).join("|"),rowFx:"lit"}},
  ];
  if (flowStudy) {
    cards[0] = {kind:"section-head",params:{en:"QUESTION 01",zh:"这件事*我懂不懂*",sub:"",offsetY:0}};
    cards[1] = {kind:"clip-flow",params:{mode:new URLSearchParams(location.search).get("flow") || "conveyor",items:"📄 任务|🎞️ 素材|🧩 步骤|🎯 标准",label:"执行实习生",inLabel:"给它",outLabel:"照做",periodSec:1.6,accent:"orange",position:"left",offsetY:80}};
  }
  return <main className="style-gallery"><header><div><small>纸感拼贴 / 整段适配检查</small><h1>同一画面，所有元素一起换</h1><p>标签、图标、等式和警告来自真实信息板，保留逐行出现的时间。</p></div>
    <label>风格<select value={style} onChange={e=>setStyle(e.target.value)}><option value="paper">纸感拼贴</option><option value="">原始 HUD 对照</option></select></label>
    <label>内容组合<select aria-label="内容组合" value={caseId} onChange={e=>setCaseId(e.target.value as keyof typeof cases)}>{Object.entries(cases).map(([id,c])=><option key={id} value={id}>{c.label}</option>)}</select></label>
    <label>背景视频<input type="file" accept="video/*" onChange={e=>{const f=e.target.files?.[0];if(f)setVideo(URL.createObjectURL(f))}}/></label>
    <label>时间<input aria-label="时间" type="number" min="0" max="10" step=".1" value={Math.round(time*10)/10} onChange={e=>{setPlaying(false);const t=Number(e.target.value);(window as any).__fxExportMs=t*1000;setTime(t)}}/></label>
    <button onClick={()=>{setTime(0);setToken(t=>t+1);setPlaying(true)}}>重播整段</button><a href="?style-gallery=1&style=paper">逐卡检查</a>
  </header><div className="style-gallery-preview" style={{width:540,height:960,margin:"0 auto"}}>
    <StageRatioContext.Provider value="v"><MotionStyleContext.Provider value={style}>
      <div className="stage is-hud no-glow" data-style={style} data-theme="dark" data-ratio="v" style={{...motionStyleVars(style),width:1080,height:1920,transform:"scale(.5)","--hud-scale":1.35,"--stage-w":"1080px","--stage-h":"1920px"} as React.CSSProperties}>
        {video&&<video src={video} autoPlay muted loop playsInline style={{position:"absolute",inset:0,width:"100%",height:"100%",objectFit:"cover"}}/>}
        {cards.map(c=>{const d=EFFECTS.find(d=>d.id===c.kind)!;const C=d.Component;return <C key={c.kind} params={{...d.defaults,...c.params,__t:time,__start:0,__end:12}} playToken={token}/>})}
      </div>
    </MotionStyleContext.Provider></StageRatioContext.Provider>
  </div></main>;
}
