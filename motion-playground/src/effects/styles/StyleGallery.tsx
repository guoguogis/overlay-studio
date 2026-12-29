import paperCoverage from "./paperCoverage.json";
import { useState } from "react";
import { EFFECTS } from "../registry";
import { StageRatioContext } from "../../stage";
import { MotionStyleContext } from "./context";
import { MOTION_STYLES, motionStyleVars } from "./catalog";
import "../hud/hud.css";
import "../../App.css";
import "./motionStyles.css";
import "./gallery.css";

/** 开发态的真实组件对照页，用于逐卡审阅；不进入发行版入口。 */
export function StyleGallery() {
  const q = new URLSearchParams(location.search);
  const [kind, setKind] = useState(q.get("effect") || "section-head");
  const [ratio, setRatio] = useState<"h" | "v">(q.get("ratio") === "v" ? "v" : "h");
  const [token, setToken] = useState(0);
  const [time, setTime] = useState<number | null>(null);
  const [zoom, setZoom] = useState([1, 2, 3].includes(Number(q.get("zoom"))) ? Number(q.get("zoom")) : 1);
  const def = EFFECTS.find((e) => e.id === kind) ?? EFFECTS[0];
  const C = def.Component;
  // Empty media/list defaults intentionally render nothing. Audit fixtures are confined to this page.
  const sampleImage = "data:image/svg+xml," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="800" height="500"><rect width="800" height="500" fill="#c5c1b5"/><rect x="80" y="80" width="640" height="340" fill="#eae6dc"/><text x="120" y="270" font-size="58" fill="#343c3b">素材示例</text></svg>');
  const samples: Record<string, Record<string, unknown>> = {
    "ghost-video": { src: sampleImage }, "icon-swarm": { head: "三个关键点", items: "先说结论|check\n拆解逻辑|layers\n给出方法|arrow-right" },
    "clip-parade": { img1: sampleImage, label1: "案例一", img2: sampleImage, label2: "案例二" },
  };
  const coverage = (paperCoverage as Record<string,{status:string;note?:string}>)[kind];
  const paperNote = !coverage ? "待适配：尚未登记内容类型" : coverage.status === "native" ? "独立风格包：保留自身材质和配色" : coverage.status === "source" ? "素材/镜头：保留原始内容" : coverage.status === "paint" ? "绘制层：已接入纸感配色" : "内容元素已接入 · 待整段审阅";
  const solo = q.get("style");
  const styles = solo === null ? [{ value: "", label: "原始 HUD", note: "原有动效" }, { value: "sketch", label: "手绘白卡", note: "墨线 · 纸卡 · 手绘标记" }, ...MOTION_STYLES] : [{ value: solo, label: solo || "原始 HUD", note: "单风格检查" }];
  const w = ratio === "v" ? 1080 : 1920;
  const h = ratio === "v" ? 1920 : 1080;
  return <main className="style-gallery">
    <header><div><small>OVERLAY STUDIO / 实际组件对照</small><h1>同一动效，多套风格</h1><a href="?style-family=1">查看同一套风格的多种卡片 →</a><p>这里直接运行库里的组件。切换卡片可检查整库；视频和图片保留原始素材内容。</p></div>
      <label>动效<select aria-label="动效" value={kind} onChange={(e) => { (window as any).__fxExportMs = 0; setTime(0); setKind(e.target.value); }}>{EFFECTS.map((e) => <option key={e.id} value={e.id}>{e.id} · {e.description}</option>)}</select></label>
      <label>画幅<select aria-label="画幅" value={ratio} onChange={(e) => setRatio(e.target.value as "h" | "v")}><option value="h">横版</option><option value="v">竖版</option></select></label>
      <label>对照倍率<select aria-label="对照倍率" value={zoom} onChange={(e) => setZoom(Number(e.target.value))}><option value="1">原尺寸</option><option value="2">放大 2 倍</option><option value="3">放大 3 倍</option></select></label>
      <label>定位到秒<input aria-label="定位到秒" type="number" min="0" max="30" step=".1" value={time ?? ""} onChange={(e) => { const t = Number(e.target.value); (window as any).__fxExportMs = t * 1000; setTime(t); }} /></label>
      <button onClick={() => { delete (window as any).__fxExportMs; setTime(null); setToken((n) => n + 1); }}>重播</button>
    </header>
    <section className="style-gallery-grid">{styles.map((s) => <figure key={s.value}>
      <figcaption><strong>{s.label}</strong><span>{s.value === "paper" ? paperNote : s.note}</span></figcaption>
      <div className="style-gallery-preview" style={{ height: 480 * h / w }}>
        <StageRatioContext.Provider value={ratio}><MotionStyleContext.Provider value={s.value}>
          <div className="stage is-hud no-glow" data-style={s.value || undefined} data-theme="dark" data-ratio={ratio} style={{ ...motionStyleVars(s.value), width: w, height: h, transform: `scale(${480 / w})`, "--stage-w": `${w}px`, "--stage-h": `${h}px`, "--hud-scale": zoom } as React.CSSProperties}>
            <C params={{ ...def.defaults, ...samples[kind], ...(time === null ? {} : { __t: time, __start: 0, __end: 30 }) }} playToken={token} />
          </div>
        </MotionStyleContext.Provider></StageRatioContext.Provider>
      </div>
    </figure>)}</section>
  </main>;
}
