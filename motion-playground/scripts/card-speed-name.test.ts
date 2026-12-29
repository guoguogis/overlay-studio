import assert from 'node:assert/strict';
import test from 'node:test';
import { EFFECTS } from '../src/effects/registry';
import { parseOverlay } from '../src/overlay/types';

// 编辑台把每张卡的 params.speed 当成「动画速度(此卡)」倍数(0.3–3×)。
// 卡自己的参数再叫 speed、填成 96 这种像素/毫秒值,整张卡就按 96 倍速跑 → 狂抖。
// letter-glitch、page-waterfall-wall 都踩过,这里把门关上。
test('no card uses params.speed for anything but an animation multiplier', () => {
  const bad: string[] = [];
  for (const def of EFFECTS) {
    const d = (def.defaults as Record<string, unknown>).speed;
    if (typeof d === 'number' && d > 3) bad.push(`${def.id} 默认 speed=${d}`);
    for (const c of def.controls ?? []) {
      const ctl = c as { key?: string; max?: number };
      if (ctl.key === 'speed' && typeof ctl.max === 'number' && ctl.max > 3) bad.push(`${def.id} speed 控件上限 ${ctl.max}`);
    }
  }
  assert.deepEqual(bad, [], '自带的滚动/翻动速度请换个参数名(如 scrollSpeed、flipMs),别叫 speed');
});

test('old page-waterfall-wall files move speed to scrollSpeed', () => {
  const doc = JSON.stringify({ version: 1, cards: [{ id: 'w', kind: 'page-waterfall-wall', start: 0, end: 5, params: { speed: 140 } }] });
  const { doc: parsed, error } = parseOverlay(doc);
  if (!EFFECTS.some(card => card.id === 'page-waterfall-wall')) {
    assert.equal(parsed, undefined);
    assert.match(error ?? '', /这一版都不支持.*page-waterfall-wall/);
    return;
  }
  assert.equal(error, undefined);
  const p = parsed!.cards[0].params as Record<string, unknown>;
  assert.equal(p.scrollSpeed, 140);
  assert.equal(p.speed, undefined);
});
