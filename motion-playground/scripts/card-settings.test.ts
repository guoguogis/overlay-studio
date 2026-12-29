import assert from 'node:assert/strict';
import test from 'node:test';
import { applyCardSetting } from '../src/overlay/applyCardSetting';
import { EFFECTS } from '../src/effects/registry';
import type { OverlayCard } from '../src/overlay/types';

const cards: OverlayCard[] = [
  { id: 'a', kind: 'caption-bounce', start: 0, end: 1, params: { title: '重点', captionVolume: 0, captionSound: 'pop', scale: 1.4, offsetX: 120, offsetY: -90, captionY: 70, captionColor: '#ff2244', captionSize: 68 } },
  { id: 'b', kind: 'stat-proof', start: 1, end: 2, params: { title: '成果', sfx: 'none', sfxVolume: .3, offsetY: 45 } },
  { id: 'c', kind: 'caption-glitch', start: 2, end: 3, params: { title: '变化', captionSound: 'auto', captionBottom: 40, centerOnStage: true, scale: .8 } },
];

test('volume crosses card families in both directions, retains zero and sound choices', () => {
  const muted = applyCardSetting(cards, cards[0], 'volume');
  assert.deepEqual(muted.map(c => c.params.captionVolume ?? c.params.sfxVolume), [0, 0, 0]);
  assert.deepEqual(muted.map(c => c.params.captionSound ?? c.params.sfx), ['pop', 'none', 'auto']);
  assert.equal(applyCardSetting(cards, cards[1], 'volume')[0].params.captionVolume, .3);
  assert.equal(applyCardSetting(cards, cards[2], 'volume')[1].params.sfxVolume, .45);
});

test('universal size and coordinates copy only the requested field and never mutate input', () => {
  const before = structuredClone(cards);
  for (const key of ['scale', 'offsetX', 'offsetY']) {
    const result = applyCardSetting(cards, cards[0], key);
    assert.deepEqual(result, cards.map(c => ({ ...c, params: { ...c.params, [key]: cards[0].params[key] } })));
  }
  assert.deepEqual(cards, before);
  assert(applyCardSetting(cards, cards[1], 'scale').every(c => c.params.scale === 1));
});

test('color, typography and baseline reach all 23 subtitle types with compatible parameters', () => {
  const captions: OverlayCard[] = EFFECTS.filter(e => e.stylePack?.id === 'animated-captions').map((e, i) => ({ id: String(i), kind: e.id, start: i, end: i + 1, params: { title: e.name, captionBottom: 40, centerOnStage: true } }));
  assert.equal(captions.length, 23);
  for (const key of ['captionColor', 'captionSize', 'captionY']) {
    const result = applyCardSetting(captions, cards[0], key);
    assert(result.every(c => c.params[key] === cards[0].params[key]));
    assert.deepEqual(result.map(c => c.params.title), captions.map(c => c.params.title));
    if (key === 'captionY') assert(result.every(c => !('captionBottom' in c.params) && c.params.centerOnStage === false));
  }
  assert.deepEqual(applyCardSetting(cards, cards[0], 'captionColor')[1], cards[1]);
  assert.deepEqual(applyCardSetting(cards, cards[0], 'title'), cards);
});

