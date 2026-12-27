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

export interface LogicTreeParams extends NvBaseParams {
  /** 标题,*词* 强调色 */
  title: string;
  /** 标题下小字(空 = 不要) */
  note: string;
  /** 顶部结论 */
  root: string;
  /** 每行一个分支:「分支名>叶1|叶2」,最多 4 行 */
  branches: string;
  /** 每个分支亮起的秒,| 分隔 */
  times: string;
}

const MAX_BRANCHES = 4;

function parseBranches(v: string) {
  return (v ?? "")
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean)
    .slice(0, MAX_BRANCHES)
    .map((line) => {
      const cut = line.indexOf(">");
      const name = (cut >= 0 ? line.slice(0, cut) : line).trim();
      return { name, leaves: cut >= 0 ? list(line.slice(cut + 1)).slice(0, 4) : [] };
    });
}

function LogicTree({ params, playToken }: EffectProps<LogicTreeParams>) {
  const { t, act } = useNvTime(params, playToken);
  const rows = parseBranches(params.branches);
  const at = cues(
    params.times,
    rows.map((_, i) => 0.55 + i * 0.42),
  );

  const plateIn = outCubic(act(0, 0.45));
  const rootIn = outBack(act(0.15, 0.5));
  const railIn = outCubic(act(0.4, 0.5));
  // 已经讲完的分支压暗一档,正在落地的那支最亮
  const lastRow = rows.reduce((last, _, i) => (t >= at[i] + 0.5 ? i : last), -1);

  return (
    <NvRoot params={params} className="nv-lt">
      <NvPlate className="nv-lt-plate" style={{ opacity: plateIn, transform: `translateY(${px(24 * (1 - plateIn))})` }}>
        <div className="nv-lt-head">
          <div className="nv-lt-title">{rich(params.title)}</div>
          {params.note && <div className="nv-lt-note">{params.note}</div>}
        </div>
        <div className="nv-lt-tree">
          <div
            className="nv-lt-root"
            style={{
              opacity: clamp01(rootIn),
              transform: `translateY(${px(10 * (1 - rootIn))}) scale(${(0.92 + 0.08 * rootIn).toFixed(3)})`,
            }}
          >
            {params.root}
          </div>
          <div className="nv-lt-rail" style={{ transform: `scaleX(${railIn.toFixed(3)})`, opacity: railIn > 0 ? 1 : 0 }} />
          <div className="nv-lt-cols">
            {rows.map((r, i) => {
              // 三拍:竖杆长下来 → 分支名弹出 → 叶子一条条跟上
              const stem = outCubic(act(at[i] - 0.18, 0.32));
              const head = outBack(act(at[i], 0.45));
              const dim = lastRow > i ? 0.9 : 1;
              return (
                <div className="nv-lt-col" key={i} style={{ opacity: dim }}>
                  <div className="nv-lt-stem" style={{ transform: `scaleY(${stem.toFixed(3)})` }} />
                  <div
                    className="nv-lt-branch"
                    style={{ opacity: clamp01(head), transform: `translateY(${px(8 * (1 - head))})` }}
                  >
                    {r.name}
                  </div>
                  <div className="nv-lt-leaves">
                    {r.leaves.map((leaf, li) => {
                      const q = outCubic(act(at[i] + 0.2 + li * 0.12, 0.34));
                      return (
                        <div
                          className="nv-lt-leaf"
                          key={li}
                          style={{ opacity: q, transform: `translateY(${px(6 * (1 - q))})` }}
                        >
                          {leaf}
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </NvPlate>
    </NvRoot>
  );
}

export const logicTreeDef: EffectDef<LogicTreeParams> = {
  id: "logic-tree",
  name: "LogicTree",
  description:
    "逻辑树 · 一句结论挂在顶上,横杆铺开、竖杆落下来,每个分支名弹出后再一条条长出叶子 —— 讲「为什么」「拆成几个原因」「这事分哪几块」,把并列关系摆成一棵树",
  tags: ["逐条落位", "生长描画"],
  defaults: {
    ...NV_BASE_DEFAULTS,
    title: "*涨粉慢*的三个原因",
    note: "上写结论,下写拆分",
    root: "涨粉慢",
    branches: "选题>太泛|没钩子|不对人\n节奏>开头太慢|中段拖|没有反转\n包装>标题弱|封面平|没有系列感",
    times: "0.6|1.05|1.5",
  },
  controls: nvControls([
    { key: "title", label: "标题(*词* 强调色)", type: "text" },
    { key: "note", label: "标题下小字(空 = 不要)", type: "text" },
    { key: "root", label: "顶部结论", type: "text" },
    { key: "branches", label: "每行「分支名>叶1|叶2」(最多 4 行)", type: "textarea", rows: 4 },
    { key: "times", label: "每个分支亮起的秒(| 分隔)", type: "text" },
  ]),
  Component: LogicTree,
  selfPosition: true,
};
