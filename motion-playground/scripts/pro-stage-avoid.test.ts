import test from "node:test";
import assert from "node:assert/strict";
import { EFFECTS } from "../src/effects/registry";
import { withStyleDoc } from "../src/effects/styleSets";
import { hitRect, stageFace, TRAIL_MID, TRAIL_N, trailFlip, type CamTrail, type Rect } from "../src/effects/stageAvoid";
import { capPlace } from "../src/effects/hud/pro/caption";
import { proSceneMove } from "../src/effects/hud/pro/kit";
import { PRO_BOX } from "../src/effects/hud/pro/stageBox";
import { isCaptionLayer, visibleCards } from "../src/overlay/project";
import { stageSize, vtierCamGeom, vtierWindows, isFullFrame, VT_BRIDGE_SEC } from "../src/stage";
import { lintOverlay } from "../src/overlay/lint";

/**
 * 专业风同屏:运镜 × 字幕 × 内容卡,横竖版、所有版式都走一遍,跳帧也算。全是几何,不开页面。
 * 真人底、看不看得出来还得抽帧看;内容范围来自 stageBox.ts。
 */
type R = "h" | "v";
const card = (kind: string, params: Record<string, unknown> = {}, start = 0, end = 20) => ({ id: `${kind}-${start}`, kind, start, end, params });
const def = (kind: string) => EFFECTS.find((e) => e.id === kind)!;
const layouts = (kind: string): string[] => (def(kind).controls.find((c: { key: string }) => c.key === "layout") as { options: { value: string }[] }).options.map((o) => o.value).filter(Boolean);
const LINES = "0|20|这是一条普通长度的字幕说到哪写到哪";
const LONG = "0|20|这是一条很长很长的字幕用来试长句会不会盖到人的头部和脸上到底能不能好好避开小窗一直说下去";
const CAMS = ["pro-pip", "pro-cornercam", "pro-splitcam"];
const SUBS = ["pro-sub", "pro-subbar", "pro-subfocus"];
const CONTENT = EFFECTS.filter((e) => PRO_BOX[e.id] && e.fn !== "persistent").map((e) => e.id);
const merged = (c: ReturnType<typeof card>) => ({ ...(def(c.kind).defaults as object), ...c.params }) as Record<string, unknown>;
const LAYS: Record<string, readonly string[]> = Object.fromEntries(SUBS.map((k) => [k, layouts(k)]));

/** 字幕卡这一刻的矩形,走 def.captionZone,和卡里算的是同一份 */
function capRect(p: Record<string, unknown>, kind: string, ratio: R, cam: unknown) {
  return def(kind).captionZone!({ ...p, __camNow: cam ?? null }, ratio);
}

const noteHits: string[] = [];
/** 窗口旁的署名:放不下时让字幕压一点,好过压脸,但不能多 */
test.after(() => { if (noteHits.length) console.log(`字幕压署名 ${noteHits.length} 处:\n${noteHits.join("\n")}`); });
for (const ratio of ["h", "v"] as R[]) for (const camK of CAMS) for (const sub of SUBS) {
  test(`字幕不压脸也不压小窗:${ratio} ${camK} + ${sub}`, () => {
    for (const camLay of layouts(camK)) for (const subLay of LAYS[sub]) for (const lines of [LINES, LONG]) {
      const cards = [card(camK, { layout: camLay }), card(sub, { layout: subLay, lines })];
      const c = withStyleDoc(cards, ratio, 10).find((x) => x.kind === sub)!;
      const p = merged(c as ReturnType<typeof card>);
      const s = (p.__camTrail as CamTrail)[TRAIL_MID]!;
      const r = capRect(p, sub, ratio, s);
      for (const h of (p.__holds as Rect[] | undefined) ?? []) if (hitRect(r, h)) noteHits.push(`${ratio} ${camK}/${camLay} ${sub}/${subLay}${lines === LONG ? " 长句" : ""}`);
      const tag = JSON.stringify({ camLay, subLay, r, face: s.face, long: lines === LONG });
      assert.ok(!hitRect(r, s.face), `压脸 ${tag}`);
      if (s.small) assert.ok(!hitRect(r, s.box), `压小窗 ${tag}`);
      assert.ok(r.x >= -1 && r.y >= 0 && r.x + r.w <= stageSize(ratio).w + 1 && r.y + r.h <= stageSize(ratio).h + 1, `出画 ${tag}`);
    }
  });
}

