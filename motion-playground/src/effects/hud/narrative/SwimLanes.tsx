import { Fragment } from "react";
import type { EffectDef, EffectProps } from "../../types";
import {
  clamp01,
  cues,
  list,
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

export interface SwimLanesParams extends NvBaseParams {
  /** 标题,*词* 强调色 */
  title: string;
  /** 标题下小字(空 = 不要) */
  note: string;
  /** 每行一条泳道「泳道名>步骤1|步骤2|步骤3」,最多 4 条 */
  lanes: string;
  /** 每条泳道亮起的秒,| 分隔 */
  times: string;
}

const MAX_LANES = 4;

function parseLanes(v: string) {
  return (v ?? "")
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean)
    .slice(0, MAX_LANES)
    .map((line) => {
      const cut = line.indexOf(">");
      const name = (cut >= 0 ? line.slice(0, cut) : line).trim();
      return { name, steps: cut >= 0 ? list(line.slice(cut + 1)).slice(0, 4) : [] };
    });
}

function SwimLanes({ params, playToken }: EffectProps<SwimLanesParams>) {
  const { t, act } = useNvTime(params, playToken);
  const lanes = parseLanes(params.lanes);
  const at = cues(
    params.times,
    lanes.map((_, i) => 0.45 + i * 0.4),
  );
  const plateIn = outCubic(act(0, 0.45));
  const lastDone = lanes.reduce((last, _, i) => (t >= at[i] + 0.45 ? i : last), -1);

  return (
    <NvRoot params={params} className="nv-sl">
      <NvPlate className="nv-sl-plate" style={{ opacity: plateIn, transform: `translateY(${px(24 * (1 - plateIn))})` }}>
        <div className="nv-sl-head">
          <div className="nv-sl-title">{rich(params.title)}</div>
          {params.note && <div className="nv-sl-note">{params.note}</div>}
        </div>
        <div className="nv-sl-body">
          {lanes.map((lane, li) => {
            const headIn = outBack(act(at[li] - 0.12, 0.42));
            const dim = lastDone > li ? 0.9 : 1;
            return (
              <div className="nv-sl-lane" key={li} style={{ opacity: dim }}>
                <div
                  className="nv-sl-tag"
                  style={{ opacity: clamp01(headIn), transform: `translateX(${px(-8 * (1 - headIn))})` }}
                >
                  {lane.name}
                </div>
                <div className="nv-sl-steps">
                  {lane.steps.map((s, si) => {
                    const q = outBack(act(at[li] + si * 0.16, 0.45));
                    const arrow = outCubic(act(at[li] + si * 0.16 + 0.12, 0.3));
                    return (
                      <Fragment key={si}>
                        {si > 0 && (
                          <span className="nv-sl-arrow" style={{ opacity: arrow }}>
                            →
                          </span>
                        )}
                        <span
                          className="nv-sl-step"
                          style={{
                            opacity: clamp01(q),
                            transform: `translateY(${px(7 * (1 - q))}) scale(${(0.9 + 0.1 * q).toFixed(3)})`,
                          }}
                        >
                          {s}
                        </span>
                      </Fragment>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </NvPlate>
    </NvRoot>
  );
}

export const swimLanesDef: EffectDef<SwimLanesParams> = {
  id: "swim-lanes",
  name: "SwimLanes",
  description:
    "泳道图 · 几条泳道先挂上名字,每行的步骤一个个往右落、箭头随后接上 —— 讲「谁负责哪几步」「多方怎么交接」「一条流程横跨几个角色」,分工和协作最清楚的一张",
  tags: ["逐条落位", "对撞并置"],
  defaults: {
    ...NV_BASE_DEFAULTS,
    title: "一条片子*经过几个人*",
    note: "一行一个角色,从左往右走",
    lanes: "你>定选题|写脚本|录口播\n剪辑>粗剪|精剪|调色\n设计>封面|标题字\n发布>排期|回评论",
    times: "0.45|0.85|1.25|1.65",
  },
  controls: nvControls([
    { key: "title", label: "标题(*词* 强调色)", type: "text" },
    { key: "note", label: "标题下小字(空 = 不要)", type: "text" },
    { key: "lanes", label: "每行「泳道名>步骤1|步骤2|步骤3」(最多 4 条)", type: "textarea", rows: 4 },
    { key: "times", label: "每条泳道亮起的秒(| 分隔)", type: "text" },
  ]),
  Component: SwimLanes,
  selfPosition: true,
};
