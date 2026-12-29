import test from "node:test";
import assert from "node:assert/strict";
import { parseRankRows, parseShareRows, parseTrend, versusData } from "../src/effects/hud/zongyi/kit";

test("排名:甲,1,200 读成 1200,不是 1", () => {
  const r = parseRankRows("甲,1,200|乙,800");
  assert.equal(r[0].v, 1200);
  assert.equal(r[0].raw, "1,200");
  assert.equal(r[1].v, 800);
  assert.equal(r[0].cmp, true);
});

test("排名:单位对不上就不排大小,按输入顺序", () => {
  const r = parseRankRows("甲,3 天|乙,5 元");
  assert.equal(r[0].cmp, false);
  assert.ok(r[0].v > r[1].v);
  assert.equal(r[0].raw, "3 天");
});

test("趋势:单位对不上全是 0,不瞎画高低;1,200 读对", () => {
  assert.equal(parseTrend("周一,3 天|周二,5 元").every((d) => d.v === 0 && !d.cmp), true);
  assert.equal(parseTrend("周一,1,200|周二,800")[0].v, 1200);
  assert.equal(parseTrend("1,200|800")[0].v, 1200);
});

test("占比:合计超过 100 按比例换算,标注和面积一致", () => {
  const r = parseShareRows("甲,60|乙,60|丙,30");
  assert.equal(Math.round(r.reduce((s, x) => s + x.value, 0)), 100);
  assert.equal(r[0].shown, "40");
  assert.equal(r[0].text, undefined);
});

test("占比:合计不超过 100 照写的画", () => {
  const r = parseShareRows("甲,60%|乙,30%");
  assert.deepEqual(r.map((x) => x.value), [60, 30]);
  assert.equal(r[0].raw, "60");
});

test("占比:读不出数、单位对不上,等分并保留原文", () => {
  const r = parseShareRows("甲,3 天|乙,30 小时|丙,待定");
  assert.equal(r.every((x) => x.text !== undefined), true);
  assert.equal(r[0].text, "3 天");
  assert.equal(r[0].value, 100 / 3);
});

test("占比:带单位的同单位数按占比换算", () => {
  const r = parseShareRows("甲,5 元|乙,15 元");
  assert.deepEqual(r.map((x) => x.shown), ["25", "75"]);
});

test("占比:tubes 每根独立,都不超过 100 就照写", () => {
  assert.deepEqual(parseShareRows("甲,80|乙,70", true).map((x) => x.value), [80, 70]);
  assert.deepEqual(parseShareRows("甲,80|乙,70", false).map((x) => Math.round(x.value)), [53, 47]);
});

test("对比:3 天对 30 小时要换算;比不了的不拿数判输赢", () => {
  const w = (a: string, b: string, pa = "", pb = "") => versusData({ valueA: a, valueB: b, pointsA: pa, pointsB: pb, winner: "auto" }).winner;
  assert.equal(w("3 天", "30 小时"), 0);
  assert.equal(w("1,200", "800"), 0);
  assert.equal(w("3 天", "5 元", "x|y", "z"), 0); // 数比不了,看要点多少
  assert.equal(w("3 天", "5 元", "x", "y|z"), 1);
});

test("对比:数相等、或读不出数且要点一样多(非空)算不分胜负;可手选", () => {
  const t = (a: string, b: string, pa = "", pb = "", winner = "auto") => versusData({ valueA: a, valueB: b, pointsA: pa, pointsB: pb, winner }).tie;
  assert.equal(t("5", "5"), true);
  assert.equal(t("3 天", "72 小时"), true); // 换算后相等
  assert.equal(t("3 天", "5 元", "x", "y"), true);
  assert.equal(t("", ""), false); // 什么都没写:默认示范仍是一边赢
  assert.equal(t("3", "5"), false);
  assert.equal(t("3 天", "5 元", "x|y", "z"), false);
  assert.equal(t("3", "5", "", "", "tie"), true);
  assert.equal(t("5", "5", "", "", "a"), false);
});
