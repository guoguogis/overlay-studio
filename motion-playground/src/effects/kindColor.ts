import { EFFECT_GROUPS } from "./registry";

/** 卡片"用途分组"配色:时间轴色块和左栏色点共用,一眼看出类型搭配 */
export const GROUP_COLORS: Record<string, string> = {
  "动效字幕": "#97ebce",
  "节目组 · Crew": "#d4ff3a",
  "综艺风 · Variety": "#f3c44e",
  "赛博朋克风 · Cyberpunk": "#53eee2",
  "软件界面风 · UI / Notes": "#8db4d2",
  "手账拼贴风 · Scrapbook / Collage": "#d1ab7a",
  "粗野海报风 · Brutalist / Zine": "#ff483d",
  "复古数字风 · Y2K / Retro Digital": "#ab92e3",
  "电影纪录片风 · Cinematic Documentary": "#bba981",
  "质感 3D 风 · Tactile / Soft 3D": "#c6b1e9",
  "动态文字风 · Kinetic Typography": "#dfff60",
  "极简杂志风 · Editorial Minimal": "#aeb5a4",
  "液态玻璃风 · Liquid Glass": "#9ad8ff",
  "手绘故事风 · Doodle": "#e56550",
  "开场·章节·结尾": "#f2a35f",
  金句观点: "#f87bac",
  文字特效: "#d9c07f",
  一个数字: "#5fa0fa",
  数据图表: "#86b9ff",
  对比取舍: "#ef8e7d",
  "反转·痛点": "#e5604f",
  步骤流程: "#45c6cf",
  机制演示: "#7ed3a0",
  信息结构: "#8f86ea",
  讲解标注: "#b9b2ee",
  "截图·文档·界面": "#a6d36b",
  "视频·作品集": "#e6c84a",
  "运镜·版式": "#e6a54a",
  "情绪·综艺": "#ff6fd8",
  常驻层: "#c2cad6",
  "背景·衬底": "#8a93a6",
};

const KIND_COLOR = new Map<string, string>();
for (const g of EFFECT_GROUPS)
  for (const e of g.effects) KIND_COLOR.set(e.id, GROUP_COLORS[g.title] ?? "#9aa3b2");

export function kindColor(kind: string): string {
  return KIND_COLOR.get(kind) ?? "#9aa3b2";
}
