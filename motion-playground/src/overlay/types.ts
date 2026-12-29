import { CARD_FN } from "../effects/cardFn";
import {validateParams} from './validateParams';
import {validateSrtLines, type SrtLine} from './srt';
import { isCaptionCardKind } from "../captions/timing.mjs";
import { EFFECTS } from "../effects/registry";
import { MOTION_STYLES } from "../effects/styles/catalog";
import { STYLE_PACKS } from "../effects/stylePacks";
import { parseRecipe, type StyleRecipe } from "../effects/styleRecipe";
import type { StageRatio } from "../stage";

/** 时间轴上的一张动效卡 */
export interface OverlayCard {
  id: string; // 唯一标识,如 "card-1"
  kind: string; // 卡片类型 = 特效 id(registry 里的 31 种之一)
  start: number; // 出现时间(秒,来自 SRT)
  end: number; // 消失时间(秒)
  /** 段落分组:同 seg 的卡进左列自动顺排容器(段头卡是整段拖拽把手) */
  seg?: string;
  /** 检查器忽略标记(用户主动决定):true = 整卡免检;数组 = 忽略指定规则名 */
  lintOff?: boolean | string[];
  /**
   * 这一段的逻辑关系(集合/对照/因果…),写在段头卡上管整个 seg。
   * 语义闸门第 8 条据此检查板上的行型对不对 —— 见 版式预设.md。
   */
  rel?: string;
  /** 故意不按预设来的理由。写了就放行,但理由会打印出来给人看 */
  relWhy?: string;
  params: Record<string, unknown>; // 该特效的参数(缺省字段用特效默认值补齐)
  /** 换卡前各类型的完整参数,用于无损换回;与自动存档/JSON 一起保存。 */
  kindBackups?: Record<string, { params: Record<string, unknown>; seg?: string }>;
  previousKind?: string;
  /** 首次换卡前的独立快照,后续换回/编辑同类型也不能覆盖。 */
  initialKind?: { kind: string; params: Record<string, unknown>; seg?: string };
}

/** 旧工程的字幕卡用整卡 scale 调大小；载入时折算为唯一的字号参数。 */
export function normalizeCaptionParams(kind: string, source: Record<string, unknown>): Record<string, unknown> {
  if (kind !== "caption-track" && !isCaptionCardKind(kind)) return source;
  const { scale: oldScale, ...params } = source;
  const factor = Number(oldScale);
  if (!Number.isFinite(factor) || factor <= 0 || factor === 1) return params;
  const size = Number(params.captionSize) || 44;
  params.captionSize = Math.min(200, Math.max(12, Math.round(size * factor)));
  if (Array.isArray(params.lineStyles)) {
    params.lineStyles = params.lineStyles.map((style: unknown) => {
      if (!style || typeof style !== "object" || Array.isArray(style)) return style;
      const line = style as Record<string, unknown>;
      const lineSize = Number(line.captionSize);
      return Number.isFinite(lineSize) && lineSize > 0
        ? { ...line, captionSize: Math.min(200, Math.max(12, Math.round(lineSize * factor))) }
        : line;
    });
  }
  return params;
}

/**
 * 底幕先画:选了「置于底层」的 glass-pane 排到渲染列表最前,
 * 配合 CSS 里的 z0,底幕就真的在所有卡下面——不管它在时间轴里排第几张。
 * (sort 是稳定的,其余卡的相对顺序不动)
 */
export function backdropFirst<T extends OverlayCard>(cards: T[]): T[] {
  const rank = (c: T) => {
    if (c.kind === "frost-screen") return 0;
    // 专业风运镜卡铺满屏底色,内容卡要站在它上面
    if (c.kind === "pro-pip" || c.kind === "pro-cornercam" || c.kind === "pro-splitcam" || c.kind === "pro-split") return 0;
    if (c.kind === "dot-stage") return (c.params.layer ?? "back") !== "front" ? 0 : 1;
    return c.kind === "glass-pane" && (c.params.layer ?? "back") !== "front" ? 0 : 1;
  };
  return cards.slice().sort((a, b) => rank(a) - rank(b));
}

/** 退场淡出时长(秒):卡片在 end 前留这么久整卡溶解 */
export const OUTRO_SEC = 0.3;

