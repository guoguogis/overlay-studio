/** 单句 SRT 的可视样式。缺省字段继承运行时字幕层的默认值。 */
export interface SrtLineStyle {
  __textColorRev?: number;
  /** 水平偏移(画布像素) */
  offsetX?: number;
  /** 垂直偏移(画布像素),供画布直接拖拽 */
  offsetY?: number;
  /** 垂直位置(距顶部百分比) */
  captionY?: number;
  /** 字号(px) */
  captionSize?: number;
  /** 主字颜色 */
  textColor?: string;
  /** 是否显示字幕底板 */
  surface?: boolean;
  /** 是否显示描边 */
  strokeOn?: boolean;
  /** 描边宽度(px) */
  strokeW?: number;
  /** 描边颜色 */
  strokeColor?: string;
}

export const DEFAULT_SRT_LINE_STYLE: Required<SrtLineStyle> = {
  __textColorRev: 0,
  offsetX: 0,
  offsetY: 0,
  captionY: 78,
  captionSize: 44,
  textColor: "#ffffff",
  surface: true,
  strokeOn: false,
  strokeW: 3,
  strokeColor: "#000000",
};

/** SRT 字幕解析:给编辑台的字幕稿面板用 */
export interface SrtLine {
  start: number;
  end: number;
  text: string;
  /** Studio 内的逐句样式;SRT 文件本身不包含它,自动存档会保留。 */
  style?: SrtLineStyle;
}

export function resolvedSrtStyle(line: SrtLine): Required<SrtLineStyle> {
  return { ...DEFAULT_SRT_LINE_STYLE, ...(line.style ?? {}) };
}

function toSec(t: string): number {
  const m = t.trim().match(/^(\d+):(\d+):(\d+)[,.](\d+)$/);
  if (!m || Number(m[2]) > 59 || Number(m[3]) > 59 || m[4].length > 3) return NaN;
  return (
    Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]) + Number(m[4].padEnd(3, "0")) / 1000
  );
}

/** Invalid blocks are reported by the UI; line breaks are part of the document. */
export function parseSrtDetailed(text: string): {lines:SrtLine[]; warnings:string[]} {
 const lines:SrtLine[]=[],warnings:string[]=[];
 const blocks=text.replace(/^\uFEFF/,'').replace(/\r/g,'').split(/\n\s*\n/);
 for(const [index,block] of blocks.entries()) {
  if(!block.trim())continue;
  const rows=block.split('\n');const ti=rows.findIndex(r=>r.includes('-->'));
  if(ti<0){warnings.push('第 '+(index+1)+' 块缺少时间');continue;}
  const [a,b]=rows[ti].split('-->');const start=toSec(a),end=toSec(b??'');const body=rows.slice(ti+1).join('\n').trim();
  if(!Number.isFinite(start)||!Number.isFinite(end)||start<0||end<=start||end>86400||!body){warnings.push('第 '+(index+1)+' 块文字或时间无效');continue;}
  lines.push({start,end,text:body});
 }
 if(lines.length>10000)throw new Error('字幕超过 10,000 条，请拆分工程');
 return {lines:lines.sort((a,b)=>a.start-b.start),warnings};
}
export function parseSrt(text:string):SrtLine[]{return parseSrtDetailed(text).lines;}
export function validateSrtLines(value:unknown):SrtLine[] {
 if(!Array.isArray(value)||value.length>10000)throw new Error('字幕必须是数组，且不超过 10,000 条');
 return value.map((item,i)=>{
  if(!item||typeof item.text!=='string'||!Number.isFinite(item.start)||!Number.isFinite(item.end)||item.start<0||item.end<=item.start||item.end>86400)throw new Error('第 '+(i+1)+' 条字幕文字或时间无效');
  const style: SrtLineStyle={};
  if(item.style!=null){if(typeof item.style!=='object'||Array.isArray(item.style))throw new Error('字幕样式必须是对象');
   for(const key of Object.keys(DEFAULT_SRT_LINE_STYLE) as (keyof SrtLineStyle)[]){const v=item.style[key];if(v===undefined)continue;
    if(typeof v!==typeof DEFAULT_SRT_LINE_STYLE[key]||(typeof v==='number'&&!Number.isFinite(v)))throw new Error('字幕样式 '+key+' 类型无效');
    Object.assign(style,{[key]:v});
   }
  }
  return {start:item.start,end:item.end,text:item.text,...(Object.keys(style).length?{style}: {})};
 }).sort((a,b)=>a.start-b.start);
}

