import { cardContent } from '../src/effects/cardDemo';
import assert from 'node:assert/strict';
import test from 'node:test';
import { CARD_FN } from '../src/effects/cardFn';
import { EFFECTS } from '../src/effects/registry';
import { stageSize, type StageRatio } from '../src/stage';
import { canCarryContent, canSwapCardKind, swapCardParams } from '../src/overlay/cardKind';
import { barsSum } from '../src/effects/hud/pro/ProBars';

// 按功能做的几套风格,新增一套就把前缀加进来
const FN_SETS = ['scrap-', 'zy-', 'pro-', 'fin-'];

test('按功能做的风格卡都标了功能', () => {
  const missing = EFFECTS.filter((e) => FN_SETS.some((p) => e.id.startsWith(p)) && !e.fn).map((e) => e.id);
  assert.deepEqual(missing, []);
});

test('标了功能的卡,约定的内容名称都在默认值和面板里', () => {
  const problems: string[] = [];
  for (const e of EFFECTS) {
    if (!e.fn) continue;
    const spec = CARD_FN[e.fn];
    const defaults = e.defaults as Record<string, unknown>;
    const panel = new Set(e.controls.map((c) => c.key));
    for (const key of spec.required) {
      if (!(key in defaults)) problems.push(`${e.id}:默认值缺 ${key}`);
      if (!panel.has(key)) problems.push(`${e.id}:面板缺 ${key}`);
    }
    for (const key of spec.optional) {
      if (panel.has(key) && !(key in defaults)) problems.push(`${e.id}:默认值缺 ${key}`);
    }
  }
  assert.deepEqual(problems, []);
});

test('同功能的卡能换、内容带过去,不同功能不能换', () => {
  const withFn = EFFECTS.filter((e) => e.fn);
  const problems: string[] = [];
  for (const a of withFn) for (const b of withFn) {
    if (a.id === b.id) continue;
    const same = a.fn === b.fn;
    if (canCarryContent(a.id, b.id) !== same) problems.push(`carry ${a.id}→${b.id}`);
    if (canSwapCardKind(a.id, b.id) !== same) problems.push(`swap ${a.id}→${b.id}`);
  }
  assert.deepEqual(problems, []);
});

test('同功能换卡:约定内容原样带过去,旧卡没有的选填内容不留示范文案', () => {
  const p = swapCardParams('scrap-title', { line1: '甲乙', line2: '丙丁', label: 'X' }, 'scrap-cutout');
  assert.equal(p.line1, '甲乙');
  assert.equal(p.line2, '丙丁');
  assert.equal(p.label, 'X');
  assert.equal(p.note, '');
});

test('旧卡的 M 表行为不变', () => {
  assert.equal(canCarryContent('checklist', 'step-timeline'), true);
  assert.equal(swapCardParams('checklist', { title: 'T', items: 'a|b' }, 'step-timeline').steps, 'a|b');
});

test('盖人的手账卡都声明了小头像安全区,每个版式横竖都落在画面里', () => {
  const problems: string[] = [];
  for (const e of EFFECTS.filter((x) => x.id.startsWith('scrap-') && x.pipWhen)) {
    const safe = (e as unknown as { camSafe?: (p: Record<string, unknown>, r: StageRatio) => { x: number; y: number; w: number; h: number } }).camSafe;
    if (!safe) { problems.push(`${e.id}:没声明安全区`); continue; }
    const layouts = e.controls.find((c) => c.key === 'layout');
    const values = layouts && layouts.type === 'select' ? layouts.options.map((o) => o.value) : [''];
    for (const layout of values) for (const r of ['h', 'v'] as StageRatio[]) {
      const z = safe({ ...(e.defaults as Record<string, unknown>), layout }, r);
      const { w, h } = stageSize(r);
      if (z.x < 0 || z.y < 0 || z.x + z.w > w || z.y + z.h > h || z.w < 200 || z.h < 200) problems.push(`${e.id} ${String(layout)} ${r}:${JSON.stringify(z)}`);
    }
  }
  assert.deepEqual(problems, []);
});

test('pro-ledger 总数留空时,换到 metric 卡带的是算好的数', () => {
  const figure = swapCardParams('pro-ledger', { value: '', unit: '元', items: '律师费,12000.5|诉讼费,3000' }, 'pro-figure');
  assert.equal(figure.value, '15,000.5');
  const range = swapCardParams('pro-ledger', { value: '', items: '' }, 'pro-range');
  assert.equal(range.value, '58,000');
  const kept = swapCardParams('pro-ledger', { value: '9.9', items: '律师费,1' }, 'pro-figure');
  assert.equal(kept.value, '9.9');
});

test('pro-line 换到 pro-bars:走势值不累加,标题写了累计才加', () => {
  const swapped = swapCardParams('pro-line', { items: '第一年,42|第二年,48', title: '这几年的走势' }, 'pro-bars');
  assert.equal(barsSum(swapped), false);
  assert.equal(barsSum(cardContent(EFFECTS.find((e) => e.id === 'pro-bars')!, {})!), true); // 开箱示范的标题写了累计
  assert.equal(barsSum({ title: '五年累计', sum: 'off' }), false);
  assert.equal(barsSum({ title: '走势', sum: true }), true);
});
