import { EFFECT_GROUPS } from "./registry";
import { EFFECTS } from "./registry";
import { camFrameGeom, pipShrinkGeom } from "./hud/camGeom";
import { layoutShotFrame } from "./hud/layoutGeom";
import { effectiveTier, isFullFrame, stageSize, vtierCamGeom, type StageRatio } from "../stage";
import { blockMove, camAvoidMove, camFocus, isNoMove, isSmallWindow, trailOffset, TRAIL_MID, TRAIL_N, type CamSample, type Rect } from "./stageAvoid";


/** 这张卡属于哪套风格。分组写了 set: xxxSet 才算 */
export function styleSetOf(effectId: string | undefined) {
  if (!effectId) return undefined;
  return EFFECT_GROUPS.find((g) => g.set && g.effects.some((e) => e.id === effectId))?.set;
}

const overlaps = (a: { start?: number; end?: number }, b: { start?: number; end?: number }) => (a.start ?? 0) < (b.end ?? Infinity) && (a.end ?? Infinity) > (b.start ?? 0);

type StyleCard = { kind: string; start?: number; end?: number; params: Record<string, unknown> };
const on = (c: StyleCard, s: number) => (c.start ?? 0) <= s && s < (c.end ?? Infinity);
/** 全屏卡收字幕和章节条的快慢:进场盖严前收好,退场时放回来 */
const HIDE_SEC = 0.3;
/** 用户手动拖过块:听用户的,不自动让 */
const dragged = (m: Record<string, unknown>) => Object.keys(m).some((k) => /(DX|DY)$/.test(k) && k !== "cardDX" && k !== "cardDY" && !!Number(m[k]));
/** 取景写在 object-position 里:拆出来交给 camFocus,算出的脸和画面对得上 */
const focusOf = (pos: string | undefined) => {
  const m = /^\s*([\d.]+)%\s+([\d.]+)%/.exec(pos ?? "");
  return m ? { focusX: Number(m[1]), focusY: Number(m[2]) } : {};
};

/**
 * 同屏协调,编辑台和导出挑当前卡之前都过一遍(同 withCamChain),两边一致。怎么让见 stageAvoid.ts:
 * - 这一刻前后各时刻人占的窗 → __camTrail(运镜卡、cam-frame、layout-shot、pip-shrink、小头像、竖版让位都算),当前的框 → __camBox;
 * - 字幕默认占的一条 → __capBox,采样里带那一刻字幕真正的位置;
 * - 写了 holdZone 的卡 → __holds,别的卡躲它;字幕拿 __holdTrail,只躲这一刻真正在场的,follow 的块跟着卡一起躲窗;
 * - 常驻层(fn=persistent)拿 __spotTrail:这一刻内容卡占着哪,压到就换角;
 * - 写了 barZone 的章节条 → 内容卡拿 __bar 躲它,字幕把它并进 __holds;全屏卡盖着时字幕和章节条拿 __capHide 收掉;
 * - 写了 blockZone 的内容卡 → __move:这一刻整张卡该怎么挪(节目组);
 * - fn=camera 的卡自带整屏纸,一律排到最前画,不会把先放进编排的内容卡盖住;同屏没内容卡时带 __solo。
 * t 是当前秒。只给风格卡加参数,老卡原样返回。
 */
