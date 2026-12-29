import test from "node:test";
import assert from "node:assert/strict";
import { withStyleDoc } from "../src/effects/styleSets";
import { blockMove, camFocus, moveFade, capMove, hitRect, stageFace, trailFlip, TRAIL_N, TRAIL_MID, type CamTrail, type Rect } from "../src/effects/stageAvoid";
import { subPlace } from "../src/effects/hud/fin/subKit";
import { holdBelowChin } from "../src/effects/hud/scrap/kit";
import { subPlace as scrapSubPlace } from "../src/effects/hud/scrap/subs";
import { autoCut } from "../src/effects/hud/scrap/ScrapSubCut";
import { standV } from "../src/effects/hud/scrap/ScrapBars";
import { safeCharTimes, parseLines } from "../src/effects/captionLines";
import { isCaptionLayer, visibleCards } from "../src/overlay/project";
import { EFFECTS } from "../src/effects/registry";
import { stageSize } from "../src/stage";

type R = "h" | "v";
const LONG = "0|20|这是一条很长很长的字幕用来试长句会不会盖到人的头部和脸上到底能不能好好避开小窗一直说下去";
const card = (kind: string, params: Record<string, unknown> = {}, id = kind) => ({ id, kind, start: 0, end: 20, params });
const capOf = (cards: ReturnType<typeof card>[], ratio: R, t: number, kind = "fin-sub") => {
  const c = withStyleDoc(cards, ratio, t).find((x) => x.kind === kind)!;
  const d = EFFECTS.find((e) => e.id === kind)!;
  const p = { ...(d.defaults as object), ...c.params } as Record<string, unknown>;
  return { p, ...subPlace(p, ratio) };
};
const faceAt = (p: Record<string, unknown>, stage: { w: number; h: number }) => (p.__camTrail as CamTrail | undefined)?.[6]?.face ?? stageFace(stage);

const CAMS: [string, string, Record<string, unknown>][] = [];
for (const kind of ["fin-pip", "fin-orbitcam", "fin-splitcam"]) {
  const layouts = (EFFECTS.find((e) => e.id === kind)!.controls.find((c) => c.key === "layout") as { options: { value: string }[] }).options.map((o) => o.value).filter(Boolean);
  for (const layout of layouts) for (const side of ["left", "right"]) CAMS.push([kind, `${kind}/${layout}/${side}`, { layout, side }]);
}
for (const ratio of ["h", "v"] as R[]) for (const [kind, name, params] of CAMS) for (const sub of ["fin-sub", "fin-subbar", "fin-subfocus"]) {
  test(`字幕不压窗里的脸:${name} + ${sub} ${ratio}`, () => {
    const { p, place, fade } = capOf([card(kind, params), card(sub, { lines: "0|20|这是一条普通长度的字幕说到哪写到哪" })], ratio, 10, sub);
    assert.ok(!hitRect(place.rect, faceAt(p, stageSize(ratio))), JSON.stringify(place));
    assert.equal(fade, 1);
  });
}

test("没有运镜窗时字幕在原位,不多事", () => {
  for (const ratio of ["h", "v"] as R[]) assert.equal(capOf([card("fin-sub")], ratio, 3).place.key, "stay");
});

test("用户拖过字幕就听用户的", () => {
  assert.equal(capOf([card("fin-pip"), card("fin-sub", { offsetY: -40 })], "h", 10).place.key, "user");
});

test("长句字幕不和小窗相交,横竖都是", () => {
  for (const ratio of ["h", "v"] as R[]) {
    const { p, place } = capOf([card("fin-sub", { lines: LONG }), card("fin-pip", { layout: "dossier" })], ratio, 10);
    const s = (p.__camTrail as CamTrail)[6]!;
    assert.ok(!hitRect(place.rect, s.face), JSON.stringify({ r: place.rect, s }));
    if (s.small) assert.ok(!hitRect(place.rect, s.box), JSON.stringify({ r: place.rect, s }));
  }
});

test("内容块只有真正相交才动:横向不重叠不抬", () => {
  const stage = stageSize("h");
  const m = capMove({ x: -24, y: 780, w: 600, h: 260 }, { x: 960, y: 930, w: 400, h: 90 }, stageFace(stage), stage);
  assert.deepEqual(m, { dx: 0, dy: 0, k: 1 });
});

test("往上抬会进脸就不抬,改缩小", () => {
  const stage = stageSize("v");
  const face = stageFace(stage);
  const b = { x: -24, y: 1310, w: 700, h: 270 };
  const band = { x: 110, y: 1520, w: 860, h: 100 };
  const m = capMove(b, band, face, stage, ["shrink", "lift", "below"]);
  const r = { x: b.x * m.k + m.dx, y: b.y * m.k + m.dy, w: b.w * m.k, h: b.h * m.k };
  assert.ok(m.k < 1);
  assert.ok(!hitRect(r, face), JSON.stringify(r));
  assert.ok(r.y + r.h <= band.y);
});

