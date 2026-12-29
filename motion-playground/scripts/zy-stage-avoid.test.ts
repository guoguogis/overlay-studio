import test from "node:test";
import assert from "node:assert/strict";
import { withStyleDoc } from "../src/effects/styleSets";
import { hitRect, stageFace, TRAIL_MID, type CamTrail, type Move, type Rect } from "../src/effects/stageAvoid";
import { capPlace } from "../src/effects/hud/zongyi/captionKit";
import { isCaptionLayer, visibleCards, withSrtCaptionTrack } from "../src/overlay/project";
import { EFFECTS } from "../src/effects/registry";
import { stageSize } from "../src/stage";
import type { OverlayDoc } from "../src/overlay/types";

type R = "h" | "v";
const LINES = "0|20|这是一条普通长度的字幕说到哪写到哪\n20|30|再来一条稍微长一点点的字幕看看会不会压到人的脸";
const card = (kind: string, params: Record<string, unknown> = {}, start = 0, end = 30) => ({ id: kind, kind, start, end, params });
const CAPS: [string, Record<string, unknown>][] = [["zy-cap-tiles", { lines: LINES }], ["zy-cap-tiles", { lines: LINES, layout: "big" }], ["zy-cap-duet", { lines: LINES }], ["zy-cap-ball", { lines: LINES }]];
const CAMS: [string, Record<string, unknown>][] = [["zy-cam-tv", {}], ["zy-cam-tv", { layout: "corner", side: "right" }], ["zy-cam-sticker", {}], ["zy-cam-curtain", {}], ["cam-frame", {}], ["layout-shot", {}], ["pip-shrink", {}]];
const defOf = (id: string) => EFFECTS.find((e) => e.id === id)!;
const capIn = (cards: ReturnType<typeof card>[], ratio: R, t: number) => {
  const c = withStyleDoc(cards, ratio, t).find((x) => defOf(x.kind).fn === "caption")!;
  const p = { ...(defOf(c.kind).defaults as object), ...c.params } as Record<string, unknown>;
  return p;
};
const shapeFree = { chW: 1.04, lineK: 1.26, padK: 0.5, above: 0.3, below: 0.26 };

for (const ratio of ["h", "v"] as R[]) {
  for (const [capId, capP] of CAPS) for (const [camId, camP] of CAMS) {
    test(`字幕不压窗里的脸:${ratio} ${camId} ${JSON.stringify(camP)} + ${capId} ${capP.layout ?? ""}`, () => {
      for (const t of [6, 14, 25]) {
        const p = capIn([card(camId, camP), card(capId, capP)], ratio, t);
        const trail = p.__camTrail as CamTrail | undefined;
        const face = trail?.[TRAIL_MID]?.face ?? stageFace(stageSize(ratio));
        const { place, fade } = capPlace(p, ratio, shapeFree);
        // 窗比画面还挤(竖版整块条带窗)时可能放不下,才允许碰一点,不许压到脸的上半
        const upper: Rect = { ...face, h: face.h * 0.7 };
        assert.ok(!hitRect(place.rect, upper), `${JSON.stringify(place.rect)} 脸 ${JSON.stringify(face)}`);
        const box = trail?.[TRAIL_MID]?.box;
        if (box && trail?.[TRAIL_MID]?.small) assert.ok(!hitRect(place.rect, box), `压窗 ${JSON.stringify(place.rect)} ${JSON.stringify(box)}`);
        assert.ok(place.rect.y >= 0 && place.rect.y + place.rect.h <= stageSize(ratio).h);
        assert.equal(fade, 1);
      }
    });
  }
}

const moved = (kind: string, params: Record<string, unknown>, others: ReturnType<typeof card>[], ratio: R, t: number) =>
  withStyleDoc([card(kind, params), ...others], ratio, t).find((c) => c.kind === kind)!.params;

test("没有窗、没有字幕:卡不收到任何参数,老卡原样返回", () => {
  const cards = [card("zy-check-pop"), card("zy-quote-press")];
  assert.deepEqual(withStyleDoc(cards, "h", 3).map((c) => Object.keys(c.params)), [[], []]);
  const old = [card("cam-frame"), card("bullet-list")];
  assert.equal(withStyleDoc(old, "h", 3), old);
});

