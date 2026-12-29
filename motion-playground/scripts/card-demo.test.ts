import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { CARD_FN } from '../src/effects/cardFn';
import { cardContent } from '../src/effects/cardDemo';
import { EFFECTS } from '../src/effects/registry';
import { swapCardParams } from '../src/overlay/cardKind';
import { parseOverlay } from '../src/overlay/types';

/**
 * 只填必填内容时,画面上不能出现别的文字:选填内容和卡自己的额外文案都不许残留默认值。四套都走这里,按 fn 遍历。
 * 局限:看的是渲染出来的文字节点。CSS content 写的字、图片里的字看不到;文字是否出画、看不看得清要靠联络表。
 * 笔迹、纸条这类非文字的残留也看不到,只有「全部清空时什么都不画」能查。
 */
const withFn = EFFECTS.filter((e) => e.fn);

/** 必填内容的测试值:只用这几个字,画面上多出别的字就是残留 */
const MARK = '甲乙丙丁';
const fill = (key: string, dflt: unknown) => {
  if (typeof dflt === 'number') return dflt + 1; // 必填是数字的(指重点的坐标):也算动过内容
  if (typeof dflt === 'boolean') return dflt;
  if (/^img|src$/i.test(key)) return '/x.png';
  if (key === 'value') return '37';
  if (key === 'lines') return '0|2|甲乙丙丁';
  return '甲乙丙丁|丙丁,甲乙';
};
const required = (e: (typeof EFFECTS)[number]) => Object.fromEntries(CARD_FN[e.fn!].required.map((k) => [k, fill(k, (e.defaults as Record<string, unknown>)[k])]));

/** 纯按钮上的字(「关注」「已关注」):是动作本身,不是内容,留默认值不算残留 */
const BUTTON_KEYS = ['buttonLabel', 'doneLabel'];
const buttonChars = (e: (typeof EFFECTS)[number]) => BUTTON_KEYS.map((k) => String((e.defaults as Record<string, unknown>)[k] ?? '')).join('');

/** 文字节点里除了测试值的字、数字、标点符号以外的字 */
function strayText(e: (typeof EFFECTS)[number], params: Record<string, unknown>, t: number) {
  const C = e.Component as React.ComponentType<{ params: Record<string, unknown>; playToken: number }>;
  const html = renderToStaticMarkup(createElement(C, { params: { ...e.defaults as object, ...params, __t: t, __start: 0, __end: 6 }, playToken: 0 }));
  const text = html.replace(/<style[\s\S]*?<\/style>/g, '').replace(/<[^>]+>/g, '').replace(/&[a-z#0-9]+;/gi, '');
  return Array.from(text.matchAll(/[\p{Script=Han}A-Za-z]/gu), (m) => m[0]).filter((c) => !MARK.includes(c) && !buttonChars(e).includes(c)).join('');
}

test('选填内容和卡自己的额外文案,默认值都写空(示范放 demo)', () => {
  const problems: string[] = [];
  for (const e of withFn) {
    const req = CARD_FN[e.fn!].required as readonly string[];
    for (const c of e.controls) {
      if (c.type !== 'text' || c.accept || req.includes(c.key) || BUTTON_KEYS.includes(c.key)) continue;
      const v = (e.defaults as Record<string, unknown>)[c.key];
      if (typeof v === 'string' && v.trim()) problems.push(`${e.id}.${c.key} = ${v}`);
    }
  }
  assert.deepEqual(problems, []);
});

test('只填必填内容:画面上没有别的字', () => {
  const problems: string[] = [];
  for (const e of withFn) for (const t of [0.5, 1.2, 2.5, 5]) {
    const stray = strayText(e, required(e), t);
    if (stray) problems.push(`${e.id} t=${t}: ${stray}`);
  }
  assert.deepEqual(problems, []);
});

test('同功能换卡,只填必填的旧卡带过来:画面上没有别的字', () => {
  const problems: string[] = [];
  for (const a of withFn) for (const b of withFn) {
    if (a.id === b.id || a.fn !== b.fn) continue;
    const old = { ...a.defaults as object, ...required(a) } as Record<string, unknown>;
    const stray = strayText(b, swapCardParams(a.id, old, b.id), 2.5);
    if (stray) problems.push(`${a.id}→${b.id}: ${stray}`);
  }
  assert.deepEqual(problems, []);
});

test('什么都没动:配套示范都填上;动一项就全部退掉', () => {
  const problems: string[] = [];
  for (const e of withFn) {
    if (!e.demo) continue;
    const shown = cardContent(e, {});
    for (const [k, v] of Object.entries(e.demo)) if (shown?.[k] !== v) problems.push(`${e.id}.${k} 没填上`);
    const touched = cardContent(e, required(e));
    for (const k of Object.keys(e.demo)) if (touched?.[k]) problems.push(`${e.id}.${k} 没退掉`);
  }
  assert.deepEqual(problems, []);
});

test('有默认文字的必填内容全部清空:什么都不画', () => {
  const problems: string[] = [];
  for (const e of withFn) {
    const req = CARD_FN[e.fn!].required.filter((k) => typeof (e.defaults as Record<string, unknown>)[k] === 'string' && (e.defaults as Record<string, string>)[k]);
    if (!req.length) continue;
    if (cardContent(e, Object.fromEntries(req.map((k) => [k, '']))) !== null) problems.push(e.id);
  }
  assert.deepEqual(problems, []);
});

test('手写编排明写内容,恰好和默认值相同也不套示范;编辑台存的全量编排照旧', () => {
  const e = EFFECTS.find((x) => x.id === 'scrap-receipt')!;
  const hand = parseOverlay({ version: 1, cards: [{ id: 'a', kind: e.id, start: 0, end: 5, params: { value: (e.defaults as Record<string, unknown>).value } }] }).doc!;
  assert.equal(hand.cards[0].params.__noDemo, true);
  assert.equal(cardContent(e, hand.cards[0].params)!.items, '');
  const full = parseOverlay({ version: 1, cards: [{ id: 'a', kind: e.id, start: 0, end: 5, params: { ...e.defaults } }] }).doc!;
  assert.equal(full.cards[0].params.__noDemo, undefined);
  assert.ok(cardContent(e, full.cards[0].params)!.items);
});
