import { EFFECTS } from '../src/effects/registry';
import assert from 'node:assert/strict';
import test from 'node:test';
import { hasTimes, itemTimes } from '../src/effects/cardTimes';
import { bareRuns, lintOverlay } from '../src/overlay/lint';
import type { OverlayDoc } from '../src/overlay/types';

const even = (i: number) => 1 + i * 0.5;

test('不填等距,填了照填,留空接等距,倒序往后推', () => {
  assert.deepEqual(itemTimes('', 3, even), [1, 1.5, 2]);
  assert.equal(hasTimes(''), false);
  assert.deepEqual(itemTimes('1.4|2.4|7.7', 3, even), [1.4, 2.4, 7.7]);
  assert.equal(hasTimes('1.4|2'), true);
  assert.deepEqual(itemTimes('2||', 3, even), [2, 2.5, 3]);
  const back = itemTimes('3|1', 2, even);
  assert.ok(back[1] > back[0]);
});

const doc = (cards: unknown[]) => ({ version: 1, theme: 'dark', cards }) as unknown as OverlayDoc;
const rules = (d: OverlayDoc, duration?: number) => lintOverlay(d, null, { duration }).map((i) => i.rule);
const card = (id: string, kind: string, start: number, end: number, params = {}) => ({ id, kind, start, end, params });

test('同屏相撞:人名和数字都在左下才报,数字换到右边不报', () => {
  const name = card('a', 'scrap-name', 15, 20, { name: '某人' });
  assert.ok(rules(doc([name, card('b', 'scrap-number', 17, 20, { value: '8', position: 'left' })])).includes('same-spot'));
  assert.ok(!rules(doc([name, card('b', 'scrap-number', 17, 20, { value: '8', position: 'right' })])).includes('same-spot'));
});

test('人离开满屏:单段超 15 秒、全片超 25% 都报', () => {
  const r = rules(doc([card('a', 'scrap-camphoto', 0, 30)]), 100);
  assert.ok(r.includes('cover-run'));
  assert.ok(r.includes('cover-ratio'));
  assert.ok(!rules(doc([card('a', 'scrap-camphoto', 0, 10)]), 100).includes('cover-run'));
});

test('同卡同版式第 3 次、没素材的放图卡都报', () => {
  const flows = [0, 5, 10].map((s, i) => card(`f${i}`, 'scrap-flow', s, s + 3, { items: '甲|乙' }));
  assert.ok(rules(doc(flows)).includes('same-layout-repeat'));
  assert.ok(rules(doc([card('c', 'scrap-clip', 0, 3, { title: '标题' })])).includes('empty-media'));
});

test('常驻层只有两个角都被压着才报同位', () => {
  const corner = card('a', 'scrap-corner', 0, 20, {});
  assert.ok(!rules(doc([corner, card('b', 'scrap-before', 0, 20, {})])).includes('same-spot'));
  assert.ok(rules(doc([corner, card('b', 'scrap-before', 0, 20, {}), card('c', 'scrap-comment', 0, 20, { layout: 'right' })])).includes('same-spot'));
});

test('纯人物段:不到 0.3 秒的缝不算,首尾都算', () => {
  assert.deepEqual(bareRuns([{ start: 5, end: 10 }, { start: 10.2, end: 12 }], 20), [[0, 5], [12, 20]]);
  assert.deepEqual(bareRuns([], 10), [[0, 10]]);
  assert.deepEqual(bareRuns([{ start: 0, end: 10 }, { start: 2, end: 4 }], 10), []);
});

test('人物专场:卡铺太满、太久没有纯人物段都报;常驻层和字幕不算卡;老 HUD 片子不查', () => {
  const full = [card('a', 'scrap-number', 0, 90, { value: '8' })];
  assert.ok(rules(doc(full), 100).includes('card-ratio'));
  assert.ok(rules(doc(full), 100).includes('bare-gap'));
  const persist = [card('a', 'scrap-corner', 0, 100), card('b', 'scrap-number', 20, 25, { value: '8' }), card('c', 'scrap-number', 60, 65, { value: '8' })];
  const r = rules(doc(persist), 100);
  assert.ok(!r.includes('card-ratio'));
  assert.ok(!r.includes('bare-gap'));
  const hud = rules(doc([card('a', 'seal-stamp', 0, 90, { text: '定论' })]), 100);
  assert.ok(!hud.includes('card-ratio'));
  assert.ok(!hud.includes('bare-gap'));
});

test('末条停留:最后一条念到就走才报', () => {
  const t = (end: number) => rules(doc([card('a', 'scrap-flow', 0, end, { items: '甲|乙', times: '1|4' })]));
  assert.ok(t(4.5).includes('last-dwell'));
  assert.ok(!t(6).includes('last-dwell'));
});

test('运镜窗压住章节纸条要报,错开不报', () => {
  const cam = card('c', 'scrap-camsplit', 0, 12);
  const strip = (s: number, layout = 'band') => card('s', 'scrap-chapterstrip', s, s + 4, { title: '第一章', layout });
  const overlap = ['band', 'hang'].map((l) => rules(doc([cam, strip(3, l)])).includes('same-spot'));
  assert.ok(overlap.includes(true), '两种版式都没压到,测试用例要换');
  assert.ok(!rules(doc([cam, strip(20)])).includes('same-spot'));
});

test('片尾关注卡横版三种版式都不进脸(x < 640),任意时刻用 verify-face 量', () => {
  const def = EFFECTS.find((d) => d.id === 'scrap-follow')!;
  for (const layout of ['wide', 'stack', 'badge']) {
    for (const r of def.spotAt!({ layout }, 'h')) assert.ok(r.x + r.w <= 640, `${layout} 右边到 ${r.x + r.w}`);
  }
});

test('人物运镜太少报 person-cam-sparse,设 0 不报;focus-card 要点超 8 字报', () => {
  const heads = [0, 20, 40, 60, 80, 100].map((s, i) => ({ ...card(`h${i}`, 'section-head', s, s + 3, { title: '段' }), rel: 'sequence' }));
  const cams = (n: number) => [25, 65].slice(0, n).map((s, i) => card(`c${i}`, 'pip-shrink', s, s + 8));
  assert.ok(rules(doc([...heads, ...cams(1)])).includes('person-cam-sparse'));
  assert.ok(!rules(doc([...heads, ...cams(2)])).includes('person-cam-sparse'));
  assert.ok(!lintOverlay(doc([...heads]), { personCamEvery: 0 }).some((i) => i.rule === 'person-cam-sparse'));
  assert.ok(rules(doc([card('f', 'focus-card', 0, 10, { items: '把现成的参考喂给AI|短句' })])).includes('focus-item-long'));
  assert.ok(!rules(doc([card('f', 'focus-card', 0, 10, { items: '喂参考|短句' })])).includes('focus-item-long'));
});