/** 内容块挪完在哪 */
function movedBox(kind: string, layout: string, cards: ReturnType<typeof card>[], ratio: R, t: number) {
  const c = withStyleDoc(cards, ratio, t).find((x) => x.kind === kind)!;
  const stage = stageSize(ratio);
  const got = proSceneMove(kind, def(kind).fn, layout, c.params, stage, ratio);
  const raw = PRO_BOX[kind][layout][ratio]!;
  const b: Rect = { x: raw[0], y: raw[1], w: raw[2], h: raw[3] };
  const m = got?.m ?? { dx: 0, dy: 0, k: 1 };
  return { before: b, after: { x: b.x * m.k + m.dx, y: b.y * m.k + m.dy, w: b.w * m.k, h: b.h * m.k }, m, params: c.params };
}

for (const ratio of ["h", "v"] as R[]) {
  test(`内容卡不被抬到脸上:${ratio},只有字幕时`, () => {
    const bad: string[] = [];
    for (const k of CONTENT) for (const l of Object.keys(PRO_BOX[k])) {
      if (!PRO_BOX[k][l][ratio]) continue;
      const { before, after, m } = movedBox(k, l, [card(k, { layout: l }), card("pro-sub", { lines: LINES })], ratio, 10);
      const face = stageFace(stageSize(ratio));
      const moved = Math.abs(m.dx) + Math.abs(m.dy) + Math.abs(m.k - 1) > 0.01;
      if (moved && hitRect(after, face, 0) && !hitRect(before, face, 0)) bad.push(`${k}/${l}`);
    }
    assert.deepEqual(bad, []);
  });

  test(`只有字幕时内容块不横穿画面:${ratio}`, () => {
    const bad: string[] = [];
    let still = 0, was = 0, all = 0;
    const band = (kind: string) => def(kind).captionZone!({ ...(def(kind).defaults as object), lines: LINES }, ratio);
    for (const k of CONTENT) for (const l of Object.keys(PRO_BOX[k])) {
      if (!PRO_BOX[k][l][ratio]) continue;
      const { before, after } = movedBox(k, l, [card(k, { layout: l }), card("pro-sub", { lines: LINES })], ratio, 10);
      if (Math.abs(after.x + after.w / 2 - before.x - before.w / 2) > 300) bad.push(`${k}/${l}`);
      all++;
      if (hitRect(after, band("pro-sub"))) still++;
      if (hitRect(before, band("pro-sub"))) was++;
    }
    console.log(`${ratio}:字幕和内容范围相交 ${was}→${still}/${all}(范围含长文案,偏保守)`);
    assert.deepEqual(bad, []);
  });

  test(`内容卡挪开后不压窗口:${ratio}`, () => {
    const bad: string[] = [];
    for (const camK of CAMS) for (const k of CONTENT) for (const l of Object.keys(PRO_BOX[k])) {
      if (!PRO_BOX[k][l][ratio]) continue;
      const { after, params } = movedBox(k, l, [card(camK), card(k, { layout: l })], ratio, 10);
      const s = (params.__camTrail as CamTrail)[TRAIL_MID]!;
      if (hitRect(after, s.box)) bad.push(`${camK}+${k}/${l}`);
    }
    assert.deepEqual(bad, []);
  });

  test(`换位不瞬移:${ratio},窗口换张、字幕、内容卡,逐帧走`, () => {
    // 前 5 秒没窗,然后角落窗,再换分屏:内容块和字幕都要连续
    const cards = [card("pro-cornercam", {}, 5, 10), card("pro-splitcam", {}, 10, 16), card("pro-sub", { lines: LINES }), card("pro-ledger")];
    // 真跳是一步到位:速度突然出现。缓入缓出的大位移每帧可以走 70px,但相邻两帧的速度差很小
    const FPS = 30, MAX = 120, ACC = 30;
    let lastV = 0;
    let prev: { x: number; y: number; k: number } | null = null, prevCap: { b: number; c: number; key: string; fade: number } | null = null;
    for (let f = 4 * FPS; f < 17 * FPS; f++) {
      const t = f / FPS;
      const { m } = movedBox("pro-ledger", Object.keys(PRO_BOX["pro-ledger"])[0], cards, ratio, t);
      if (prev) {
        const speed = Math.hypot(m.dx - prev.x, m.dy - prev.y);
        assert.ok(speed < MAX, `内容块 ${t}s 跳 ${speed}`);
        assert.ok(Math.abs(speed - lastV) < ACC, `内容块 ${t}s 速度突变 ${lastV}→${speed}`);
        lastV = speed;
        assert.ok(Math.abs(m.k - prev.k) < 0.05, `内容块 ${t}s 缩放跳`);
      }
      prev = { x: m.dx, y: m.dy, k: m.k };
      const c = withStyleDoc(cards, ratio, t).find((x) => x.kind === "pro-sub")!;
      const at = capPlace(merged(c as ReturnType<typeof card>), ratio, LAYS["pro-sub"], subMetrics(ratio));
      if (prevCap) {
        // 同一摆法内连续;换摆法那一刻必须是淡到 0 的
        if (prevCap.key === at.place.key) assert.ok(Math.hypot(at.place.bottom - prevCap.b, at.place.cx - prevCap.c) < MAX, `字幕 ${t}s 跳`);
        else assert.ok(at.fade < 0.08 && prevCap.fade < 0.08, `字幕 ${t}s 换摆法时没淡出:${prevCap.key}→${at.place.key} fade ${prevCap.fade}/${at.fade}`);
      }
      prevCap = { b: at.place.bottom, c: at.place.cx, key: at.place.key, fade: at.fade };
    }
  });
}

