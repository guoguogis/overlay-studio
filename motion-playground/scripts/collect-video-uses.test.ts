import assert from "node:assert/strict";
import test from "node:test";
import { collectVideoUses } from "./collect-video-uses";
import { EFFECTS } from "../src/effects/registry";
import { cameraSource } from "../src/effects/cameraSource";

const globalCam = "/cam.mp4";
const card = (kind: string, params: Record<string, unknown> = {}) => ({ kind, start: 3, end: 8, params });
const timeline = (cards: ReturnType<typeof card>[]) => ({ mode: "timeline", duration: 20, doc: { cam: globalCam, cards } });

test("global camera demand stops at the last effective consumer rather than the project end", () => {
  const job = { ...timeline([card("focus-card"), { ...card("focus-card"), start: 1, end: 4 }]), duration: 120 };
  assert.equal(collectVideoUses(job).get(globalCam), 8, "extractor adds its existing 0.5s boundary margin separately");
});

test("explicit global source obeys export boundaries, including out-of-range consumers", () => {
  assert.equal(collectVideoUses(timeline([{ ...card("focus-card", { camSrc: globalCam }), end: 40 }])).get(globalCam), 20);
  assert.equal(collectVideoUses(timeline([{ ...card("focus-card", { camSrc: globalCam }), start: 21, end: 40 }])).has(globalCam), false);
  const definitions = [{ id: "default-camera", controls: [{ key: "camSrc" }], defaults: { camSrc: globalCam } }];
  assert.equal(collectVideoUses(timeline([card("default-camera")]), definitions).get(globalCam), 8);
});

test("a source shared by camera and other video slots keeps the greatest offset/rate demand", () => {
  const job = timeline([
    card("focus-card"),
    card("clip-parade", { videoSrc2: globalCam, clipStart2: 24, img3: globalCam, clip3: 40, vidRate: 2 }),
  ]);
  assert.equal(collectVideoUses(job).get(globalCam), 50, "the image/video slot requires source seconds 40–50 despite the camera ending at 8");
});

test("global camera is included only for real registered camera consumers", () => {
  for (const definition of EFFECTS) {
    const hasCamControl = definition.controls.some((control) => control.key === "camSrc");
    // 有 camSrc 但默认不画人(avatarOn:false 或 pipWhen 不成立)的卡,默认也不算口播消费者
    const source = cameraSource(definition, {}, globalCam);
    if (!hasCamControl) assert.equal(source, undefined, definition.id);
    assert.ok(source === undefined || source === globalCam, definition.id);
    const consumesCamera = source === globalCam;
    const uses = collectVideoUses(timeline([card(definition.id)]));
    assert.equal(uses.has(globalCam), consumesCamera, definition.id);
    if (consumesCamera) assert.equal(uses.get(globalCam), 8, "only the consumer's required source time is needed");
  }
  assert.equal(collectVideoUses(timeline([])).has(globalCam), false);
  assert.equal(collectVideoUses(timeline([card("unknown-future-card")])).has(globalCam), false);
});

test("explicit per-card camera overrides global; another fallback consumer keeps global", () => {
  const custom = card("focus-card", { camSrc: "/custom.mov" });
  assert.deepEqual([...collectVideoUses(timeline([custom]))], [["/custom.mov", 8]]);
  const both = collectVideoUses(timeline([custom, card("focus-card")]));
  assert.equal(both.get("/custom.mov"), 8);
  assert.equal(both.get(globalCam), 8);
  assert.equal(collectVideoUses(timeline([card("focus-card", { camSrc: "" })])).get(globalCam), 8);
});

test("a camera card outside the exported interval does not trigger global extraction", () => {
  assert.equal(collectVideoUses(timeline([{ ...card("focus-card"), start: 21, end: 24 }])).has(globalCam), false);
  assert.equal(collectVideoUses(timeline([{ ...card("focus-card"), start: -3, end: 0 }])).has(globalCam), false);
  assert.equal(collectVideoUses(timeline([{ ...card("focus-card"), start: 20.02, end: 21 }])).get(globalCam), 20);
});

test("camera and video defaults match renderer merging, with explicit blanks respected", () => {
  const definitions = [{ id: "custom", controls: [{ key: "camSrc" }], defaults: { camSrc: "/default.mov", videoSrc: "/demo.mp4" } }];
  const uses = collectVideoUses(timeline([card("custom")]), definitions);
  assert.deepEqual([...uses], [["/default.mov", 8], ["/demo.mp4", 5]]);
  const blank = collectVideoUses(timeline([card("custom", { camSrc: "", videoSrc: "" })]), definitions);
  assert.deepEqual([...blank], [[globalCam, 8]]);
  assert.deepEqual([...collectVideoUses({ effectId: "custom", duration: 4 }, definitions)], [["/default.mov", 4], ["/demo.mp4", 4]]);
});

