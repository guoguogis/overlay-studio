/** 偏长文案:名称 6-8 字、说明约 18 字、5-6 项。check-pro-frames 和 gen-pro-boxes 共用 */
import type { EFFECTS } from "../src/effects/registry";

/* ---- 偏长文案 ---- */
const NAMES = ["合同解除条款", "违约金计算方式", "定金退还期限说明", "尾款支付节点", "产权过户手续", "物业交割清单表"];
const DESCS = ["买方逾期付款超十五日可单方解除合同", "按未付金额每日万分之五计算违约金额", "卖方违约时须双倍返还已收取的定金", "贷款放款后三个工作日内付清全部尾款", "网签备案之后三十日内共同办理过户", "水电燃气物业费用结清之后才算交接"];
const LONG_TEXT = "买方逾期付款超过十五日的，卖方有权单方解除合同并要求赔偿损失";
const looksNum = (s: string) => /^[+\-−]?[\d,.]+\s*[%％]?[一-龥a-zA-Z]{0,2}$/.test(s);
const NUMS = (pct: boolean) => (pct ? ["30", "25", "20", "10", "10", "5"] : ["1280", "960", "720", "540", "320", "180"]);

function longRows(sample: string, fn: string) {
  const first = String(sample ?? "").split(/[|｜\n]/)[0] ?? "";
  let segs = first ? first.split(/[,，]/).map((s) => s.trim()) : [];
  if (!segs.length) segs = fn === "share" || fn === "rank" || fn === "trend" ? ["x", "1"] : ["x", "y"];
  const pct = fn === "share" || /%/.test(first);
  const secs = fn === "persistent";
  return NAMES.map((name, i) => segs.map((s, j) => {
    if (j === 0) return name;
    if (secs) return (i * 2.5 + 0.2).toFixed(1); // 换章时刻避开抽样时刻
    if (looksNum(s)) return NUMS(pct)[i];
    if (j === 1 && segs.length > 2) return name.slice(0, 6); // 时间,事件,说明 的中段是短名
    return DESCS[i];
  }).join(",")).join("|");
}

export function longParams(e: (typeof EFFECTS)[number], D = 16) {
  const keys = new Set(e.controls.map((c: { key: string }) => c.key));
  const d = { ...(e.defaults as Record<string, unknown>), ...((e as { demo?: Record<string, unknown> }).demo ?? {}) };
  const fn = String((e as { fn?: string }).fn ?? "");
  const p: Record<string, unknown> = {};
  const set = (k: string, v: unknown) => { if (keys.has(k)) p[k] = v; };
  set("items", fn === "checklist" ? DESCS.join("|") : longRows(String(d.items ?? ""), fn));
  set("pointsA", DESCS.slice(0, 6).join("|"));
  set("pointsB", DESCS.slice(0, 6).reverse().join("|"));
  set("nameA", "原合同的约定条款");
  set("nameB", "修改后的约定条款");
  set("line1", "买房之前先看懂这份合同");
  set("line2", DESCS[0]);
  set("title", fn === "term" ? "善意第三人制度" : "这份合同要逐条看清楚");
  set("label", "合同风险提示说明");
  set("note", "来源：示例数据，请换成你的真实来源");
  set("text", LONG_TEXT);
  set("name", "张明远律师");
  set("role", "某某律师事务所高级合伙人兼争议解决部主任");
  set("org", "某某律师事务所上海分所");
  set("value", "1,234,567");
  if (fn === "caption") set("lines", `0|${D}|${DESCS[0]}`);
  if (e.id === "pro-dimension") p.text = "房间开间净宽,3.6米|客厅进深净长,5.2米|卧室层高净空,2.9米";
  if (e.id === "pro-range") Object.assign(p, { value: "65", min: "10", max: "100" });
  return p;
}

