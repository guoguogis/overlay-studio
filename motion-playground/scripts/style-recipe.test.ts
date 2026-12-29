import assert from 'node:assert/strict';
import test from 'node:test';
import { parseRecipe, resolveTokens, type StyleRecipe } from '../src/effects/styleRecipe';

const r = (id: string, tokens: StyleRecipe['tokens']): StyleRecipe => ({ version: 1, style: 'scrap', id, label: id, tokens });

test('取值顺序:默认 → 整片配方 → 这张的配方 → 这张改的值', () => {
  const base = { ink: 'a', paper: 'a', tilt: 1, edge: 1 };
  const out = resolveTokens(base, r('w', { paper: 'w', tilt: 2, edge: 2 }), r('o', { tilt: 3, edge: 3 }), { edge: 4 });
  assert.deepEqual(out, { ink: 'a', paper: 'w', tilt: 3, edge: 4 });
});

test('留空的改动跟随上一层,0 和 false 算改过', () => {
  const out = resolveTokens({ ink: 'a', tilt: 1, on: true }, null, null, { ink: '', tilt: 0, on: false });
  assert.deepEqual(out, { ink: 'a', tilt: 0, on: false });
});

test('配方文件:合格的能读,别的风格和坏文件不收', () => {
  const good = r('x', { ink: '#000' });
  assert.deepEqual(parseRecipe(JSON.parse(JSON.stringify(good)), 'scrap'), good);
  assert.equal(parseRecipe(good, 'pro'), null);
  assert.equal(parseRecipe({ ...good, version: 2 }, 'scrap'), null);
  assert.equal(parseRecipe({ ...good, tokens: { a: {} } }, 'scrap'), null);
  assert.equal(parseRecipe('nope', 'scrap'), null);
});