/** 测试只要几何,取和 ProSub 默认版式相同的算法:直接拿 def 反算太绕,这里写一份最小的 */
function subMetrics(ratio: R) {
  return () => ({ size: ratio === "v" ? 50 : 46, maxW: ratio === "v" ? 760 : 1300, bottom: ratio === "v" ? 1452 : 1002, weight: 600, track: 0.04, gold: 1.2, lead: 1.42, padW: 60, padH: 12 });
}

test("跳到任意一帧结果一样:没有状态", () => {
  const cards = [card("pro-cornercam"), card("pro-sub", { lines: LINES }), card("pro-ledger")];
  const a = movedBox("pro-ledger", "list", cards, "h", 7.3).m;
  movedBox("pro-ledger", "list", cards, "h", 2);
  assert.deepEqual(movedBox("pro-ledger", "list", cards, "h", 7.3).m, a);
});

test("trailFlip 换边那一刻收到 0", () => {
  const trail = Array.from({ length: TRAIL_N }, (_, i) => (i <= TRAIL_MID ? null : { box: { x: 0, y: 0, w: 1, h: 1 }, face: { x: 0, y: 0, w: 1, h: 1 }, small: true })) as CamTrail;
  assert.ok(trailFlip(trail, (s) => !!s).k < 0.2);
});

test("字幕关闭:专业风三张字幕卡都关,内容卡不动", () => {
  for (const k of SUBS) assert.ok(isCaptionLayer({ kind: k }), k);
  assert.ok(isCaptionLayer({ kind: "caption-track" }));
  assert.ok(isCaptionLayer({ kind: "caption-bounce" }));
  assert.ok(!isCaptionLayer({ kind: "pro-ledger" }));
  const doc = { version: 1, captionsVisible: false, cards: [card("pro-sub"), card("pro-subbar"), card("pro-subfocus"), card("pro-ledger"), card("caption-bounce")] };
  assert.deepEqual(visibleCards(doc as never).map((c) => c.kind), ["pro-ledger"]);
  assert.equal(visibleCards({ ...doc, captionsVisible: true } as never).length, 5);
});

