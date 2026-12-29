import { CAPTION_STYLES, isCaptionCardKind } from "../captions/timing.mjs";
import { EFFECT_GROUPS, EFFECTS } from "../effects/registry";
import { hasPageLayout } from "../effects/hud/pageLayout";
import { parseOverlay, type OverlayCard, type OverlayDoc } from "./types";
import type { SpotRect } from "../effects/types";

/**
 * overlay JSON 检查器(纯函数,只报告、永不改写)。
 * error = 绝不可能是故意的硬伤;warn = 违反编排规律,人判优先。
 * 卡片带 lintOff(true = 整卡免检;字符串数组 = 忽略指定规则)即用户主动决定,静默跳过。
 */
export interface LintIssue {
  level: "error" | "warn";
  /** 问题锚定的卡(解析类问题没有卡) */
  cardId?: string;
  /** 问题锚定的时间点(秒):没有卡但有位置的问题(如空白段)用它定位 */
  at?: number;
  /** 规则名,lintOff 数组里写它可单独忽略 */
  rule: string;
  message: string;
}

/** 阈值配置:lint-rules.default.json 公共温和默认,lint-rules.local.json 个人覆盖 */
export interface LintConfig {
  /** 内容卡最短驻留秒数(快闪警告) */
  minDwell: number;
  /** 不受驻留规则约束的卡型(氛围/运镜/常驻类) */
  dwellExemptKinds: string[];
  /** 同段同屏卡 offsetY 至少要错开的像素 */
  minOffsetGap: number;
  /** 相邻两个动作(卡进场或板内行点亮)之间允许的最长空白秒数 */
  maxQuietGap: number;
  /** 人离开满屏(整屏卡 + 窗口类)单段连续最长秒数;0 = 不检查 */
  maxCoverRun: number;
  /** 人离开满屏占全片的比例上限;0 = 不检查 */
  maxCoverRatio: number;
  /** 成套风格:内容卡(不算常驻层和字幕)占全片时长的上限;0 = 不检查 */
  maxCardRatio: number;
  minCardRatio: number;
  /** 成套风格:最多隔多少秒要有一段纯人物;0 = 不检查 */
  bareEvery: number;
  /** 成套风格:多长才算一段纯人物(秒) */
  minBareRun: number;
  /** 成套风格:最后一条念到之后,卡至少再停多久(秒);0 = 不检查 */
  minLastDwell: number;
  /** 允许的 scale 档位;空数组 = 不检查 */
  scaleTiers: number[];
  /** 档位容差 */
  scaleTolerance: number;
  /** 出现 caption-track 卡时提醒(原片可能已有烧录字幕) */
  warnCaptionTrack: boolean;
  /** 文案里出现精确小数百分比时提醒口语化取整 */
  warnDecimalPercent: boolean;
  /** 底板叠层检查:用常驻玻璃底幕(frost-screen/glass-pane)当垫层的工作流才打开。
   *  默认关 —— 「板要不要自带底」是风格选择,不是对错 */
  warnBackdropStack: boolean;
  /** 块级小标题(section-head size=s)的 offsetY 下限;0 = 不检查。
   *  只有把 size=s 当"钉在别处的块级标题"用的工作流才需要设 */
  blockTitleMinOffsetY: number;
  /** 人物运镜(不要素材的 pip-shrink/layout-shot/cam-frame/focus-card)每几段至少一张;段数按带 rel 的段头卡数。
   *  0 = 不检查(用户偏好「不自动编排,我自己挑」时设 0) */
  personCamEvery: number;
}

export const LINT_DEFAULTS: LintConfig = {
  maxCoverRun: 15,
  maxCoverRatio: 0.25,
  maxCardRatio: 0.6,
  minCardRatio: 0.45,
  bareEvery: 45,
  minBareRun: 6,
  minLastDwell: 1.5,
  minDwell: 2,
  dwellExemptKinds: [
    ...CAPTION_STYLES.map(s => `caption-${s}`),
    "burst-halo",
    "light-sweep",
    "punch-zoom",
    "cam-pan",
    "ambient-wash",
    "glass-pane",
    "frost-screen",
    "chapter-bar",
    "caption-track",
    "ghost-video",
    "icon-pop",
  ],
  minOffsetGap: 90,
  maxQuietGap: 10,
  scaleTiers: [],
  scaleTolerance: 0.06,
  warnCaptionTrack: true,
  warnDecimalPercent: true,
  warnBackdropStack: false,
  blockTitleMinOffsetY: 0,
  personCamEvery: 3,
};

export function mergeLintConfig(...parts: (Partial<LintConfig> | null | undefined)[]): LintConfig {
  const out = { ...LINT_DEFAULTS };
  for (const p of parts) if (p) Object.assign(out, p);
  return out;
}

/** 组件默认值里"示例文案"的判定:中文演示句,或带明显占位标记 */
function isDemoCopy(s: string): boolean {
  if (!s) return false;
  const cjk = (s.match(/[一-鿿]/g) ?? []).length;
  if (/示例|占位|可空|这一行|写在这|HERE/.test(s)) return true;
  return cjk >= 4;
}

