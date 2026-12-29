import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { resolvePersistentEnds } from "../src/overlay/persistentDuration";
import { switchRatioLayout } from "../src/overlay/ratioLayout";
import { captionRows } from "../src/captions/keywordSegments";
import { cardSoundEvents } from "../src/audio/events.mjs";
import { collectSfxPoints } from "./export-sfx.mjs";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { OverlayCard } from "../src/overlay/types";
import { collectVideoUses } from "./collect-video-uses";
import { recommendedCardDuration } from "../src/overlay/recommendedDuration";
import { flowChartDef } from "../src/effects/hud/FlowChart";

test("persistent cards follow chapter and project ends while manual cards stay fixed", () => {
  const cards: OverlayCard[] = [
    {id:"chapters",kind:"chapter-bar",start:0,end:5,params:{chapters:"开场 0 | 正文 8 | 结尾 18",durationMode:"project"}},
    {id:"board",kind:"pin-board",start:3,end:6,params:{durationMode:"chapter"}},
    {id:"manual",kind:"entity-chips",start:2,end:4,params:{durationMode:"manual"}},
    {id:"content",kind:"section-head",start:18,end:24,params:{}},
  ];
  const updated=resolvePersistentEnds(cards,30);
  assert.deepEqual(updated.map(card=>card.end),[30,8,4,24]);
  assert.equal(resolvePersistentEnds(updated,30),updated);
  assert.equal(resolvePersistentEnds(updated,35)[0].end,35);
  assert.deepEqual(cards.map(card=>card.end),[5,6,4,24]);
});

test("horizontal and vertical edits keep separate layout values", () => {
  const original:OverlayCard[]=[{id:"one",kind:"caption-bounce",start:0,end:2,params:{offsetX:20,offsetY:30,captionY:78}}];
  const vertical=switchRatioLayout(original,"h","v");
  vertical[0].params.offsetX=100;
  vertical[0].params.captionY=65;
  const horizontal=switchRatioLayout(vertical,"v","h");
  assert.equal(horizontal[0].params.offsetX,20);
  assert.equal(horizontal[0].params.captionY,78);
  const again=switchRatioLayout(horizontal,"h","v");
  assert.equal(again[0].params.offsetX,100);
  assert.equal(again[0].params.captionY,65);
});

test("custom sound, offsets and step sync produce the same bounded events for preview and export", () => {
  const cards=[{kind:"pin-board",start:10,end:18,params:{items:"甲|乙|丙",sfx:"custom-file",sfxFile:"/demo/我的提示.wav?v=123",sfxOffset:.2,sfxSync:"steps",itemTimes:"0|2|5",sfxFadeIn:.1,sfxFadeOut:.2}}];
  const events=cardSoundEvents(cards);
  assert.deepEqual(events.map(event=>event.t),[10.2,12.2,15.2]);
  assert(events.every(event=>event.file==="/demo/我的提示.wav?v=123" && event.fadeIn===.1 && event.fadeOut===.2));
  assert(Math.abs(events[2].duration-2.8)<1e-9);
  const root=fs.mkdtempSync(path.join(os.tmpdir(),"overlay-review-audio-"));
  try {
    fs.mkdirSync(path.join(root,"sfx"));fs.mkdirSync(path.join(root,"demo"));
    fs.writeFileSync(path.join(root,"demo","我的提示.wav"),"test");
    assert.equal(collectSfxPoints(cards,path.join(root,"sfx")).length,3);
  } finally { fs.rmSync(root,{recursive:true,force:true}); }
});

test("repeated keyword can emphasize first, all or a selected occurrence", () => {
  const render=(keywordMode:string,keywordIndex=1)=>captionRows("重要 重要 重要","重要",keywordMode,keywordIndex);
  const count=(rows:ReturnType<typeof captionRows>)=>rows.flat().filter(x=>x.keyword).length;
  assert.equal(count(render("first")),1);
  assert.equal(count(render("all")),3);
  assert.equal(count(render("index",2)),1);
  assert.notDeepEqual(render("index",2),render("first"));
});

test("trimmed video asks the exporter only for the selected source interval",()=>{
  const doc={version:1 as const,cards:[{id:"video",kind:"ghost-video",start:0,end:10,
    params:{src:"/demo/clip.mp4",clipStart:2.25,clipEnd:4.75}}]};
  assert.equal(collectVideoUses({mode:"timeline",doc,duration:10}).get("/demo/clip.mp4"),4.75);
});

test("countdown and clip wall can shorten their action rhythm to fit a card",()=>{
  assert.equal(recommendedCardDuration("variety-countdown",{number:"10"}),10.7);
  assert(recommendedCardDuration("variety-countdown",{number:"10",countdownBeatSec:.2})<3);
  assert(recommendedCardDuration("clip-parade",{paradeAt:1,paradeStepMs:100})<3);
});

test("flow chart renders a condition from a source node to its target",()=>{
  const params={...flowChartDef.defaults,branches:"起点|如果失败|拿到结果"};
  const html=renderToStaticMarkup(createElement(flowChartDef.Component,{params,playToken:1}));
  assert(html.includes("如果失败") && html.includes("→ 拿到结果"));
});
