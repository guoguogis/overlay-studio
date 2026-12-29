import assert from 'node:assert/strict';
import test from 'node:test';
import { CREW_RECIPES, resolveCrew } from '../src/effects/crewTheme';
import { lookFrom } from '../src/effects/hud/zongyi/kit';
import { parseRecipe, type StyleRecipe } from '../src/effects/styleRecipe';

const whole = (tokens: StyleRecipe['tokens']): StyleRecipe => ({ version: 1, style: 'zy', id: 'w', label: 'w', tokens });

test('取值顺序:默认 → 整片配方 → 这张的配方 → 这张改的值', () => {
  assert.equal(resolveCrew(null, {}).palette, 'acid');
  const doc = whole({ palette: 'candy', tilt: 0.2, seed: 7 });
  assert.equal(resolveCrew(doc, {}).palette, 'candy');
  assert.equal(resolveCrew(doc, { recipe: 'neon' }).palette, 'neon');
  assert.equal(resolveCrew(doc, { recipe: 'neon', palette: 'mono' }).palette, 'mono');
});

test('"auto"、负的歪斜、0 随机码都跟随上一层;0 歪斜算改过', () => {
  const doc = whole({ palette: 'candy', tilt: 0.2, seed: 7 });
  const r = resolveCrew(doc, { recipe: 'auto', palette: 'auto', shapeSet: 'auto', material: 'auto', font: 'auto', tilt: -0.1, seed: 0 });
  assert.equal(r.palette, 'candy');
  assert.equal(r.tilt, 0.2);
  assert.equal(r.seed, 7);
  assert.equal(resolveCrew(doc, { tilt: 0 }).tilt, 0);
});

test('字体:配方没写字体时不继承整片的;global 回到全局字体', () => {
  const doc = whole({ font: '站酷酷黑体' });
  assert.equal(resolveCrew(doc, {}).font, '站酷酷黑体');
  assert.equal(resolveCrew(doc, { recipe: 'neon' }).font, '');
  assert.equal(resolveCrew(doc, { recipe: 'paper' }).font, '庞门正道标题体');
  assert.equal(resolveCrew(doc, { font: 'global' }).font, '');
});

test('单张选自定义色才用单张的颜色', () => {
  const doc = whole({ colorA: '#111111' });
  assert.equal(resolveCrew(doc, { palette: 'auto', colorA: '#222222' }).colorA, '#111111');
  assert.equal(resolveCrew(doc, { palette: 'custom', colorA: '#222222' }).colorA, '#222222');
});

test('随机码:单张盖过整片,同一个数结果相同,换数结果变,0 不打乱', () => {
  const doc = whole({ seed: 7 });
  assert.equal(resolveCrew(doc, { seed: 3 }).seed, 3);
  assert.equal(resolveCrew(doc, {}).seed, 7);
  const seq = (seed: number) => {
    const look = lookFrom(resolveCrew(null, { seed }));
    return JSON.stringify([0, 1, 2, 3, 4].map((i) => [look.tile(i), look.shape(i), look.jit(i)]));
  };
  assert.equal(seq(42), seq(42));
  assert.notEqual(seq(42), seq(43));
  assert.equal(lookFrom(resolveCrew(null, {})).jit(3), 0);
});

test('别人配方里的坏值退回默认', () => {
  const r = resolveCrew(whole({ palette: 'x', colorA: 'red', tilt: 99, material: 'gloss', seed: 'a' }), {});
  assert.equal(r.palette, 'acid');
  assert.equal(r.colorA, '#00d1b2');
  assert.equal(r.tilt, 1);
  assert.equal(r.material, 'gloss');
  assert.equal(r.seed, 0);
});

test('内置配方 8 套,格式合格,两两不同', () => {
  assert.equal(CREW_RECIPES.length, 8);
  for (const r of CREW_RECIPES) assert.deepEqual(parseRecipe(JSON.parse(JSON.stringify(r)), 'zy'), r);
  const keys = CREW_RECIPES.map((r) => `${r.tokens.palette}|${r.tokens.shapeSet}|${r.tokens.material}`);
  assert.equal(new Set(keys).size, 8);
});

test('三套付费风格能从保存的单卡配方恢复，也拒绝误用其他风格的配方', async () => {
  const { resolveLinTheme } = await import('../src/effects/hud/fin/theme');
  const { proTokens } = await import('../src/effects/hud/pro/kit');
  const stored = (style: string, tokens: StyleRecipe['tokens']) =>
    JSON.parse(JSON.stringify({ version: 1, id: 'saved', label: '已保存', style, tokens }));
  const finance = stored('fin', { hue: 'wine', material: 'grain' });
  assert.equal(resolveLinTheme({ recipeData: finance }).hue, 'wine');
  assert.equal(resolveLinTheme({ recipeData: finance }).material, 'grain');
  assert.equal(proTokens({ recipeData: stored('pro', { material: 'sheer' }) }).material, 'sheer');
  assert.equal(resolveCrew(null, { recipeData: stored('zy', { palette: 'candy' }) }).palette, 'candy');
  assert.equal(resolveCrew(null, { recipe: 'neon', recipeData: finance }).palette, 'neon');
});