test("explicit video slots retain offsets, rate, source deduplication and single-card handling", () => {
  const uses = collectVideoUses(timeline([card("clip-parade", {
    videoSrc: "/one.mp4", clipStart: 4,
    videoSrc2: "/two.mov?version=1", clipStart2: 2,
    img3: "/one.mp4", clip3: 24, vidRate: 2,
  })]));
  assert.equal(uses.get("/one.mp4"), 34);
  assert.equal(uses.get("/two.mov?version=1"), 12);
  assert.equal(uses.has(globalCam), false);
  assert.deepEqual([...collectVideoUses({ effectId: "focus-card", duration: 9, params: { camSrc: "/own.mp4", videoSrc: "/video.webm" } })], [["/own.mp4", 9], ["/video.webm", 9]]);
});

test("released multiline media cards collect each visible row and source offset", () => {
  const clips = ' /a.mp4 | 2.5 | first\n\n/b.mov | 7 | second\n/a.mp4 | 11 | repeated';
  const uses = collectVideoUses(timeline([card('video-showcase', { clips })]));
  assert.equal(uses.get('/a.mp4'), 16);
  assert.equal(uses.get('/b.mov'), 12);
  assert.equal(uses.has(clips), false);
  const single = collectVideoUses({ effectId: 'video-showcase', duration: 3, params: { clips } });
  assert.equal(single.get('/a.mp4'), 14);
  assert.equal(single.get('/b.mov'), 10);
});

test("multiline limits and free-layout semantics match the released renderer", () => {
  const rows = Array.from({ length: 13 }, (_, i) => `/row${i}.mp4 | ${i} | row`).join('\n');
  const showcase = collectVideoUses(timeline([card('video-showcase', { clips: rows })]));
  assert.equal(showcase.has('/row5.mp4'), true);
  assert.equal(showcase.has('/row6.mp4'), false);
  const wall = collectVideoUses(timeline([card('clip-parade', { layout: 'wall', tiles: rows })]));
  assert.equal(wall.has('/row11.mp4'), true);
  assert.equal(wall.has('/row12.mp4'), false);
  const free = collectVideoUses(timeline([card('clip-parade', { layout: 'free', tiles: rows, img1: '/free.mp4', clip1: 4 })]));
  assert.equal(free.has('/row0.mp4'), false);
  assert.equal(free.get('/free.mp4'), 9);
});

test("single-card video slots include clip offsets and playback rate", () => {
  const uses = collectVideoUses({ effectId: 'demo-rail', duration: 4, params: {
    videoSrc: '/first.mp4', clipStart: 10, videoSrc2: '/second.mp4', clipStart2: 20, vidRate: 2,
  } });
  assert.equal(uses.get('/first.mp4'), 18);
  assert.equal(uses.get('/second.mp4'), 28);
});

import { collectCameraIntervals } from "./collect-video-uses";
import { storedVideoFrame } from "../src/storedVideoFrame";
test("camera intervals include early mount and exclude other uses of the same source", () => {
  assert.deepEqual(collectCameraIntervals(timeline([card("focus-card")])).get(globalCam), [[2.95,8]]);
  assert.equal(collectCameraIntervals(timeline([card("focus-card"),card("clip-parade", {img1:globalCam})])).has(globalCam),false);
  assert.equal(collectCameraIntervals({mode:"single",effectId:"focus-card",params:{camSrc:globalCam}}).size,0);
});
test("compact JPEG indices retain source time and reject holes", () => {
  const ranges=[{start:20,end:22,offset:0},{start:40,end:42,offset:3}];
  assert.equal(storedVideoFrame(21,ranges),1);
  assert.equal(storedVideoFrame(40,ranges),3);
  assert.equal(storedVideoFrame(10),10);
  assert.throws(()=>storedVideoFrame(30,ranges),/未覆盖/);
});
test("unknown camera consumers and multiline same-source clips disable sparse preparation", () => {
  const definition = {id:"future-camera",defaults:{},controls:[{key:"camSrc"}]};
  assert.equal(collectCameraIntervals(timeline([card("future-camera")]),[definition]).size,0);
  const mixed=timeline([card("focus-card"),card("video-showcase",{clips:`${globalCam}|2`})]);
  assert.equal(collectCameraIntervals(mixed).has(globalCam),false);
});

