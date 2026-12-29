import test from 'node:test';
import assert from 'node:assert/strict';
import { EFFECTS } from '../src/effects/registry';
import { smallTextControls } from '../src/effects/smallText';
import { defaultStylePatch, pickStylePreset } from '../src/overlay/stylePresets';
import type { Control } from '../src/effects/types';

const effect = (id: string) => EFFECTS.find(e => e.id === id)!;
const controls = (id: string) => [...effect(id).controls, ...smallTextControls(effect(id))];

test('saved and legacy ring presets change appearance without replacing business values', () => {
  const definition = effect('ring-metric');
  const source = { ...definition.defaults, value: 23, max: 100, decimals: 1, accent: 'alert', scale: 1.4 };
  const current = { ...definition.defaults, value: 81, max: 200, decimals: 2, accent: 'blue' };
  for (const stored of [source, pickStylePreset(controls(definition.id), source)]) {
    const result = { ...current, ...pickStylePreset(controls(definition.id), stored) };
    assert.equal(result.value, 81);
    assert.equal(result.max, 200);
    assert.equal(result.decimals, 2);
    assert.equal(result.accent, 'alert');
    assert.equal(result.scale, 1.4);
  }
  const reset = { ...current, ...defaultStylePatch(controls(definition.id), definition.defaults, current) };
  assert.equal(reset.value, 81);
  assert.equal(reset.max, 200);
  assert.equal(reset.decimals, 2);
});

test('fonts and annotation typography are styles even though their storage keys differ', () => {
  const patch = pickStylePreset(controls('caption-bounce'), {
    font: 'Arial', title: '不能替换的原文', subtitle: '原翻译', keyword: '原文',
    captionSize: 60, captionColor: '#123abc', __smallTextSize_subtitle: 30,
    captionSound: 'none', captionVolume: 0, captionSpeed: 2,
  });
  assert.deepEqual(patch, { captionSize: 60, captionColor: '#123abc', font: 'Arial', __smallTextSize_subtitle: 30 });
  assert.equal(pickStylePreset(controls('caption-bounce'), { font: '' }).font, '');
});

test('clip-parade old presets preserve media, in-points, event times, intervals and playback speed', () => {
  const original = {
    img1: '/demo/current.mp4', img2: '/demo/second.mp4', img3: '/demo/third.mp4',
    clip1: 17, clip2: 29, clip3: 42, label1: '当前片段', tiles: '/demo/wall.mp4|9|当前整墙',
    buildAt: 2, paradeAt: 12, buildStepMs: 650, paradeStepMs: 330, speed: .8,
  };
  const legacy = { ...effect('clip-parade').defaults, ...original, clip1: 7, clip2: 8, clip3: 9,
    img1: '/demo/other.mp4', label1: '旧标题', buildAt: 0, paradeAt: 6, speed: 2, x1: 200 };
  const patch = pickStylePreset(controls('clip-parade'), legacy);
  for (const key of Object.keys(original)) assert(!Object.hasOwn(patch, key), key);
  assert.equal(patch.x1, 200);
  assert.deepEqual(Object.fromEntries(Object.keys(original).map(k => [k, ({ ...original, ...patch } as Record<string, unknown>)[k]])), original);
});

test('reset removes optional style overrides without resetting content or timing', () => {
  const definition = effect('caption-bounce');
  const current = { ...definition.defaults, font: 'Arial', title: '本次字幕', captionSpeed: 1.7,
    scale: 1.5, __smallTextSize_subtitle: 31, __t: 8, customFutureMetric: 300 };
  const patch = defaultStylePatch(controls(definition.id), definition.defaults, current);
  assert.equal(patch.font, '');
  assert(Object.hasOwn(patch, '__smallTextSize_subtitle'));
  assert.equal(patch.__smallTextSize_subtitle, undefined);
  assert.equal(patch.scale, undefined);
  const restored = { ...current, ...patch };
  assert.equal(restored.title, '本次字幕');
  assert.equal(restored.captionSpeed, 1.7);
  assert.equal(restored.__t, 8);
  assert.equal(restored.customFutureMetric, 300);
});

test('protected data, clocks and media never appear in save, legacy apply or reset across every card', () => {
  const protectedKeys = new Set(`value max decimals aValue bValue progress pct pctA markPct oldPct newPct barAPct barBPct dots cells chips filled checked revealed gridRows gridCols rounds pow bracketN pileMax winner swap mode media scene number title subtitle src fontAsset`.split(' '));
  // 卡片总数会随新卡增长,这里只要求表里确实有卡
  assert(EFFECTS.length > 200);
  for (const e of EFFECTS) {
    const cs = controls(e.id);
    const current = { ...e.defaults, __t: 3, __start: 2, __end: 14, __textColorRev: 7, futureValue: 500 };
    for (const patch of [pickStylePreset(cs, current), defaultStylePatch(cs, e.defaults, current)]) {
      for (const key of Object.keys(patch)) {
        assert(!protectedKeys.has(key), `${e.id}.${key}`);
        assert(!/^(?:img|videoSrc|clip(?:Start)?)\d*$/.test(key), `${e.id}.${key}`);
        assert(!/(?:At|Ms)$/.test(key), `${e.id}.${key}`);
        assert(!['duration', 'speed', 'captionSpeed', 'vidRate', 'sfx', 'sfxVolume', '__t', '__start', '__end', '__textColorRev', 'futureValue'].includes(key), `${e.id}.${key}`);
      }
    }
  }
});

test('future numeric and select data need an explicit style declaration, runtime keys stay protected', () => {
  const cs: Control[] = [
    { key: 'futureValue', label: '新数据', type: 'range', min: 0, max: 100, step: 1 },
    { key: 'futureStatus', label: '业务状态', type: 'select', options: [{ label: '完成', value: 'done' }] },
    { key: 'futureRadius', label: '新圆角', type: 'range', min: 0, max: 100, step: 1, presetRole: 'style' },
    { key: '__t', label: '内部时钟', type: 'range', min: 0, max: 100, step: 1, presetRole: 'style' },
  ];
  assert.deepEqual(pickStylePreset(cs, { futureValue: 80, futureStatus: 'done', futureRadius: 20, __t: 8 }), { futureRadius: 20 });
});

test('invalid or unsupported old style values are ignored instead of corrupting current controls', () => {
  const cs = controls('caption-bounce');
  assert.deepEqual(pickStylePreset(cs, { font: null, captionColor: 'bad', captionSize: Infinity,
    captionY: -999, strokeOn: 'yes', shadow: 'missing', scale: 99, __smallTextSize_missing: 32 }), {});
});
