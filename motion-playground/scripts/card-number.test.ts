import assert from 'node:assert/strict';
import test from 'node:test';
import { commonValues, compareCardNumbers, listNumberRows, parseCardNumber, splitLabelNumber, withUnit } from '../src/effects/cardNumber';

const val = (s: unknown) => parseCardNumber(s)?.value;

test('千分位:合法的读全,不合法的不算数', () => {
  assert.equal(val('1,200'), 1200);
  assert.equal(val('1，200'), 1200);
  assert.equal(val('1,000,000'), 1000000);
  assert.equal(val('1,2'), undefined);
  assert.equal(val('1,20,0'), undefined);
});
test('单位', () => {
  assert.deepEqual(parseCardNumber('3 天'), { value: 3, unit: '天', percent: false, raw: '3 天' });
  assert.equal(parseCardNumber('1,200元')?.unit, '元');
  assert.equal(parseCardNumber('3千米')?.value, 3);
  assert.equal(parseCardNumber('3千米')?.unit, '千米');
  assert.equal(val('¥99'), 99);
});
test('百分号', () => {
  assert.deepEqual(parseCardNumber('30%'), { value: 30, unit: '', percent: true, raw: '30%' });
  assert.equal(parseCardNumber('12.5％')?.value, 12.5);
  assert.equal(parseCardNumber('三成')?.value, 30);
  assert.equal(parseCardNumber('三成半')?.value, 35);
});
test('万和亿', () => {
  assert.equal(val('3万'), 30000);
  assert.equal(val('1.1万'), 11000);
  assert.equal(val('2 亿'), 200000000);
  assert.equal(parseCardNumber('3万元')?.unit, '元');
  assert.equal(val('3千'), 3000);
  assert.equal(val('3w'), 30000);
  assert.equal(val('5k'), 5000);
});
test('负数', () => {
  assert.equal(val('-5'), -5);
  assert.equal(val('−1,200'), -1200);
  assert.equal(val('-3.5%'), -3.5);
  assert.equal(val('0'), 0);
});
test('非数字返回 null,不当 0', () => {
  for (const s of ['', '   ', '很多', '第一', '三天', '5-10', '3天2小时', '10到20', '.', '-', '一大段话里面有很多字', null, undefined])
    assert.equal(parseCardNumber(s), null, String(s));
});
test('名字和数值:千分位和分隔符共存', () => {
  assert.deepEqual(splitLabelNumber('甲,1,200').label, '甲');
  assert.equal(splitLabelNumber('甲,1,200').num?.value, 1200);
  assert.equal(splitLabelNumber('甲，1,000,000').num?.value, 1000000);
  assert.equal(splitLabelNumber('张三,李四,30').label, '张三,李四');
  assert.equal(splitLabelNumber('张三,李四,30').num?.value, 30);
  assert.equal(splitLabelNumber('甲,很多').num, null);
  assert.equal(splitLabelNumber('甲,很多').raw, '很多');
  assert.deepEqual(splitLabelNumber('只有名字'), { label: '只有名字', raw: '', num: null });
  assert.equal(listNumberRows('甲,1,200|乙,800|').length, 2);
});
test('比大小:单位不同且换算不了的不比', () => {
  assert.deepEqual(compareCardNumbers('3 天', '30 小时'), { a: 259200, b: 108000 });
  assert.equal(compareCardNumbers('3 天', '30 个'), null);
  assert.equal(compareCardNumbers('1 个月', '30 天'), null);
  assert.deepEqual(compareCardNumbers('1 年', '6 个月'), { a: 12, b: 6 });
  assert.deepEqual(compareCardNumbers('1,000', '999'), { a: 1000, b: 999 });
  assert.equal(compareCardNumbers('30%', '30'), null);
  assert.equal(compareCardNumbers('很多', '3'), null);
  assert.deepEqual(commonValues([parseCardNumber('3天'), null, parseCardNumber('5个'), parseCardNumber('2小时')]), [259200, null, null, 7200]);
});
test('单位参数不重复', () => {
  assert.equal(withUnit('12', parseCardNumber('12'), '万'), '12万');
  assert.equal(withUnit('12元', parseCardNumber('12元'), '万'), '12元');
  assert.equal(withUnit('', null, '万'), '');
});
