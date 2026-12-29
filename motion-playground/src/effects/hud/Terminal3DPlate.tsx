import { useId } from "react";
import type { CSSProperties, ReactNode } from "react";
import { useCardElapsed, usePlateSpeed } from "./useTimelineTime";
import { ACCENT_VAR, offsetVars } from "./accent";
import { useStageRatio } from "../../stage";
import type { Terminal3DParams } from "./Terminal3D";

/**
 * 3D 终端 · 醒目「垫底板」—— 只管 mode: "code-draw"(代码画画)。
 * 逐拍照搬参考作品(终端从左 3D 翻入 → 逐字敲代码带抖动和换行停顿 → 执行行 + 扫描光 →
 * 浅色画布卡从终端底部弹出、笔尖描线、经过高点时点位弹出 → 标签 drawing… 变 ✓ saved →
 * 工具胶囊先后进场 → 停留时呼吸浮动/光标闪烁 → 末尾整体往左翻走)。
 * 「终端打字」模式在垫底板下仍走原卡(它靠 cps / lineTimes 和口播逐行对时,和这里
 * 「打字铺满到开画之前」的节奏不是一回事)。
 *
 * 写死的内容换成了卡的参数/卡里原有默认:代码 = lines(空 → 原 code-draw 卡那几行 SVG 代码),
 * 画的图 = drawImg(给了图就由笔尖从左往右扫出这张图;空 = 原卡画的太阳 + 山),文件名 = file,画图时刻/时长 = drawAt/drawMs,
 * 工具胶囊 = toolImg1/toolImg2(卡里没有工具名参数,只放图标)。
 */

