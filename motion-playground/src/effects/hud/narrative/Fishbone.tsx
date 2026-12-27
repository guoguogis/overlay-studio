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

export interface FishboneParams extends NvBaseParams {
  /** 标题(= 鱼头那个问题),*词* 强调色 */
  title: string;
  /** 标题下小字(空 = 不要) */
  note: string;
  /** 每行一根鱼骨「类别>细节1|细节2」,最多 4 根,自动分上下 */
  bones: string;
  /** 每根鱼骨长出的秒,| 分隔 */
  times: string;
}

const MAX_BONES = 4;
const VW = 540;
const VH = 330;
const SPINE_Y = 186;
const SPINE_X1 = 44;
const SPINE_X2 = 452;

function parseBones(v: string) {
  return (v ?? "")
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean)
    .slice(0, MAX_BONES)
    .map((line) => {
      const cut = line.indexOf(">");
      const name = (cut >= 0 ? line.slice(0, cut) : line).trim();
      return { name, subs: cut >= 0 ? list(line.slice(cut + 1)).slice(0, 3) : [] };
    });
}

function Fishbone({ params, playToken }: EffectProps<FishboneParams>) {
  const { t, act } = useNvTime(params, playToken);
  const bones = parseBones(params.bones);
  const at = cues(
    params.times,
    bones.map((_, i) => 0.55 + i * 0.34),
  );
  const plateIn = outCubic(act(0, 0.45));
  const spineIn = outCubic(act(0.15, 0.6));
  const lastDone = bones.reduce((last, _, i) => (t >= at[i] + 0.4 ? i : last), -1);

  return (
    <NvRoot params={params} className="nv-fb">
      <NvPlate className="nv-fb-plate" style={{ opacity: plateIn, transform: `translateY(${px(24 * (1 - plateIn))})` }}>
        <div className="nv-fb-head">
          <div className="nv-fb-title">{rich(params.title)}</div>
          {params.note && <div className="nv-fb-note">{params.note}</div>}
        </div>
        <svg className="nv-fb-svg" viewBox={`0 0 ${VW} ${VH}`} width={VW} height={VH}>
          {/* 主脊:从左往右长出,末端一个箭头指向「问题」 */}
          <line
            className="nv-fb-spine"
            x1={SPINE_X1}
            y1={SPINE_Y}
            x2={SPINE_X1 + (SPINE_X2 - SPINE_X1) * spineIn}
            y2={SPINE_Y}
          />
          <polygon
            className="nv-fb-head-arrow"
            points={`${SPINE_X2 + 8},${SPINE_Y} ${SPINE_X2 - 12},${SPINE_Y - 11} ${SPINE_X2 - 12},${SPINE_Y + 11}`}
            opacity={clamp01((spineIn - 0.8) / 0.2)}
          />
          {bones.map((b, i) => {
            const up = i % 2 === 0;
            const side = up ? -1 : 1;
            const j = Math.floor(i / 2);
            const baseX = up ? 176 : 252;
            const sx = baseX + j * 152;
            const tipX = sx + 62;
            const tipY = SPINE_Y + side * 86;
            const grow = outBack(act(at[i], 0.5));
            const dim = lastDone > i ? 0.9 : 1;
            const lblIn = outCubic(act(at[i] + 0.2, 0.4));
            const nameY = up ? tipY - 36 : tipY + 32;
            const subY = up ? tipY - 18 : tipY + 49;
            return (
              <g key={i} opacity={dim}>
                <line
                  className="nv-fb-bone"
                  x1={sx}
                  y1={SPINE_Y}
                  x2={sx + (tipX - sx) * grow}
                  y2={SPINE_Y + (tipY - SPINE_Y) * grow}
                />
                <g opacity={lblIn} transform={`translate(0,${((1 - lblIn) * 6).toFixed(2)})`}>
                  <text className="nv-fb-name" x={tipX} y={nameY} textAnchor="middle">
                    {b.name}
                  </text>
                  {b.subs.length > 0 && (
                    <text className="nv-fb-sub" x={tipX} y={subY} textAnchor="middle">
                      {b.subs.join(" · ")}
                    </text>
                  )}
                </g>
              </g>
            );
          })}
        </svg>
      </NvPlate>
    </NvRoot>
  );
}

export const fishboneDef: EffectDef<FishboneParams> = {
  id: "fishbone",
  name: "Fishbone",
  description:
    "鱼骨图 · 一根主脊横向长出来,鱼骨上下交替斜插上去、骨头上挂原因 —— 讲「这事为什么不顺」「问题出在哪几块」,归因类内容用这张比列表更狠",
  tags: ["生长描画", "逐条落位"],
  defaults: {
    ...NV_BASE_DEFAULTS,
    title: "播放卡在 500 是*为什么*",
    note: "鱼头是问题,骨头是原因",
    bones: "开头>前 3 秒没钩子|废话铺垫\n选题>太大太泛|不对具体的人\n画面>一镜到底|没有节奏变化\n发布>封面不点|标题没信息",
    times: "0.55|0.89|1.23|1.57",
  },
  controls: nvControls([
    { key: "title", label: "标题(= 鱼头的问题,*词* 强调色)", type: "text" },
    { key: "note", label: "标题下小字(空 = 不要)", type: "text" },
    { key: "bones", label: "每行「类别>细节1|细节2」(最多 4 根,自动分上下)", type: "textarea", rows: 5 },
    { key: "times", label: "每根鱼骨长出的秒(| 分隔)", type: "text" },
  ]),
  Component: Fishbone,
  selfPosition: true,
};
