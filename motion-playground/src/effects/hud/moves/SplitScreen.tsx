import type { EffectDef, EffectProps } from "../../types";
import { NV_BASE_DEFAULTS, clamp01, outCubic, px, useNvTime } from "../narrative/kit";
import { MwShell, mwControls, phase, plateInOf, type MwParams } from "./shared";

export interface SplitScreenParams extends MwParams {
  /** 左半边 */
  left: string;
  /** 右半边 */
  right: string;
  /** 舞台下那行小字 */
  sub: string;
}

function SplitScreen({ params, playToken }: EffectProps<SplitScreenParams>) {
  const { t, act } = useNvTime(params, playToken);
  const inP = plateInOf(act);

  // 开着 → 合上 → 再开,缝一开两半就各自让开一点
  const p = phase(t, 0.3, 3.6);
  const open = 0.5 - 0.5 * Math.cos(Math.PI * 2 * p);
  const seam = 3 + 13 * open;
  const shift = 10 * open;
  const wordIn = outCubic(act(0.25, 0.55));

  return (
    <MwShell params={params} className="nv-sp" inP={inP}>
      <div className="mw-stage is-flat nv-sp-stage">
        <div className="nv-sp-half nv-sp-half--l" style={{ opacity: clamp01(wordIn), transform: `translateX(${px(-shift)})`, marginRight: px(seam) }}>
          <span className="nv-sp-text">{params.left}</span>
          <span className="nv-sp-mark">A</span>
        </div>
        <div className="nv-sp-half nv-sp-half--r" style={{ opacity: clamp01(wordIn), transform: `translateX(${px(shift)})`, marginLeft: px(seam) }}>
          <span className="nv-sp-text">{params.right}</span>
          <span className="nv-sp-mark">B</span>
        </div>
        <span className="nv-sp-seam" style={{ width: px(Math.max(1.5, seam)), opacity: 0.35 + 0.5 * open }} />
      </div>
      {params.sub && (
        <div className="mw-cap">
          <i />
          {params.sub}
        </div>
      )}
      <div className="mw-tick">SPLIT SCREEN</div>
    </MwShell>
  );
}

export const splitScreenDef: EffectDef<SplitScreenParams> = {
  id: "split-screen",
  name: "SplitScreen",
  description:
    "分屏 · 画面中间裂开一条缝,左右两半各退一步,一边一件事并排摆着 —— 讲「两边」「同时发生」「同一个问题的两套说法」,比并排卡片更有对抗感",
  tags: ["对撞并置", "取景重构"],
  defaults: {
    title: "一分为*二*,先各说各的",
    note: "缝越开,两边的差别越明显",
    left: "这样做更快",
    right: "那样做更稳",
    sub: "没有中间选项,只能选一边",
    ...NV_BASE_DEFAULTS,
  },
  controls: mwControls([
    { key: "left", label: "左半边", type: "text" },
    { key: "right", label: "右半边", type: "text" },
    { key: "sub", label: "舞台下那行小字", type: "text" },
  ]),
  Component: SplitScreen,
  selfPosition: true,
};
