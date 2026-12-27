import type { EffectDef, EffectProps } from "../../types";
import { NV_BASE_DEFAULTS, clamp01, outCubic, useNvTime } from "../narrative/kit";
import { MwShell, mwControls, plateInOf, type MwParams } from "./shared";

export interface TextScrambleParams extends MwParams {
  /** 最终收敛出来的词 */
  word: string;
  /** 舞台下那行小字 */
  sub: string;
  /** 乱码每秒跳几次 */
  rate: number;
}

const GLYPHS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789#$%&*+=/<>";

function TextScramble({ params, playToken }: EffectProps<TextScrambleParams>) {
  const { t, act } = useNvTime(params, playToken);
  const inP = plateInOf(act);
  const rate = Math.max(4, Number(params.rate) || 14);
  const chars = Array.from(params.word ?? "");
  const frame = Math.floor(t * rate);

  return (
    <MwShell params={params} className="nv-sc" inP={inP}>
      <div className="mw-stage is-flat nv-sc-stage">
        <div className="nv-sc-line">
          {chars.map((ch, i) => {
            if (ch === " ") return <span key={i} className="nv-sc-space" />;
            // 从左往右逐字定住:定住之前是乱码,定住那一格还会闪一下强调色
            const settle = 0.32 + i * 0.055;
            const done = t >= settle;
            const flash = clamp01(1 - (t - settle) * 5);
            const glyph = done ? ch : GLYPHS[(frame * 7 + i * 13) % GLYPHS.length];
            return (
              <span
                key={i}
                className="nv-sc-char"
                style={{ opacity: clamp01(act(0.15 + i * 0.02, 0.3)), color: flash > 0.05 ? "var(--hud-acc)" : undefined }}
              >
                {glyph}
              </span>
            );
          })}
        </div>
      </div>
      {params.sub && (
        <div className="mw-cap" style={{ opacity: clamp01(outCubic(act(0.9, 0.5))) }}>
          <i />
          {params.sub}
        </div>
      )}
      <div className="mw-tick">SCRAMBLE · {rate.toFixed(0)}FPS</div>
    </MwShell>
  );
}

export const textScrambleDef: EffectDef<TextScrambleParams> = {
  id: "text-scramble",
  name: "TextScramble",
  description:
    "乱码定格 · 一堆乱码字符从左往右一个字一个字定成正文,定住那一下闪个强调色 —— 讲「解密」「猜到了」「从一堆噪音里找出那句话」,猜谜式的揭秘很抓人",
  tags: ["逐条落位", "扫过点亮"],
  defaults: {
    title: "从噪音里*挑出*那句话",
    note: "一个字一个字定住,定住才闪",
    word: "真话不多",
    sub: "要听的是没说出口的那半句",
    rate: 14,
    ...NV_BASE_DEFAULTS,
  },
  controls: mwControls([
    { key: "word", label: "最终收敛出来的词", type: "text" },
    { key: "sub", label: "舞台下那行小字", type: "text" },
    { key: "rate", label: "乱码每秒跳几次", type: "range", min: 5, max: 30, step: 1 },
  ]),
  Component: TextScramble,
  selfPosition: true,
};
