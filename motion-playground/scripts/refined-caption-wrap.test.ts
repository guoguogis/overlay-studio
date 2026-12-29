import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { layoutCaption } from '../src/captions/refined/base';
import { RefinedCaption } from '../src/captions/refined/RefinedCaption';
import { REFINED } from '../src/captions/refined';

const words = '这是一段很长很长需要自动换行的强调字幕文字';
test('wrapped emphasis renders each character once in both directions and keyword modes', () => {
  for (const direction of ['left', 'right']) for (const keyword of [undefined, words]) {
    const text = keyword === undefined ? `*${words}*` : words;
    const layout = layoutCaption({ text, keyword, size: 80, fontScale: 1, emScale: 1.2,
      letterSpacing: 0.04, lineHeight: 1.35, refPx: 80, maxWidth: 800, readEm: 8, direction });
    assert.equal(layout.lines.length, 2);
    assert.equal(layout.groups.length, 2);
    for (const g of layout.groups) {
      assert(g.units.every(u => u.line === g.line));
      assert(g.w > 0 && g.w <= 800);
      assert(g.units.every(u => layout.groups[u.group] === g));
    }
    for (const style of Object.values(REFINED)) {
      // Decorations may intentionally duplicate glyphs. Isolate the shared text shell.
      const def = { ...style!, readEm: 8, glyphDecor: undefined, groupDecor: undefined, lineDecor: undefined };
      const html = renderToStaticMarkup(createElement(RefinedCaption, { def, text, keyword,
        age: 1, duration: 4, speed: 1, color: '#fff', emphasis: 1.2, size: 80,
        lineHeight: 1.35, align: 'center', detailA: 1, detailB: 1, direction,
        strokeOn: false, strokeW: 0, strokeColor: '#000' }));
      assert.equal(html.replace(/<[^>]*>/g, ''), words);
      assert(!/NaN|Infinity/.test(html));
    }
  }
});

test('splitting one emphasis group preserves a later distinct group', () => {
  const layout = layoutCaption({ text: `*${words}*和*结尾*`, size: 80, fontScale: 1,
    emScale: 1.2, letterSpacing: 0, lineHeight: 1.35, refPx: 80, maxWidth: 800, readEm: 8 });
  assert.equal(layout.groups.length, 3);
  assert.equal(layout.groups.at(-1)!.units.map(u => u.text).join(''), '结尾');
  assert.equal(layout.units.filter(u => u.em).map(u => u.text).join(''), words + '结尾');
  for (const g of layout.groups) assert(g.units.every(u => u.group === g.index && u.line === g.line));
});

test('standalone captions preserve literal multiplication and division signs', () => {
  const text = '公式 2 * 3 * 4 / 5';
  for (const keyword of ['公式', '']) {
    const html = renderToStaticMarkup(createElement(RefinedCaption, {
      def: { ...REFINED.bounce!, glyphDecor: undefined, groupDecor: undefined, lineDecor: undefined },
      text, keyword, age: 1, duration: 4, speed: 1, color: '#fff', emphasis: 1,
      size: 44, lineHeight: 1.35, align: 'center', detailA: 1, detailB: 1,
      direction: 'left', strokeOn: false, strokeW: 0, strokeColor: '#000',
    }));
    assert.equal(html.replace(/<[^>]*>/g, '').replace(/\u00a0/g, ' '), text);
    assert.equal((html.match(/class="rcap-line"/g) ?? []).length, 1);
  }
});
