import { createContext, useContext } from "react";

/** 画布尺寸的唯一源头:16:9,1920×1080 */
export const STAGE = { w: 1920, h: 1080 };

/**
 * 画幅 · 全局唯一的尺寸源头
 *
 * h = 16:9 横版(1920×1080),4:3 = 标准横版(1440×1080),v = 9:16 竖版(1080×1920)。
 * 和 doc.skin(配色)/doc.style(骨架)同级:由 doc.ratio 驱动,
 * 挂到画布根节点的 data-ratio,hud.css 里用 [data-ratio="v"] 写差异覆盖。
 *
 * 原则:横版规则一行不动,竖版只写差异。
 */
export type StageRatio = "h" | "4:3" | "v";

export const STAGE_SIZE: Record<StageRatio, { w: number; h: number }> = {
  h: STAGE,
  "4:3": { w: 1440, h: 1080 },
  v: { w: 1080, h: 1920 },
};

/** 容错取值:非法/缺省一律回落横版(老工程文件照常打开就是横版) */
export function stageSize(ratio: StageRatio | undefined | string) {
  return STAGE_SIZE[ratio === "v" || ratio === "4:3" ? ratio : "h"];
}

/**
 * 卡片组件读画幅用。自己开 canvas 的卡(尘埃流场/字符雨/素材墙)
 * 要按画幅铺画布,不能再写死 1920×1080。
 * 默认横版:没有 Provider 的场合(效果库单卡预览)行为不变。
 */
export const StageRatioContext = createContext<StageRatio>("h");

export function useStageRatio(): StageRatio {
  return useContext(StageRatioContext);
}

/** 当前画幅的画布像素尺寸 */
export function useStageSize() {
  return STAGE_SIZE[useContext(StageRatioContext)];
}

/* ============================================================
   竖版人像让位
   ============================================================ */

/** 让位档:不让 / 半让 / 全让 */
export type VTier = "still" | "half" | "full";

const TIER_RANK: Record<VTier, number> = { still: 0, half: 1, full: 2 };

/**
 * 同屏多张卡时取最重的一档 —— 一张卡要全让,别的卡半让,人就得全让,
 * 否则大卡会被人像盖住一角。
 */
export function heaviestTier(tiers: (VTier | undefined)[]): VTier {
  let best: VTier = "still";
  for (const t of tiers) {
    if (t && TIER_RANK[t] > TIER_RANK[best]) best = t;
  }
  return best;
}

/**
 * 一张卡真正生效的让位档:**只看卡上自己设的**,没设一律「不让」。
 * 9-8 定下:所有卡默认人不动、卡直接盖在人上面;哪张要运镜,去那张卡的
 * 「落位与大小」里自己改。registry 里的 vTier 从此只是「这张卡的建议档」,
 * 面板上提示用,不再参与运行时判断。
 */
export function effectiveTier(params: Record<string, unknown> | undefined): VTier {
  const v = params?.vTier;
  return v === "half" || v === "full" ? v : "still";
}

/** 全让小窗的出厂几何,和 hud.css 里 --vfull-* 是同一组数 */
export const VFULL_DEFAULT = { w: 360, h: 480, right: 48, bottom: 80 };
/** 小窗最小边长:再小就抓不住把手了 */
const VFULL_MIN = 120;

/**
 * 全让小窗的实际几何(竖版画布像素,左上角 + 宽高)。
 * 卡上拖过就用卡上的 vCamX/vCamY/vCamW/vCamH,没拖过 = 出厂的右下角。
 * 夹在画布内,拖出界也不会丢窗。
 */
export function vfullGeom(params: Record<string, unknown> | undefined) {
  const S = STAGE_SIZE.v;
  const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
  const w = Math.min(Math.max(num(params?.vCamW) ?? VFULL_DEFAULT.w, VFULL_MIN), S.w);
  const h = Math.min(Math.max(num(params?.vCamH) ?? VFULL_DEFAULT.h, VFULL_MIN), S.h);
  const x = num(params?.vCamX) ?? S.w - VFULL_DEFAULT.right - w;
  const y = num(params?.vCamY) ?? S.h - VFULL_DEFAULT.bottom - h;
  return {
    x: Math.min(Math.max(x, 0), S.w - w),
    y: Math.min(Math.max(y, 0), S.h - h),
    w,
    h,
  };
}

/** 让位档对应的 class(挂在 .stage-video 上,几何写在 hud.css) */
export function tierClass(tier: VTier): string {
  return tier === "full" ? "is-vfull" : tier === "half" ? "is-vhalf" : "";
}

/* ---------- 让位运镜:按时间轴逐帧算人像框(预览和导出共用一份) ----------
   以前靠 .stage-video 的 CSS 过渡,只有预览有;导出拿不到,成片里人不会让。
   改成纯函数:给定全部卡片和时间,算出人像框。预览和导出调同一个函数,同一时刻画面一致。 */

export type CamBox = { x: number; y: number; w: number; h: number; r: number };
type TierCard = { start: number; end: number; params: Record<string, unknown>; kind?: string };

/** 过渡时长和曲线沿用原来 CSS 那一套:1050ms · cubic-bezier(0.22, 1, 0.36, 1) */
const VT_SEC = 1.05;
function easeVt(p: number) {
  // 牛顿迭代反解 x(s)=p,再取 y(s)
  const [x1, y1, x2, y2] = [0.22, 1, 0.36, 1];
  const bz = (s: number, a: number, b: number) => 3 * a * s * (1 - s) ** 2 + 3 * b * s * s * (1 - s) + s ** 3;
  let s = p;
  for (let i = 0; i < 8; i++) {
    const dx = 3 * x1 * (1 - s) ** 2 + 6 * (x2 - x1) * s * (1 - s) + 3 * (1 - x2) * s * s;
    if (Math.abs(dx) < 1e-6) break;
    s = Math.min(1, Math.max(0, s - (bz(s, x1, x2) - p) / dx));
  }
  return bz(s, y1, y2);
}