/**
 * 退场淡出:返回卡片在 t 时刻的整卡不透明度(0~1)。
 *
 * 可见区间是左闭右开(t >= start && t < end),走到 end 那一刻卡片直接从 DOM 卸掉,
 * 没有播退场动画的余地 —— 只能硬切。时间轴末尾又常有好几张卡的 end 压在同一秒
 * (常驻章节条/字幕层 + 结尾卡),于是最后一帧不是「某张卡没了」,而是「全场清空」,
 * 看着就是闪一下。这里赶在卸载前先把它淡掉。
 *
 * 淡出全程在 end 之前走完,不会和下一张卡叠在一起。
 * 逐帧算成定值、不走 CSS transition —— 导出是虚拟时间,过渡不可信。
 */
export function outroFade(t: number, card: { start: number; end: number; kind?: string; params?: Record<string, unknown> }): number {
  // 版式运镜接下一张:不淡出,下一张从它的框位直接变过去(见 layoutGeom.withLayoutChain)
  if (card.params?.__chainOut === true) return 1;
  if (card.kind && isCaptionCardKind(card.kind)) return 1; // Keep the complete SRT cue readable until its end.
  if (card.kind && EFFECTS.find((e) => e.id === card.kind)?.selfExit) return 1; // 卡自己演退场
  // 短卡不能让淡出吃掉大半条命:淡出最多占自身时长的四分之一
  const fade = Math.min(OUTRO_SEC, Math.max(0, card.end - card.start) * 0.25);
  if (fade <= 0) return 1;
  const left = card.end - t;
  if (left >= fade) return 1;
  return Math.min(1, Math.max(0, left / fade));
}

/** Overlay 工程文件(Skill 生成 / Studio 导入导出) */
export interface OverlayDoc {
  version: 1;
  fontAssets?: {family:string;weight?:string;url:string}[];
  projectId?: string;
  /** 明确保存的图层顺序；旧档仍按时间顺序迁移。 */
  layerOrder?: "manual";
  reviewOrigin?: OverlayDoc;
  projectName?: string;
  previewVideo?: string;
  srt?: SrtLine[];
  theme?: "dark" | "light"; // 全局主题,卡片 params.theme 可覆盖
  /** 全局画布底色透明；选择透明时会批量关闭当前卡片底板，之后仍可逐卡调整。 */
  canvasTransparent?: boolean;
  /** 是否显示/导出字幕卡。缺省为 true，兼容旧编排。 */
  captionsVisible?: boolean;
  /** Whether SRT becomes a generated caption track; legacy projects remain reference-only. */
  autoSrt?: boolean;
  /** 文字可读性光晕(默认关;true 才开)——开了字会发虚,按画面自己定 */
  glow?: boolean;
  /** 压实:把半透明的底色/边框整体加深,亮画面上不发虚。整片一个开关 */
  solid?: boolean;
  /** 呼吸感:卡片落定后微动(手持镜头、漂浮、落地余震、跟随)+ 信息板全套活力。整片一个开关,默认关;单卡可用 params.breath 改 */
  breath?: boolean;
  /** 醒目:plate 垫底板 / outline 不垫底板(描边 + 硬投影) / bare 新动效·无底板;缺省 = 关。单卡可用 params.emph 改 */
  emph?: "plate" | "outline" | "bare";
  /** 整片配方:键是风格目录名(fin、scrap…),单卡可用 params.recipe 和自己的参数覆盖 */
  styleKits?: Record<string, StyleRecipe>;
  /** 全局简约模式。各风格按自己的规则只保留核心内容。 */
  minimalMode?: boolean;
  /** 全局口播视频(H264):运镜卡 camSrc 留空时导出统一用它,按时间轴自动对位 */
  cam?: string;
  /** 只导出单张卡时卡被挪到 0 秒:口播画面要往后对 camShift 秒,才对得上原来的口型 */
  camShift?: number;
  /** 竖版让位时人像挪开后露出的底:空 = 默认深色,"#rrggbb" = 自选颜色,"/demo/x.jpg" = 自己上传的图片(铺满),"transparent" = 透明(剪映里自己垫背景) */
  vtierBg?: string;
  /** 导出时的人物视频缩放；与工作台的预览视频缩放保持一致。 */
  videoScale?: number;
  /** 全局字体(src/assets/fonts/ 里的文件名):空 = 默认 IBM Plex Sans SC */
  font?: string;
  /** 导出帧率:跟原片一致。缺省 = 29.97(NTSC 相机/手机);录屏和 50/60 帧原片选对应值,否则片尾会漂 */
  exportFps?: number;
  /** 皮肤(hud.css 的 data-skin 令牌组):rose/iris/dawn,空 = 默认现状配色 */
  skin?: string;
  /** 全局风格 ID:同时驱动预览、工程保存和导出的材质、形状与字体；空值为原始 HUD */
  style?: string;
  /** 画幅:h = 16:9 横版(默认),4:3 = 1440×1080,v = 9:16 竖版。缺省 = 横版,老工程文件行为不变 */
  ratio?: StageRatio;
  /** 侧边色块(仅 sketch 风格):卡片左缘一道漫画感色带,hex 颜色,空 = 不要色块 */
  sideColor?: string;
  /** 全局文字色:盖住皮肤自带的 --hud-ink(主文字),次要文字自动按同色降透明度。
   *  空 = 用皮肤默认值。这是「盖一层」,不改各卡参数,随时清空即恢复。 */
  inkColor?: string;
  /** 全局文字色的最近修改顺序；单卡可用 __textColorRev 覆盖它。 */
  inkColorRev?: number;
  cards: OverlayCard[];
}