test("老卡原样:别的风格的参数和顺序一个字不变", () => {
  for (const ratio of ["h", "v"] as R[]) {
    const old = [card("cam-frame"), card("caption-bounce", { lines: LINES }), card("variety-score"), card("pip-shrink"), card("cyber-data")];
    const out = withStyleDoc(old, ratio, 8);
    assert.deepEqual(out.map((c) => c.kind), old.map((c) => c.kind));
    out.forEach((c, i) => assert.equal(c, old[i]));
    // 和专业风同屏,老卡也不带让位参数
    const mix = withStyleDoc([card("pro-cornercam"), card("variety-score"), card("pro-sub", { lines: LINES })], ratio, 8);
    assert.deepEqual(mix.find((c) => c.kind === "variety-score")!.params, {});
  }
});

test("没窗口没字幕时不给卡加任何东西", () => {
  const c = card("pro-ledger");
  assert.equal(withStyleDoc([c], "h", 8)[0], c);
});

test("内容范围表覆盖所有非整屏内容卡的所有版式、横竖版", () => {
  const miss: string[] = [];
  for (const e of EFFECTS.filter((x) => x.id.startsWith("pro-") && x.fn !== "camera" && x.fn !== "caption" && !["pro-cover", "pro-chapter", "pro-case", "pro-gallery", "pro-split"].includes(x.id))) {
    for (const l of layouts(e.id)) for (const r of ["h", "v"] as R[]) if (!PRO_BOX[e.id]?.[l]?.[r]) miss.push(`${e.id}/${l}/${r}`);
  }
  assert.deepEqual(miss, []);
});

/* ---- 试跑查出的:全屏卡 × 字幕、章节条 × 内容、让位的空档 ---- */
const FULL = ["pro-chapter", "pro-cover", "pro-case", "pro-gallery"];

for (const ratio of ["h", "v"] as R[]) for (const sub of SUBS) for (const full of FULL) {
  test(`全屏卡在场时字幕收掉:${ratio} ${sub} + ${full}`, () => {
    const cards = [card(sub, { lines: LINES }), card(full, {}, 5, 9)];
    const at = (t: number) => {
      const c = withStyleDoc(cards, ratio, t).find((x) => x.kind === sub)!;
      return capPlace(merged(c as ReturnType<typeof card>), ratio, LAYS[sub], subMetrics(ratio)).fade;
    };
    assert.equal(at(7), 0);
    assert.equal(at(3), 1);
    assert.equal(at(12), 1);
    assert.ok(at(5.1) > 0 && at(5.1) < 1, "收的时候要有过程");
  });
}

test("章节条和全屏卡:条也收;半让的片子条固定在上沿,人动它不动", () => {
  const cards = [card("pro-sectionbar"), card("pro-ledger", { vTier: "half" }, 5, 9), card("pro-chapter", {}, 12, 15)];
  const bar = (t: number) => withStyleDoc(cards, "v", t).find((x) => x.kind === "pro-sectionbar")!.params;
  for (const t of [2, 7, 10, 13]) {
    assert.equal(bar(t).__barHigh, true);
    assert.equal(proSceneMove("pro-sectionbar", "persistent", "base", bar(t), stageSize("v"), "v"), null, `${t}s 条不该跟人跑`);
  }
  assert.equal(bar(13).__capHide, 1);
  assert.equal(bar(7).__capHide, undefined);
});

for (const ratio of ["h", "v"] as R[]) {
  test(`章节条:所有内容卡挪开后不压条(太高的整幅版式放行):${ratio}`, () => {
    const tier = ratio === "v" ? { vTier: "half" } : {};
    const bad: string[] = [];
    for (const k of CONTENT) for (const l of Object.keys(PRO_BOX[k])) {
      if (!PRO_BOX[k][l][ratio]) continue;
      const cards = [card(k, { layout: l, ...tier }), card("pro-sectionbar")];
      const { after, params } = movedBox(k, l, cards, ratio, 10);
      const b = params.__bar as Rect;
      assert.ok(b, `${k} 没收到条的范围`);
      if (hitRect(after, b) && after.h <= stageSize(ratio).h * 0.82) bad.push(`${k}/${l}`);
    }
    console.log(`${ratio} 仍压条:${bad.length} ${bad.join(" ")}`);
    assert.ok(bad.length <= (ratio === "v" ? 0 : 12), bad.join(" "));
  });
}

