import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { EFFECTS } from '../src/effects/registry';
import { PRO_GOLD, proFlow, proNumbers, proPalette, proTokens, proTone } from '../src/effects/hud/pro/kit';
import { PRO_RECIPES } from '../src/effects/hud/pro/recipes';

/**
 * 专业风的通用验收(card-demo.test.ts 管示范文案,这里管别的)。
 * 局限:只看渲染出来的文字节点和标记,画面好不好看、有没有出画要靠联络表。
 */
const pro = EFFECTS.filter((e) => e.id.startsWith('pro-'));
const END = 16;
const layouts = (e: (typeof pro)[number]) => {
  const c = e.controls.find((x) => x.key === 'layout') as { options?: { value: string }[] } | undefined;
  return (c?.options ?? []).map((o) => o.value).filter(Boolean);
};
const render = (e: (typeof pro)[number], params: Record<string, unknown>, t: number) => {
  const C = e.Component as React.ComponentType<{ params: Record<string, unknown>; playToken: number }>;
  return renderToStaticMarkup(createElement(C, { params: { ...(e.defaults as object), ...params, __t: t, __start: 0, __end: END }, playToken: 0 }));
};

test('列表内容超过条数不能悄悄少:每一项都要在画面上出现过(并进最后一行也算)', () => {
  const console0 = console.error;
  console.error = () => {};
  const problems: string[] = [];
  const tok = (i: number) => `项${String.fromCharCode(0x7532 + i * 7)}`;
  for (const e of pro) for (const key of ['items', 'pointsA', 'pointsB', 'basis', 'text']) {
    if (!e.controls.some((c) => c.key === key) || e.fn === 'caption') continue;
    if (key === 'text' && e.id !== 'pro-dimension') continue;
    const value = Array.from({ length: 14 }, (_, i) => (e.fn === 'persistent' ? `${tok(i)},${i}` : `${tok(i)},${i + 1}`)).join('|');
    for (const layout of layouts(e)) {
      if ((e.id === 'pro-line' && key === 'items') || (e.id === 'pro-toc' && layout === 'focus')) continue; // 折线每个点都画,只是标签隔着显示;焦点版本来只看当前章和前后
      let all = '';
      for (let t = 0.5; t < END; t += 0.5) all += `|${render(e, { [key]: value, layout, ...(key !== 'items' && e.fn === 'versus' ? { nameA: '甲', nameB: '乙' } : {}) }, t).replace(/<[^>]+>/g, '')}`; // 逐字拆开的卡也算
      const lost = Array.from({ length: 14 }, (_, i) => tok(i)).filter((x) => !all.includes(x));
      if (lost.length) problems.push(`${e.id}.${key} ${layout}: 丢 ${lost.join(' ')}`);
    }
  }
  console.error = console0;
  assert.deepEqual(problems, []);
});

test('除字幕外的卡都声明自己演退场(selfExit),时间轴不再叠一层整卡淡出', () => {
  assert.deepEqual(pro.filter((e) => e.fn !== 'caption' && !e.selfExit).map((e) => e.id), []);
});

test('没填图时不画假图:不出现 img 标签,也不出现示范图地址', () => {
  const problems = pro.filter((e) => {
    const params = Object.fromEntries(Object.keys(e.demo ?? {}).map((k) => [k, '']));
    return /<(img|video)\b/.test(render(e, params, 6));
  }).map((e) => e.id);
  assert.deepEqual(problems, []);
});

test('内容数字:千分位读全,比不了的不画,带单位的显示原文', () => {
  const a = proNumbers('甲,1,200|乙,800', 6, { how: 'sum' });
  assert.deepEqual(a.rows.map((r) => r.value), [1200, 800]);
  assert.equal(a.same, true);
  const b = proNumbers('甲,3 天|乙,30 小时', 6, { how: 'sum' });
  assert.ok(b.rows[0].value > b.rows[1].value); // 3 天比 30 小时长
  assert.equal(b.same, false); // 不能当同一单位加总
  assert.equal(b.rows[1].text(0.5), '30 小时');
  const c = proNumbers('甲,很多|乙,800', 6, { how: 'sum' });
  assert.equal(c.rows[0].known, false);
  assert.deepEqual(c.dropped, ['甲']);
  const d = proNumbers('A,1,事件甲|B,2', 6, { how: 'last', withEv: true });
  assert.equal(d.rows[0].ev, '事件甲');
  const e = proNumbers('甲,10|乙,20|丙,30', 2, { how: 'sum' });
  assert.equal(e.rows[1].name, '乙、丙');
  assert.equal(e.rows[1].value, 50);
});

test('占比卡:标的字和画的面积同一个数,合计超 100 时折算', () => {
  const html = render(pro.find((e) => e.id === 'pro-share')!, { items: '甲,60|乙,90', layout: 'ring' }, 15);
  assert.ok(html.replace(/<[^>]+>/g, '').includes('40'), '甲应标 40(60/150)');
});

