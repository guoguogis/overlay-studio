import test from 'node:test';
import assert from 'node:assert/strict';
import { layoutShotFrame, withLayoutChain } from '../src/effects/hud/layoutGeom.ts';

type Card = { id: string; kind: string; start: number; end: number; params: Record<string, any> };
const shot = (id: string, start: number, end: number, params: Card['params'] = {}): Card => ({
  id, kind: 'layout-shot', start, end,
  params: { layout: 'third-left', aTitle: '持续可见的内容', ...params },
});
const frame = (card: Card, t: number, w = 1920, h = 1080) =>
  layoutShotFrame(card.params, w, h, t - card.start, card.end - t);

test('a short hosted card hides built-in content only while mounted, including B-to-A fallback', () => {
  const cards = [shot('layout', 0, 10), { id: 'host', kind: 'rank-bars', start: 3, end: 5, params: { inSlot: 'b' } }];
  for (const [t, hosted] of [[1, ''], [2.95, 'a'], [4, 'a'], [5, ''], [7, '']] as const) {
    assert.equal(withLayoutChain(cards, t)[0].params.__hosted, hosted);
  }
  assert.equal(cards[0].params.__hosted, undefined, 'persisted composition is unchanged');
});

test('accepted gaps and overlaps preserve a visible layout without changing saved timing', () => {
  for (const nextStart of [4.9, 5, 5.1]) {
    const cards = [shot('a', 0, 5, { chainNext: true }), shot('b', nextStart, 10)];
    for (const t of [4.85, 4.95, 5.02, 5.07, 5.1]) {
      const chained = withLayoutChain(cards, t);
      const visible = chained.filter(c => t >= c.start && t < c.end);
      assert.equal(visible.length, 1, `one layout at ${t}, next start ${nextStart}`);
      assert.equal(chained[0].end, nextStart);
    }
    assert.equal(cards[0].end, 5);
  }
  assert.equal(withLayoutChain([shot('a', 0, 5, { chainNext: true }), shot('b', 5.2, 10)], 5.1)[0].end, 5);
});

test('camera crop and focus are continuous at a chained boundary in every supported ratio', () => {
  for (const [w, h] of [[1920, 1080], [1080, 1920], [1440, 1080]]) {
    const cards = withLayoutChain([
      shot('a', 0, 5, { chainNext: true, camZoom: 200, focusX: 30, focusY: 20 }),
      shot('b', 5, 10, { layout: 'board-circle', camZoom: 130, focusX: 70, focusY: 60 }),
    ], 5);
    assert.deepEqual(frame(cards[0], 5, w, h).camStyle, frame(cards[1], 5, w, h).camStyle);
    const settled = frame(cards[1], 6, w, h).camStyle;
    assert.equal(settled.objectPosition, '70.000% 60.000%');
    assert.notEqual(settled.objectViewBox, frame(cards[0], 5, w, h).camStyle.objectViewBox);
  }
});

test('three-card chains preserve independent incoming and outgoing content decisions', () => {
  const cards = withLayoutChain([
    shot('a', 0, 5, { chainNext: true }),
    shot('b', 5, 10, { chainNext: true }),
    shot('c', 10, 15, { aTitle: '下一段新内容' }),
  ], 5);
  assert.equal(frame(cards[1], 5).slots.find(s => s.slot === 'a')!.contentAlpha, 1);
  assert.equal(frame(cards[1], 10).slots.find(s => s.slot === 'a')!.contentAlpha, 0);
  assert.equal(frame(cards[2], 10).slots.find(s => s.slot === 'a')!.contentAlpha, 0);
});

test('changing the slot layout counts as changed content even if text matches', () => {
  const cards = withLayoutChain([
    shot('a', 0, 5, { chainNext: true, aStyle: 'points' }),
    shot('b', 5, 10, { aStyle: 'quote' }),
  ], 5);
  assert.equal(frame(cards[1], 5).slots.find(s => s.slot === 'a')!.contentAlpha, 0);
});

test('unrelated cards and unchained shots retain their timing and camera behavior', () => {
  const card = shot('a', 0, 5, { camZoom: 150 });
  const plain = { id: 'plain', kind: 'rank-bars', start: 0, end: 5, params: {} };
  const result = withLayoutChain([card, plain, shot('b', 5, 10)], 2);
  assert.equal(result[0].end, card.end);
  assert.equal(result[1], plain);
  assert.deepEqual(frame(result[0], 2), frame(card, 2));
});

test('center layouts put the person in the middle with side slots on both sides, and chain from third-left', () => {
  const sides = frame(shot('s', 0, 10, { layout: 'center-sides' }), 5);
  assert.deepEqual(sides.slots.map(s => s.slot), ['a', 'b', 'c', 'd']);
  const [hx, , hw] = sides.head;
  for (const s of sides.slots) {
    const [x, , w] = s.box;
    assert.ok(s.slot < 'c' ? x + w <= hx : x >= hx + hw, `${s.slot} sits on its side of the person`);
  }
  assert.deepEqual(frame(shot('p', 0, 10, { layout: 'center-pair' }), 5).slots.map(s => s.slot), ['a', 'c']);
  const chained = withLayoutChain([shot('a', 0, 5, { chainNext: true }), shot('b', 5, 10, { layout: 'center-sides' })], 5.01);
  const morph = frame(chained[1], 5.01);
  assert.ok(morph.slots.find(s => s.slot === 'a')!.shown, 'A morphs over from the previous layout');
});