// ---------- 工具函数(参考作品原样)----------
const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lerp = (a: number, b: number, p: number) => a + (b - a) * p;
const prog = (t: number, a: number, b: number) => clamp((t - a) / (b - a));
const easeOut = (p: number) => 1 - Math.pow(1 - p, 3);
const easeInOut = (p: number) => (p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2);
/** 阻尼弹簧(解析解),s 秒 */
const spring = (s: number, k = 170, c = 16) => {
  if (s <= 0) return 0;
  const w0 = Math.sqrt(k);
  const z = c / (2 * w0);
  if (z >= 1) return 1 - Math.exp(-w0 * s) * (1 + w0 * s);
  const wd = w0 * Math.sqrt(1 - z * z);
  return 1 - Math.exp(-z * w0 * s) * (Math.cos(wd * s) + ((z * w0) / wd) * Math.sin(wd * s));
};
const hash = (i: number) => {
  const x = Math.sin(i * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};
/** easeInOut 的反函数(让点位在笔尖经过时刚好弹出) */
function easeInOutInv(f: number) {
  let lo = 0;
  let hi = 1;
  for (let k = 0; k < 30; k++) {
    const m = (lo + hi) / 2;
    if (easeInOut(m) < f) lo = m;
    else hi = m;
  }
  return (lo + hi) / 2;
}

// ---------- 版面(参考作品 1920×1080 里的坐标,原点挪到终端左上角 72,168)----------
const TERM = { x: 0, y: 0, w: 584, h: 300 };
const CARD = { x: 124, y: 356, w: 448, h: 290 };
const CHIP_Y = 706;
const CHIP_H = 64;
const PLUS_Y = 722;
const W = 584;
const MONO = '"SF Mono", "JetBrains Mono", Menlo, Consolas, monospace';
const SANS = '-apple-system, "PingFang SC", "Helvetica Neue", Arial, sans-serif';
const FACE_X = 700; // 横版左侧锚点右缘上限(人脸线)
const V_MARGIN = 48;

// ---------- 代码:语法色(参考作品的配色)----------
type Cls = "k" | "f" | "s" | "n" | "c" | "p" | "ok" | "bad" | "";
const COLOR: Record<Cls, string> = {
  k: "#FF9AC1",
  f: "#7FD7FF",
  s: "#B8F28C",
  n: "#FFC879",
  c: "rgba(230,234,242,.42)",
  p: "#5EF0C0",
  ok: "#5EF0C0",
  bad: "#FF8A8A",
  "": "#E6EAF2",
};
interface Ch { c: string; cls: Cls }
const KEYWORDS = new Set([
  "const", "let", "var", "for", "of", "in", "if", "else", "return", "function", "import", "from",
  "export", "await", "async", "new", "while", "class", "def", "true", "false", "null",
]);

/** 原 code-draw 卡里那几行 SVG 代码(CodeDraw.tsx),lines 为空时用 */
export const CODE_DRAW_DEFAULT_LINES = [
  '<svg viewBox="0 0 220 180">',
  '  <circle cx="160" cy="45"',
  '          r="22" />',
  '  <path d="M12 160 L78 68',
  '           L144 160 Z" />',
  "</svg>",
];

/** 一行代码 → 带语法色的字符序列(通用:JS/SVG/命令行都能大致着色) */
function highlight(line: string): Ch[] {
  const out: Ch[] = [];
  const push = (s: string, cls: Cls) => {
    for (const c of s) out.push({ c, cls });
  };
  const chars = Array.from(line);
  let i = 0;
  const lead = line.length - line.trimStart().length;
  while (i < chars.length) {
    const c = chars[i];
    const rest = chars.slice(i).join("");
    if (i === lead && /^[$❯>] /.test(rest)) { push(c, "p"); i++; continue; }
    if (rest.startsWith("//") || (c === "#" && (i === 0 || chars[i - 1] === " "))) { push(rest, "c"); break; }
    if (c === '"' || c === "'" || c === "`") {
      let j = i + 1;
      while (j < chars.length && chars[j] !== c) j++;
      push(chars.slice(i, j + 1).join(""), "s");
      i = j + 1;
      continue;
    }
    if (c === "✓") { push(rest, "ok"); break; }
    if (c === "✗" || c === "✕") { push(rest, "bad"); break; }
    if (c === "<" && /^<\/?[A-Za-z]/.test(rest)) {
      const m = /^<\/?[A-Za-z][\w-]*/.exec(rest)!;
      push(m[0], "k");
      i += m[0].length;
      continue;
    }
    if (/[0-9]/.test(c) && (i === 0 || !/[\w$]/.test(chars[i - 1]))) {
      const m = /^[0-9][0-9.]*/.exec(rest)!;
      push(m[0], "n");
      i += m[0].length;
      continue;
    }
    if (c === "-" && (i === 0 || chars[i - 1] === " ") && /^-{1,2}[A-Za-z][\w-]*/.test(rest)) {
      const m = /^-{1,2}[A-Za-z][\w-]*/.exec(rest)!;
      push(m[0], "f");
      i += m[0].length;
      continue;
    }
    if (/[A-Za-z_$]/.test(c)) {
      const m = /^[A-Za-z_$][\w$]*/.exec(rest)!;
      const after = rest.slice(m[0].length);
      const cls: Cls = KEYWORDS.has(m[0])
        ? "k"
        : /^\s*\(/.test(after) || (/^=[^=]/.test(after) && i > 0 && chars[i - 1] === " ")
          ? "f"
          : "";
      push(m[0], cls);
      i += m[0].length;
      continue;
    }
    push(c, "");
    i++;
  }
  return out;
}

// ---------- 排版:按宽度断行(太长先换行,再缩字号)----------
const WIDE = /[ᄀ-ᅟ⺀-꓏가-힣豈-﫿︰-﹏＀-｠￠-￦]/;
const chEm = (c: string) => (WIDE.test(c) ? 1 : 0.602);
const NO_LEAD = /[,.;:)\]}，。、！？：；）」』》]/;

