import type { EffectDef, EffectProps } from "../../types";
import {
  clamp01,
  cues,
  NV_BASE_DEFAULTS,
  NvPlate,
  NvRoot,
  nvControls,
  outBack,
  outCubic,
  px,
  rich,
  useNvTime,
  type NvBaseParams,
} from "./kit";

export interface AgentTimelineParams extends NvBaseParams {
  /** 标题,*词* 强调色 */
  title: string;
  /** 标题下的小字(口径 / 提示,空 = 不要) */
  note: string;
  /** 步骤:每行一条,「✓ 已完成」「▶ 进行中」「- 待办」开头表示状态;可用 | 分出行名与补一句 */
  steps: string;
  /** 每步落位的秒,| 分隔 */
  times: string;
  /** 收尾一行小字(空 = 不要) */
  footer: string;
}

const MAX_STEPS = 5; // 再多就挤成一坨

type Tone = "done" | "run" | "todo";

/** 行首符号定状态:✓ 已完成、▶ 进行中、- 待办(不写符号也算待办) */
function mark(raw: string): { tone: Tone; text: string } {
  const s = (raw ?? "").trim();
  if (/^[✓√]/.test(s)) return { tone: "done", text: s.replace(/^[✓√]\s*/, "") };
  if (/^[▶>→]/.test(s)) return { tone: "run", text: s.replace(/^[▶>→]\s*/, "") };
  return { tone: "todo", text: s.replace(/^[-·•]\s*/, "") };
}

function AgentTimeline({ params, playToken }: EffectProps<AgentTimelineParams>) {
  const { t, act } = useNvTime(params, playToken);
  const rows = (params.steps ?? "")
    .split("\n")
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, MAX_STEPS);
  const at = cues(params.times, rows.map((_, i) => 0.4 + i * 0.55));
  const n = rows.length;

  const plateIn = outCubic(act(0, 0.45));
  const footAt = (n ? at[n - 1] : 0) + 0.55;
  // 进行中的呼吸:低频小幅,像在「等」,不是闪
  const pulse = 0.5 + 0.5 * Math.sin(t * 3.4);

  return (
    <NvRoot params={params} className="nv-at">
      <NvPlate
        className="nv-at-plate"
        style={{ opacity: plateIn, transform: `translateY(${px(24 * (1 - plateIn))})` }}
      >
        <div className="nv-at-head">
          <div className="nv-at-title">{rich(params.title)}</div>
          {params.note && <div className="nv-at-note">{params.note}</div>}
        </div>
        <div className="nv-at-list">
          {rows.map((r, i) => {
            const appear = outCubic(act(at[i], 0.42)); // 行:淡入上浮
            const pop = outBack(act(at[i] + 0.1, 0.42)); // 圆点:带过冲地弹出来
            const tick = outBack(act(at[i] + 0.24, 0.36)); // 勾:再晚半拍,像真的画上去
            const halo = clamp01(act(at[i] + 0.26, 0.6)); // 打完勾向外扩一圈光
            const [nameRaw, subRaw] = r.split("|");
            const st = mark(nameRaw ?? "");
            const isRun = st.tone === "run";
            const done = st.tone === "done";
            // 段线:只画在两个圆点之间(不穿过圆点,勾才不会被压住)。
            // 下一步落位时才点亮;待办的步骤前面那截永远是灰的。
            const nextTone = i < n - 1 ? mark((rows[i + 1].split("|")[0] ?? "")).tone : "todo";
            const segGrow = nextTone === "todo" ? 0 : outCubic(act(at[i + 1] - 0.04, 0.46));
            return (
              <div
                key={i}
                className={`nv-at-step is-${st.tone}`}
                // 走过的略暗一点,让「正在进行」那一条始终最亮
                style={{ opacity: appear * (done ? 0.9 : 1), transform: `translateY(${px(14 * (1 - appear))})` }}
              >
                {i < n - 1 && (
                  <i className="nv-at-seg">
                    <b className="nv-at-seg-lit" style={{ transform: `scaleY(${segGrow.toFixed(3)})` }} />
                  </i>
                )}
                <i className="nv-at-dot" style={{ transform: `scale(${(0.62 + 0.38 * pop).toFixed(3)})` }}>
                  <span
                    className="nv-at-mark"
                    style={{ transform: `scale(${done ? clamp01(tick).toFixed(3) : 1})` }}
                  >
                    {done ? "✓" : isRun ? "" : i + 1}
                  </span>
                  {done && halo < 1 && (
                    <b
                      className="nv-at-halo"
                      style={{ opacity: (1 - halo) * 0.45, transform: `scale(${(1 + 1.1 * outCubic(halo)).toFixed(3)})` }}
                    />
                  )}
                  {isRun && (
                    <b
                      className="nv-at-pulse"
                      style={{ opacity: 0.1 + 0.26 * pulse, transform: `scale(${(0.92 + 0.34 * pulse).toFixed(3)})` }}
                    />
                  )}
                </i>
                <span className="nv-at-body">
                  <b>{st.text}</b>
                  {subRaw && subRaw.trim() && <small>{subRaw.trim()}</small>}
                </span>
              </div>
            );
          })}
        </div>
        {params.footer && (
          <div className="nv-at-foot" style={{ opacity: outCubic(act(footAt, 0.5)) }}>
            {params.footer}
          </div>
        )}
      </NvPlate>
    </NvRoot>
  );
}

export const agentTimelineDef: EffectDef<AgentTimelineParams> = {
  id: "agent-timeline",
  name: "AgentTimeline",
  description:
    "执行进度 · 一列步骤逐条落位,已完成打勾并扩一圈光、进行中带低频呼吸环、未到的不剧透;圆点之间用短连线串起来,线跟着下一步一起亮 —— 讲「这套流程跑起来长什么样」「AI 刚才做了哪几步」,比章节大纲式的 step-timeline 更强调「正在跑」",
  tags: ["逐条落位", "扫过点亮"],
  defaults: {
    ...NV_BASE_DEFAULTS,
    title: "这件事跑起来,*一共四步*",
    note: "状态写在行首:✓ 已完成、▶ 进行中、- 待办",
    steps: "✓ 读懂素材|先把字幕和画面过一遍\n✓ 排好动效|按段落对齐到句\n▶ 精修细节|正在调位置和节奏\n- 导出成片|透明层叠回原片",
    times: "0.4|0.95|1.5|2.05",
    footer: "每一步都能停下来改,不用从头再跑",
  },
  controls: nvControls([
    { key: "title", label: "标题(*词* 强调色)", type: "text" },
    { key: "note", label: "标题下小字(空 = 不要)", type: "text" },
    {
      key: "steps",
      label: "步骤:每行一条,行首 ✓ / ▶ / - 定状态;可用 | 分出行名与补一句(最多 5 步)",
      type: "textarea",
      rows: 5,
    },
    { key: "times", label: "每步落位秒(| 分隔)", type: "text" },
    { key: "footer", label: "收尾小字(空 = 不要)", type: "text" },
  ]),
  Component: AgentTimeline,
  selfPosition: true,
};