/**
 * 校验 + 规范化:补默认参数，保留保存时的图层顺序。
 *
 * 认不出的卡**跳过,不作废整份编排**。以前一见 unknown kind 就整份
 * 返回错误 —— 基础版卡少,拿到一份用专业版做的编排,用户看到的是「导入失败」
 * 四个字,像是软件坏了,而其余十几张明明都放得出来。跳过的卡放进 dropped 带出去,
 * 由调用方明说少了哪几张,别让它无声消失。
 *
 * 只有「连 cards 数组都没有」这类根本不是编排的输入才整份拒绝。
 */
export function parseOverlay(raw: unknown): {
  doc?: OverlayDoc;
  error?: string;
  /** 被跳过的卡:kind = 认不出的类型,n = 这份编排里有几张 */
  dropped?: { kind: string; n: number }[];
} {
  try {
    const parsed = typeof raw === "string" ? JSON.parse(raw) : raw;
    // Recovery downloads also accept the autosave envelope used by previous versions.
    const o = parsed?.overlay && Array.isArray(parsed.overlay.cards)
      ? {...parsed.overlay,srt:parsed.overlay.srt??parsed.srt??[],previewVideo:parsed.overlay.previewVideo??parsed.videoUrl}
      : parsed;
    if (!o || !Array.isArray(o.cards)) return { error: "缺少 cards 数组" };
    if(o.cards.length>10000)return {error:'卡片超过 10,000 张，请拆分工程'};
    const srt = o.srt === undefined ? undefined : validateSrtLines(o.srt);
    const ids = new Set<string>();
    const cards: OverlayCard[] = [];
    const dropCount = new Map<string, number>();
    for (let i = 0; i < o.cards.length; i++) {
      const c = o.cards[i];
      if(!c || typeof c!=="object" || Array.isArray(c)) return {error: `第 ${i+1} 张卡必须是对象`};
      const def = EFFECTS.find((e) => e.id === c.kind);
      if (!def) {
        const k = String(c?.kind ?? "(没写 kind)");
        dropCount.set(k, (dropCount.get(k) ?? 0) + 1);
        continue;
      }
      if (!Number.isFinite(c.start) || !Number.isFinite(c.end) || c.start < 0 || c.end > 86400 || c.end <= c.start)
        return { error: `第 ${i + 1} 张卡片时间非法: start=${c.start} end=${c.end}` };
      const id = String(c.id ?? `card-${i + 1}`);
      if (ids.has(id)) return { error: `卡片 id 重复: "${id}"` };
      ids.add(id);
      try {
      // 特效默认值垫底,JSON 里的参数覆盖
      const params = normalizeCaptionParams(c.kind, { ...def.defaults, ...validateParams(def,c.params,`第 ${i+1} 张卡「${c.id ?? c.kind}」`) });
      // 手写或 AI 写的编排只列用到的参数,编辑台存的是全量。明写了内容的手写卡,即使和默认值相同也不算「没动过」,不套示范(cardDemo.ts)
      if (def.demo && def.fn && c.params && typeof c.params === "object") {
        const spec = CARD_FN[def.fn];
        const raw = c.params as Record<string, unknown>;
        const wrote = [...(spec?.required ?? []), ...(spec?.optional ?? []), ...Object.keys(def.demo)].some((k) => raw[k] !== undefined);
        if (wrote && Object.keys(def.defaults as object).some((k) => !(k in raw))) params.__noDemo = true;
      }
      // 新拖入卡使用 half；旧工程缺省字段保持原来的不让位。
      if ((c.kind === "icon-veto" || c.kind === "rule-card") && c.params?.vTier == null) params.vTier = "still";
      // 旧档迁移:letter-glitch 的翻动速度曾叫 speed(与全局「动画速度」撞名 → N 倍速),搬到 flipMs
      if (c.kind === "letter-glitch" && typeof params.speed === "number" && params.speed > 8) {
        if (typeof params.flipMs !== "number") params.flipMs = params.speed;
        delete params.speed;
      }
      // 旧档迁移:page-waterfall-wall 的滚动速度曾叫 speed(同样撞名 → 动画按 96 倍速狂抖),搬到 scrollSpeed
      if (c.kind === "page-waterfall-wall" && typeof params.speed === "number" && params.speed > 8) {
        if (typeof c.params?.scrollSpeed !== "number") params.scrollSpeed = params.speed;
        delete params.speed;
      }
      const seg = typeof c.seg === "string" && c.seg ? c.seg : undefined;
      const lintOff =
        c.lintOff === true
          ? true
          : Array.isArray(c.lintOff) && c.lintOff.every((r: unknown) => typeof r === "string")
            ? (c.lintOff as string[])
            : undefined;
      const kindBackups: NonNullable<OverlayCard["kindBackups"]> = {};
      for (const effect of EFFECTS) {
        const saved = c.kindBackups?.[effect.id];
        if (saved?.params && typeof saved.params === "object" && !Array.isArray(saved.params)) {
          kindBackups[effect.id] = {
            params: normalizeCaptionParams(effect.id, validateParams(effect,saved.params,`卡片 ${id} 的换卡备份`)),
            ...(typeof saved.seg === "string" ? { seg: saved.seg } : {}),
          };
        }
      }
      cards.push({ id, kind: c.kind, start: c.start, end: c.end, seg, lintOff, params,
        ...(typeof c.rel === "string" && c.rel ? { rel: c.rel } : {}),
        ...(typeof c.relWhy === "string" && c.relWhy ? { relWhy: c.relWhy } : {}),
        ...(Object.keys(kindBackups).length ? { kindBackups } : {}),
        ...(typeof c.previousKind === "string" && kindBackups[c.previousKind]
          ? { previousKind: c.previousKind } : {}),
        ...(EFFECTS.some((e) => e.id === c.initialKind?.kind) && c.initialKind?.params &&
          typeof c.initialKind.params === "object" && !Array.isArray(c.initialKind.params)
          ? { initialKind: { kind: c.initialKind.kind, params: normalizeCaptionParams(c.initialKind.kind, validateParams(EFFECTS.find(e=>e.id===c.initialKind.kind)!,c.initialKind.params,`卡片 ${id} 的初始备份`)),
              ...(typeof c.initialKind.seg === "string" ? { seg: c.initialKind.seg } : {}) } } : {}),
      });
      } catch (error) {
        const reason = `${c.kind}（参数无效：${String(error).replace(/^Error: /, "")}）`;
        dropCount.set(reason, (dropCount.get(reason) ?? 0) + 1);
      }
    }
    // 老编排沿用 main 的按时间排序，新保存的手动图层顺序有显式标记。
    if (o.layerOrder !== "manual") cards.sort((a, b) => a.start - b.start);
    // 一张都不认识:多半不是「少几张卡」,而是拿错了文件或者版本对不上。
    // 这种情况给整份错误比给一份空编排有用 —— 空编排会让人以为文件是空的。
    if (!cards.length && dropCount.size)
      return {
        error: `这份编排里的 ${o.cards.length} 张卡${[...dropCount.keys()].every((k) => k.includes("参数无效")) ? "参数都不对,一张也画不出来" : "这一版都不支持"}(${[...dropCount.keys()]
          .slice(0, 3)
          .join("、")}${dropCount.size > 3 ? " 等" : ""})`,
      };
    const dropped = [...dropCount].map(([kind, n]) => ({ kind, n }));
    const theme = o.theme === "light" ? "light" : o.theme === "dark" ? "dark" : undefined;
    return {
      dropped: dropped.length ? dropped : undefined,
      doc: {
        version: 1,
        fontAssets: Array.isArray(o.fontAssets) ? o.fontAssets.filter((f:any)=>f && typeof f.family==='string' && typeof f.url==='string' && f.url.startsWith('/_projects/')) : undefined,
        layerOrder: o.layerOrder === "manual" ? "manual" : undefined,
        reviewOrigin: o.reviewOrigin && Array.isArray(o.reviewOrigin.cards)
          ? parseOverlay({...o.reviewOrigin, reviewOrigin: undefined}).doc : undefined,
        projectId: typeof o.projectId === "string" ? o.projectId : undefined,
        projectName: typeof o.projectName === "string" ? o.projectName.slice(0,120) : undefined,
        previewVideo: typeof o.previewVideo === "string" ? o.previewVideo : undefined,
        srt,
        theme,
        // 旧版用 cardSurfaces=false 同时表示透明画布和隐藏全部卡片底板。
        // 这里只迁移画布状态；卡片参数已在旧文件里分别保存，继续按原值载入。
        canvasTransparent: o.canvasTransparent === true || o.cardSurfaces === false ? true : undefined,
        captionsVisible: typeof o.captionsVisible === "boolean" ? o.captionsVisible : undefined,
        autoSrt: o.autoSrt === true,
        glow: o.glow === true,
        solid: o.solid === true ? true : undefined,
        breath: o.breath === true ? true : undefined,
        emph: o.emph === "plate" || o.emph === "outline" || o.emph === "bare" ? o.emph : undefined,
        styleKits: o.styleKits && typeof o.styleKits === "object" && !Array.isArray(o.styleKits)
          ? Object.fromEntries(Object.entries(o.styleKits).flatMap(([k, v]) => { const r = parseRecipe(v, k); return r ? [[k, r]] : []; }))
          : undefined,
        minimalMode: o.minimalMode === true ? true : undefined,
        cam: typeof o.cam === "string" && o.cam ? o.cam : undefined,
        vtierBg: o.vtierBg === "transparent" || (typeof o.vtierBg === "string" && (/^#[0-9a-f]{6}$/i.test(o.vtierBg) || /^\/[^?#]+\.(?:png|jpe?g|webp)$/i.test(o.vtierBg))) ? o.vtierBg : undefined,
        camShift: typeof o.camShift === "number" && Number.isFinite(o.camShift) && o.camShift > 0 ? o.camShift : undefined,
        videoScale: typeof o.videoScale === "number" && Number.isFinite(o.videoScale) && o.videoScale >= .5 && o.videoScale <= 2 ? o.videoScale : undefined,
        font: typeof o.font === "string" && o.font ? o.font : undefined,
        exportFps: [30, 50, 60].includes(o.exportFps) ? o.exportFps : undefined,
        skin: ["rose", "iris", "dawn"].includes(o.skin) ? o.skin : undefined,
        style: ["sketch", ...MOTION_STYLES.map((s) => s.value), "variety", "cyberpunk", ...STYLE_PACKS.map(p => p.id)].includes(o.style) ? o.style : undefined,
        ratio: o.ratio === "v" || o.ratio === "4:3" ? o.ratio : undefined,
        sideColor: typeof o.sideColor === "string" && /^#[0-9a-fA-F]{3,8}$/.test(o.sideColor) ? o.sideColor : undefined,
        inkColor: typeof o.inkColor === "string" && /^#[0-9a-fA-F]{3,8}$/.test(o.inkColor) ? o.inkColor : undefined,
        inkColorRev: typeof o.inkColorRev === "number" && Number.isFinite(o.inkColorRev) && o.inkColorRev > 0 ? o.inkColorRev : undefined,
        cards,
      },
    };
  } catch (e) {
    return { error: `JSON 解析失败: ${e}` };
  }
}