function ruleOff(card: OverlayCard, rule: string): boolean {
  const off = (card as OverlayCard & { lintOff?: boolean | string[] }).lintOff;
  if (off === true) return true;
  return Array.isArray(off) && off.includes(rule);
}

const PERSON_CAMS = new Set(["pip-shrink", "layout-shot", "cam-frame", "focus-card"]);
const defOf = (kind: string) => EFFECTS.find((e) => e.id === kind);
/** 这张卡落在哪:默认值打底,再算上用户拖过的位移 */
function spotsOf(c: OverlayCard, ratio: "h" | "v" | "4:3", alt = false) {
  const def = defOf(c.kind);
  const at = alt ? def?.spotAlt : def?.spotAt;
  if (!at) return [];
  const p = { ...(def!.defaults as Record<string, unknown>), ...c.params };
  const dx = Number(p.boxDX) || 0, dy = Number(p.boxDY) || 0;
  return at(p, ratio).map((r) => ({ ...r, x: r.x + dx, y: r.y + dy }));
}
/** 这张卡盖掉满屏的人吗:整屏卡和窗口类运镜 */
const isCover = (c: OverlayCard) => {
  const def = defOf(c.kind);
  return !!def && (def.vTier === "full" || def.fn === "camera");
};

/** 逐条点亮/铺开/收队型卡片的"卡内节奏"规格:起始时刻 + 间隔 × 条数 */
interface SeqSpec {
  /** 起始时刻参数(秒,距卡片 start);缺省 = 从卡片 start 起 */
  at?: string;
  /** 间隔参数(ms);"__span" = 均分整张卡的时长(逐字打字这类连续动作) */
  step: string;
  /** 条目列表参数 */
  list: string;
  /** 列表分隔符,默认换行 */
  sep?: string;
}

const SEQ_SPECS: Record<string, SeqSpec[]> = {
  "clip-parade": [
    { at: "buildAt", step: "buildStepMs", list: "tiles" },
    { at: "paradeAt", step: "paradeStepMs", list: "tiles" },
    // 自由摆放模式的块数看 img1-3
    { at: "buildAt", step: "buildStepMs", list: "__imgs" },
    { at: "paradeAt", step: "paradeStepMs", list: "__imgs" },
  ],
  "video-showcase": [{ at: "startAt", step: "stepMs", list: "clips" }],
  "icon-swarm": [{ at: "startAt", step: "stepMs", list: "items" }],
  "glow-badges": [{ at: "badgesAt", step: "stepMs", list: "badges", sep: "|" }],
  "terminal-3d": [{ step: "__span", list: "lines", sep: "|" }],
  "kinetic-words": [{ step: "holdMs", list: "chunks", sep: "|" }],
  "karaoke-line": [{ step: "wordMs", list: "words", sep: "|" }],
  "checklist": [{ step: "stepMs", list: "items", sep: "|" }],
  "pain-points": [{ step: "stepMs", list: "pains", sep: "|" }],
  "chip-cluster": [{ step: "stepMs", list: "chips", sep: "|" }],
  "stepper-flow": [{ step: "stepMs", list: "steps", sep: "|" }],
  "flow-chart": [{ step: "stepMs", list: "nodes", sep: "|" }],
  "fact-stack": [{ step: "stepMs", list: "items", sep: "|" }],
  "rule-card": [{ step: "stepMs", list: "bans", sep: "|" }],
  "bar-race": [{ step: "stepMs", list: "rows", sep: "|" }],
  "entity-chips": [{ step: "stepMs", list: "chips" }],
  "outline-tree": [{ step: "stepMs", list: "kids", sep: "|" }],
  "number-beats": [{ step: "holdMs", list: "points", sep: "|" }],
  "word-spin": [{ step: "spinMs", list: "words", sep: "|" }],
  "card-swap": [{ step: "swapMs", list: "cards", sep: "|" }],
  "focus-card": [{ step: "stepMs", list: "items", sep: "|" }],
  "focus-takeover": [{ step: "stepMs", list: "items", sep: "|" }],
  "proof-shot": [{ step: "stepMs", list: "__imgs" }],
  "phone-shot": [{ step: "stepMs", list: "__imgs" }],
};

/** 从 times 类参数 + 卡内逐条节奏里抽出动作时间点(板内行点亮、逐块铺开都算) */
/** 没有卡的时间段。卡之间不到 0.3 秒的缝不算 */
export function bareRuns(cards: { start: number; end: number }[], total: number): [number, number][] {
  const out: [number, number][] = [];
  let from = 0;
  for (const c of [...cards].sort((x, y) => x.start - y.start)) {
    if (c.start - from > 0.3) out.push([from, Math.min(c.start, total)]);
    from = Math.max(from, c.end);
  }
  if (total - from > 0.3) out.push([from, total]);
  return out;
}