const FULLFRAME: CamBox = { x: 0, y: 0, w: STAGE_SIZE.v.w, h: STAGE_SIZE.v.h, r: 0 };
/** 半让:人像占下方这一块,和 hud.css 的 --vhalf-top 同一个数 */
const VHALF_TOP = 700;

/**
 * 专业风相邻两张半让卡:空档短于这个秒数,人不回去。回去要 1.05 秒,这么短的空档只来得及起身又坐下。
 * 空档更长就老实回原位(不留「人沉着、上面没东西」的画面),编排时 lint 的 vtier-gap 会提醒把上一张拉长。
 * 只认 pro- 卡,别的风格行为不变。
 */
export const VT_BRIDGE_SEC = 1.6;
function bridgeTiers<C extends TierCard>(cards: C[]): C[] {
  const halves = cards.filter((c) => c.kind?.startsWith("pro-") && effectiveTier(c.params) === "half").sort((a, b) => a.start - b.start);
  if (halves.length < 2) return cards;
  const until = new Map<C, number>();
  halves.forEach((c, i) => {
    const nx = halves[i + 1];
    if (nx && nx.start - c.end > 0 && nx.start - c.end < VT_BRIDGE_SEC) until.set(c, nx.start);
  });
  return until.size ? cards.map((c) => (until.has(c) ? { ...c, end: until.get(c)! } : c)) : cards;
}

/** 卡片在场窗口:比 start 提前 0.05s 挂载,和编辑台/导出页一致 */
const isOn = (c: TierCard, t: number) => t >= c.start - 0.05 && t < c.end;

/** 某一刻「该落到」的人像框:在场卡里最重的一档 */
function vtierTarget(cards: TierCard[], t: number): CamBox {
  const on = cards.filter((c) => isOn(c, t));
  const tier = heaviestTier(on.map((c) => effectiveTier(c.params)));
  if (tier === "full") {
    const c = on.find((x) => effectiveTier(x.params) === "full")!;
    return { ...vfullGeom(c.params), r: 24 };
  }
  if (tier === "half") return { x: 0, y: VHALF_TOP, w: STAGE_SIZE.v.w, h: STAGE_SIZE.v.h - VHALF_TOP, r: 0 };
  return FULLFRAME;
}
const sameBox = (a: CamBox, b: CamBox) =>
  a.x === b.x && a.y === b.y && a.w === b.w && a.h === b.h && a.r === b.r;

/**
 * 某一刻人像框的实际位置(含过渡中间态)。
 * 目标只会在让位卡的进出场时刻变;从最近一次变化开始,1.05s 内从「变化那一刻的位置」
 * 缓动到新目标 —— 和 CSS 过渡「从当前位置出发」是同一个行为,连续切换也不会跳。
 */
export function vtierCamGeom(cards: TierCard[], t: number): CamBox {
  return camGeomOf(bridgeTiers(cards.filter((c) => effectiveTier(c.params) !== "still")), t);
}
function camGeomOf(tiered: TierCard[], t: number): CamBox {
  const bounds = [...new Set(tiered.flatMap((c) => [c.start - 0.05, c.end]))]
    .filter((b) => b <= t)
    .sort((a, b) => b - a);
  const target = vtierTarget(tiered, t);
  for (const b of bounds) {
    if (t - b >= VT_SEC) break; // 更早的变化早已走完
    const before = vtierTarget(tiered, b - 1e-6);
    if (sameBox(before, vtierTarget(tiered, b))) continue;
    const from = camGeomOf(tiered, b - 1e-6);
    const k = easeVt((t - b) / VT_SEC);
    const mix = (a: number, z: number) => a + (z - a) * k;
    return { x: mix(from.x, target.x), y: mix(from.y, target.y), w: mix(from.w, target.w), h: mix(from.h, target.h), r: mix(from.r, target.r) };
  }
  return target;
}

/** 人像框这一刻是不是满屏原位(满屏 = 导出不用画,原片自己就在) */
export const isFullFrame = (g: CamBox) => sameBox(g, FULLFRAME);

/** 需要让位运镜的时间段(含退场后的 1.05s 过渡):导出抽帧、合成说明用 */
export function vtierWindows(cards: TierCard[]): { start: number; end: number }[] {
  return bridgeTiers(cards.filter((c) => effectiveTier(c.params) !== "still"))
    .map((c) => ({ start: Math.max(0, c.start - 0.05), end: c.end + VT_SEC }));
}

/** 单卡的让位底色:没单独设就返回 undefined(跟全局走)。取值同 OverlayDoc.vtierBg */
export function cardVtierBg(params: Record<string, unknown> | undefined): string | undefined {
  const mode = params?.vtierBgMode;
  if (mode === "transparent") return "transparent";
  if (mode === "color" && typeof params?.vtierBgColor === "string" && /^#[0-9a-f]{6}$/i.test(params.vtierBgColor)) return params.vtierBgColor;
  if (mode === "image" && typeof params?.vtierBgImg === "string" && params.vtierBgImg.startsWith("/")) return params.vtierBgImg;
  return undefined;
}

/** 这一刻让位露出的底:最近开始让位的那张卡自己设了就用它的,否则用全局 */
export function vtierBgAt(cards: TierCard[], t: number, docBg?: string): string | undefined {
  let latest: TierCard | undefined;
  for (const c of cards)
    if (effectiveTier(c.params) !== "still" && c.start - 0.05 <= t && (!latest || c.start >= latest.start)) latest = c;
  return (latest && cardVtierBg(latest.params)) ?? docBg;
}
