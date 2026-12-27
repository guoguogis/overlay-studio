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

export interface CausalChainParams extends NvBaseParams {
  /** 标题,*词* 强调色 */
  title: string;
  /** 标题下的小字(口径,空 = 不要) */
  note: string;
  /** 环节:每行「环节名|一句说明」,最多 4 个 */
  links: string;
  /** 每个环节亮起的秒,| 分隔 */
  times: string;
}

const MAX_LINKS = 4; // 横排四个之后,每格就放不下字了
const SPAN = 560;
const GAP = 26;
const BOX_H = 58;
const TOP = 60;

interface Link {
  name: string;
  sub: string;
}

function parseLinks(v: string): Link[] {
  return (v ?? "")
    .split("\n")
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, MAX_LINKS)
    .map((line) => {
      const [name, sub] = line.split("|");
      return { name: (name ?? "").trim(), sub: (sub ?? "").trim() };
    });
}

function CausalChain({ params, playToken }: EffectProps<CausalChainParams>) {
  const { t, act } = useNvTime(params, playToken);
  const rows = parseLinks(params.links);
  const at = cues(params.times, rows.map((_, i) => 0.25 + i * 0.6));
  const n = rows.length;
  const boxW = n > 1 ? (SPAN - GAP * (n - 1)) / n : SPAN;
  const plateIn = outCubic(act(0, 0.45));
  const xOf = (i: number) => 40 + i * (boxW + GAP);

  return (
    <NvRoot params={params} className="nv-cc">
      <NvPlate
        className="nv-cc-plate"
        style={{ opacity: plateIn, transform: `translateY(${px(24 * (1 - plateIn))})` }}
      >
        <div className="nv-cc-head">
          <div className="nv-cc-title">{rich(params.title)}</div>
          {params.note && <div className="nv-cc-note">{params.note}</div>}
        </div>
        <svg className="nv-cc-svg" viewBox="0 0 640 180" width="640" height="180">
          <defs>
            <marker
              id="nv-cc-head"
              viewBox="0 0 8 8"
              refX="7"
              refY="4"
              markerWidth="8"
              markerHeight="8"
              markerUnits="userSpaceOnUse"
              orient="auto"
            >
              <path d="M1 1 L7 4 L1 7 Z" fill="var(--hud-acc)" />
            </marker>
          </defs>
          {rows.map((r, i) => {
            const pop = outBack(act(at[i], 0.5)); // 框:带过冲落位
            const op = clamp01(pop);
            const txt = outCubic(act(at[i] + 0.16, 0.38)); // 字:比框晚半拍
            const on = t >= at[i];
            const x = xOf(i);
            const cx = x + boxW / 2;
            // 箭头等上一格文字落定才开始长,长完才轮到下一格
            const aq = i < n - 1 ? outCubic(act(at[i + 1] - 0.08, 0.44)) : 0;
            return (
              <g key={i}>
                <rect
                  className={`nv-cc-box${on ? " is-on" : ""}`}
                  x={x}
                  y={TOP}
                  width={boxW}
                  height={BOX_H}
                  rx={10}
                  opacity={op}
                  transform={`translate(0 ${(8 * (1 - op)).toFixed(2)})`}
                />
                <text
                  className={`nv-cc-name${on ? " is-on" : ""}`}
                  x={cx}
                  y={TOP + 26}
                  textAnchor="middle"
                  opacity={txt}
                >
                  {r.name}
                </text>
                {r.sub && (
                  <text className="nv-cc-sub" x={cx} y={TOP + 46} textAnchor="middle" opacity={txt * 0.9}>
                    {r.sub}
                  </text>
                )}
                {i < n - 1 && (
                  <path
                    className="nv-cc-arrow"
                    d={`M${x + boxW + 5} ${TOP + BOX_H / 2} H${x + boxW + GAP - 6}`}
                    pathLength={1}
                    strokeDasharray={1}
                    strokeDashoffset={1 - aq}
                    opacity={aq > 0 ? 1 : 0}
                    markerEnd={aq > 0.75 ? "url(#nv-cc-head)" : undefined}
                  />
                )}
              </g>
            );
          })}
        </svg>
      </NvPlate>
    </NvRoot>
  );
}

export const causalChainDef: EffectDef<CausalChainParams> = {
  id: "causal-chain",
  name: "CausalChain",
  description:
    "因果链 · 环节框带过冲落位,文字晚半拍跟上,前一个落定箭头才长向后一个,箭头到位才轮到下一格 —— 讲「为什么会这样」「一件事怎么带出下一件」,强调的是一条链而不是并列的步骤",
  tags: ["逐条落位", "生长描画"],
  defaults: {
    ...NV_BASE_DEFAULTS,
    title: "一件事,*带出下一件*",
    note: "每行「环节名|一句说明」,最多 4 个",
    links: "起因|先说清是什么\n变化|再说它怎么走的\n结果|最后落到哪\n下一步|所以接下来做什么",
    times: "0.25|0.85|1.45|2.05",
  },
  controls: nvControls([
    { key: "title", label: "标题(*词* 强调色)", type: "text" },
    { key: "note", label: "标题下小字(空 = 不要)", type: "text" },
    { key: "links", label: "环节:每行「环节名|一句说明」(最多 4 个)", type: "textarea", rows: 4 },
    { key: "times", label: "每个环节亮起的秒(| 分隔)", type: "text" },
  ]),
  Component: CausalChain,
  selfPosition: true,
};