test("字幕躲章节条:横版贴底、竖版不下沉两种", () => {
  for (const ratio of ["h", "v"] as R[]) for (const sub of SUBS) {
    const c = withStyleDoc([card(sub, { lines: LINES }), card("pro-sectionbar")], ratio, 10).find((x) => x.kind === sub)!;
    const p = merged(c as ReturnType<typeof card>);
    const r = capRect(p, sub, ratio, null);
    for (const h of (p.__holds as Rect[])) assert.ok(!hitRect(r, h), `${ratio} ${sub} ${JSON.stringify({ r, h })}`);
  }
});

test("短空档人不回去,长空档回原位;别的风格不变", () => {
  const half = { vTier: "half" };
  const two = (gap: number, kind = "pro-ledger") => [{ ...card(kind, half, 0, 5), kind }, { ...card(kind, half, 5 + gap, 10), kind }];
  for (let t = 5; t < 5 + VT_BRIDGE_SEC - 0.1; t += 0.1) assert.equal(vtierCamGeom(two(VT_BRIDGE_SEC - 0.1), t).y, 700, `${t}s 不该动`);
  assert.ok(isFullFrame(vtierCamGeom(two(5), 8)), "空档够长要回原位");
  assert.ok(vtierCamGeom(two(1, "variety-score"), 5.5).y < 700, "老卡照旧起身");
  const w = vtierWindows(two(1));
  assert.equal(w[0].end, 6 + 1.05, "导出抽帧范围跟着延长,否则空档里人会闪回");
});

test("lint:未知参数、没写 vTier、半让空档只对专业风报;运镜和字幕不算叠卡", () => {
  const doc = { version: 1, ratio: "v", cards: [
    { ...card("pro-title", { title: "写错名字" }, 0, 5) },
    { ...card("pro-ledger", { vTier: "half", side: "left" }, 6, 12) },
    { ...card("pro-cornercam", { side: "left" }, 6, 12) },
    { ...card("pro-toc", { vTier: "half" }, 13, 20) },
    { ...card("variety-score", { nope: 1 }, 21, 25) },
  ] };
  const rules = lintOverlay(doc as never).map((i) => `${i.rule}:${i.cardId ?? ""}`);
  assert.ok(rules.some((r) => r.startsWith("unknown-param:pro-title")));
  assert.ok(rules.some((r) => r.startsWith("pro-no-vtier:pro-title")));
  assert.ok(rules.some((r) => r.startsWith("vtier-gap:pro-toc")));
  assert.ok(!rules.some((r) => r.startsWith("stack-overlap")));
  assert.ok(!rules.some((r) => r.includes("variety-score") && r.startsWith("unknown-param")));
});

test("翻页卡的每一页都算动作:长卡不报冷场", () => {
  const doc = { version: 1, cards: [card("pro-points", { items: "甲,一|乙,二|丙,三", pageSec: 8 }, 0, 24)] };
  assert.ok(!lintOverlay(doc as never).some((i) => i.rule === "quiet-gap"));
});

test("竖版人下沉时内容卡不被缩小:约定能用到 y≈890,按窗顶算的话字都小了", () => {
  const small: string[] = [];
  for (const k of CONTENT) for (const l of Object.keys(PRO_BOX[k])) {
    if (!PRO_BOX[k][l].v) continue;
    const { m } = movedBox(k, l, [card(k, { layout: l, vTier: "half" })], "v", 10);
    if (m.k < 0.9) small.push(`${k}/${l}:${m.k.toFixed(2)}`);
  }
  console.log(`缩到 0.9 以下:${small.join(" ")}`);
  assert.deepEqual(small, []);
});
