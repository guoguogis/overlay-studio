import { isCaptionCardKind, CAPTION_STYLES } from "../captions/timing.mjs";
import { EFFECTS } from "../effects/registry";
import type { OverlayCard } from "./types";
import { CARD_FN } from "../effects/cardFn";

/**
 * 标了功能(fn)的卡:同功能之间换卡,按 cardFn 约定的内容名称原样搬,四套风格通用,不用逐张写映射。
 * 没标功能的旧卡走下面的 M 表,行为不变。
 */
const fnOf = (kind: string) => EFFECTS.find((e) => e.id === kind)?.fn;
const sameFn = (a: string, b: string) => {
  const f = fnOf(a);
  return !!f && f === fnOf(b);
};

/**
 * 换卡时的「内容搬家」映射:每种卡声明自己的
 *  t = 标题字段  b = 正文/条目字段(| 分隔)  r = 节奏字段
 *  from = 从复合条目里取纯文字  to = 把纯文字包成新卡的条目格式  sep = 正文拼接符
 */
interface CMap {
  t?: string;
  b?: string;
  r?: string;
  from?: (s: string) => string;
  to?: (s: string, i: number) => string;
  sep?: string;
}

const stripIcon = (s: string) => (s.includes(",") ? s.split(",").slice(1).join(",") : s);
const stripTag = (s: string) => {
  const parts = s.split(",");
  return parts.length > 1 ? parts.slice(1).join(" · ") : s;
};
const numTag = (s: string, i: number) => `${String(i + 1).padStart(2, "0")},${s},`;

const M: Record<string, CMap> = {
  ...Object.fromEntries(EFFECTS.filter(d => d.stylePack?.component.startsWith("semantic-")).map(d =>
    [d.id, d.controls.some(c => c.key === "items") ? { t: "title", b: "items" } : { b: "title" }],
  )),
  ...Object.fromEntries(CAPTION_STYLES.map(s => [`caption-${s}`, { b: "title" } ])),
  "variety-impact": { b: "title" },
  "variety-reaction": { b: "title" },
  "variety-bubble": { b: "title" },
  "variety-reveal": { b: "title" },
  "variety-versus": { b: "title" },
  "variety-score": { b: "title" },
  "variety-vote": { t: "title", b: "items" },
  "variety-countdown": { b: "title" },
  "variety-mission": { t: "title", b: "items" },
  "variety-award": { b: "title" },
  "variety-nameplate": { b: "title" },
  "variety-qa": { b: "title" },
  "variety-ranking": { t: "title", b: "items" },
  "variety-photo": { b: "title" },
  "variety-celebrate": { b: "title" },
  "cyber-neon": { b: "title" },
  "cyber-terminal": { t: "title", b: "items" },
  "cyber-alert": { b: "title" },
  "cyber-identity": { t: "title", b: "items" },
  "cyber-target": { b: "title" },
  "cyber-radar": { t: "title", b: "items" },
  "cyber-energy": { b: "title" },
  "cyber-data": { t: "title", b: "items" },
  "cyber-network": { t: "title", b: "items" },
  "cyber-flow": { t: "title", b: "items" },
  "cyber-hologram": { t: "title", b: "items" },
  "cyber-access": { b: "title" },
  "cyber-map": { b: "title" },
  "cyber-spectrum": { b: "title" },
  "cyber-mission": { t: "title", b: "items" },

  "ui-notes": { t: "title", b: "items" },
  "ui-checklist": { t: "title", b: "items" },
  "ui-search": { t: "title", b: "items" },
  "ui-chat": { t: "title", b: "items" },
  "ui-notification": { b: "title" },
  "ui-calendar": { b: "title" },
  "ui-browser": { b: "title" },
  "ui-files": { t: "title", b: "items" },
  "ui-loading": { b: "title" },
  "ui-cursor": { b: "title" },
  "scrap-paper": { b: "title" },
  "scrap-note": { b: "title" },
  "scrap-photo": { b: "title" },
  "scrap-clipping": { b: "title" },
  "scrap-tape": { b: "title" },
  "scrap-markup": { b: "title" },
  "zine-headline": { b: "title" },
  "zine-poster": { b: "title" },
  "zine-tear": { b: "title" },
  "zine-stamp": { b: "title" },
  "zine-xerox": { b: "title" },
  "retro-window": { b: "title" },
  "retro-loading": { b: "title" },
  "retro-error": { b: "title" },
  "retro-timestamp": { b: "title" },
  "retro-vhs": { b: "title" },
  "retro-files": { t: "title", b: "items" },
  "cinema-location": { b: "title" },
  "cinema-date": { b: "title" },
  "cinema-chapter": { b: "title" },
  "cinema-quote": { b: "title" },
  "cinema-lowerthird": { b: "title" },
  "cinema-frame": { b: "title" },
  "soft3d-number": { b: "title" },
  "soft3d-type": { b: "title" },
  "soft3d-button": { b: "title" },
  "soft3d-object": { b: "title" },
  "soft3d-icon": { b: "title" },
  "soft3d-arrow": { b: "title" },
  "soft3d-data": { t: "title", b: "items" },

  "kinetic-keyword": { b: "title" },
  "kinetic-reveal": { b: "title" },
  "kinetic-bounce": { b: "title" },
  "kinetic-stretch": { b: "title" },
  "kinetic-slide": { b: "title" },
  "kinetic-rotate": { b: "title" },
  "kinetic-hero": { b: "title" },
  "kinetic-focus": { b: "title" },
  "editorial-title": { b: "title" },
  "editorial-quote": { b: "title" },
  "editorial-info": { t: "title", b: "items" },
  "editorial-index": { b: "title" },
  "editorial-label": { b: "title" },
  "editorial-divider": { b: "title" },
  "glass-card": { b: "title" },
  "glass-panel": { t: "title", b: "items" },
  "glass-tag": { b: "title" },
  "glass-button": { b: "title" },
  "glass-orb": { b: "title" },
  "kinetic-words": { b: "chunks", r: "holdMs" },
  "karaoke-line": { b: "words", r: "wordMs" },
  "number-beats": { b: "points", r: "holdMs" },
  "word-spin": { b: "words", r: "spinMs" },
  "outline-tree": { t: "root", b: "kids", r: "stepMs" },
  "type-shift": { b: "lines" },
  "marker-highlight": { b: "text", sep: "," },
  "blur-text": { b: "text", r: "staggerMs" },
  "decrypt-text": { b: "text", sep: " " },
  "true-focus": { b: "words", r: "focusMs" },
  "pain-points": { t: "kicker", b: "pains", r: "stepMs" },
  "term-card": { t: "term", b: "def", sep: "," },
  "steer-hint": { t: "head", b: "points" },
  checklist: { t: "title", b: "items", r: "stepMs" },
  "quote-cite": { b: "quote", sep: "," },
  "punch-pill": { b: "text", sep: " · " },
  "quote-lockup": { b: "quote" },
  "step-timeline": { t: "title", b: "steps" },
  "flow-chart": { t: "title", b: "nodes", r: "stepMs" },
  "ecosystem-hub": { t: "hub", b: "icons", from: stripIcon, to: (s) => `✦,${s}` },
  "chip-cluster": { t: "title", b: "chips", from: stripIcon, to: (s) => `✦,${s}`, r: "stepMs" },
  "card-swap": { b: "cards", from: stripTag, to: numTag, r: "swapMs" },
  "stepper-flow": { b: "steps", r: "stepMs" },
  "magic-bento": { b: "cells", from: stripTag, to: numTag, r: "spotMs" },
  converge: { t: "core", b: "nodes" },
  "focus-card": { b: "items", r: "stepMs" },
};

