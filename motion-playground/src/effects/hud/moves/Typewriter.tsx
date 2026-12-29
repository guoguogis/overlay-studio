import type { EffectDef, EffectProps } from "../../types";
import { NV_BASE_DEFAULTS, clamp, useNvTime } from "../narrative/kit";
import { MwShell, mwControls, plateInOf, type MwParams } from "./shared";

export interface TypewriterParams extends MwParams {
  /** 要打的字,换行 = 多行 */
  text: string;
  /** 下面那行小字(不参与打字) */
  sub: string;
  /** 每秒打几个字 */
  cps: number;
  /** 开打的秒 */
  times: string;
}

function Typewriter({ params, playToken }: EffectProps<TypewriterParams>) {
  const { t, act } = useNvTime(params, playToken);
  const inP = plateInOf(act);
  const cps = clamp(Number(params.cps) || 11, 1, 60);
  const raw = (params.text ?? "").split("\n").filter((l) => l.trim() !== "");

  // 逐行排时间:上一行打完歇一下,下一行再开打(全靠 t 算,不靠 CSS)
  let cursor = 0.18;
  const rows = raw.map((line) => {
    const dur = line.length / cps;
    const start = cursor;
    cursor += dur + 0.26;
    return { line, start, dur };
  });

  const typing = rows.find((r) => t < r.start + r.dur);
  const activeIdx = typing ? rows.indexOf(typing) : -1;
  const blink = Math.floor(t * 2.6) % 2 === 0;

  return (
    <MwShell params={params} className="nv-tw" inP={inP}>
      <div className="mw-stage is-flat nv-tw-stage">
        <div className="nv-tw-box">
          {rows.map((r, i) => {
            const shown = Math.floor(clamp((t - r.start) * cps, 0, r.line.length));
            const isTyping = i === activeIdx;
            const done = shown >= r.line.length;
            return (
              <div className="nv-tw-line" key={i} style={{ opacity: t >= r.start ? 1 : 0 }}>
                <span className="nv-tw-caret">›</span>
                <span className="nv-tw-text">{r.line.slice(0, shown)}</span>
                {isTyping && !done && <span className="nv-tw-cursor" />}
                {!isTyping && i === rows.length - 1 && done && (
                  <span className="nv-tw-cursor" style={{ opacity: blink ? 1 : 0 }} />
                )}
              </div>
            );
          })}
        </div>
      </div>
      {params.sub && (
        <div className="mw-cap" style={{ opacity: rows.length && t > cursor ? 1 : 0.35 }}>
          <i />
          {params.sub}
        </div>
      )}
      <div className="mw-tick">TYPEWRITER · {cps.toFixed(0)} CPS</div>
    </MwShell>
  );
}

export const legacyTypewriterDef: EffectDef<TypewriterParams> = {
  id: "typewriter",
  name: "Typewriter",
  description:
    "打字机 · 一行行自己敲出来,敲到哪光标跟到哪,打完停一下再敲下一行 —— 讲「照着念一遍」「把这句话原样摆出来」,口播里的原话、引用、命令行都用得上",
  tags: ["逐条落位"],
  defaults: {
    title: "原话*这样*打出来",
    note: "一行打完停半拍再打下一行",
    text: "先把话说清楚\n再谈好不好看",
    sub: "打完之后,光标自己闪",
    cps: 11,
    times: "0.2",
    ...NV_BASE_DEFAULTS,
  },
  controls: mwControls([
    { key: "text", label: "要打的字(换行 = 多行)", type: "textarea", rows: 4 },
    { key: "sub", label: "下面那行小字", type: "text" },
    { key: "cps", label: "每秒打几个字", type: "range", min: 4, max: 30, step: 1 },
    { key: "times", label: "开打的秒", type: "text" },
  ]),
  Component: Typewriter,
  selfPosition: true,
};