export function withStyleDoc<C extends StyleCard>(cards: C[], ratio: StageRatio, t = 0): C[] {
  const defOf = (c: StyleCard) => EFFECTS.find((e) => e.id === c.kind);
  // 同屏没有风格卡:老卡原样返回(连数组都不换)
  if (!cards.some((c) => styleSetOf(c.kind))) return cards;
  const merged = (c: StyleCard): Record<string, unknown> => ({ ...(defOf(c)?.defaults as Record<string, unknown>), ...c.params });
  const stage = stageSize(ratio);
  const isContent = (c: StyleCard) => { const fn = defOf(c)?.fn; return fn !== "camera" && fn !== "caption" && fn !== "persistent"; };
  const soloOf = (c: StyleCard) => defOf(c)?.fn === "camera" && !cards.some((o) => o !== c && overlaps(o, c) && isContent(o));
  const cams = cards.filter((c) => c.kind === "cam-frame" || defOf(c)?.camZoneAt);
  const pips = cards.filter((c) => { const d = defOf(c); return c.kind === "pip-shrink" || c.kind === "layout-shot" || (!!d?.pipAt && !d.camZoneAt && (!d.pipWhen || d.pipWhen(merged(c)))); });
  const tiered = ratio === "v" && cards.some((c) => effectiveTier(c.params) !== "still");
  const caps = cards.filter((c) => defOf(c)?.captionZone);
  const holders = cards.filter((c) => defOf(c)?.holdZone);
  const layers = cards.filter((c) => defOf(c)?.fn === "persistent");
  const bars = cards.filter((c) => defOf(c)?.barZone);
  if (!cams.length && !caps.length && !pips.length && !tiered && !holders.length && !layers.length && !bars.length) return cards;
  // 竖版有人下沉时章节条整片固定在上沿:放在贴底处会被下沉的人顶来顶去,还横切内容块
  const barHigh = (c: StyleCard) => ratio === "v" && tiered && !Number(c.params.offsetY);
  const barRect = (c: StyleCard) => defOf(c)!.barZone!({ ...merged(c), __barHigh: barHigh(c) }, ratio);
  const barFor = (c: StyleCard) => bars.filter((b) => b !== c && overlaps(b, c)).map(barRect).find(Boolean) ?? null;
  /** 这一刻全屏卡盖着(def.vTier = full 的风格卡):字幕和章节条收掉,0~1 */
  const fullK = cards.reduce((k, c) => {
    if (defOf(c)?.vTier !== "full" || !styleSetOf(c.kind)) return k;
    const s = c.start ?? 0, e = c.end ?? Infinity;
    return Math.max(k, Math.min(Math.max(0, Math.min(1, (t - s) / HIDE_SEC)), Math.max(0, Math.min(1, (e - t) / HIDE_SEC))));
  }, 0);
  const hasWindow = cams.length > 0 || pips.length > 0 || tiered;

  /** s 秒人占的窗。铺满画面就当没有 */
  const sampleAt = (s: number): CamSample | null => {
    const cam = cams.find((c) => on(c, s));
    if (cam) {
      const d = defOf(cam);
      const m: Record<string, unknown> = { ...merged(cam), __solo: soloOf(cam) };
      const box = d?.camZoneAt ? d.camZoneAt(m, ratio, Math.max(0, s - (cam.start ?? 0))) : camFrameGeom(cam.params, ratio);
      return { box, face: camFocus(box, stage, m).face, small: isSmallWindow(box, stage) };
    }
    const pip = pips.find((c) => on(c, s));
    let g: { x: number; y: number; w: number; h: number; focus?: string } | null | undefined;
    if (pip) {
      const el = s - (pip.start ?? 0), total = (pip.end ?? el + 12) - (pip.start ?? 0);
      const d = defOf(pip);
      if (pip.kind === "pip-shrink") g = pipShrinkGeom(merged(pip), ratio, el, total - el);
      else if (pip.kind === "layout-shot") {
        const f = layoutShotFrame(merged(pip) as Parameters<typeof layoutShotFrame>[0], stage.w, stage.h, el, total - el);
        g = { x: f.head[0], y: f.head[1], w: f.head[2], h: f.head[3], focus: f.camStyle.objectPosition as string | undefined };
      } else g = d?.pipAt?.(merged(pip), ratio, el, total, true);
    }
    // pipAt 返回 undefined = 这一刻卡不接管口播(节目组的小头像关着、还没出现):照竖版让位算
    if (g === undefined && tiered) {
      const box = vtierCamGeom(cards as unknown as { start: number; end: number; params: Record<string, unknown> }[], s);
      g = isFullFrame(box) ? null : box;
    }
    if (!g || g.w * g.h > stage.w * stage.h * 0.85) return null;
    const box = { x: g.x, y: g.y, w: g.w, h: g.h };
    // 卡报了取景点(节目组运镜卡、layout-shot)就按它找脸,预览里的脸和算的对得上
    const face = camFocus(box, stage, g.focus ? { camShape: pip ? merged(pip).camShape : undefined, ...focusOf(g.focus) } : {}).face;
    // 人下沉是卡自己排版时就算好的(内容到 y≈890,头顶那段背景能用),内容块不用再躲。按窗顶躲的话所有卡都缩小,字就小了
    if (!pip && g.w >= stage.w) return { box, face, small: false, sunk: true };
    return { box, face, small: isSmallWindow(box, stage) };
  };
  const capCard = caps[0];
  const capHeight = (c: StyleCard) => (capCard && capCard !== c && overlaps(capCard, c) ? defOf(capCard)!.captionZone!(merged(capCard), ratio).h : 0);
  const zoneOf = (h: StyleCard) => defOf(h)!.holdZone!(merged(h), ratio, { cam: hasWindow, capH: capHeight(h) });
  const holdsFor = (c: StyleCard) => holders.filter((h) => h !== c && overlaps(h, c)).map(zoneOf).filter(Boolean) as Rect[];
  /** s 秒真正在场的不让的块。follow 的块跟着卡一起躲窗,字幕要躲的是卡真正待的地方 */
  const holdsAt = (c: StyleCard, s: number, sample: CamSample | null) => holders.filter((h) => h !== c && on(h, s)).map((h) => {
    const z = zoneOf(h);
    if (!z?.follow) return z;
    const m = camAvoidMove(sample?.box, stage, z);
    return { x: z.x * m.k + m.dx, y: z.y * m.k + m.dy, w: z.w * m.k, h: z.h * m.k };
  }).filter(Boolean) as Rect[];
  /** 字幕要躲的:这一刻在场的不让的块 + 章节条。内容块躲条走 __bar,不和窗并成一块 */
  const capHoldsAt = (cap: StyleCard, at: number, s: CamSample | null) => { const b = barFor(cap); return b ? [...holdsAt(cap, at, s), b] : holdsAt(cap, at, s); };
  const bandAt = (cap: StyleCard, s: CamSample | null, at = t) => defOf(cap)!.captionZone!({ ...merged(cap), __holds: capHoldsAt(cap, at, s), __camNow: s }, ratio);
  const raw = hasWindow ? Array.from({ length: TRAIL_N }, (_, i) => sampleAt(t + trailOffset(i))) : [];
  const spotted = cards.filter((c) => isContent(c) && defOf(c)?.spotAt);
  const spotsAt = (s: number) => spotted.filter((c) => on(c, s)).flatMap((c) => { const m = merged(c), dx = Number(m.boxDX) || 0, dy = Number(m.boxDY) || 0; return defOf(c)!.spotAt!(m, ratio).map((r) => ({ ...r, x: r.x + dx, y: r.y + dy })); });
  const anyCam = raw.some(Boolean);
  const paper = cams.some((c) => on(c, t) && defOf(c)?.fn === "camera");

  const order = (c: C) => (defOf(c)?.fn === "camera" ? 0 : 1);
  return cards.slice().sort((a, b) => order(a) - order(b)).map((c) => {
    if (!styleSetOf(c.kind)) return c;
    const def = defOf(c);
    const self = def?.camZoneAt || c.kind === "cam-frame" || pips.includes(c);
    const cap = capCard && capCard !== c && overlaps(capCard, c) ? capCard : undefined;
    const isCap = !!def?.captionZone;
    const bar = isCap || isContent(c) ? barFor(c) : null;
    const holds = isCap && bar ? [...holdsFor(c), bar] : holdsFor(c);
    const extra: Record<string, unknown> = {};
    if (def?.barZone) { if (barHigh(c)) extra.__barHigh = true; if (fullK > 0) extra.__capHide = fullK; }
    if (isCap && fullK > 0) extra.__capHide = fullK;
    if (isContent(c) && bar) extra.__bar = bar;
    if (def?.fn === "camera") extra.__solo = soloOf(c);
    if (anyCam && !self) {
      extra.__camTrail = raw.map((s, i) => (s && cap ? { ...s, cap: bandAt(cap, s, t + trailOffset(i)) } : s));
      if (raw[TRAIL_MID]) extra.__camBox = raw[TRAIL_MID]!.box;
    }
    if (cap) { extra.__capBox = bandAt(cap, null); extra.__capH = capHeight(c); }
    if (holds.length) extra.__holds = holds;
    if (holders.length && def?.captionZone) extra.__holdTrail = Array.from({ length: TRAIL_N }, (_, i) => capHoldsAt(c, t + trailOffset(i), raw[i] ?? null));
    if (spotted.length && def?.fn === "persistent") extra.__spotTrail = Array.from({ length: TRAIL_N }, (_, i) => spotsAt(t + trailOffset(i)));
    if (paper && !self) extra.__paper = true;
    const m = merged(c);
    const zone = !self && def?.fn !== "pointer" ? def?.blockZone?.(m, ratio) : undefined;
    if (zone && !dragged(m) && (extra.__camTrail || extra.__capBox)) {
      // 量出来的框是没缩放的:先按「卡片大小 / 位置」换算,cardSize 绕舞台中心
      const k = (Number(m.cardSize) || 100) / 100;
      const b = {
        x: stage.w / 2 + (zone.x - stage.w / 2) * k + (Number(m.cardDX) || 0) + (Number(m.offsetX) || 0),
        y: stage.h / 2 + (zone.y - stage.h / 2) * k + (Number(m.cardDY) || 0) + (Number(m.offsetY) || 0),
        w: zone.w * k,
        h: zone.h * k,
      };
      const mv = blockMove(extra, stage, b, zone.edge);
      if (!isNoMove(mv)) extra.__move = mv;
    }
    if (!Object.keys(extra).length) return c;
    return { ...c, params: { ...c.params, ...extra } };
  });
}