const GENERIC = ["theme", "accent", "offsetX", "offsetY", "scale", "speed"];

/** 把旧卡参数尽量翻译成新卡参数:通用设置 + 落位 + 标题 + 条目 + 节奏 */
export function swapCardParams(
  oldKind: string,
  old: Record<string, unknown>,
  newKind: string,
): Record<string, unknown> {
  const def = EFFECTS.find((e) => e.id === newKind);
  if (!def || oldKind === newKind || !canSwapCardKind(oldKind, newKind)) return old;
  const dflt = def.defaults as Record<string, unknown>;
  const p: Record<string, unknown> = { ...dflt };

  for (const k of GENERIC) if (old[k] !== undefined) p[k] = old[k];

  // 落位:position / side 互通(left/right 直接带过去)
  const pos = (old.position ?? old.side) as string | undefined;
  if (pos) {
    // 不同卡的锚点枚举不同,不能把 left 填给只支持 top/bottom/center 的卡。
    // 无效 class 会让卡失去定位,看起来像替换后消失。
    for (const key of ["position", "side"]) {
      const control = def.controls.find((c) => c.key === key && c.type === "select");
      if (control?.type === "select" && control.options.some((o) => o.value === pos)) p[key] = pos;
    }
  }

  const fn = fnOf(oldKind);
  if (fn && sameFn(oldKind, newKind)) {
    const spec = CARD_FN[fn];
    const from = EFFECTS.find((e) => e.id === oldKind)?.contentOut?.(old) ?? old;
    for (const k of [...spec.required, ...spec.optional, "titleSize", "itemSize"]) {
      // 下拉项只认新卡自己的取值(别的风格的 side 写法不一样),不在选项里就留新卡默认
      const sel = def.controls.find((c) => c.key === k && c.type === "select");
      if (sel?.type === "select" && from[k] !== undefined && !sel.options.some((o) => o.value === from[k])) continue;
      // 同名不同义:手账作品墙的 count 是没素材时的占位张数(数字),专业/财经的 count 是一行「120+」。类型对不上就当旧卡没有这项
      const clash = k === "count" && typeof from[k] !== typeof dflt[k];
      if (from[k] !== undefined && !clash) p[k] = from[k];
      // 旧卡没有的选填内容不留新卡的示范文案,否则和带过来的内容对不上
      else if (typeof dflt[k] === "string" && (spec.optional as readonly string[]).includes(k)) p[k] = "";
    }
    return p;
  }

  const om = M[oldKind];
  const nm = M[newKind];
  if (om && nm) {
    if (om.t && nm.t && old[om.t] != null) p[nm.t] = old[om.t];
    if (om.b && nm.b && old[om.b] != null) {
      const items = String(old[om.b])
        .split("|")
        .map((s) => (om.from ? om.from(s.trim()) : s.trim()))
        .filter(Boolean);
      if (items.length) {
        p[nm.b] = items.map((s, i) => (nm.to ? nm.to(s, i) : s)).join(nm.sep ?? "|");
      }
    }
    if (om.r && nm.r && old[om.r] != null) p[nm.r] = old[om.r];
  }

  if (isCaptionCardKind(oldKind) && isCaptionCardKind(newKind)) {
    for (const key of ['title','keyword','subtitle','font','strokeOn','strokeW','strokeColor','captionSize','captionY','captionBottom','captionColor','captionSpeed','captionEmphasis','captionSound','captionVolume']) {
      if (old[key] !== undefined) p[key] = old[key];
    }
  }
  // 计数字段跟着条目数走:打勾数 / 揭示到第几章,别留模板默认值
  if (nm?.b && typeof p[nm.b] === "string") {
    const n = String(p[nm.b]).split("|").filter((s) => s.trim()).length;
    if ("checked" in dflt) p.checked = n;
    if ("revealed" in dflt) p.revealed = n;
  }
  return p;
}