/** 一行拆成若干行段 [a, b),不拆英文词、行首不放标点 */
function wrapLine(chars: Ch[], f: number, maxW: number): [number, number][] {
  const rows: [number, number][] = [];
  let a = 0;
  let w = 0;
  for (let i = 0; i < chars.length; i++) {
    const cw = chEm(chars[i].c) * f;
    if (w + cw > maxW && i > a) {
      let cut = i;
      // 往回找断点:空格后、标点后、中日文字之间
      for (let j = i; j > a + Math.floor((i - a) * 0.4); j--) {
        const p = chars[j - 1].c;
        const q = chars[j].c;
        if (NO_LEAD.test(q)) continue;
        if (p === " " || /[,;(\[{=+]/.test(p) || WIDE.test(p) || WIDE.test(q)) { cut = j; break; }
      }
      if (cut === i && NO_LEAD.test(chars[i].c)) { w += cw; continue; } // 标点挂在行尾
      rows.push([a, cut]);
      a = cut;
      w = 0;
      for (let j = a; j < i; j++) w += chEm(chars[j].c) * f;
    }
    w += cw;
  }
  rows.push([a, chars.length]);
  return rows;
}

interface Row { li: number; a: number; b: number; g: number } // g = 行段首字的全局序号
function layoutCode(lines: Ch[][], maxW: number) {
  let f = 21;
  for (const cand of [21, 20, 19, 18]) {
    f = cand;
    if (lines.every((l) => wrapLine(l, cand, maxW).length <= 2)) break;
  }
  const rows: Row[] = [];
  let g = 0;
  lines.forEach((l, li) => {
    for (const [a, b] of wrapLine(l, f, maxW)) rows.push({ li, a, b, g: g + a });
    g += l.length;
  });
  return { f, rows };
}

const span = (chars: Ch[], key: string | number): ReactNode[] => {
  const spans: { text: string; cls: Cls }[] = [];
  for (const ch of chars) {
    const last = spans[spans.length - 1];
    if (last && last.cls === ch.cls) last.text += ch.c;
    else spans.push({ text: ch.c, cls: ch.cls });
  }
  return spans.map((s, i) => (
    <span key={`${key}-${i}`} style={{ color: COLOR[s.cls] }}>{s.text}</span>
  ));
};

// ---------- 画的图:原卡的太阳 + 山(220×180 坐标放大到参考作品的画布里)----------
const GS = 1.45; // 放大倍数
const GX = 102; // 山左脚 x(整幅图在画布里居中)
const GROUND = 214; // 地线 y(参考作品坐标轴在 200,压低一点让图放大)
const SUN = { x: GX + 148 * GS, y: GROUND - 115 * GS, r: 22 * GS };
const M_L = { x: GX, y: GROUND };
const M_TOP = { x: GX + 66 * GS, y: GROUND - 92 * GS };
const M_R = { x: GX + 132 * GS, y: GROUND };
const SUN_START = { x: SUN.x, y: SUN.y + SUN.r }; // 从太阳底部起笔,顺时针一圈
const dist = (p: { x: number; y: number }, q: { x: number; y: number }) => Math.hypot(p.x - q.x, p.y - q.y);
const L_SUN = 2 * Math.PI * SUN.r;
const L_JUMP = dist(SUN_START, M_R); // 抬笔移到山脚(不留墨)
const L_SEG = dist(M_R, M_TOP);
const L_M = L_SEG * 2;
const L_TOT = L_SUN + L_JUMP + L_M;
/** 笔尖沿路径走到 d 时的位置 */
function penAt(d: number) {
  if (d <= L_SUN) {
    const th = Math.PI / 2 + (d / SUN.r);
    return { x: SUN.x + SUN.r * Math.cos(th), y: SUN.y + SUN.r * Math.sin(th) };
  }
  d -= L_SUN;
  const seg = (p: { x: number; y: number }, q: { x: number; y: number }, k: number) => ({ x: lerp(p.x, q.x, k), y: lerp(p.y, q.y, k) });
  if (d <= L_JUMP) return seg(SUN_START, M_R, d / L_JUMP);
  d -= L_JUMP;
  if (d <= L_SEG) return seg(M_R, M_TOP, d / L_SEG);
  return seg(M_TOP, M_L, clamp((d - L_SEG) / L_SEG));
}
const SUN_D = `M ${SUN_START.x} ${SUN_START.y} A ${SUN.r} ${SUN.r} 0 1 1 ${SUN.x} ${SUN.y - SUN.r} A ${SUN.r} ${SUN.r} 0 1 1 ${SUN_START.x} ${SUN_START.y}`;
const MTN_D = `M ${M_R.x} ${M_R.y} L ${M_TOP.x} ${M_TOP.y} L ${M_L.x} ${M_L.y}`;
// 高点(笔尖经过时弹出):太阳顶、山顶;f = 在整条路径上的位置
const PEAKS = [
  { x: SUN.x, y: SUN.y - SUN.r, f: (L_SUN / 2) / L_TOT, drop: false },
  { x: M_TOP.x, y: M_TOP.y, f: (L_SUN + L_JUMP + L_SEG) / L_TOT, drop: true },
];

export function Terminal3DPlate({
  params,
  playToken,
  useDefaultCode,
}: {
  params: Terminal3DParams;
  playToken: number;
  useDefaultCode: boolean;
}) {
  const t = useCardElapsed(params as Terminal3DParams & { __t?: number; __start?: number }, playToken);
  const ratio = useStageRatio();
  const vertical = ratio === "v";
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const ex = params as Terminal3DParams & { __start?: number; __end?: number; scale?: number; __scale?: number; vTier?: string };
  const dur = typeof ex.__end === "number" ? ex.__end - (ex.__start ?? 0) : null;
  const spd = usePlateSpeed(); // 动画速度:drawAt 卡点秒数不动,卡点前后的动作本身按它加快
  const acc = ACCENT_VAR[params.accent ?? "orange"] ?? ACCENT_VAR.orange;
  const file = params.file || "draw.svg";

  // ---- 时间:参考作品的拍点全部挂在 drawAt / drawMs 上 ----
  const T_DRAW0 = Math.max(0.2, Number(params.drawAt ?? 1.234));
  const T_DRAW1 = T_DRAW0 + Math.max(0.3, Number(params.drawMs ?? 1150) / 1000) / spd; // 画图这个动作加快,起笔时刻 drawAt 不动
  const T_TYPE0 = 0.12;
  const T_TYPE1 = Math.max(T_TYPE0 + 0.3, T_DRAW0 - 0.134 / spd); // 打字区间是「铺满到画图前」的排程,不随速度缩
  const T_RUN = Math.max(T_TYPE1 + 0.02, T_DRAW0 - 0.114 / spd);
  const T_CARD = T_DRAW0 - 0.054 / spd;
  const T_END = dur ?? Infinity;
  const T_OUT = T_END - 0.3 / spd;
  const exitOf = (delay: number) => (dur == null ? 0 : Math.pow(prog(t, T_OUT + (delay * 0.6) / spd, T_END - 0.02), 2));

  // ---- 工具胶囊(只放图标)----
  const tools = [params.toolImg1, params.toolImg2].filter((s): s is string => !!s);
  const CHIP_W = 70;
  const H = tools.length ? CHIP_Y + CHIP_H : CARD.y + CARD.h;

  // ---- 适配安全区:整体缩一点(不改内部排版)----
  const cardScale = Math.max(0.2, (Number(ex.scale) || 1) * (Number(ex.__scale) || 1));
  // 注意:实测垫底板下 pageX/pageY 的固定槽位不生效(hud.css 的 [data-page-layout] > div > .hud
  // 选择器够不到醒目外包的这层 div),卡片实际按 position 锚点落位,所以这里按锚点算。
  const ox = params.offsetX ?? 0;
  const oy = params.offsetY ?? 0;
  const SW = vertical ? 1080 : 1920;
  const SH = vertical ? 1920 : 1080;
  // 人脸线 / 半让线只按默认大小、默认位置(scale=1、offset=0)算:拉大就真变大,拖开后不再越拖越小;
  // 出画(离边 V_MARGIN)按真实 scale / offset 算
  // 右锚点从右边缘缩放(右缘固定在 SW−120+x,左缘 = 右缘 − W·s);左锚点从左边缘
  const widthTo = (x: number, limit: number, s = cardScale) =>
    params.position === "right" ? (SW - 120 + x - limit) / s : (SW - limit - 120 - x) / s;
  let availW: number;
  if (params.position === "center") availW = (SW - 2 * (vertical ? V_MARGIN : 60)) / cardScale;
  else if (vertical) availW = widthTo(ox, V_MARGIN);
  else availW = Math.min(widthTo(0, SW - FACE_X, 1), widthTo(ox, V_MARGIN));
  // 竖版半让:锚点改挂 top 96,人像从 y700 起;左锚点以左缘中点缩放,上下各收一半
  const halfTier = vertical && ex.vTier === "half";
  const availH = halfTier ? Math.min(700 - 16 - 96, (2 * (SH - 40 - 96 - oy)) / (1 + cardScale)) : (SH - 80) / cardScale;
  const fit = clamp(Math.min(availW / W, availH / H), 0.75, 1);

  // ---- 代码 ----
  const srcLines = useDefaultCode ? CODE_DRAW_DEFAULT_LINES : params.lines.split("|");
  const LINES = srcLines.map(highlight);
  const { f, rows } = layoutCode(LINES, TERM.w - 48 - 14);
  const lh = Math.round((f * 34) / 21);
  const lineLens = LINES.map((l) => l.length);
  const TOTAL = lineLens.reduce((a, b) => a + b, 0);
  // 每个字符的出现时刻:确定性抖动 + 行末停顿,归一化到打字区间
  const w: number[] = [];
  let idx = 0;
  LINES.forEach((_, li) => {
    for (let i = 0; i < lineLens[li]; i++) w.push(0.6 + hash(idx++) * 0.9);
    if (w.length) w[w.length - 1] += 3.2;
  });
  const sum = w.reduce((a, b) => a + b, 0) || 1;
  let accW = 0;
  const charTimes = w.map((v) => {
    accW += v;
    return T_TYPE0 + ((accW - v) / sum) * (T_TYPE1 - T_TYPE0);
  });
  let typed = 0;
  while (typed < TOTAL && charTimes[typed] <= t) typed++;
  const lineStart: number[] = [];
  lineLens.reduce((a, n, i) => ((lineStart[i] = a), a + n), 0);
  // 光标所在行段:下一个要打的字所在的行段;打完了就落到代码下面那一行
  let caretRow = rows.length;
  if (typed < TOTAL) caretRow = rows.findIndex((r) => typed >= r.g && typed < r.g + (r.b - r.a));
  if (caretRow < 0) caretRow = rows.length;

  const blink = Math.floor(t * spd * 2.6) % 2 === 0 ? 1 : 0.15;
  const caretEl = (op = 1) => (
    <span
      style={{
        display: "inline-block", width: Math.round(f * 0.52), height: Math.round(f * 1.14), marginLeft: 2,
        verticalAlign: -Math.round(f * 0.19), background: "#5EF0C0", borderRadius: 2,
        boxShadow: "0 0 12px rgba(94,240,192,.8)", opacity: op,
      }}
    />
  );
  // 执行行
  const sec = (Math.max(0.3, Number(params.drawMs ?? 1150) / 1000)).toFixed(2);
  const shortFile = Array.from(file).length > 18 ? Array.from(file).slice(0, 17).join("") + "…" : file;
  const runSegs: Ch[] =
    t >= T_DRAW1 + 0.05 / spd
      ? [...toCh("$ ", "p"), ...toCh("render  ", ""), ...toCh(`✓ ${shortFile} ${sec}s`, "ok")]
      : [...toCh("$ ", "p"), ...toCh("render  ", ""), ...toCh("→ drawing…", "ok")];
  const runN = Math.floor(clamp(((t - T_RUN) * spd) / 0.14) * runSegs.length);

  // 行太多时往上滚:超出可见行数的每一行出现时,整体缓上一行
  const cap = Math.max(1, Math.floor((TERM.h - 42 - 16 - 4) / lh));
  const rowAppear = (r: number) => {
    const g = r < rows.length ? rows[r].g : TOTAL;
    return g <= 0 ? 0 : charTimes[g - 1];
  };
  // 每行缓 0.14 秒(打得快时缩到下一行出现前跑完,不拖尾);第一次滚动顺带收掉顶部 16px 内边距,免得顶上露半行
  let rowsUp = 0;
  for (let r = cap; r <= rows.length; r++) {
    const a0 = rowAppear(r);
    const gap = r < rows.length ? rowAppear(r + 1) - a0 : 0.14;
    rowsUp += easeOut(prog(t, a0, a0 + clamp(gap, 0.04 / spd, 0.14 / spd)));
  }
  const scroll = rowsUp * lh + Math.min(1, rowsUp) * 16;

  // ---- 动作(参考作品 renderAt 原样)----
  const float = Math.sin(t * spd * 1.9) * 4; // 呼吸浮动
  const floatR = Math.sin(t * spd * 1.3 + 1) * 0.8;

  // 终端:从左侧 3D 翻入
  const sT = spring(t * spd, 150, 17);
  const eT = exitOf(0.08);
  const ry = lerp(48, 13, sT) + floatR + eT * 30;
  const termTf = `translate3d(${lerp(-140, 0, sT) - eT * 120}px, ${float + lerp(30, 0, sT)}px, 0) rotateY(${ry}deg) rotateX(${lerp(-6, 2, sT)}deg) scale(${lerp(0.92, 1, sT)})`;
  const termOp = clamp((t * spd) / 0.18) * (1 - eT);
  // 扫描光:执行时扫过
  const sc = prog(t, T_DRAW0 - 0.134 / spd, T_DRAW0 + 0.316 / spd);

  // 画布卡:从终端底部弹出
  const sC = spring((t - T_CARD) * spd, 190, 15);
  const eC = exitOf(0);
  const cardTf = `translate3d(${lerp(40, 0, sC) - eC * 110}px, ${lerp(-110, 0, sC) + float * 0.7 + 6}px, ${lerp(-260, 0, sC)}px) rotateY(${lerp(30, 9, sC) + floatR * 1.4 + eC * 30}deg) rotateX(${lerp(28, 0, sC)}deg)`;
  const cardOp = clamp(((t - T_CARD) * spd) / 0.12) * (1 - eC);

  // 画线
  const dp = easeInOut(prog(t, T_DRAW0 + 0.05 / spd, T_DRAW1));
  const dd = dp * L_TOT;
  const sunK = clamp(dd / L_SUN);
  const mtnK = clamp((dd - L_SUN - L_JUMP) / L_M);
  // 给了 drawImg:不画太阳和山,笔尖走一条波浪线从左到右扫过,图跟着笔尖露出来(同一个「代码把图画出来」的机制,内容随参数)
  const img = (params.drawImg ?? "").trim();
  const IMG = { x: 24, y: 14, w: 400, h: 222 };
  const pp = img
    ? { x: IMG.x + IMG.w * dp, y: IMG.y + IMG.h / 2 + Math.sin(dp * Math.PI * 3) * IMG.h * 0.32 }
    : penAt(dd);
  const penA = clamp(prog(t, T_DRAW0, T_DRAW0 + 0.08 / spd)) * (1 - prog(t, T_DRAW1, T_DRAW1 + 0.25 / spd));
  const glowR = 14 + Math.sin(t * spd * 14) * 3;
  // 山的面积:跟着笔尖从右往左露出(山是从右脚起笔的)
  const onMtn = dd > L_SUN + L_JUMP;
  const revealX = dp >= 1 ? 0 : onMtn ? pp.x : 448;
  const imgRevealW = dp >= 1 ? 448 : Math.max(0, pp.x);
  const axisX2 = lerp(28, 420, easeOut(prog(t, T_DRAW0, T_DRAW0 + 0.4 / spd)));
  const done = t >= T_DRAW1;
  const pop = done ? 1 + 0.12 * Math.exp(-(t - T_DRAW1) * spd * 9) * Math.cos((t - T_DRAW1) * spd * 26) : 1;

  // 工具胶囊:先后进场
  const chipItems: { key: string; x: number; y: number; d0: number; node: ReactNode }[] = [];
  const chipBox = (src: string): ReactNode => (
    <div
      style={{
        height: CHIP_H, width: CHIP_W, boxSizing: "border-box", display: "flex", alignItems: "center", justifyContent: "center",
        borderRadius: 16, background: "rgba(14,16,22,.88)",
        boxShadow: "0 16px 40px rgba(0,0,0,.35), 0 0 0 1px rgba(255,255,255,.1) inset",
      }}
    >
      <img src={src} alt="" style={{ width: 42, height: 42, objectFit: "contain", display: "block" }} />
    </div>
  );
  if (tools[0]) chipItems.push({ key: "c1", x: 0, y: CHIP_Y, d0: 0.42, node: chipBox(tools[0]) });
  if (tools[1]) {
    const plusX = CHIP_W + 28;
    chipItems.push({
      key: "plus", x: plusX, y: PLUS_Y, d0: 0.52,
      node: <div style={{ color: "rgba(255,255,255,.9)", fontSize: 30, fontWeight: 300, lineHeight: "32px", textShadow: "0 2px 10px rgba(0,0,0,.5)", fontFamily: SANS }}>+</div>,
    });
    chipItems.push({ key: "c2", x: plusX + 36, y: CHIP_Y, d0: 0.58, node: chipBox(tools[1]) });
  }

  const layer: CSSProperties = { position: "absolute", transformStyle: "preserve-3d", willChange: "transform, opacity" };

  return (
    <div
      className={`hud hud-anchor hud-anchor--${params.position}`}
      data-code-progress={dp.toFixed(3)}
      // 右锚点从右边缘放大(右缘固定往左长);换卡居中时交给 CSS 的中心缩放
      style={{ ...offsetVars(params), width: W * fit, height: H * fit, ...(dur != null ? { opacity: 1 } : null), ...(params.position === "right" && (params as { centerOnStage?: boolean }).centerOnStage !== true ? { transformOrigin: "100% 50%" } : null) }}
    >
      <div
        style={{
          position: "absolute", left: 0, top: 0, width: W, height: H,
          transform: fit < 1 ? `scale(${fit})` : undefined, transformOrigin: "0 0",
          perspective: "1600px", perspectiveOrigin: "828px 332px", fontFamily: SANS,
        }}
      >
        {/* 终端 */}
        <div
          style={{
            ...layer, left: TERM.x, top: TERM.y, width: TERM.w, height: TERM.h, borderRadius: 18,
            background: "linear-gradient(160deg, rgba(26,30,40,.94), rgba(12,14,20,.94))",
            boxShadow: "0 30px 70px rgba(0,0,0,.45), 0 0 0 1px rgba(255,255,255,.09) inset, 0 1px 0 rgba(255,255,255,.14) inset",
            overflow: "hidden", transformOrigin: "0% 50%", transform: termTf, opacity: termOp,
          }}
        >
          <div style={{ height: 42, display: "flex", alignItems: "center", padding: "0 18px", gap: 9, borderBottom: "1px solid rgba(255,255,255,.07)", background: "rgba(255,255,255,.03)", boxSizing: "border-box" }}>
            {["#FF5F57", "#FEBC2E", "#28C840"].map((c) => (
              <span key={c} style={{ width: 12, height: 12, borderRadius: "50%", background: c, flex: "none" }} />
            ))}
            <span style={{ marginLeft: 14, color: "rgba(255,255,255,.5)", fontSize: 15, letterSpacing: ".02em", fontFamily: MONO, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", minWidth: 0 }}>{file}</span>
          </div>
          <div style={{ position: "absolute", left: 0, right: 0, top: 42, bottom: 0, overflow: "hidden" }}>
            <div style={{ padding: "16px 24px 0 24px", fontSize: f, lineHeight: `${lh}px`, color: "#E6EAF2", whiteSpace: "pre", fontFamily: MONO, transform: scroll ? `translateY(${-scroll}px)` : undefined }}>
              {rows.map((r, ri) => {
                const lineTyped = clamp(typed - lineStart[r.li], 0, lineLens[r.li]);
                const n = clamp(lineTyped - r.a, 0, r.b - r.a);
                return (
                  <div key={ri} style={{ height: lh }}>
                    {span(LINES[r.li].slice(r.a, r.a + n), ri)}
                    {ri === caretRow && caretEl()}
                  </div>
                );
              })}
              {t >= T_RUN ? (
                <div style={{ height: lh }}>
                  {span(runSegs.slice(0, runN), "run")}
                  {t > T_DRAW1 && caretEl(blink)}
                </div>
              ) : caretRow === rows.length ? (
                <div style={{ height: lh }}>{caretEl()}</div>
              ) : null}
            </div>
          </div>
          {scroll > 0 && (
            // 滚动时顶上那半行淡进标题栏,不露硬切口
            <div style={{ position: "absolute", left: 0, right: 0, top: 42, height: 16, background: "linear-gradient(180deg, rgb(22,25,34), rgba(22,25,34,0))" }} />
          )}
          <div
            style={{
              position: "absolute", left: 0, right: 0, height: 120, pointerEvents: "none",
              background: "linear-gradient(180deg, rgba(94,240,192,0), rgba(94,240,192,.06), rgba(94,240,192,0))",
              top: lerp(-120, 340, sc), opacity: sc > 0 && sc < 1 ? 1 : 0,
            }}
          />
        </div>

        {/* 画布卡 */}
        <div
          style={{
            ...layer, left: CARD.x, top: CARD.y, width: CARD.w, height: CARD.h, borderRadius: 18,
            background: "linear-gradient(165deg, rgba(250,251,253,.97), rgba(236,240,246,.97))",
            boxShadow: "0 34px 80px rgba(0,0,0,.42), 0 0 0 1px rgba(255,255,255,.6) inset",
            overflow: "hidden", transformOrigin: "30% 0%", transform: cardTf, opacity: cardOp,
          }}
        >
          <div style={{ height: 40, display: "flex", alignItems: "center", padding: "0 18px", gap: 10, borderBottom: "1px solid rgba(20,30,50,.08)", color: "#2B3446", fontSize: 16, fontWeight: 600, fontFamily: MONO, boxSizing: "border-box" }}>
            <span style={{ color: acc, flex: "none" }}>◆</span>
            <span style={{ whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", minWidth: 0 }}>{file}</span>
            <span
              style={{
                marginLeft: "auto", flex: "none", fontSize: 13, color: "#fff", background: done ? acc : "#0B84F3",
                padding: "3px 10px", borderRadius: 99, fontWeight: 600, display: "inline-block", transform: `scale(${pop})`,
              }}
            >
              {done ? "✓ saved" : "drawing…"}
            </span>
          </div>
          <svg width="448" height="250" viewBox="0 0 448 250" style={{ display: "block" }}>
            <defs>
              <pattern id={`grid${uid}`} width="24" height="24" patternUnits="userSpaceOnUse">
                <circle cx="1.5" cy="1.5" r="1.5" fill="rgba(30,45,70,.13)" />
              </pattern>
              <linearGradient id={`ink${uid}`} gradientUnits="userSpaceOnUse" x1={M_L.x} y1="0" x2={SUN.x + SUN.r} y2="0">
                <stop offset="0" style={{ stopColor: acc }} />
                <stop offset=".55" stopColor="#0B84F3" />
                <stop offset="1" stopColor="#9B5CF6" />
              </linearGradient>
              <linearGradient id={`fill${uid}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="#0B84F3" stopOpacity=".18" />
                <stop offset="1" stopColor="#0B84F3" stopOpacity="0" />
              </linearGradient>
              <clipPath id={`rev${uid}`}>
                <rect x={revealX} y="0" width={Math.max(0, 448 - revealX)} height="250" />
              </clipPath>
              <clipPath id={`img${uid}`}>
                <rect x="0" y="0" width={imgRevealW} height="250" />
              </clipPath>
            </defs>
            <rect width="448" height="250" fill={`url(#grid${uid})`} />
            {img ? (
              <image
                href={img} x={IMG.x} y={IMG.y} width={IMG.w} height={IMG.h} preserveAspectRatio="xMidYMid meet"
                clipPath={`url(#img${uid})`} opacity={dp > 0 ? 1 : 0}
              />
            ) : (
            <>
            <line x1="28" y1={GROUND} x2={axisX2} y2={GROUND} stroke="#2B3446" strokeOpacity=".35" strokeWidth="2" strokeLinecap="round" />
            {onMtn && <path d={`${MTN_D} Z`} clipPath={`url(#rev${uid})`} fill={`url(#fill${uid})`} />}
            <circle cx={SUN.x} cy={SUN.y} r={SUN.r} fill="#9B5CF6" opacity={0.16 * sunK * sunK} />
            {sunK > 0 && (
              <path d={SUN_D} fill="none" stroke={`url(#ink${uid})`} strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" pathLength={1} strokeDasharray="1 1" strokeDashoffset={1 - sunK} />
            )}
            {mtnK > 0 && (
              <path d={MTN_D} fill="none" stroke={`url(#ink${uid})`} strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" pathLength={1} strokeDasharray="1 1" strokeDashoffset={1 - mtnK} />
            )}
            {PEAKS.map((p, i) => {
              const s = spring((t - (T_DRAW0 + 0.05 / spd + easeInOutInv(p.f) * (T_DRAW1 - T_DRAW0 - 0.05 / spd))) * spd, 300, 14);
              return (
                <g key={i} opacity={clamp(s * 2)} transform={`translate(${p.x} ${p.y}) scale(${Math.max(0, s)}) translate(${-p.x} ${-p.y})`}>
                  {p.drop && <line x1={p.x} x2={p.x} y1={p.y} y2={GROUND} stroke="#0B84F3" strokeOpacity=".35" strokeWidth="2" strokeDasharray="3 5" />}
                  <circle cx={p.x} cy={p.y} r="7" fill="#fff" stroke="#9B5CF6" strokeWidth="3" />
                </g>
              );
            })}
            </>
            )}
            <circle cx={pp.x} cy={pp.y} r={glowR} fill="#0B84F3" opacity={penA * 0.22} />
            <circle cx={pp.x} cy={pp.y} r="6.5" fill="#fff" stroke="#0B84F3" strokeWidth="3.5" opacity={penA} />
          </svg>
        </div>

        {/* 工具胶囊 */}
        {chipItems.map((it, i) => {
          const s = spring((t - it.d0 / spd) * spd, 220, 17);
          const e = exitOf(0);
          return (
            <div
              key={it.key}
              style={{
                ...layer, left: it.x, top: it.y,
                transform: `translate3d(${-e * 90}px, ${lerp(40, 0, s) + Math.sin(t * spd * 1.9 - 0.6 - i * 0.4) * 3}px, 0) scale(${lerp(0.85, 1, s)})`,
                opacity: clamp(s * 1.4) * (1 - e),
              }}
            >
              {it.node}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function toCh(s: string, cls: Cls): Ch[] {
  return Array.from(s).map((c) => ({ c, cls }));
}
