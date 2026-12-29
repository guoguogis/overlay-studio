import assert from 'node:assert/strict';
import test from 'node:test';
import { landingOf, parseLandAttrs, snapCard, wordTime, type WordChar } from './card-landing';
import { EFFECTS } from '../src/effects/registry';

const chars = (text: string, t0 = 0, step = 0.2): WordChar[] => Array.from(text).map((c, i) => ({ c, t: t0 + i * step }));

test('落点从渲染结果读,没写的卡是 null', () => {
  assert.deepEqual(parseLandAttrs('<div data-land="0.50,1.20" data-land-items="1,2">'), { land: [0.5, 1.2], items: [1, 2] });
  assert.equal(parseLandAttrs('<div class="hud">'), null);
  assert.equal(landingOf('没这张卡', {}, 5), null);
});

test('除字幕外每张手账卡都有落点', () => {
  for (const d of EFFECTS.filter((x) => x.id.startsWith('scrap-') && x.fn !== 'caption')) {
    const m = landingOf(d.id, {}, 8);
    assert.ok(m && m.land.length > 0, `${d.id} 没写落点`);
  }
});

test('印章的落点随 params 走,不是常数', () => {
  const a = landingOf('scrap-stamp', { at: 0 }, 8)!;
  const b = landingOf('scrap-stamp', { at: 2 }, 8)!;
  assert.ok(b.land[0] > a.land[0]);
});

test('接了 times 的卡,逐条落点跟 times 走', () => {
  for (const [kind, params, n] of [
    ['scrap-pie', { items: '甲,50|乙,30|丙,20' }, 3],
    ['scrap-bars', { items: '甲,5|乙,3|丙,1' }, 3],
    ['scrap-progress', { items: '甲,50%|乙,30%' }, 2],
    ['scrap-versus', { nameA: '甲', nameB: '乙' }, 2],
    ['scrap-strike', { items: '旧', text: '新' }, 2],
  ] as const) {
    const m = landingOf(kind, { ...params, times: Array.from({ length: n }, (_, i) => 2 + i * 3).join('|') }, 20)!;
    assert.equal(m.items.length, n, kind);
    m.items.forEach((x, i) => assert.ok(Math.abs(x - (2 + i * 3)) < 1, `${kind} 第 ${i + 1} 条落点 ${x}`));
  }
});

test('不填 times 时这几张卡时序和接之前一样', () => {
  assert.deepEqual(landingOf('scrap-pie', { items: '甲,50|乙,50' }, 8)!.land, [1.05]);
  assert.deepEqual(landingOf('scrap-versus', {}, 8)!.land, [0.78]);
});


test('找词:同一个词取离提示最近的,notBefore 之前的不要', () => {
  const c = chars('工具很贵工具很便宜');
  assert.equal(wordTime(c, '工具', 0), 0);
  assert.ok(Math.abs(wordTime(c, '工具', 1.5)! - 0.8) < 1e-9);
  assert.ok(Math.abs(wordTime(c, '工具', 0, 0.5)! - 0.8) < 1e-9);
  assert.equal(wordTime(c, '没有', 0), null);
});

test('cue:卡的落点对准词,而不是卡开始对准词', () => {
  const c = chars('前面说了好多好多话终于结论', 0, 1);
  const r = snapCard({ id: 'a', kind: 'scrap-stamp', start: 8, end: 14, cue: '结论' }, c);
  const land = landingOf('scrap-stamp', r.card.params ?? {}, 14 - r.card.start)!.land[0];
  assert.ok(Math.abs(r.card.start + land - 11) < 0.02, `落点 ${r.card.start + land}`);
  assert.ok(r.card.start < 11);
});

test('itemCues:每条落点对准各自的词,误差不超过 0.02 秒', () => {
  const c = chars('第一件写稿第二件拍摄第三件剪辑', 10, 0.5);
  for (const kind of ['scrap-flow', 'scrap-table', 'scrap-tag', 'scrap-pie', 'scrap-bars']) {
    const items = kind === 'scrap-pie' || kind === 'scrap-bars' ? '写稿,50|拍摄,30|剪辑,20' : '写稿|拍摄|剪辑';
    const r = snapCard({ id: 'a', kind, start: 10, end: 22, params: { items }, itemCues: '写稿|拍摄|剪辑' }, c);
    assert.deepEqual(r.problems, []);
    const m = landingOf(kind, r.card.params!, 22 - r.card.start)!;
    [11.5, 14, 16.5].forEach((want, i) => assert.ok(Math.abs(m.items[i] + r.card.start - want) <= 0.02, `${kind} 第 ${i + 1} 条:${m.items[i] + r.card.start},要 ${want}`));
  }
});

test('找不到词、条数超了、卡没有逐条落点:报出来,卡不动', () => {
  const c = chars('写稿拍摄');
  const a = { id: 'a', kind: 'scrap-flow', start: 0, end: 5, params: { items: '写稿' } };
  assert.equal(snapCard({ ...a, itemCues: '没说过' }, c).problems.length, 1);
  assert.equal(snapCard({ ...a, itemCues: '写稿|拍摄' }, c).problems.length, 1);
  assert.equal(snapCard({ ...a, kind: 'scrap-stamp', itemCues: '写稿' }, c).problems.length, 1);
  assert.equal(snapCard({ ...a, cue: '没说过' }, c).card.start, 0);
});

test('atCues:start 不动,调时刻参数让落点对准词', () => {
  const c = chars('前面说了好多好多话终于结论', 0, 1);
  const r = snapCard({ id: 'a', kind: 'scrap-stamp', start: 2, end: 16, atCues: [{ param: 'at', word: '结论' }] }, c);
  assert.deepEqual(r.problems, []);
  assert.equal(r.card.start, 2);
  const land = landingOf('scrap-stamp', r.card.params!, 14)!.land[0];
  assert.ok(Math.abs(2 + land - 11) <= 0.02, `落点 ${2 + land}`);
  const wrong = snapCard({ id: 'a', kind: 'scrap-stamp', start: 2, end: 16, atCues: [{ param: '不管用', word: '结论' }] }, c);
  assert.equal(wrong.problems.length, 1);
});

test('卡比动画短、整段压快时,落点也按真实时间算', () => {
  const long = landingOf('scrap-flow', {}, 20)!.land[0];
  const short = landingOf('scrap-flow', {}, 1.5)!.land[0];
  assert.ok(short < long, `短卡 ${short},长卡 ${long}`);
});

test('划掉重写:新说法单独定时,空着就接在划线后面', () => {
  const free = landingOf('scrap-strike', { items: '旧', text: '新', times: '1' }, 10)!;
  const own = landingOf('scrap-strike', { items: '旧', text: '新', times: '1|6' }, 10)!;
  assert.ok(free.items[1] < 3);
  assert.ok(Math.abs(own.items[1] - 6.25) < 0.02, `${own.items[1]}`);
  assert.equal(own.items[0], free.items[0]);
});
