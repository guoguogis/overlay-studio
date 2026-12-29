import test from 'node:test';
import assert from 'node:assert/strict';
import { EFFECTS } from '../src/effects/registry';
import { parseOverlay } from '../src/overlay/types';
import { swapOverlayCard, restoreInitialCard } from '../src/overlay/cardKind';
import { STYLE_PACKS } from '../src/effects/stylePacks';
import { semanticData } from '../src/effects/packs/SemanticCard';
import { renderToStaticMarkup } from 'react-dom/server';
import { createElement } from 'react';

const ids = STYLE_PACKS.filter(p=>p.id !== 'doodle' && p.id !== 'animated-captions').map(p=>p.id);
const defs = EFFECTS.filter(d => ids.includes(d.stylePack?.id ?? ''));

test('each library style has at least fifteen distinct components; full packs are unchanged', () => {
  for (const pack of STYLE_PACKS) {
    const cards = EFFECTS.filter(d => d.stylePack?.id === pack.id);
    assert.equal(cards.length, pack.id === 'animated-captions' ? 23 : 15, pack.name);
    assert.equal(new Set(cards.map(d => d.stylePack!.component)).size, cards.length, pack.name);
  }
});

test('new semantic cards render both variants at seekable times with editable content', () => {
  const cards = EFFECTS.filter(d => d.id.includes('-sem-'));
  assert.equal(cards.length, 33);
  for (const def of cards) {
    assert.equal(def.vTier, 'half');
    for (const variant of def.stylePack!.variants) {
      for (const control of def.controls) assert(control.key in def.defaults, def.id + ': ' + control.key);
      const params = { ...def.defaults, title: '测试标题', variant: variant.value, __start: 5, __end: 11 };
      const render = (t: number) => renderToStaticMarkup(createElement(def.Component, { params: { ...params, __t: t }, playToken: 1 }));
      const early = render(5.25);
      const settled = render(7);
      assert(settled.includes('测试标题'), def.id);
      assert.notEqual(early, settled, def.id + ' must animate');
      assert.equal(render(5.25), early, def.id + ' reverse seek');
      assert(!/NaN|Infinity/.test(settled), def.id);
    }
  }
});

test('semantic chart values preserve supplied data and distinguish missing values from zero', () => {
  assert.deepEqual(semanticData('A:0|B:-12.5|C：85%|尚无数据'), [
    { label: 'A', value: 0, unit: '' }, { label: 'B', value: -12.5, unit: '' },
    { label: 'C', value: 85, unit: '%' }, { label: '尚无数据', value: null, unit: '' },
  ]);
});

test('variety and cyberpunk each add fifteen distinct kinds with two usable variants', () => {
  assert.equal(new Set(EFFECTS.map(d => d.id)).size, EFFECTS.length);
  for (const id of ['variety', 'cyberpunk']) {
    const cards = EFFECTS.filter(d => d.stylePack?.id === id);
    assert.equal(cards.length, 15);
    assert.equal(new Set(cards.map(d => d.stylePack!.component)).size, 15);
    for (const card of cards) {
      assert.equal(card.stylePack!.variants.length, 2);
      assert.equal(new Set(card.stylePack!.variants.map(v => v.value)).size, 2);
      assert(card.stylePack!.variants.some(v => v.value === card.defaults.variant));
    }
  }
});

test('every pack round-trips all variants with editable defaults and semantic discovery', () => {
  assert.equal(STYLE_PACKS.length, 7);
  assert.equal(defs.length, 75);
  assert.equal(defs.flatMap(d => d.stylePack!.variants).length, 150);
  for (const pack of ids) {
    const cards = defs.filter(d => d.stylePack!.id === pack).flatMap(d => d.stylePack!.variants.map(v => {
      assert(d.stylePack!.semanticHints.length > 0);
      for (const c of d.controls) assert(c.key in d.defaults, `${d.id}: ${c.key}`);
      assert.equal(new Set(d.controls.map(c => c.key)).size, d.controls.length);
      return { id: `${d.id}-${v.value}`, kind: d.id, start: 10, end: 14.5,
        params: { variant: v.value, title: '实际口播观点', color: '#234567', offsetX: -70, scale: .8 } };
    }));
    const { doc, dropped, error } = parseOverlay(JSON.stringify({ version: 1, style: pack, cards }));
    assert.equal(error, undefined); assert.equal(dropped, undefined); assert.equal(doc!.style, pack);
    assert.equal(doc!.cards.length, cards.length);
    assert.deepEqual(parseOverlay(JSON.stringify(doc)).doc, doc);
    assert.equal(doc!.cards[0].params.title, '实际口播观点');
  }
});

test('new pack cards support centered replacement and exact initial restoration', () => {
  const original = { id: 'a', kind: 'checklist', start: 3, end: 7,
    params: { title: '我的要点', items: '先验证|再行动', offsetX: 1800, offsetY: -1000, scale: 2 } };
  for (const def of defs) {
    const swapped = swapOverlayCard(original, def.id, true);
    assert.equal(swapped.kind, def.id);
    assert.equal(swapped.params.offsetX, 0); assert.equal(swapped.params.offsetY, 0);
    assert(Object.values(swapped.params).some(v => v === '先验证|再行动'));
    const restored = restoreInitialCard(swapped);
    assert.equal(restored.kind, original.kind); assert.deepEqual(restored.params, original.params);
  }
});

test('legacy project styles remain compatible and unknown styles are ignored', () => {
  for (const style of ['doodle', 'variety', 'cyberpunk', 'sketch', 'unknown']) {
    const { doc } = parseOverlay({ version: 1, style, cards: [] });
    assert.equal(doc!.style, style === 'unknown' ? undefined : style);
  }
});

test('every style pack still has cards in the library',()=>{
  for(const pack of STYLE_PACKS)assert(EFFECTS.some(e=>e.stylePack?.id===pack.id),pack.id);
});