/** 两种卡之间能否自动搬正文内容(搬不了时调用方给用户明确提示) */
export function canCarryContent(oldKind: string, newKind: string): boolean {
  return sameFn(oldKind, newKind) || Boolean(M[oldKind]?.b && M[newKind]?.b);
}


/** 编辑台仅接受本档已注册的卡。 */
export function canSwapCardKind(oldKind: string, newKind: string): boolean {
  return EFFECTS.some((e) => e.id === oldKind) &&
    EFFECTS.some((e) => e.id === newKind)
    && (oldKind === newKind || canCarryContent(oldKind, newKind));
}

/** 换回曾用的类型时直接恢复快照,不再对已转换过的文字做第二遍有损转换。 */
export function swapOverlayCard(
  card: OverlayCard,
  kind: string,
  center: boolean,
  carryContent = true,
): OverlayCard {
  if (card.kind === kind || !canSwapCardKind(card.kind, kind)) return card;
  const saved = card.kindBackups?.[kind];
  const params = structuredClone(saved?.params ?? (carryContent
    ? swapCardParams(card.kind, card.params, kind)
    : EFFECTS.find((e) => e.id === kind)!.defaults));
  const next: OverlayCard = {
    ...card, kind, params,
    seg: saved ? saved.seg : card.seg,
    previousKind: card.kind,
    initialKind: card.initialKind ?? {
      kind: card.kind, params: structuredClone(card.params), ...(card.seg ? { seg: card.seg } : {}),
    },
    kindBackups: {
      ...card.kindBackups,
      [card.kind]: { params: structuredClone(card.params), ...(card.seg ? { seg: card.seg } : {}) },
    },
  };
  if (center) {
    // 原卡的位移/倍率是按原尺寸调的,不能直接套到尺寸不同的新卡上。
    // 分组布局会覆盖独立锚点,居中时脱离分组,原分组仍保存在快照中。
    next.seg = undefined;
    Object.assign(params, { centerOnStage: !isCaptionCardKind(kind), offsetX: 0, offsetY: 0 });
    params.scale = 1;
  }
  return next;
}

/** 恢复第一次换卡前的选择和完整参数,不受「换卡后居中」或后续类型快照影响。 */
export function restoreInitialCard(card: OverlayCard): OverlayCard {
  const initial = card.initialKind;
  if (!initial || !EFFECTS.some((e) => e.id === initial.kind)) return card;
  if (card.kind === initial.kind && card.seg === initial.seg &&
    JSON.stringify(card.params) === JSON.stringify(initial.params)) return card;
  return {
    ...card, kind: initial.kind, params: structuredClone(initial.params), seg: initial.seg,
    previousKind: card.kind !== initial.kind ? card.kind : card.previousKind,
    kindBackups: { ...card.kindBackups,
      [card.kind]: { params: structuredClone(card.params), ...(card.seg ? { seg: card.seg } : {}) },
    },
  };
}
