import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { EFFECTS } from '../src/effects/registry';
import { parseOverlay, type OverlayDoc } from '../src/overlay/types';
import { restoreInitialCard } from '../src/overlay/cardKind';

const shareShift = EFFECTS.find(effect => effect.id === 'share-shift');
const card = (params: Record<string, unknown>) => ({ id: 'shift', kind: 'share-shift', start: 0, end: 5, params });
function parse(input: unknown): OverlayDoc {
  const result = parseOverlay(input);
  assert.equal(result.error, undefined);
  assert(result.doc);
  return result.doc;
}
function roundtrip(doc: OverlayDoc) {
  const reloaded = parse(JSON.stringify(doc));
  assert.deepEqual(reloaded, doc);
  return reloaded;
}

// ShareShift is a dev-only card and is absent from release builds.
describe('ShareShift parameter compatibility', { skip: !shareShift }, () => {
  test('defaults and newly inserted cards survive JSON reload', () => {
    for (const params of [{}, shareShift!.defaults]) {
      const doc = roundtrip(parse({ version: 1, cards: [card(params)] }));
      assert.equal(doc.cards[0].params.tickLabels, '0h|6h|12h|18h|24h');
      assert.notEqual(typeof doc.cards[0].params.scale, 'string');
    }
  });

  test('legacy scale text migrates without dropping cards or mutating the input', () => {
    for (const scale of ['0%|50%|100%', '']) {
      const params = Object.freeze({ scale });
      const doc = roundtrip(parse({ version: 1, cards: [
        { id: 'quote', kind: 'quote-lockup', start: 0, end: 5, params: {} }, card(params),
      ] }));
      assert.deepEqual(doc.cards.map(c => c.id), ['quote', 'shift']);
      assert.equal(doc.cards[1].params.tickLabels, scale);
      assert.equal(doc.cards[1].params.scale, undefined);
      assert.deepEqual(params, { scale });
    }
  });

  test('explicit tick labels, including empty text, take precedence over legacy text', () => {
    for (const tickLabels of ['低|中|高', '']) {
      const doc = roundtrip(parse({ version: 1, cards: [card({ scale: '旧|刻度', tickLabels })] }));
      assert.equal(doc.cards[0].params.tickLabels, tickLabels);
      assert.equal(doc.cards[0].params.scale, undefined);
    }
  });

  test('numeric canvas scaling keeps labels renderable and empty labels hide the ruler', () => {
    for (const tickLabels of [undefined, '低|中|高', '']) {
      const doc = roundtrip(parse({ version: 1, cards: [card({ scale: 1.25,
        ...(tickLabels === undefined ? {} : { tickLabels }) })] }));
      const params = doc.cards[0].params;
      assert.equal(params.scale, 1.25);
      const html = renderToStaticMarkup(React.createElement(shareShift!.Component, {
        params: { ...params, __t: 2, __start: 0 }, playToken: 0,
      }));
      if (tickLabels === '') assert.doesNotMatch(html, /nv-ss-scale/);
      else for (const label of String(params.tickLabels).split('|')) assert(html.includes(`<span>${label}</span>`));
      assert.doesNotMatch(html, /NaN|Infinity/);
    }
  });

  for (const snapshot of ['kindBackups', 'initialKind'] as const) {
    test(`legacy ${snapshot} survives reload and remains restorable`, () => {
      const saved = { params: { scale: '0|50|100', title: '旧卡片' }, seg: 'original-segment' };
      const doc = roundtrip(parse({ version: 1, cards: [{
        id: 'swapped', kind: 'quote-lockup', start: 0, end: 5, params: {},
        ...(snapshot === 'kindBackups'
          ? { kindBackups: { 'share-shift': saved }, previousKind: 'share-shift' }
          : { initialKind: { kind: 'share-shift', ...saved } }),
      }] }));
      const reloaded = doc.cards[0];
      const restored = snapshot === 'kindBackups'
        ? reloaded.kindBackups?.['share-shift'] : restoreInitialCard(reloaded);
      assert(restored);
      assert.deepEqual(restored.params, { tickLabels: '0|50|100', title: '旧卡片' });
      assert.equal(restored.seg, 'original-segment');
    });
  }

  test('review origin migrates legacy labels along with the current document', () => {
    const origin = { version: 1, cards: [card({ scale: '过去|现在' })] };
    const doc = roundtrip(parse({ ...origin, reviewOrigin: origin }));
    assert.equal(doc.reviewOrigin?.cards[0].params.tickLabels, '过去|现在');
  });

  test('invalid new labels and invalid numeric scale still fail validation', () => {
    for (const params of [{ tickLabels: 42 }, { tickLabels: null }, { tickLabels: 42, scale: '旧|刻度' },
      { scale: null }, { scale: [] }, { scale: NaN }, { scale: Infinity }]) {
      assert(parseOverlay({ version: 1, cards: [card(params)] }).error, JSON.stringify(params));
    }
  });
});

test('other cards still reject text in the shared numeric scale field', () => {
  assert(parseOverlay({ version: 1, cards: [{ ...card({ scale: '0|50|100' }), kind: 'quote-lockup' }] }).error);
});