function actionTimes(card: OverlayCard): number[] {
  const out: number[] = [];
  const p = (card.params ?? {}) as Record<string, unknown>;
  // Explicit internal beats are actions even when no new card mounts.
  const extraKey = card.kind === "team-up" ? "sceneTimes" : card.kind === "terminal-3d" ? "lineTimes" : "";
  if (extraKey && typeof p[extraKey] === "string") {
    out.push(...String(p[extraKey]).split("|").map(Number)
      .filter(n => Number.isFinite(n) && n >= 0 && card.start + n < card.end)
      .map(n => card.start + n));
  }

  const t = p.times;
  if (typeof t === "string") {
    out.push(
      ...t
        .split(/[|,\s]+/)
        .map((x) => Number(x))
        .filter((n) => Number.isFinite(n) && n >= 0)
        .map((n) => card.start + n),
    );
  }

  // 盲测对决:落牌、开窗、放大、暂停、回来、两次揭晓、盖章、飞出,各算一个动作
  if (card.kind === "blind-duel") {
    for (const k of ["dropAt", "openAt", "zoomAt", "pauseAt", "backAt", "revealAt1", "revealAt2", "stampAt", "exitAt"]) {
      const v = Number(p[k]);
      if (Number.isFinite(v) && v > 0 && (k !== "stampAt" || p.stamp)) out.push(card.start + v);
    }
  }

  // 复刻入库:三站 + 落库 + 小注,各算一个动作
  if (card.kind === "replicate-loop") {
    for (const v of String(p.stopsAt ?? "").split("|").map(Number))
      if (Number.isFinite(v)) out.push(card.start + v);
    for (const k of ["intoAt", "noteAt"]) {
      const v = Number(p[k]);
      if (Number.isFinite(v)) out.push(card.start + v);
    }
  }

  // 基建三拍:三拍各算一个动作(一张卡陪跑整段,靠内部卡点撑节奏)
  if (card.kind === "studio-build") {
    for (const k of ["libAt", "deckAt", "payAt"]) {
      const v = Number(p[k]);
      if (Number.isFinite(v)) out.push(card.start + v);
    }
  }

  // 手托展示:左右两次托起各算一个动作
  if (card.kind === "hand-lift") {
    for (const k of ["leftAt", "rightAt"]) {
      const v = Number(p[k]);
      if (Number.isFinite(v)) out.push(card.start + v);
    }
  }

  for (const spec of SEQ_SPECS[card.kind] ?? []) {
    const n =
      spec.list === "__imgs"
        ? ["img1", "img2", "img3"].filter((k) => typeof p[k] === "string" && p[k]).length
        : typeof p[spec.list] === "string"
          ? (p[spec.list] as string)
              .split(spec.sep ?? "\n")
              .map((x) => x.trim())
              .filter(Boolean).length
          : 0;
    if (n < 1) continue;
    const at = spec.at ? Number(p[spec.at]) || 0 : 0;
    const stepSec =
      spec.step === "__span"
        ? (card.end - card.start) / Math.max(n, 1)
        : (Number(p[spec.step]) || 0) / 1000;
    if (!Number.isFinite(stepSec) || stepSec <= 0) {
      out.push(card.start + at);
      continue;
    }
    for (let i = 0; i < n; i++) out.push(card.start + at + i * stepSec);
  }

  // 专业风:卡内翻页、逐条点亮按卡长或 pageSec / stepSec 走,每一页每一条都算动作(和卡里算法一致的粗算,够判断冷场)
  if (card.kind.startsWith("pro-") && typeof p.items === "string") {
    const n = p.items.split(/[|｜\n]/).filter((x) => x.trim()).length;
    const gap = Number(p.pageSec) || Number(p.stepSec) || (card.end - card.start) / Math.max(1, n);
    for (let i = 1; i < n; i++) out.push(card.start + i * gap);
  }
  // 章节条每换一章都算动作
  if (card.kind === "pro-sectionbar" && typeof p.items === "string") {
    for (const row of p.items.split(/[|｜\n]/)) {
      const at = Number(row.split(/[,，]/)[1]);
      if (Number.isFinite(at)) out.push(at);
    }
  }

  return out.filter((v) => v >= card.start - 0.01 && v <= card.end + 0.01);
}

