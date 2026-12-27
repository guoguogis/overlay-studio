import type { CSSProperties, ReactNode } from "react";
import type { Control } from "../../types";
import { NvPlate, NvRoot, nvControls, outCubic, px, rich, type NvBaseParams } from "../narrative/kit";

/**
 * 动效技法卡(motion graphics moves)公共外壳。
 *
 * 这批卡讲的是「一个动作怎么做」,不是「一件事怎么讲」:
 * 主角是自己那个动作(弹、炸、擦、抖、碎),文字只是挂在上面的台词。
 * 所以外壳只给:深色底板 + 一句眉题 + 一个动作舞台;
 * 各卡的参数、形状、时间都写在自己文件里,前缀用两字母缩写。
 *
 * 硬规矩照旧:所有状态都是 t 的纯函数,不写 CSS transition/animation(虚拟时钟导出会失真)。
 */

/** 技法卡的公共参数:眉题 + 小字,其余各卡自己加 */
export interface MwParams extends NvBaseParams {
  /** 眉题,*词* 强调色 */
  title: string;
  /** 眉题下小字(空 = 不要) */
  note: string;
}

/** 公共控件:标题 + 小字,再往后接卡自己的控件 */
export function mwControls(own: Control[]): Control[] {
  return nvControls([
    { key: "title", label: "标题(*词* 强调色)", type: "text" },
    { key: "note", label: "标题下小字(空 = 不要)", type: "text" },
    ...own,
  ]);
}

/** 外壳:底板 + 眉题 + 动作舞台(children 直接放进舞台) */
export function MwShell({
  params,
  className,
  inP,
  children,
  style,
}: {
  params: MwParams;
  className: string;
  inP: number;
  children: ReactNode;
  style?: CSSProperties;
}) {
  return (
    <NvRoot params={params} className={`mw ${className}`}>
      <NvPlate
        className="mw-plate"
        style={{ opacity: inP, transform: `translateY(${px(24 * (1 - inP))})`, ...style }}
      >
        <div className="mw-head">
          <div className="mw-title">{rich(params.title)}</div>
          {params.note && <div className="mw-note">{params.note}</div>}
        </div>
        {children}
      </NvPlate>
    </NvRoot>
  );
}

/** 循环相位:从 from 秒开始,每 period 秒一轮,返回 0..1 */
export function phase(t: number, from: number, period: number) {
  const d = t - from;
  if (d <= 0) return 0;
  return (d % period) / period;
}

/** 慢呼吸(0.5±0.5),给"活着"的东西用 */
export function breathAt(t: number, speed = 2.4, phaseOffset = 0) {
  return 0.5 + 0.5 * Math.sin(t * speed + phaseOffset);
}

/** 确定性伪随机:同一个种子每次算出来一样(预览和导出才是同一帧) */
export function rnd(seed: number) {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

/** 通用进场进度(底板用) */
export const plateInOf = (act: (at: number, dur: number) => number) => outCubic(act(0, 0.45));
