import { useEffect, useState } from "react";
import { EFFECTS } from "../registry";
import { StageRatioContext } from "../../stage";
import { MotionStyleContext } from "./context";
import { BreathContext } from "./breath";
import { MOTION_STYLES, motionStyleVars } from "./catalog";
import "../hud/hud.css";
import "../../App.css";
import "./motionStyles.css";
import "./gallery.css";

/**
 * 开发态的「动法」对照页(?motion-gallery):每张带 motion 选项的卡一行,每种动法一格,
 * 同一份默认参数并排播放,用来挑动法、验收重做。不进入发行版入口。
 */
/** 「信息板升级」对照用的内容:和隔离 Opus 对照实验同一组 6 行 */
const UPGRADE_ROWS = {
  position: "left",
  accent: "orange",
  rows:
    "head|一条口播片的动效|要花*三个小时*|COST\n" +
    "tag|以前:每张卡逐帧手调\n" +
    "kv|一期要做的卡片|36 张|平均每张 5 分钟\n" +
    "bar|重复劳动占比|72|72%\n" +
    "shift|出片时间|3 小时|20 分钟\n" +
    "stamp|模板化之后|SAVED",
  times: "0.4|2.2|4.0|5.8|7.6|9.4",
};

export function MotionGallery() {
  const q = new URLSearchParams(location.search);
  const only = q.get("effect");
  const [token, setToken] = useState(0);
  const [loopSec, setLoopSec] = useState(10);
  const [width, setWidth] = useState(480);
  // 定位到秒:把时间轴时间注入卡片(信息板按秒点亮行这类卡要靠它),空 = 自走
  const [time, setTime] = useState<number | null>(null);
  // 风格:检查新动法换到漫画白卡 / 各动效风格下有没有和风格包打架
  const [style, setStyle] = useState(q.get("style") ?? "");
  // 对照什么:各种动法并排 / 同一张卡呼吸关与开并排
  const qm = q.get("mode");
  const [mode, setMode] = useState<"motion" | "breath" | "upgrade">(qm === "breath" || qm === "upgrade" ? qm : "motion");

  // 自动循环重播,不用一直点;信息板这类长卡要选长一点的间隔才看得到后面几行
  useEffect(() => {
    if (!loopSec) return;
    const id = setInterval(() => setToken((n) => n + 1), loopSec * 1000);
    return () => clearInterval(id);
  }, [loopSec]);

  const BREATH_CARDS = ["stroke-title", "info-board", "chat-volley"];
  const cards = EFFECTS.filter((e) =>
    mode === "upgrade" ? e.id === "info-board" : mode === "breath" ? BREATH_CARDS.includes(e.id) : e.controls.some((c) => c.key === "motion"),
  ).filter((e) => !only || e.id === only);

  return (
    <main className="style-gallery motion-gallery">
      <header>
        <div>
          <small>OVERLAY STUDIO / 动法对照</small>
          <h1>同一张卡，几种动法</h1>
          <p>每行一张卡，第一格是原版（默认）。参数相同，只换动画。点卡名只看这一张。</p>
        </div>
        <label>
          对照
          <select value={mode} onChange={(e) => setMode(e.target.value as "motion" | "breath" | "upgrade")}>
            <option value="motion">各种动法</option>
            <option value="breath">呼吸 关 / 开</option>
            <option value="upgrade">信息板升级(原版 / 四条全开)</option>
          </select>
        </label>
        <button onClick={() => setToken((n) => n + 1)}>全部重播</button>
        <label>
          自动重播
          <select value={loopSec} onChange={(e) => setLoopSec(Number(e.target.value))}>
            <option value={4}>每 4 秒</option>
            <option value={10}>每 10 秒</option>
            <option value={16}>每 16 秒</option>
            <option value={0}>关</option>
          </select>
        </label>
        <label>
          定位到秒(空 = 自己播)
          <input
            type="number" min="0" max="30" step=".1" value={time ?? ""}
            onChange={(e) => setTime(e.target.value === "" ? null : Number(e.target.value))}
          />
        </label>
        <label>
          风格
          <select value={style} onChange={(e) => setStyle(e.target.value)}>
            <option value="">原始 HUD</option>
            <option value="sketch">手绘白卡</option>
            {MOTION_STYLES.map((m) => (
              <option key={m.value} value={m.value}>{m.label}</option>
            ))}
          </select>
        </label>
        <label>
          格子大小
          <select value={width} onChange={(e) => setWidth(Number(e.target.value))}>
            <option value={360}>小</option>
            <option value={480}>中</option>
            <option value={720}>大</option>
          </select>
        </label>
        {only && <a href={`?motion-gallery${mode === "breath" ? "&mode=breath" : ""}`}>← 看全部</a>}
      </header>
      {cards.map((def) => {
        const ctl = def.controls.find((c) => c.key === "motion");
        const motions = ctl && ctl.type === "select" ? ctl.options : [];
        // 呼吸对照:同一张卡(默认动法)关 / 开各一格
        // 信息板升级:同一组真实感内容,原版 vs 醒目版面 + 数字配图 + 转折色 + 随内容长高 + 呼吸
        const cells =
          mode === "upgrade"
            ? [
                { key: "off", label: "原版", note: "", motion: undefined, breath: false, extra: UPGRADE_ROWS },
                { key: "on", label: "四条全开 + 呼吸感", note: "醒目 · 数字配图 · 转折色 · 随内容长高", motion: undefined, breath: true, extra: { ...UPGRADE_ROWS, bold: true, viz: true, turnAt: 5, grow: true } },
              ]
            : mode === "breath"
            ? [
                { key: "off", label: "呼吸 关(现在的样子)", note: "", motion: undefined, breath: false, extra: {} },
                { key: "on", label: "呼吸 开", note: def.id === "info-board" ? "全套活力:余震 · 跟随 · 指示条接力 · 镜头跟随 · 过冲 · 清场" : "手持镜头 + 漂浮 + 落地余震 + 跟随", motion: undefined, breath: true, extra: {} },
              ]
            : motions.map((o) => ({ key: o.value, label: o.label, note: o.value, motion: o.value, breath: false, extra: {} }));
        const C = def.Component;
        return (
          <section key={def.id} className="motion-gallery-row">
            <h2>
              <a href={`?motion-gallery&effect=${def.id}${mode === "breath" ? "&mode=breath" : ""}`}>{def.id}</a>
              <span>{def.description}</span>
            </h2>
            <div className="style-gallery-grid" style={{ gridTemplateColumns: `repeat(auto-fit,${width}px)` }}>
              {cells.map((o) => (
                <figure key={o.key}>
                  <figcaption>
                    <strong>{o.label}</strong>
                    <span>{o.note}</span>
                  </figcaption>
                  <div className="style-gallery-preview motion-gallery-preview" style={{ width, height: (width * 1080) / 1920 }}>
                    <StageRatioContext.Provider value="h"><MotionStyleContext.Provider value={style}><BreathContext.Provider value={o.breath}>
                      <div
                        className="stage is-hud no-glow"
                        data-style={style || undefined}
                        data-theme="dark"
                        data-ratio="h"
                        style={{
                          ...motionStyleVars(style),
                          width: 1920,
                          height: 1080,
                          transform: `scale(${width / 1920})`,
                          "--stage-w": "1920px",
                          "--stage-h": "1080px",
                        } as React.CSSProperties}
                      >
                        <C
                          params={{
                            ...def.defaults,
                            ...o.extra,
                            ...(o.motion ? { motion: o.motion } : {}),
                            ...(time === null
                              ? // 呼吸对照时把「自动重播间隔」当成卡片时长,讲完清场才看得到
                                mode !== "motion" && loopSec ? { __start: 0, __end: loopSec - 0.2 } : {}
                              : { __t: time, __start: 0, __end: 30 }),
                          }}
                          playToken={token}
                        />
                      </div>
                    </BreathContext.Provider></MotionStyleContext.Provider></StageRatioContext.Provider>
                  </div>
                </figure>
              ))}
            </div>
          </section>
        );
      })}
    </main>
  );
}