test("unknown multiline media cards are still collected row by row", () => {
  // clip-ring / demo-dissect 这类卡不在 MEDIA_LISTS 表里(只留本地的,或以后新加的)。
  // 漏抽的症状是「预览有画面、导出那个素材窗是空的」,而且不报错 —— 所以按内容兜底,
  // 不靠一张会过期的卡片名单。
  const tiles = '/ring0.mp4 | 4 | 一\n\n/ring1.mov | 9 | 二';
  const uses = collectVideoUses(timeline([card('clip-ring', { tiles, clipStart: 0, vidRate: 1 })]));
  assert.equal(uses.get('/ring0.mp4'), 9);
  assert.equal(uses.get('/ring1.mov'), 14);
  assert.equal(uses.has(tiles), false, "整串清单本身不能当成一个素材路径");
});

test("multiline rows whose video sits in a later column are still collected", () => {
  // demo-reel 的镜头表:「起秒|机位|素材|起播秒|小标题」,素材在第 3 列;
  // 下面的步骤行、巡览站行一列视频都没有,不能被当成素材
  const shots = '0 | 步骤 | /demo/a.mp4 | 3 | 标题\n   0.4 | 导入 | IMPORT | upload\n6 | 巡览 | /demo/b.mov | 0 | 细节\n   -8,-4,1.4';
  const uses = collectVideoUses(timeline([card('demo-reel', { shots, vidRate: 1 })]));
  assert.equal(uses.get('/demo/a.mp4'), 8);
  assert.equal(uses.get('/demo/b.mov'), 5);
  // 除了两段素材不能多收别的;全局口播(demo-reel 的口播圆窗)只在 dev 有这张卡时才会收进来,
  // 发行版构建会剪掉 demo-reel(ship: dev),所以这里不强求它在不在
  assert.deepEqual([...uses.keys()].filter((k) => k !== globalCam).sort(), ['/demo/a.mp4', '/demo/b.mov']);
});

test("blind-duel B-roll segment extends demand past the small-window clip", () => {
  const uses = collectVideoUses(timeline([card("blind-duel", { videoSrc1: "/l.mp4", clipStart1: 8, brollStart1: 20, videoSrc2: "/r.mp4", clipStart2: 8, brollStart2: 0 })]));
  assert.equal(uses.get("/l.mp4"), 25);
  assert.equal(uses.get("/r.mp4"), 13);
});

test("single-card export keeps the camera on the original lip-sync position", async () => {
  const { buildExportJob } = await import("../src/overlay/project");
  const doc = { version: 1 as const, cam: globalCam, cards: [{ id: "a", kind: "focus-card", start: 178, end: 183, params: {} }] };
  const job = buildExportJob({ doc, srt: null, library: false, effectId: "", params: {}, seconds: 6, speed: 1, onlyCardId: "a" });
  assert.equal(job.doc.cards[0].start, 0);
  assert.equal(job.doc.camShift, 178, "card moves to 0s, camera footage still starts at 178s");
  assert.equal(collectVideoUses(job).get(globalCam), 183, "frames are extracted up to the original card end");
  const plain = buildExportJob({ doc: { ...doc, cam: undefined }, srt: null, library: false, effectId: "", params: {}, seconds: 6, speed: 1, onlyCardId: "a" });
  assert.equal(plain.doc.camShift, undefined, "cards without camera footage need no shift");
});

test("录屏抽帧覆盖快进前后及第二段中途，遵守片段终点", () => {
  const src = "/demo/recording.mp4";
  const params = { videoSrc: src, skips: "1|8;3|4", clipStart: 2 };
  const single = (duration: number) => ({ mode: "single", effectId: "screen-demo", duration, params });
  assert.equal(collectVideoUses(single(0.5)).get(src), 2.5);
  assert.ok(Math.abs(collectVideoUses(single(3.175)).get(src)! - 14.65) < 1e-7);
  const timelineJob = timeline([card("screen-demo", params)]);
  assert.ok(Math.abs(collectVideoUses(timelineJob).get(src)! - 18.30) < 1e-7);
  assert.equal(collectVideoUses({ ...single(5), params: { ...params, clipEnd: 11 } }).get(src), 11);
});

test("非零起点单卡字幕保持原句及逐句样式，音效移到导出时间", async () => {
  const { buildExportJob } = await import("../src/overlay/project");
  const { captionSoundEvents } = await import("../src/captions/timing.mjs");
  const params = { lines: "9|11|第一句\n11|13|第二句", captionSound: "caption-pop", lineStyles: [{}, { textColor: "#ffffff" }] };
  const doc = { version: 1 as const, cards: [{ id: "a", kind: "caption-track", start: 10, end: 13, params }] };
  const job = buildExportJob({ doc, srt: null, library: false, effectId: "", params: {}, seconds: 3, speed: 1, onlyCardId: "a" });
  assert.equal(job.duration, 3.5);
  assert.deepEqual(job.doc.cards[0].params, { ...params, __captionOrigin: 10 });
  assert.deepEqual(captionSoundEvents(job.doc.cards).map(event => event.t), [0, 1]);
  assert.deepEqual(doc.cards[0].params, params);
});