test('版式控件的顺序和卡里 LAYOUTS 一致:配方 arrange 按这个顺序取,第一个是默认', () => {
  const problems: string[] = [];
  for (const f of readdirSync('src/effects/hud/pro').filter((n) => /^Pro.*\.tsx$/.test(n))) {
    const src = readFileSync(`src/effects/hud/pro/${f}`, 'utf8');
    const a = /const LAYOUTS = \[([^\]]*)\]/.exec(src)?.[1];
    const id = /id: "(pro-[a-z]+)"/.exec(src)?.[1];
    const e = pro.find((x) => x.id === id);
    if (!a || !e) continue;
    const want = [...a.matchAll(/"([^"]+)"/g)].map((m) => m[1]);
    if (want.join() !== layouts(e).join()) problems.push(`${id}: ${want} / ${layouts(e)}`);
  }
  assert.deepEqual(problems, []);
});

test('卡表:专业风每张卡列的参数都是真参数,版式和源码一致', () => {
  const md = readFileSync('../.claude/skills/overlay-fx-generator/SKILL.md', 'utf8');
  const bad: string[] = [];
  for (const e of pro) {
    const row = md.split('\n').find((l) => l.startsWith(`| \`${e.id}\` |`));
    if (!row) { bad.push(`${e.id}: 表里没有`); continue; }
    const params = row.split(' | ').pop()!;
    const known = new Set([...Object.keys(e.defaults as object), ...e.controls.map((c) => c.key)]);
    for (const m of params.matchAll(/`(\w+)`/g)) if (!known.has(m[1])) bad.push(`${e.id}.${m[1]}`);
  }
  assert.deepEqual(bad, []);
});

test('断行:手写换行照办,长句不拆词,重点词不拆', () => {
  assert.deepEqual(proFlow('第一句很短|第二句稍微长一点', 800, 80, 4, { strip: false }).lines, ['第一句很短', '第二句稍微长一点']);
  const f = proFlow('公司登记材料这一层往往查不到实际控制的人', 420, 60, 5, { strip: false, keep: '公司登记' });
  assert.ok(f.lines.some((l) => l.includes('公司登记')), f.lines.join('/'));
});

test('目录:title 不顶替目录里的项,内容不丢', () => {
  const html = render(pro.find((e) => e.id === 'pro-toc')!, { items: '甲章节|乙章节|丙章节', title: '本期三问', current: 2 }, 6).replace(/<[^>]+>/g, '');
  for (const s of ['甲章节', '乙章节', '丙章节', '本期三问']) assert.ok(html.includes(s), s);
});

test('修订版没写前后文不画灰条', () => {
  const e = pro.find((x) => x.id === 'pro-redline')!;
  assert.ok(!render(e, { layout: 'page', text: '新的说法', old: '旧的说法' }, 8).includes('data-pro-ghost'));
  assert.ok(render(e, { layout: 'page', text: '新的说法', old: '旧的说法', before: '前面一句' }, 8).includes('data-pro-ghost'));
});

const lum = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string) => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05);

test('重点色:默认暖金,浅底换深金,对比度够;填了强调色或重点色都能覆盖', () => {
  assert.equal(proPalette('scrim').pop, '#D9B672');
  assert.equal(proTone('navy').pop, '#D9B672');
  assert.equal(proPalette('fog').pop, PRO_GOLD.light);
  assert.equal(proTone('ivory').pop, PRO_GOLD.light);
  assert.ok(contrast(PRO_GOLD.light, '#F3EFE5') >= 4.5);
  for (const hue of ['navy', 'wine', 'ochre', 'charcoal', 'forest'] as const) assert.ok(contrast(PRO_GOLD.dark, proTone('navy', { hue }).bg) >= 4.5, hue);
  assert.equal(proPalette('scrim', { popColor: '#445566' }).pop, '#445566');
  assert.equal(proTokens({ accentColor: '#112233' }).popColor, '#112233');
});

test('配方的强调色不盖掉金色,章色在托底和细线上都不一样', () => {
  for (const r of PRO_RECIPES) {
    const tk = proTokens({ recipe: r.id });
    assert.equal(proPalette(tk.carrier as 'scrim', tk as never).pop, tk.carrier === 'fog' ? PRO_GOLD.light : PRO_GOLD.dark, r.id);
  }
  const looks = (['navy', 'wine', 'ochre'] as const).map((hue) => proPalette('scrim', { hue }));
  assert.equal(new Set(looks.map((l) => l.wash)).size, 3);
  assert.equal(new Set(looks.map((l) => l.line)).size, 3);
});

test('每张卡都接了重点色,没有写死金色', () => {
  const dir = 'src/effects/hud/pro/';
  const bad = readdirSync(dir).filter((f) => /^Pro[A-Z].*\.tsx$/.test(f)).filter((f) => {
    const src = readFileSync(dir + f, 'utf8');
    return !/\.pop2?\b/.test(src) || /#D9B672/i.test(src);
  });
  assert.deepEqual(bad, []);
});