test("抬了进脸、也缩不下、也没有旁边:宁可不动,不把卡顶到脸上", () => {
  const stage = stageSize("v");
  const m = capMove({ x: 90, y: 1120, w: 900, h: 560 }, { x: 110, y: 1440, w: 860, h: 100 }, stageFace(stage), stage, ["lift", "shrink", "side"]);
  assert.deepEqual(m, { dx: 0, dy: 0, k: 1 });
});

test("内容块碰到运镜窗会让开,看得见的时候每帧挪动不超过一步", () => {
  const stage = stageSize("h");
  const box: Rect = { x: 72, y: 150, w: 528, h: 780 };
  let prev: { dx: number; dy: number } | null = null, worst = 0, last = { dx: 0, dy: 0, k: 1 };
  for (let i = 0; i < 90; i++) {
    const c = withStyleDoc([card("fin-pip", { layout: "dossier", side: "left" }), card("fin-bars", {}, "b")], "h", i / 30).find((x) => x.id === "b")!;
    last = blockMove(c.params, stage, box);
    // 淡到看不见的那几帧跳多远都无所谓,看得见的不能飞
    const seen = moveFade(c.params.__camTrail as CamTrail, stage, box) > 0.25;
    if (prev && seen) worst = Math.max(worst, Math.hypot(last.dx - prev.dx, last.dy - prev.dy));
    prev = last;
  }
  const c = withStyleDoc([card("fin-pip", { layout: "dossier", side: "left" }), card("fin-bars", {}, "b")], "h", 3).find((x) => x.id === "b")!;
  const win = (c.params.__camBox as Rect);
  assert.ok(!hitRect({ x: box.x * last.k + last.dx, y: box.y * last.k + last.dy, w: box.w * last.k, h: box.h * last.k }, win), "落定后不压窗");
  assert.ok(worst < 90, `最大一帧 ${worst}`);
});

test("换边:trailFlip 在换的时刻收到 0,离开后回到 1", () => {
  const mk = (from: number): CamTrail => Array.from({ length: TRAIL_N }, (_, i) => (i >= from ? { box: { x: 0, y: 0, w: 1, h: 1 }, face: { x: 0, y: 0, w: 1, h: 1 }, small: true } : null));
  assert.equal(trailFlip(mk(99), (s) => !!s).k, 1);
  assert.ok(trailFlip(mk(TRAIL_MID + 1), (s) => !!s).k < 0.05);
  assert.ok(trailFlip(mk(TRAIL_MID + Math.round(TRAIL_MID * 0.6)), (s) => !!s).k > 0.2);
});

test("取景:竖版口播放进横窗,下巴在窗里;填了 focusY 听用户的", () => {
  const stage = stageSize("v");
  const half = { x: 44, y: 190, w: 992, h: 686 };
  const f = camFocus(half, stage, {}).face;
  assert.ok(f.y + f.h <= half.y + half.h);
  assert.equal(camFocus({ x: -60, y: 190, w: 1200, h: 820 }, stage, { focusY: 30 }).pos, "50% 30%");
});

test("逐字时间:超过句尾也在句尾前显示完;个数不符按节奏重采样;没给就平均", () => {
  const t = safeCharTimes([1, 2, 3, 9, 12], 5, 1, 4);
  assert.ok(t[4] < 4);
  assert.ok(t.every((v, i) => !i || v >= t[i - 1]));
  assert.ok(safeCharTimes([1, 2], 5, 1, 4)[4] <= 4);
  assert.deepEqual(safeCharTimes([], 2, 1, 3), [1, 2]);
  assert.ok(parseLines("1|4|五个字的话", "1,2,3,9,12", { safeTimes: true })[0].chars[4].at < 4);
  assert.equal(parseLines("1|4|五个字的话", "1,2,3,9,12")[0].chars[4].at, 12, "caption-stream 走的默认路径不变");
});

test("字幕关闭:3 张 fin 字幕和老字幕都被过滤,普通卡留下", () => {
  for (const kind of ["fin-sub", "fin-subbar", "fin-subfocus", "caption-track"]) assert.ok(isCaptionLayer({ kind }), kind);
  assert.ok(!isCaptionLayer({ kind: "fin-bars" }));
  const doc = { version: 1 as const, captionsVisible: false, cards: [card("fin-sub"), card("fin-subbar"), card("fin-subfocus"), card("fin-bars")] };
  assert.deepEqual(visibleCards(doc as never).map((c) => c.kind), ["fin-bars"]);
  assert.equal(visibleCards({ ...doc, captionsVisible: true } as never).length, 4);
});

