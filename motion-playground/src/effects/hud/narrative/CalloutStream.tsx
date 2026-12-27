import type { EffectDef, EffectProps } from "../../types";
import {
  cues,
  NV_BASE_DEFAULTS,
  NvPlate,
  NvRoot,
  nvControls,
  outCubic,
  px,
  useNvTime,
  type NvBaseParams,
} from "./kit";

export interface CalloutStreamParams extends NvBaseParams {
  /** 窗体顶栏标题(空 = 不要) */
  title: string;
  /** 提示符:只出现在正在输出的那一行行首 */
  prompt: string;
  /** 输出的每一行,换行分隔,最多 6 行 */
  lines: string;
  /** 每行开始打字的秒,| 分隔 */
  times: string;
  /** 每秒打几个字 */
  cps: number;
  /** 窗体下的一行小字(空 = 不要) */
  note: string;
}

const MAX_LINES = 6; // 再多就滚动条了,画面里看不见

function CalloutStream({ params, playToken }: EffectProps<CalloutStreamParams>) {
  const { t, act } = useNvTime(params, playToken);
  const rows = (params.lines ?? "")
    .split("\n")
    .map((s) => s.replace(/\s+$/, ""))
    .filter(Boolean)
    .slice(0, MAX_LINES);
  const at = cues(params.times, rows.map((_, i) => 0.3 + i * 0.6));
  const cps = Math.max(6, Number(params.cps) || 26);

  const plateIn = outCubic(act(0, 0.45));
  // 现行行:正在打的那一行(最后一行会一直打到自己结束)
  const typingIdx = rows.findIndex((_, i) => t >= at[i] && (i === rows.length - 1 || t < at[i + 1]));
  const caretOn = Math.sin(t * 9) > 0;

  return (
    <NvRoot params={params} className="nv-cs">
      <NvPlate
        className="nv-cs-plate"
        style={{ opacity: plateIn, transform: `translateY(${px(22 * (1 - plateIn))})` }}
      >
        <div className="nv-cs-bar">
          <i />
          <i />
          <i />
          {params.title && <span>{params.title}</span>}
        </div>
        <div className="nv-cs-body">
          {rows.map((row, i) => {
            const started = t >= at[i];
            // 逐字符揭示:字数由「过了多少秒 × 每秒字数」算,是时间的纯函数
            const shown = Math.max(0, Math.min(row.length, Math.floor((t - at[i]) * cps)));
            const isTyping = i === typingIdx;
            return (
              <div
                key={i}
                className={`nv-cs-line${isTyping ? " is-live" : ""}`}
                style={{ opacity: started ? 1 : 0, transform: `translateY(${px(6 * (1 - (started ? 1 : 0)))})` }}
              >
                {isTyping && <b className="nv-cs-ps">{params.prompt || ">"}</b>}
                <span>{row.slice(0, shown)}</span>
                {isTyping && <i className="nv-cs-caret" style={{ opacity: caretOn ? 1 : 0.15 }} />}
              </div>
            );
          })}
        </div>
      </NvPlate>
      {params.note && (
        <div className="nv-cs-note" style={{ opacity: outCubic(act((rows.length ? at[rows.length - 1] : 0) + 1, 0.5)) }}>
          {params.note}
        </div>
      )}
    </NvRoot>
  );
}

export const calloutStreamDef: EffectDef<CalloutStreamParams> = {
  id: "callout-stream",
  name: "CalloutStream",
  description:
    "流式输出 · 一个终端窗口,内容按每秒字数逐字打出来,现行行带提示符与闪烁光标 —— 讲「AI 在做什么」「命令行跑了什么」「日志怎么一行行长出来」,是平面版的过程演示,不占全屏",
  tags: ["逐条落位", "扫过点亮"],
  defaults: {
    ...NV_BASE_DEFAULTS,
    title: "终端 · 演示",
    prompt: ">",
    lines: "第一行:这里写要跑的东西\n第二行:一行一行打出来\n第三行:现行行会带光标",
    times: "0.3|1.1|1.9",
    cps: 26,
    note: "把每一行开头对齐到你讲到它的那一刻",
  },
  controls: nvControls([
    { key: "title", label: "窗体顶栏标题(空 = 不要)", type: "text" },
    { key: "prompt", label: "提示符(只出现在正在输出的那行)", type: "text" },
    { key: "lines", label: "输出的每一行(换行分隔,最多 6 行)", type: "textarea", rows: 6 },
    { key: "times", label: "每行开始打字的秒(| 分隔)", type: "text" },
    { key: "cps", label: "每秒打几个字", type: "range", min: 8, max: 80, step: 2 },
    { key: "note", label: "窗体下小字(空 = 不要)", type: "text" },
  ]),
  Component: CalloutStream,
  selfPosition: true,
};