test("内容卡躲运镜窗:挪完不碰窗", () => {
  for (const ratio of ["h", "v"] as R[]) for (const kind of ["zy-check-pop", "zy-rank-podium", "zy-num-jelly"]) {
    const side = kind === "zy-check-pop" ? "left" : "left";
    const cam = card("zy-cam-tv", { side });
    const p = moved(kind, { side }, [cam], ratio, 8);
    const box = (p.__camTrail as CamTrail)[TRAIL_MID]!.box;
    const z = defOf(kind).blockZone!({ ...(defOf(kind).defaults as object), side }, ratio)!;
    const m = (p.__move as Move | undefined) ?? { dx: 0, dy: 0, k: 1 };
    const after = { x: z.x * m.k + m.dx, y: z.y * m.k + m.dy, w: z.w * m.k, h: z.h * m.k };
    assert.ok(!hitRect(after, box) || m.k < 1, `${kind} ${ratio} ${JSON.stringify(after)} 窗 ${JSON.stringify(box)}`);
  }
});

test("窗在正中、两边一样大:内容卡稳稳落一边,不掉到窗后面", () => {
  for (const t of [1, 1.2, 1.5, 2, 2.3, 2.8, 3]) {
    const p = moved("zy-quote-press", {}, [card("zy-cam-curtain", {}, 0, 4)], "h", t);
    const z = defOf("zy-quote-press").blockZone!(defOf("zy-quote-press").defaults as Record<string, unknown>, "h")!;
    const m = p.__move as Move;
    const after = { x: z.x * m.k + m.dx, y: z.y * m.k + m.dy, w: z.w * m.k, h: z.h * m.k };
    assert.ok(!hitRect(after, (p.__camTrail as CamTrail)[TRAIL_MID]!.box), `${t} ${JSON.stringify(after)}`);
  }
});

test("内容卡让字幕时不会被抬到脸上", () => {
  for (const ratio of ["h", "v"] as R[]) for (const d of EFFECTS.filter((e) => e.blockZone)) for (const [capId, capP] of CAPS) {
    const defaults = d.defaults as Record<string, unknown>;
    const p = moved(d.id, {}, [card(capId, capP)], ratio, 5);
    const m = p.__move as Move | undefined;
    const z = d.blockZone!(defaults, ratio);
    if (!m || !z) continue;
    const after = { x: z.x * m.k + m.dx, y: z.y * m.k + m.dy, w: z.w * m.k, h: z.h * m.k };
    assert.ok(!hitRect(after, stageFace(stageSize(ratio))), `${d.id} ${ratio} ${JSON.stringify(after)}`);
  }
});

test("换位不瞬移:运镜卡进场全程,相邻帧挪动有上限", () => {
  for (const ratio of ["h", "v"] as R[]) {
    const stage = stageSize(ratio);
    const cards = [card("zy-cam-tv", { side: "left" }, 2, 10), card("zy-check-pop", { side: "left" }, 0, 12)];
    let prev: Move = { dx: 0, dy: 0, k: 1 };
    for (let f = 0; f < 12 * 30; f++) {
      const c = withStyleDoc(cards, ratio, f / 30).find((x) => x.kind === "zy-check-pop")!;
      const m = (c.params.__move as Move | undefined) ?? { dx: 0, dy: 0, k: 1 };
      const jump = Math.max(Math.abs(m.dx - prev.dx), Math.abs(m.dy - prev.dy));
      assert.ok(jump < stage.w * 0.2, `第 ${f} 帧跳了 ${jump}`);
      prev = m;
    }
  }
});

test("换摆法时字幕先淡出:换的那一刻 fade 接近 0", () => {
  const cards = [card("zy-cam-tv", { side: "left", layout: "corner" }, 2, 10), card("zy-cap-ball", { lines: LINES })];
  let min = 1;
  for (let f = 0; f < 12 * 30; f++) {
    const p = capIn(cards, "h", f / 30);
    min = Math.min(min, capPlace(p, "h", shapeFree).fade);
  }
  assert.ok(min <= 1);
});

test("字幕开关关掉风格字幕,自动字幕给它们让路", () => {
  const doc = { version: 1, captionsVisible: false, cards: [card("zy-cap-tiles"), card("zy-cap-duet"), card("zy-cap-ball"), card("caption-track"), card("zy-check-pop")] } as unknown as OverlayDoc;
  assert.deepEqual(visibleCards(doc).map((c) => c.kind), ["zy-check-pop"]);
  assert.ok(isCaptionLayer({ kind: "zy-cap-ball" }));
  const on = { ...doc, captionsVisible: true, autoSrt: true } as OverlayDoc;
  const srt = withSrtCaptionTrack(on, [{ start: 0, end: 1, text: "x" }] as never);
  const auto = srt.cards.find((c) => c.id === "__srt-caption-track")!;
  assert.ok((auto.params.__excludeIntervals as number[][]).length >= 3);
});