test("老卡不加参数:withStyleDoc 不碰非风格卡", () => {
  const old = [card("cam-frame"), card("metric-focus", {}, "x")];
  assert.equal(withStyleDoc(old, "h", 3).find((c) => c.id === "x")!.params, old[1].params);
});

/* ============ 手账风 ============ */

const capOfScrap = (cards: ReturnType<typeof card>[], ratio: R, t: number, kind = "scrap-subtape") => {
  const c = withStyleDoc(cards, ratio, t).find((x) => x.kind === kind)!;
  const d = EFFECTS.find((e) => e.id === kind)!;
  const p = { ...(d.defaults as object), ...c.params } as Record<string, unknown>;
  return { p, ...scrapSubPlace(p, ratio) };
};

for (const [name, ratio, cam] of [
  ["竖版 camtorn side=right", "v", card("scrap-camtorn", { side: "right" })],
  ["横版 camtorn slit side=right", "h", card("scrap-camtorn", { layout: "slit", side: "right" })],
  ["竖版 camtorn slit", "v", card("scrap-camtorn", { layout: "slit", side: "right" })],
  ["竖版 camphoto side=right", "v", card("scrap-camphoto", { side: "right" })],
  ["横版 camphoto", "h", card("scrap-camphoto", { side: "right" })],
  ["竖版 camsplit side=right", "v", card("scrap-camsplit", { side: "right" })],
  ["横版 camsplit third", "h", card("scrap-camsplit", { layout: "third", side: "right" })],
] as [string, R, ReturnType<typeof card>][]) {
  for (const sub of ["scrap-subtape", "scrap-subhand", "scrap-subcut"]) {
    test(`手账:字幕不压窗里的脸:${name} + ${sub}`, () => {
      const { p, place, fade } = capOfScrap([cam, card(sub, { lines: "0|20|这是一条普通长度的字幕说到哪写到哪" })], ratio, 14, sub);
      assert.ok(!hitRect(place.rect, faceAt(p, stageSize(ratio))), JSON.stringify(place.rect));
      assert.equal(fade, 1);
    });
  }
}

test("手账:竖版全让:长句字幕不和人像小窗相交", () => {
  const { p, place } = capOfScrap([card("scrap-subtape", { lines: LONG }), card("scrap-board", { vTier: "full" }, "b")], "v", 10);
  const win = (p.__camTrail as CamTrail)[TRAIL_MID]!.box;
  assert.ok(!hitRect(place.rect, win), JSON.stringify({ r: place.rect, win }));
});

test("手账:没有运镜窗时字幕在原位,不多事", () => {
  const { place } = capOfScrap([card("scrap-subtape")], "h", 3);
  assert.equal(place.key, "stay");
});

test("手账:用户拖过字幕就听用户的", () => {
  const { place } = capOfScrap([card("scrap-camtorn", { side: "right" }), card("scrap-subtape", { boxDY: -5 })], "v", 14);
  assert.equal(place.key, "user");
});

test("手账:竖版 scrap-frame + 字幕:框不动,字幕让到框下面或旁边", () => {
  for (const layout of ["wide", "tall"]) {
    const { p, place } = capOfScrap([card("scrap-frame", { layout }), card("scrap-subtape", { lines: "0|20|这是一条普通长度的字幕" })], "v", 14);
    const hold = (p.__holds as Rect[])[0];
    assert.ok(hold);
    assert.ok(!hitRect(hold, stageFace(stageSize("v"))), "框不进脸");
    assert.ok(!hitRect(place.rect, hold), JSON.stringify({ r: place.rect, hold }));
  }
});

test("手账:竖版 scrap-bars stand:笔尖不过下巴,字幕和笔不相交", () => {
  const face = stageFace(stageSize("v"));
  for (const capH of [0, 100, 186]) {
    const s = standV(90, capH);
    assert.ok(s.pocketTop - s.maxL - 80 >= face.y + face.h, `capH ${capH}`);
    assert.ok(s.maxL >= 200, `笔不能短到比不出长短 ${s.maxL}`);
  }
  const { p, place } = capOfScrap([card("scrap-bars", { layout: "stand", title: "谁最花时间" }), card("scrap-subtape", { lines: "0|20|这是一条普通长度的字幕" })], "v", 3);
  assert.ok(!hitRect(place.rect, (p.__holds as Rect[])[0]));
});

test("手账:贴底的尺子:字幕让到尺子上面,横竖都是", () => {
  for (const ratio of ["h", "v"] as R[]) {
    const { p, place } = capOfScrap([card("scrap-ruler", { layout: "bottom" }), card("scrap-subtape")], ratio, 3);
    assert.ok(!hitRect(place.rect, (p.__holds as Rect[])[0], 4), JSON.stringify(place.rect));
  }
});