/**
 * 改了字幕稿的一句,把字幕卡(caption-track)里同一句也跟着改。
 *
 * 卡的字幕表一行是「起始秒|结束秒|中文(*关键词*变色)|英文」,导入 SRT 时从字幕稿抄过去,
 * 之后两边各管各的 —— 字幕稿里改了错字,成片里烧进去的还是卡里那份错的。
 *
 * 只动中文那一段:英文是人或 AI 后补的,没法自动跟着改,原样留着;
 * 行内标记(*词* 点亮 / _词_ 划线 / ^词^ 放大)按「词还在不在」补回去 ——
 * 用户改掉的恰好是那个词时,标记才跟着消失。三种都得认:只认星号的话,
 * 改一个错字就把这句的划线和放大全冲掉了,而且没有任何提示。
 * 按时间认行(容差 0.05 秒):生成器可能合并过相邻句,对不上就不碰,由调用方如实告诉用户。
 *
 * 中文真改了、而这行有英文时,在第五列记一个「待更新」:编辑台里没有 AI,英文没法跟着翻,
 * 但总得留下「哪几句的英文可能过期了」—— 不记的话,改过哪几句全靠人脑子记。
 * 第五列字幕卡不读(parseCues 只取前四列),永远进不了成片;AI 重翻完把它删掉。
 * 改错字这种意思没变的也会被标上:机器分不出是错字还是改意思,宁可让 AI 多看一眼说「不用改」。
 */
export const EN_STALE = "待更新";
export function syncCaptionLine(
  table: string,
  start: number,
  end: number,
  text: string,
): { table: string; hit: boolean } {
  let hit = false;
  const out = table.split("\n").map((row) => {
    const p = row.split("|");
    if (hit || p.length < 3) return row;
    if (Math.abs(Number(p[0]) - start) > 0.05 || Math.abs(Number(p[1]) - end) > 0.05) return row;
    hit = true;
    const MARKS = /([*_^])([^*_^]+)\1/g;
    const marked = [...p[2].matchAll(MARKS)].map((m) => ({ mark: m[1], word: m[2] }));
    const plain = (x: string) => x.replace(MARKS, "$2");
    // 用户在字幕稿里改的是纯文字;万一他顺手敲了标记符号,也按纯文字对待,标记只从原行继承
    let zh = plain(text).replace(/\|/g, "/").replace(/\s+/g, " ").trim();
    const changed = zh !== plain(p[2]);
    for (const { mark, word } of marked) {
      const at = zh.indexOf(word);
      // 跳过已经在某个标记里的位置,免得同一个词被包两层
      if (at >= 0 && !/[*_^]$/.test(zh.slice(0, at)))
        zh = `${zh.slice(0, at)}${mark}${word}${mark}${zh.slice(at + word.length)}`;
    }
    p[2] = zh;
    if (changed && (p[3] ?? "").trim()) {
      p.length = Math.max(p.length, 4);
      p[4] = EN_STALE;
    }
    return p.join("|");
  });
  return { table: out.join("\n"), hit };
}

function stamp(sec: number): string {
  const ms = Math.max(0, Math.round(sec * 1000));
  const h = String(Math.floor(ms / 3600000)).padStart(2, "0");
  const m = String(Math.floor((ms % 3600000) / 60000)).padStart(2, "0");
  const s = String(Math.floor((ms % 60000) / 1000)).padStart(2, "0");
  return `${h}:${m}:${s},${String(ms % 1000).padStart(3, "0")}`;
}

/** 字幕稿 → SRT 文本。交给 AI 助手时用 ——
 *  字幕是转写出来的,原文件根本不存在;不还原成 SRT,AI 就没有任何东西可读。 */
export function toSrtText(lines: SrtLine[]): string {
  return lines
    .map((l, i) => `${i + 1}\n${stamp(l.start)} --> ${stamp(l.end)}\n${l.text}\n`)
    .join("\n");
}
