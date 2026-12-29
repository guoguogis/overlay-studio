import test from 'node:test';
import assert from 'node:assert/strict';
import { chapterFrameCalculator } from '../src/effects/hud/chapterFrame.ts';

test('chapter width matches recorded browser transition samples', () => {
  const frame = chapterFrameCalculator([0,1],2,0,30,true);
  const width = (index:number) => Math.floor(frame(index).width / 100 * 1920 * 64) / 64;
  assert.equal(width(1),3.546875);
  assert.equal(width(2),10.265625);
  assert.equal(width(3),19.796875);
  assert.equal(width(6),62.265625);
});
test('backward and forward lookups do not alter chapter history', () => {
  const random = chapterFrameCalculator([0,0.7],1.5,0,30,true);
  const serial = chapterFrameCalculator([0,0.7],1.5,0,30,true);
  const expected=Array.from({length:45},(_,frame)=>serial(frame));
  for (const index of [35,0,15,3,33,44,12,10]) assert.deepEqual(random(index),expected[index]);
});
test('late entrance preserves the original floating point mount boundary', () => {
  const frame=chapterFrameCalculator([0,1],2,0.2,60,true);
  assert.equal(frame(10).entryMs,0);
  assert.equal(frame(11).entryMs,1000/60);
});
test('line progress starts a fresh element at chapter boundaries', () => {
  const frame=chapterFrameCalculator([0,1],2,0,30,false);
  assert.equal(frame(30).width,0);
  assert.ok(frame(31).width>0 && frame(31).width<1);
  assert.equal(frame(0).width,0);
});


test('invalid clocks fail before numerical replay', () => {
  assert.throws(()=>chapterFrameCalculator([0],1,Infinity,30,true));
  assert.throws(()=>chapterFrameCalculator([0],1,0,0,true));
  assert.throws(()=>chapterFrameCalculator([],1,0,30,true));
});
