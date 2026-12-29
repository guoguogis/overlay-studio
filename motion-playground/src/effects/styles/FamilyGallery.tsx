import { useEffect, useState } from "react";
import { EFFECTS } from "../registry";
import { MotionStyleContext } from "./context";
import { StageRatioContext } from "../../stage";
import { MOTION_STYLES, motionStyleVars } from "./catalog";
import "../../App.css";
import "../hud/hud.css";
import "./motionStyles.css";
import "./gallery.css";

const SAMPLES = [
  { kind: "section-head", label: "章节标题", params: { en: "THINK IN RELATIONS", zh: "先看*关系*，再下结论", sub: "换一种视角，理解同一个问题" } },
  { kind: "duo-title", label: "双行标题", params: { en: "A DIFFERENT ROLE", line1: "不是替你决定", line2: "而是*帮你判断*", note: "让观点分两步形成", mode: "ink" } },
  { kind: "quote-cite", label: "人物与身份", params: { quote: "", avatar: "林", author: "林老师", source: "研究者 · 分享经验", media: "none" } },
  { kind: "quote-cite", label: "引用与出处", params: { quote: "好的问题，比仓促的答案更重要。", avatar: "林", author: "林老师", source: "关于思考与判断", media: "none" } },
  { kind: "term-card", label: "概念解释", params: { en: "MENTAL MODEL", term: "思维模型", def: "用一种结构，看清信息之间的关系。" } },
  { kind: "checklist", label: "步骤列表", params: { title: "做判断的三个步骤", items: "观察事实|建立联系|验证结论", checked: 2, locked: 0 } },
  { kind: "rank-bars", label: "数据排名", params: { title: "不同方法的表现", rows: "方法一,72|方法二,48|方法三,26", suffix: "%" } },
  { kind: "compare-split", label: "两项比较", params: { title: "同一个目标，两条路径", aLabel: "直接猜测", aValue: 28, bLabel: "先验证", bValue: 72, suffix: "%" } },
];
export function FamilyGallery() {
  const q = new URLSearchParams(location.search);
  const [style, setStyle] = useState(q.get("style") || "minimal");
  const [token, setToken] = useState(0);
  const [time, setTime] = useState(() => { (window as any).__fxExportMs = 0; return 0; });
  const [playing, setPlaying] = useState(true);
  useEffect(() => {
    if (!playing) return;
    let raf = 0; const start = performance.now();
    const tick = () => { const t = Math.min(6, (performance.now() - start) / 1000); (window as any).__fxExportMs = t * 1000; setTime(t); if (t < 6) raf = requestAnimationFrame(tick); else setPlaying(false); };
    raf = requestAnimationFrame(tick); return () => cancelAnimationFrame(raf);
  }, [playing, token]);
  const replay = () => { (window as any).__fxExportMs = 0; setTime(0); setToken(n => n + 1); setPlaying(true); };
  const [theme, setTheme] = useState("dark");
  const [ratio, setRatio] = useState<"h" | "v">("h");
  const [video, setVideo] = useState("");
  useEffect(() => () => { if (video) URL.revokeObjectURL(video); }, [video]);
  const w = ratio === "v" ? 1080 : 1920, h = ratio === "v" ? 1920 : 1080;
  return <main className="style-gallery family-gallery">
    <header><div><small>OVERLAY STUDIO / 整套卡片设计</small><h1>同一个风格，八种内容呈现</h1><p>这里运行效果库的真实组件。先看整套的统一性，再切换风格比较结构；背景视频可自行替换。</p></div>
      <label>整套风格<select aria-label="整套风格" value={style} onChange={e => { setStyle(e.target.value); replay(); }}><option value="">原始 HUD（对照）</option><option value="sketch">手绘白卡</option>{MOTION_STYLES.map(s => <option key={s.value} value={s.value}>{s.label}</option>)}</select></label>
      <label>画幅<select aria-label="画幅" value={ratio} onChange={e => setRatio(e.target.value as "h" | "v")}><option value="h">横版</option><option value="v">竖版</option></select></label>
      <label>文字适配<select aria-label="文字适配" value={theme} onChange={e => setTheme(e.target.value)}><option value="dark">暗画面 · 浅字</option><option value="light">亮画面 · 深字</option></select></label>
      <label>换背景视频<input type="file" accept="video/*" onChange={e => { const f = e.target.files?.[0]; if (f) setVideo(URL.createObjectURL(f)); }} /></label>
      <label>定位到秒<input aria-label="定位到秒" type="number" min="0" max="8" step=".1" value={Math.round(time * 10) / 10} onChange={e => { setPlaying(false); const t = Number(e.target.value); (window as any).__fxExportMs = t * 1000; setTime(t); }} /></label>
      <button onClick={replay}>重播整套</button>
      <a href="?style-gallery=1">检查全部卡片 →</a>
    </header>
    <section className="style-gallery-grid">{SAMPLES.map((sample, i) => {
      const def = EFFECTS.find(e => e.id === sample.kind)!; const C = def.Component;
      return <figure key={i}><figcaption><strong>{String(i + 1).padStart(2,"0")} / {sample.label}</strong><span>{sample.kind}</span></figcaption>
        <div className="style-gallery-preview" style={{ height: 480 * h / w }}>
          <StageRatioContext.Provider value={ratio}><MotionStyleContext.Provider value={style}>
            <div className="stage is-hud no-glow" data-style={style} data-ratio={ratio} data-theme={theme} style={{ ...motionStyleVars(style), width:w,height:h,transform:`scale(${480/w})`,"--stage-w":`${w}px`,"--stage-h":`${h}px`,"--hud-scale":ratio === "v" ? 1 : 2.15 } as React.CSSProperties}>
              {video && <video key={video} src={video} autoPlay loop muted playsInline style={{ position:"absolute",inset:0,width:"100%",height:"100%",objectFit:"cover" }} />}
              <C params={{ ...def.defaults, ...sample.params, theme, position:"left", side:"left", __t:time,__start:0,__end:8 }} playToken={token} />
            </div>
          </MotionStyleContext.Provider></StageRatioContext.Provider>
        </div>
      </figure>;
    })}</section>
  </main>;
}
