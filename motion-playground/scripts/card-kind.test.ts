import assert from 'node:assert/strict';
import test from 'node:test';
import { canSwapCardKind, swapOverlayCard, restoreInitialCard } from '../src/overlay/cardKind';
import { EFFECTS } from '../src/effects/registry';
import { parseOverlay, type OverlayCard } from '../src/overlay/types';

test('template replacement preserves timing and restores original content after save/reload', () => {
  const original: OverlayCard = { id: 'one', kind: 'blur-text', start: 2, end: 8, seg: 'group', params: { title: 'Original', items: 'One|Two', offsetX: 73, scale: 1.3 } };
  const target = EFFECTS.find(e => e.id === 'checklist')!;
  const changed = swapOverlayCard(original, target.id, false
    , false
  );
  assert.equal(changed.kind, target.id);
  assert.deepEqual(changed.params, target.defaults);
  assert.notEqual(changed.params, target.defaults);
  assert.deepEqual([changed.id, changed.start, changed.end, changed.seg], ['one', 2, 8, 'group']);
  const parsed = parseOverlay(JSON.parse(JSON.stringify({ version: 1, cards: [changed] })));
  assert.equal(parsed.error, undefined);
  const restored = restoreInitialCard(parsed.doc!.cards[0]);
  assert.equal(restored.kind, original.kind);
  assert.equal(restored.seg, original.seg);
  assert.deepEqual(restored.params, original.params);
  restored.params.title = 'Edited';
  assert.equal(original.params.title, 'Original');
});

test('replacement rejects unavailable kinds and centering retains an independent original snapshot', () => {
  const original: OverlayCard = { id: 'one', kind: 'blur-text', start: 0, end: 2, seg: 'group', params: { offsetX: 90, offsetY: 45, scale: 2 } };
  assert.equal(canSwapCardKind(original.kind, 'missing-card'), false);
  assert.equal(swapOverlayCard(original, 'missing-card', true), original);
  const changed = swapOverlayCard(original, 'checklist', true);
  assert.equal(changed.seg, undefined);
  assert.deepEqual([changed.params.offsetX, changed.params.offsetY, changed.params.scale], [0, 0, 1]);
  assert.deepEqual(restoreInitialCard(changed).params, original.params);
});