test("手账:换位连续:camsplit third→corner 内容块每帧挪动不超过一步", () => {
  const steps = "6|corner";
  const box = { x: 1450, y: 300, w: 470, h: 400 };
  const stage = stageSize("h");
  let prev: { dx: number; dy: number } | null = null, worst = 0;
  for (let i = 0; i < 90; i++) {
    const t = 5.4 + i / 30;
    const c = withStyleDoc([card("scrap-camsplit", { layout: "third", steps, side: "left" }), card("scrap-bars", {}, "b")], "h", t).find((x) => x.id === "b")!;
    const m = blockMove(c.params, stage, box, "right");
    if (prev) worst = Math.max(worst, Math.hypot(m.dx - prev.dx, m.dy - prev.dy));
    prev = m;
  }
  assert.ok(worst < 90, `最大一帧 ${worst}`);
});

test("手账:取景:竖版口播放进横窗,脸不被切到只剩眼到鼻,下巴在窗里", () => {
  const stage = stageSize("v");
  const slit = { x: -60, y: 190, w: 1200, h: 820 };
  const { face } = camFocus(slit, stage, {});
  assert.ok(face.h >= 800 * 0.9, `${face.h}`);
  const half = { x: 44, y: 190, w: 992, h: 686 };
  const f2 = camFocus(half, stage, {}).face;
  assert.ok(f2.y + f2.h <= half.y + half.h);
  assert.equal(camFocus(slit, stage, { focusY: 30 }).pos, "50% 30%");
});

test("手账:剪报字幕:单个数字和大写字母算关键词,小写不算,纯中文剪句尾两字", () => {
  const chars = (s: string) => Array.from(s).map((ch) => ({ ch }));
  assert.ok(autoCut(chars("涨了3倍"), false).has(2));
  assert.ok(autoCut(chars("拿到A轮"), false).has(2));
  assert.ok(!autoCut(chars("这里a一下AI"), false).has(2));
  assert.deepEqual([...autoCut(chars("今天讲方法,"), false)].sort(), [3, 4]);
  assert.equal(autoCut(chars("整句"), true).size, 2);
});

test("手账:字幕关闭:3 张手账字幕和老字幕都被过滤,普通卡留下", () => {
  for (const kind of ["scrap-subhand", "scrap-subtape", "scrap-subcut"]) assert.ok(isCaptionLayer({ kind }), kind);
  assert.ok(isCaptionLayer({ kind: "caption-track" }));
  assert.ok(!isCaptionLayer({ kind: "scrap-bars" }));
  const doc = { version: 1 as const, captionsVisible: false, cards: [card("scrap-subhand"), card("scrap-subtape"), card("scrap-subcut"), card("scrap-bars")] };
  assert.deepEqual(visibleCards(doc as never).map((c) => c.kind), ["scrap-bars"]);
  assert.equal(visibleCards({ ...doc, captionsVisible: true } as never).length, 4);
});

test("手账:不让的块只在那张卡在场时占位:别处有运镜卡也不影响,卡不在场字幕回原位", () => {
  const body = { lines: "0|40|这是一条普通长度的字幕说到哪写到哪" };
  const cam = { ...card("scrap-camsplit", {}, "c"), start: 30, end: 40 };
  const hold = { ...card("scrap-sticker", { text: "结论" }, "h"), start: 0, end: 12 };
  const sub = { ...card("scrap-subtape", body, "s"), start: 0, end: 40 };
  const zone = holdBelowChin({}, "v")!;
  const during = capOfScrap([cam, hold, sub], "v", 5, "scrap-subtape").place.rect;
  assert.ok(during.y >= zone.y + zone.h - 4, JSON.stringify(during));
  assert.equal(capOfScrap([cam, hold, sub], "v", 20, "scrap-subtape").place.key, "stay");
});

test("手账:横版半屏窗:字幕排到纸上,不压窗里的人", () => {
  const { p, place } = capOfScrap([card("scrap-camsplit"), card("scrap-subtape", { lines: "0|20|这是一条普通长度的字幕" })], "h", 10, "scrap-subtape");
  assert.ok(!hitRect(place.rect, (p.__camTrail as CamTrail)[TRAIL_MID]!.box), JSON.stringify(place.rect));
});

test("手账:常驻层拿到这一刻内容卡占的位置:压到会换角,lint 有另一个角可去时不报", () => {
  const out = withStyleDoc([card("scrap-corner", {}, "a"), card("scrap-before", {}, "b")] as never, "h", 5) as unknown as { kind: string; params: Record<string, unknown> }[];
  const trail = out.find((c) => c.kind === "scrap-corner")!.params.__spotTrail as unknown[][];
  assert.ok(trail[TRAIL_MID].length > 0);
});
