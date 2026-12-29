import test from 'node:test';
import assert from 'node:assert/strict';
import { EFFECTS } from '../src/effects/registry.ts';
import { canSwapCardKind, restoreInitialCard, swapCardParams, swapOverlayCard } from '../src/overlay/cardKind.ts';
import { parseOverlay, type OverlayCard } from '../src/overlay/types.ts';

test('incompatible, media and permanent layers cannot replace a text card', () => {
  for (const kind of ['chapter-bar', 'caption-track', 'frost-screen', 'proof-shot', 'info-board', 'missing']) {
    assert.equal(canSwapCardKind('checklist', kind), false, kind);
  }
  assert.equal(canSwapCardKind('missing', 'checklist'), false);
  assert.equal(canSwapCardKind('info-board', 'info-board'), true);
  assert.equal(canSwapCardKind('info-board', 'checklist'), false);
});

test('unsupported replacement and reselecting the current type preserve all parameters', () => {
  const original = { rows: 'head|我的标题', times: '0', position: 'left', offsetX: 15 };
  assert.equal(swapCardParams('info-board', original, 'frost-screen'), original);
  assert.equal(swapCardParams('info-board', original, 'info-board'), original);
});

test('compatible replacement carries content and offsets without mutating the old card', () => {
  const original = { title: '执行计划', items: '先调查|再执行|最后复盘', position: 'left', offsetX: 37, offsetY: -12, stepMs: 750 };
  const next = swapCardParams('checklist', original, 'step-timeline');
  assert.equal(next.title, original.title);
  assert.equal(next.steps, original.items);
  assert.equal(next.position, 'left');
  assert.equal(next.offsetX, 37);
  assert.equal(next.offsetY, -12);
  assert.equal(next.revealed, 3);
  assert.equal(original.items, '先调查|再执行|最后复盘');
});

test('left and top anchors are not copied into incompatible position enums', () => {
  const next = swapCardParams('checklist', { items: '第一项|第二项', position: 'left' }, 'karaoke-line');
  assert.equal(next.position, 'bottom');
  assert.equal(next.words, '第一项|第二项');
  const back = swapCardParams('karaoke-line', { words: '第一项|第二项', position: 'top' }, 'checklist');
  assert.equal(back.position, 'left');
});

test('every advertised conversion supplies all defaults and valid target anchors', () => {
  for (const source of EFFECTS) {
    for (const target of EFFECTS) {
      if (source.id === target.id || !canSwapCardKind(source.id, target.id)) continue;
      const next = swapCardParams(source.id, source.defaults, target.id);
      for (const key of Object.keys(target.defaults)) {
        assert.notEqual(next[key], undefined, `${source.id} -> ${target.id}: ${key}`);
      }
      for (const control of target.controls) {
        if (control.type !== 'select' || !['position', 'side'].includes(control.key)) continue;
        assert.ok(control.options.some((option) => option.value === next[control.key]), `${source.id} -> ${target.id}: ${control.key}`);
      }
    }
  }
});

const displacedCard: OverlayCard = {
  id: 'displaced', kind: 'checklist', start: 30, end: 42, seg: 'chapter-1',
  params: { title: '保留原标题', items: '第一项,说明|第二项', position: 'right',
    offsetX: -1300, offsetY: 400, scale: 2.4, checked: 1, stepMs: 650, custom: '原始参数' },
};

test('centering resets old geometry and detaches the card from grouped layout', () => {
  const next = swapOverlayCard(displacedCard, 'karaoke-line', true);
  assert.equal(next.params.centerOnStage, true);
  assert.equal(next.params.offsetX, 0);
  assert.equal(next.params.offsetY, 0);
  assert.equal(next.params.scale, 1);
  assert.equal(next.seg, undefined);
  assert.equal(next.start, 30);
  assert.equal(next.end, 42);
  assert.deepEqual(next.kindBackups?.checklist, { params: displacedCard.params, seg: 'chapter-1' });
  assert.equal(displacedCard.params.offsetX, -1300);
});

test('disabling centering retains original geometry', () => {
  const next = swapOverlayCard(displacedCard, 'step-timeline', false);
  assert.equal(next.params.offsetX, -1300);
  assert.equal(next.params.offsetY, 400);
  assert.equal(next.params.scale, 2.4);
  assert.equal(next.seg, 'chapter-1');
});

test('switching back restores exact content, settings and grouping after multiple conversions', () => {
  const first = swapOverlayCard(displacedCard, 'punch-pill', true);
  const second = swapOverlayCard(first, 'word-spin', true);
  const restored = swapOverlayCard(second, 'checklist', false);
  assert.deepEqual(restored.params, displacedCard.params);
  assert.equal(restored.seg, displacedCard.seg);
  assert.notEqual(restored.params, displacedCard.params);
  assert.equal(restored.previousKind, 'word-spin');
});

test('saved backups survive automatic save / JSON reload and restore', () => {
  const switched = swapOverlayCard(displacedCard, 'karaoke-line', true);
  const parsed = parseOverlay(JSON.stringify({ version: 1, cards: [switched] }));
  assert.equal(parsed.error, undefined);
  const reloaded = parsed.doc!.cards[0];
  assert.equal(reloaded.params.centerOnStage, true);
  const restored = swapOverlayCard(reloaded, reloaded.previousKind!, false);
  assert.deepEqual(restored.params, displacedCard.params);
  assert.equal(restored.seg, 'chapter-1');
});

test('restore initial ignores later edits to the original type and survives JSON reload', () => {
  const first = swapOverlayCard(displacedCard, 'karaoke-line', true);
  const back = swapOverlayCard(first, 'checklist', true);
  back.params.title = '后来修改的标题';
  const second = swapOverlayCard(back, 'punch-pill', true);
  const third = swapOverlayCard(second, 'word-spin', true);
  assert.equal(third.kindBackups?.checklist.params.title, '后来修改的标题');
  const reloaded = parseOverlay(JSON.stringify({ version: 1, cards: [third] })).doc!.cards[0];
  const restored = restoreInitialCard(reloaded);
  assert.equal(restored.kind, displacedCard.kind);
  assert.deepEqual(restored.params, displacedCard.params);
  assert.equal(restored.seg, displacedCard.seg);
  assert.equal(restored.previousKind, 'word-spin');
  assert.deepEqual(restored.kindBackups?.['word-spin'].params, third.params);
  assert.equal(restoreInitialCard(restored), restored);
});

test('restore initial does not overwrite card identity or subsequently edited timing', () => {
  const switched = swapOverlayCard(displacedCard, 'karaoke-line', true);
  const restored = restoreInitialCard({ ...switched, start: 50, end: 70 });
  assert.equal(restored.id, displacedCard.id);
  assert.equal(restored.start, 50);
  assert.equal(restored.end, 70);
  assert.equal(restoreInitialCard(displacedCard), displacedCard);
});