/** 检查一份已解析的 overlay 文档 */
export function lintOverlay(
  doc: OverlayDoc,
  config?: Partial<LintConfig> | null,
  opts?: { duration?: number },
): LintIssue[] {
  const cfg = mergeLintConfig(config);
  const ratio = doc.ratio ?? "h";
  const issues: LintIssue[] = [];
  const push = (i: LintIssue) => issues.push(i);
  const cards = doc.cards;

  for (const c of cards) {
    const def = EFFECTS.find((e) => e.id === c.kind);
    if (!def) continue; // parseOverlay 已拦,防御而已

    // error: 占位/示例文案残留(参数值 === 组件默认演示文案,导出会真的渲染出来)
    if (!ruleOff(c, "placeholder-text")) {
      for (const [k, v] of Object.entries(c.params ?? {})) {
        const d = (def.defaults as Record<string, unknown>)[k];
        if (typeof v === "string" && v !== "" && v === d && isDemoCopy(v)) {
          push({
            level: "error",
            cardId: c.id,
            rule: "placeholder-text",
            message: `「${c.id}」(${c.kind}) 的 ${k} 还是组件示例文案「${String(v).slice(0, 18)}…」,不用就清成空字符串`,
          });
        }
      }
    }

    // error: 时间越界(提供视频时长时)
    if (opts?.duration && !ruleOff(c, "over-duration") && c.end > opts.duration + 0.5) {
      push({
        level: "error",
        cardId: c.id,
        rule: "over-duration",
        message: `「${c.id}」end=${c.end}s 超过视频时长 ${opts.duration}s`,
      });
    }

    // warn: 吃口播视频的卡没给素材 —— 预览走 PIP 直接搬你导入的那条,看得到人;
    // 导出只在填了 camSrc(或全局 doc.cam)时才把人烤进透明层,不填就导出一个空框。
    // 预览和成片不一致且没有任何提示,是最容易白导一次的坑,所以在导出前拦一下。
    if (!ruleOff(c, "missing-cam")) {
      const takesCam = def.controls?.some((x) => (x as { key?: string }).key === "camSrc") && (!def.pipWhen || def.pipWhen({ ...def.defaults, ...c.params }));
      if (takesCam && !c.params?.camSrc && !doc.cam) {
        push({
          level: "warn",
          cardId: c.id,
          rule: "missing-cam",
          message: `「${c.id}」(${c.kind}) 没填「口播视频」、全局也没设 —— 预览里看得到人,导出会是个空框`,
        });
      }
    }

    // warn: 内容卡驻留过短(快闪)
    if (
      !ruleOff(c, "short-dwell") &&
      !cfg.dwellExemptKinds.includes(c.kind) && !isCaptionCardKind(c.kind) &&
      c.end - c.start < cfg.minDwell
    ) {
      push({
        level: "warn",
        cardId: c.id,
        rule: "short-dwell",
        message: `「${c.id}」(${c.kind}) 只驻留 ${(c.end - c.start).toFixed(1)}s(< ${cfg.minDwell}s),快闪不如驻留到论点讲完`,
      });
    }

    // warn: scale 不在三档制
    const scale = c.params?.scale;
    if (
      !ruleOff(c, "scale-tier") &&
      cfg.scaleTiers.length &&
      typeof scale === "number" &&
      !cfg.scaleTiers.some((t) => Math.abs(t - scale) <= cfg.scaleTolerance)
    ) {
      push({
        level: "warn",
        cardId: c.id,
        rule: "scale-tier",
        message: `「${c.id}」scale=${scale} 不在约定档位 [${cfg.scaleTiers.join("/")}],尺寸跳来跳去是"乱"的主要来源`,
      });
    }

    // warn: 精确小数百分比(口语化取整更好听)
    if (cfg.warnDecimalPercent && !isCaptionCardKind(c.kind) && !ruleOff(c, "decimal-percent")) {
      for (const [k, v] of Object.entries(c.params ?? {})) {
        if (typeof v === "string" && /\d+\.\d+\s*%/.test(v)) {
          push({
            level: "warn",
            cardId: c.id,
            rule: "decimal-percent",
            message: `「${c.id}」的 ${k} 含精确小数「${(v.match(/\d+\.\d+\s*%/) ?? [""])[0]}」,口播里取整更顺("16.2%"→"不到 17%")`,
          });
          break; // 一张卡报一次就够
        }
      }
    }

    // warn: 人物聚焦运镜单条要点超 8 字(框旁边窄,字多就挤成小字)
    if (c.kind === "focus-card" && !ruleOff(c, "focus-item-long")) {
      const long = String(c.params?.items ?? "")
        .split("|")
        .map((s) => s.trim())
        .find((s) => Array.from(s).length > 8);
      if (long) push({ level: "warn", cardId: c.id, rule: "focus-item-long", message: `「${c.id}」人物聚焦的要点「${long}」有 ${Array.from(long).length} 个字(每条最多 8 字),压成短词,细节交给口播` });
    }

    // warn: 巨字夹脸单块超 8 字(字号按字数缩,再多就小得不像巨字了)
    if (c.kind === "word-flank" && !ruleOff(c, "flank-too-long")) {
      const long = String(c.params?.words ?? "")
        .split("|")
        .map((s) => s.trim())
        .find((s) => Array.from(s).length > 8);
      if (long) {
        push({
          level: "warn",
          cardId: c.id,
          rule: "flank-too-long",
          message: `「${c.id}」巨字夹脸的「${long}」有 ${Array.from(long).length} 个字(每块最多 8 字),换个短词或拆成两块`,
        });
      }
    }
  }

  // warn: caption-track 提醒(原片可能已有烧录字幕,动效层再加就重复)
  if (cfg.warnCaptionTrack) {
    const cap = cards.find((c) => c.kind === "caption-track" && !ruleOff(c, "caption-track"));
    if (cap) {
      push({
        level: "warn",
        cardId: cap.id,
        rule: "caption-track",
        message: `编排里有字幕卡「${cap.id}」——先确认原片没有烧录字幕,有就删掉这张`,
      });
    }
  }

  // warn: 块级小标题(section-head size=s)没挪开落位。
  // 默认关(blockTitleMinOffsetY: 0)。这条只对"把 size=s 当块级标题、钉在画面别处"
  // 的工作流成立;把 size=s 当小一号段头、就该待在段头位置的人不该被它烦。
  if (cfg.blockTitleMinOffsetY > 0) {
    for (const c of cards) {
      if (c.kind !== "section-head" || c.params?.size !== "s") continue;
      if (ruleOff(c, "block-title-anchor")) continue;
      // An explicit page slot already declares the anchor; overlap is checked below.
      if (hasPageLayout(c.params)) continue;
      const oy = Number(c.params?.offsetY) || 0;
      if (oy < cfg.blockTitleMinOffsetY) {
        push({
          level: "warn",
          cardId: c.id,
          rule: "block-title-anchor",
          message: `「${c.id}」是块级小标题(size=s)但 offsetY=${oy}(< ${cfg.blockTitleMinOffsetY}),会和同段的大段头叠在左上角——给它一个明确的落位`,
        });
      }
    }
  }

  // warn: 底板叠了两层 / 亮画面上没有底板
  // 实践里遇到过:把 8 块 info-board 的 bg 全从 dark 改成 none —— 因为那一期已经有
  // 常驻的 frost-screen/glass-pane 垫在下面,单卡再垫一块就是两层灰板。反过来,没有
  // 垫层的时间段上 bg:"none" 的白字浮在日光米白墙上,导出合成后基本看不清。
  if (cfg.warnBackdropStack) {
  const SOLID_BACKDROPS = ["frost-screen", "glass-pane", "focus-card"];
  // 只查"板底"类的 bg。demo-rail / clip-parade / video-showcase 的 bg 是"全屏底"
  // (整块盖住原片换景),和垫在文字后面的玻璃板不是一回事,叠着是对的
  const BOARD_BG_KINDS = ["info-board", "glow-badges", "diverge-lines"];
  const panes = cards.filter((c) => SOLID_BACKDROPS.includes(c.kind));
  const coveredAt = (t: number) => panes.some((p) => t >= p.start && t < p.end);
  for (const c of cards) {
    const bg = c.params?.bg;
    if (!BOARD_BG_KINDS.includes(c.kind)) continue;
    if (typeof bg !== "string" || ruleOff(c, "backdrop-stack")) continue;
    const mid = (c.start + c.end) / 2;
    if (bg !== "none" && coveredAt(mid)) {
      push({
        level: "warn",
        cardId: c.id,
        rule: "backdrop-stack",
        message: `「${c.id}」(${c.kind}) bg="${bg}",但这一刻已经有常驻玻璃底幕垫着了——两层灰板叠一起,底板留一层就够(改 bg:"none")`,
      });
    } else if (bg === "none" && !coveredAt(mid)) {
      push({
        level: "warn",
        cardId: c.id,
        rule: "backdrop-stack",
        message: `「${c.id}」(${c.kind}) bg="none" 且这一刻没有玻璃底幕垫着——白字直接压实拍画面,亮片里会看不清`,
      });
    }
  }
  }

  // warn: 同屏散卡叠在一起。同 seg 的卡有自动顺排容器不会叠,只查没进段的散卡:
  // 时间重叠 + 同落位 + offsetX/offsetY 都没错开 = 真的压在一起
  // 背景垫层(glass-pane/ambient-wash 这类)本来就该铺在别的卡下面,不算叠卡
  const BACKDROP_KINDS = ["glass-pane", "frost-screen", "ambient-wash", "letter-glitch"];
  // 运镜、字幕、常驻层是另一层,同屏协调走 styleSets,和内容卡不算叠
  const layerFn = (c: OverlayCard) => { const fn = EFFECTS.find((e) => e.id === c.kind)?.fn; return c.kind.startsWith("pro-") && (fn === "camera" || fn === "caption" || fn === "persistent"); };
  const loose = cards.filter((c) => !c.seg && !BACKDROP_KINDS.includes(c.kind) && !layerFn(c));
  for (let i = 0; i < loose.length; i++) {
    for (let j = i + 1; j < loose.length; j++) {
      const a = loose[i];
      const b = loose[j];
      const later = a.start <= b.start ? b : a;
      if (ruleOff(later, "stack-overlap")) continue;
      const overlap = Math.min(a.end, b.end) - Math.max(a.start, b.start);
      if (overlap <= 0.5) continue;
      // 没有落位参数的卡是全屏氛围/常驻层(ambient-wash/chapter-bar 等),不参与叠卡检查
      // 窗口类运镜和内容卡不算叠:内容卡会自己让开窗
      if (defOf(a.kind)?.fn === "camera" || defOf(b.kind)?.fn === "camera") continue;
      // 两张都报了真实落位:交给下面的 same-spot 按画面位置算,不再只比 position 这个词
      if (spotsOf(a, ratio).length && spotsOf(b, ratio).length) continue;
      const posA = String(a.params?.position ?? a.params?.side ?? "");
      const posB = String(b.params?.position ?? b.params?.side ?? "");
      const pageSlots = hasPageLayout(a.params) && hasPageLayout(b.params);
      if (!pageSlots && (!posA || !posB || posA !== posB)) continue;
      const coord = (c: OverlayCard, axis: "X" | "Y") =>
        Number(c.params?.[`offset${axis}`] ?? 0) + (pageSlots ? Number(c.params[`page${axis}`]) : 0);
      const gapY = Math.abs(coord(a, "Y") - coord(b, "Y"));
      const gapX = Math.abs(coord(a, "X") - coord(b, "X"));
      if (gapY < cfg.minOffsetGap && gapX < cfg.minOffsetGap) {
        push({
          level: "warn",
          cardId: later.id,
          rule: "stack-overlap",
          message: `「${a.id}」和「${b.id}」同屏同落位(${posA || "默认"}),offset 几乎没错开(Y差${gapY}px/X差${gapX}px),会叠在一起——错开或并进同一段`,
        });
      }
    }
  }

  // warn: 同时显示的卡真的压在同一块画面上(相交超过小的那块的 15%)
  const spotted = cards.filter((c) => spotsOf(c, ratio).length);
  for (let i = 0; i < spotted.length; i++) {
    for (let j = i + 1; j < spotted.length; j++) {
      const a = spotted[i];
      const b = spotted[j];
      const later = a.start <= b.start ? b : a;
      if (ruleOff(later, "same-spot")) continue;
      if (Math.min(a.end, b.end) - Math.max(a.start, b.start) <= 0.3) continue;
      const press = (A: SpotRect[], B: SpotRect[]) => A.some((p) => B.some((q) => {
        const w = Math.min(p.x + p.w, q.x + q.w) - Math.max(p.x, q.x);
        const h = Math.min(p.y + p.h, q.y + q.h) - Math.max(p.y, q.y);
        return w > 0 && h > 0 && w * h > 0.15 * Math.min(p.w * p.h, q.w * q.h);
      }));
      // 常驻层自己会换角:换过去也压着才算相撞
      const canMove = (x: OverlayCard) => {
        const alt = spotsOf(x, ratio, true);
        return alt.length > 0 && !spotted.some((o) => o !== x && Math.min(o.end, x.end) - Math.max(o.start, x.start) > 0.3 && press(alt, spotsOf(o, ratio)));
      };
      const hit = press(spotsOf(a, ratio), spotsOf(b, ratio)) && !canMove(a) && !canMove(b);
      if (hit) push({ level: "warn", cardId: later.id, rule: "same-spot", message: `「${a.id}」(${a.kind})和「${b.id}」(${b.kind})同时显示且落在同一块画面,会互相压住——换边、换版式或错开时间` });
    }
  }

  // warn: 人离开满屏太久、太多。整屏卡和窗口类都算;挨着的连成一段
  const covers = cards.filter(isCover).map((c) => [c.start, c.end] as [number, number]).sort((x, y) => x[0] - y[0]);
  const runs: [number, number][] = [];
  for (const [s, e] of covers) {
    const last = runs[runs.length - 1];
    if (last && s <= last[1] + 0.5) last[1] = Math.max(last[1], e);
    else runs.push([s, e]);
  }
  if (cfg.maxCoverRun > 0) for (const [s, e] of runs) {
    if (e - s > cfg.maxCoverRun) push({ level: "warn", at: s, rule: "cover-run", message: `${s.toFixed(1)}s → ${e.toFixed(1)}s 人连续 ${(e - s).toFixed(1)} 秒不在满屏(> ${cfg.maxCoverRun}s)——缩短或换叠加版的卡` });
  }
  const total = opts?.duration || Math.max(0, ...cards.map((c) => c.end));
  const coverSum = runs.reduce((acc, [s, e]) => acc + e - s, 0);
  if (cfg.maxCoverRatio > 0 && total > 0 && coverSum / total > cfg.maxCoverRatio) {
    push({ level: "warn", rule: "cover-ratio", message: `人离开满屏合计 ${coverSum.toFixed(1)} 秒,占全片 ${Math.round((coverSum / total) * 100)}%(上限 ${Math.round(cfg.maxCoverRatio * 100)}%)——多用叠加版` });
  }

  // warn: 人物专场。成套风格的片子,卡不能铺满,要留没有卡、人单独出镜的段落。常驻层和字幕不算卡;老 HUD 片子不查
  const styled = new Set(EFFECT_GROUPS.filter((g) => g.set).flatMap((g) => g.effects.map((e) => e.id)));
  if (cards.some((c) => styled.has(c.kind))) {
    const bare = bareRuns(cards.filter((c) => !["persistent", "caption"].includes(defOf(c.kind)?.fn ?? "") && !isCaptionCardKind(c.kind)), total);
    const cardSum = total - bare.reduce((acc, [s, e]) => acc + e - s, 0);
    if (cfg.maxCardRatio > 0 && total > 0 && cardSum / total > cfg.maxCardRatio) {
      push({ level: "warn", rule: "card-ratio", message: `卡占了 ${cardSum.toFixed(1)} 秒,占全片 ${Math.round((cardSum / total) * 100)}%(上限 ${Math.round(cfg.maxCardRatio * 100)}%)——情绪、个人表达、讲故事的句子不放卡` });
    }
    if (cfg.minCardRatio > 0 && total > 0 && cardSum / total < cfg.minCardRatio) {
      push({ level: "warn", rule: "card-sparse", message: `卡只占全片 ${Math.round((cardSum / total) * 100)}%(目标约 60%,不是越少越好)——有内容的段落该配就配` });
    }
    if (cfg.bareEvery > 0 && total > 0) {
      const long = bare.filter(([s, e]) => e - s >= cfg.minBareRun);
      let from = 0;
      for (const [s, e] of [...long, [total, total] as [number, number]]) {
        if (s - from > cfg.bareEvery) push({ level: "warn", at: from, rule: "bare-gap", message: `${from.toFixed(1)}s → ${s.toFixed(1)}s 连续 ${(s - from).toFixed(1)} 秒没有 ${cfg.minBareRun} 秒以上的纯人物段(每 ${cfg.bareEvery} 秒至少一段)——这段里挑不放卡的句子` });
        from = e;
      }
    }
    // warn: 最后一条念到就走,看不清
    if (cfg.minLastDwell > 0) for (const c of cards) {
      if (!styled.has(c.kind) || ruleOff(c, "last-dwell") || typeof c.params?.times !== "string") continue;
      const last = Math.max(...c.params.times.split("|").map(parseFloat).filter(Number.isFinite));
      if (Number.isFinite(last) && c.end - (c.start + last) < cfg.minLastDwell) push({ level: "warn", cardId: c.id, rule: "last-dwell", message: `「${c.id}」(${c.kind})最后一条在 ${(c.start + last).toFixed(1)}s 才开始出,卡 ${c.end.toFixed(1)}s 就结束,停不到 ${cfg.minLastDwell} 秒,看不清——往后延 end` });
    }
  }

  // warn: 运镜窗压住章节卡。章节卡不躲窗,内容卡会躲,所以只查章节卡
  const stageRatio = ratio === "v" ? "v" : ratio === "4:3" ? "4:3" : "h";
  for (const cam of cards) {
    const zoneAt = defOf(cam.kind)?.camZoneAt;
    if (!zoneAt) continue;
    for (const c of cards) {
      if (c === cam || defOf(c.kind)?.fn !== "chapter" || ruleOff(c, "same-spot") || isCover(c)) continue;
      const a = Math.max(cam.start, c.start), b = Math.min(cam.end, c.end);
      if (b - a <= 0.3) continue;
      const spots = spotsOf(c, ratio);
      const hit = [0, 0.25, 0.5, 0.75, 1].some((u) => {
        const z = zoneAt(cam.params, stageRatio, a + (b - a) * u - cam.start);
        return spots.some((q) => {
          const w = Math.min(z.x + z.w, q.x + q.w) - Math.max(z.x, q.x);
          const h = Math.min(z.y + z.h, q.y + q.h) - Math.max(z.y, q.y);
          return w > 0 && h > 0 && w * h > 0.15 * Math.min(z.w * z.h, q.w * q.h);
        });
      });
      if (hit) push({ level: "warn", cardId: c.id, rule: "same-spot", message: `运镜「${cam.id}」的窗压住了章节卡「${c.id}」(${c.kind})——错开时间或换章节卡的版式` });
    }
  }

  // warn: 人物运镜太少 —— 全片排版一成不变。段数 = 带 rel 的段头卡;开头钩子和结尾不排,所以按段数 / N 向下取整
  if (cfg.personCamEvery > 0) {
    const segs = cards.filter((c) => c.rel).length;
    const want = Math.floor(segs / cfg.personCamEvery);
    const have = cards.filter((c) => PERSON_CAMS.has(c.kind)).length;
    if (want > 0 && have < want) push({ level: "warn", rule: "person-cam-sparse", message: `全片 ${segs} 段只有 ${have} 张人物运镜(约每 ${cfg.personCamEvery} 段一张,该有 ${want} 张)——对比用 layout-shot 一分二,看图/界面用大板+圆头像,讲几点用 focus-card,整段流程用 pip-shrink;用户说过「不自动编排」就把 personCamEvery 设 0` });
  }

  // warn: 同一段里连用多张运镜(间隔不到 10 秒)
  const cams = cards.filter((c) => defOf(c.kind)?.fn === "camera").sort((x, y) => x.start - y.start);
  for (let i = 1; i < cams.length; i++) {
    if (cams[i].start - cams[i - 1].end < 10 && !ruleOff(cams[i], "cam-repeat")) push({ level: "warn", cardId: cams[i].id, rule: "cam-repeat", message: `「${cams[i - 1].id}」和「${cams[i].id}」两张运镜隔得太近,同一段只用一张` });
  }

  // warn: 同一张卡同一版式用了 3 次以上,看起来就是复制粘贴。章节、常驻、字幕本来就该统一,不算
  const SERIES_OK = new Set(["chapter", "persistent", "caption", "camera"]);
  const repeat = new Map<string, OverlayCard[]>();
  for (const c of cards) {
    const def = defOf(c.kind);
    if (!def?.fn || SERIES_OK.has(def.fn)) continue;
    const key = `${c.kind}/${String(c.params?.layout ?? (def.defaults as Record<string, unknown>).layout ?? "")}`;
    repeat.set(key, [...(repeat.get(key) ?? []), c]);
  }
  for (const [key, list] of repeat) {
    if (list.length >= 3 && !ruleOff(list[2], "same-layout-repeat")) push({ level: "warn", cardId: list[2].id, rule: "same-layout-repeat", message: `${key} 这个样子用了 ${list.length} 次(${list.map((c) => c.id).join("、")})——第 3 次起换版式或换同功能的卡` });
  }

  // warn: 必须有图的卡没放素材
  const MEDIA_FN: Record<string, string> = { shot: "img", gallery: "img1", video: "img" };
  for (const c of cards) {
    const key = MEDIA_FN[defOf(c.kind)?.fn ?? ""];
    if (key && !String(c.params?.[key] ?? "").trim() && !ruleOff(c, "empty-media")) push({ level: "warn", cardId: c.id, rule: "empty-media", message: `「${c.id}」(${c.kind})是放素材的卡,但没填素材,画面只有「待放素材」或字条——换卡,或在素材清单里写明要补` });
  }

  // warn: 专业风的参数写错不会报错,只是不生效,卡上照旧显示示范文案。只查 pro-,老卡历史写法多,先不扩
  const SYSTEM_KEYS = new Set(["recipeData", "vTier", "vCamX", "vCamY", "vCamW", "vCamH", "lintOff", "scale", "speed", "layout", "sfx", "sfxVolume", "sfxOffset", "sfxSync", "sfxFile", "sfxFadeIn", "sfxFadeOut"]);
  for (const c of cards) {
    if (!c.kind.startsWith("pro-") || ruleOff(c, "unknown-param")) continue;
    const def = EFFECTS.find((e) => e.id === c.kind);
    if (!def) continue;
    const known = new Set([...Object.keys(def.defaults as object), ...def.controls.map((x) => x.key)]);
    const bad = Object.keys(c.params ?? {}).filter((k) => !known.has(k) && !SYSTEM_KEYS.has(k) && !k.startsWith("__"));
    if (bad.length) push({ level: "warn", cardId: c.id, rule: "unknown-param", message: `「${c.id}」(${c.kind}) 这些参数卡不认,不会生效:${bad.join("、")}。对照卡表或面板改名` });
  }

  // warn: 竖版专业风的让位要写在卡上。卡表的档只是建议,没写 vTier 人不会动,卡就压在人身上
  const tierOf = (c: OverlayCard) => c.params?.vTier;
  if (doc.ratio === "v") {
    for (const c of cards) {
      if (!c.kind.startsWith("pro-") || ruleOff(c, "pro-no-vtier")) continue;
      const want = EFFECTS.find((e) => e.id === c.kind)?.vTier;
      if ((want === "half" || want === "full") && !tierOf(c)) push({ level: "warn", cardId: c.id, rule: "pro-no-vtier", message: `「${c.id}」(${c.kind}) 卡表建议 ${want},但没写 vTier,运行时人不让,卡会压在人身上。写 "vTier": "${want}"(确实要压人就写 "still")` });
    }
    // warn: 两张半让卡之间的空档。短于 1.6 秒人不动,但上半屏会空一下;1.6~3 秒人要起身又坐下
    const halves = cards.filter((c) => c.kind.startsWith("pro-") && tierOf(c) === "half").sort((a, b) => a.start - b.start);
    for (let i = 1; i < halves.length; i++) {
      const gap = halves[i].start - halves[i - 1].end;
      if (gap > 0.3 && gap < 3 && !ruleOff(halves[i], "vtier-gap")) push({ level: "warn", cardId: halves[i].id, at: halves[i - 1].end, rule: "vtier-gap", message: `「${halves[i - 1].id}」和「${halves[i].id}」之间空 ${gap.toFixed(1)}s,${gap < 1.6 ? "人沉着不动,上半屏空着" : "人会起身又马上沉下去"}——把上一张拉到下一张开始,或空档留够 3 秒` });
    }
  }


  // warn: 长时间无新动作(卡进场和板内行点亮都算动作)
  // 专业风一屏只讲一件事,一张卡讲十几秒是常态,放宽到 15 秒(规矩见 skill 的 编排模板.md)
  const shown = cards.filter((c) => !isCaptionCardKind(c.kind) && EFFECTS.find((e) => e.id === c.kind)?.fn !== "persistent");
  const proDoc = shown.length > 0 && shown.filter((c) => c.kind.startsWith("pro-")).length >= shown.length * 0.6;
  const maxQuiet = proDoc ? Math.max(cfg.maxQuietGap, 15) : cfg.maxQuietGap;
  if (cards.some(c => !isCaptionCardKind(c.kind)) && cfg.maxQuietGap > 0) {
    const times = cards
      .flatMap((c) => [c.start, ...actionTimes(c)])
      .sort((x, y) => x - y);
    const lastEnd = Math.max(...cards.map((c) => c.end));
    times.push(lastEnd);
    for (let i = 1; i < times.length; i++) {
      const gap = times[i] - times[i - 1];
      if (gap > maxQuiet) {
        push({
          level: "warn",
          at: times[i - 1],
          rule: "quiet-gap",
          message: `${times[i - 1].toFixed(1)}s → ${times[i].toFixed(1)}s 之间 ${gap.toFixed(1)}s 没有任何新动作(> ${maxQuiet}s)——重要的话要有卡点动效,可补一行或拆细 times`,
        });
      }
    }
  }

  return issues;
}

/** 从原始 JSON 文本一步到位:解析失败算 error,成功则继续 lint */
export function lintOverlayText(
  text: string,
  config?: Partial<LintConfig> | null,
  opts?: { duration?: number },
): { doc?: OverlayDoc; issues: LintIssue[] } {
  const { doc, error } = parseOverlay(text);
  if (error || !doc) {
    return { issues: [{ level: "error", rule: "parse", message: error ?? "解析失败" }] };
  }
  return { doc, issues: lintOverlay(doc, config, opts) };
}
